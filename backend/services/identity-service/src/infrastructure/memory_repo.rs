use crate::domain::{
    entities::{CustomRole, EmailOtp, InstanceBranding, MemberView, Membership, User, Workspace},
    repositories::IdentityRepository,
};
use async_trait::async_trait;
use shared_kernel::{DomainError, WorkspaceRole};
use std::{collections::HashMap, sync::RwLock};
use uuid::Uuid;

#[derive(Default)]
struct Store {
    users: HashMap<Uuid, User>,
    workspaces: HashMap<Uuid, Workspace>,
    memberships: Vec<Membership>,
    custom_roles: HashMap<Uuid, CustomRole>,
    branding: Option<InstanceBranding>,
    email_otps: Vec<EmailOtp>,
}

#[derive(Default)]
pub struct InMemoryIdentityRepository {
    store: RwLock<Store>,
}

impl InMemoryIdentityRepository {
    pub fn new() -> Self {
        Self::default()
    }
}

#[async_trait]
impl IdentityRepository for InMemoryIdentityRepository {
    async fn create_user(&self, user: User) -> Result<User, DomainError> {
        let mut guard = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        if guard.users.values().any(|u| u.email == user.email) {
            return Err(DomainError::Conflict(format!(
                "User '{}' already exists",
                user.email
            )));
        }
        guard.users.insert(user.id, user.clone());
        Ok(user)
    }

    async fn find_user_by_email(&self, email: &str) -> Result<Option<User>, DomainError> {
        let guard = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        Ok(guard.users.values().find(|u| u.email == email).cloned())
    }

    async fn find_user_by_id(&self, id: Uuid) -> Result<Option<User>, DomainError> {
        let guard = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        Ok(guard.users.get(&id).cloned())
    }

    async fn update_user_password(
        &self,
        user_id: Uuid,
        password_hash: String,
        must_change_password: bool,
    ) -> Result<User, DomainError> {
        let mut guard = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        let user = guard
            .users
            .get_mut(&user_id)
            .ok_or_else(|| DomainError::NotFound("User not found".into()))?;
        user.password_hash = password_hash;
        user.must_change_password = must_change_password;
        user.updated_at = chrono::Utc::now();
        Ok(user.clone())
    }

    async fn create_workspace(&self, workspace: Workspace) -> Result<Workspace, DomainError> {
        let mut guard = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        if guard.workspaces.values().any(|w| w.slug == workspace.slug) {
            return Err(DomainError::Conflict(format!(
                "Workspace slug '{}' already exists",
                workspace.slug
            )));
        }
        guard.workspaces.insert(workspace.id, workspace.clone());
        Ok(workspace)
    }

    async fn find_workspace_by_id(&self, id: Uuid) -> Result<Option<Workspace>, DomainError> {
        let guard = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        Ok(guard.workspaces.get(&id).cloned())
    }

    async fn find_workspace_by_slug(&self, slug: &str) -> Result<Option<Workspace>, DomainError> {
        let guard = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        Ok(guard.workspaces.values().find(|w| w.slug == slug).cloned())
    }

    async fn list_workspaces_for_user(
        &self,
        user_id: Uuid,
    ) -> Result<Vec<(Workspace, WorkspaceRole)>, DomainError> {
        let guard = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        let mut result = Vec::new();
        for m in &guard.memberships {
            if m.user_id == user_id {
                if let Some(ws) = guard.workspaces.get(&m.workspace_id) {
                    result.push((ws.clone(), m.role));
                }
            }
        }
        result.sort_by_key(|(ws, _)| ws.created_at);
        Ok(result)
    }

    async fn create_membership(&self, membership: Membership) -> Result<Membership, DomainError> {
        let mut guard = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        if guard
            .memberships
            .iter()
            .any(|m| m.workspace_id == membership.workspace_id && m.user_id == membership.user_id)
        {
            return Err(DomainError::Conflict("Membership already exists".into()));
        }
        guard.memberships.push(membership.clone());
        Ok(membership)
    }

    async fn find_membership(
        &self,
        workspace_id: Uuid,
        user_id: Uuid,
    ) -> Result<Option<Membership>, DomainError> {
        let guard = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        Ok(guard
            .memberships
            .iter()
            .find(|m| m.workspace_id == workspace_id && m.user_id == user_id)
            .cloned())
    }

    async fn list_members(&self, workspace_id: Uuid) -> Result<Vec<MemberView>, DomainError> {
        let guard = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        let mut out = Vec::new();
        for m in guard
            .memberships
            .iter()
            .filter(|m| m.workspace_id == workspace_id)
        {
            if let Some(u) = guard.users.get(&m.user_id) {
                let cr = m.custom_role_id.and_then(|id| guard.custom_roles.get(&id));
                out.push(MemberView {
                    membership_id: m.id,
                    workspace_id: m.workspace_id,
                    user_id: u.id,
                    email: u.email.clone(),
                    full_name: u.full_name.clone(),
                    avatar_url: u.avatar_url.clone(),
                    role: m.role,
                    custom_role_id: m.custom_role_id,
                    custom_role_name: cr.map(|r| r.name.clone()),
                    permissions: cr.map(|r| r.permissions.clone()).unwrap_or_default(),
                    joined_at: m.created_at,
                });
            }
        }
        out.sort_by_key(|m| m.joined_at);
        Ok(out)
    }

    async fn update_member_role(
        &self,
        workspace_id: Uuid,
        user_id: Uuid,
        role: WorkspaceRole,
        custom_role_id: Option<Uuid>,
    ) -> Result<Membership, DomainError> {
        let mut guard = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        let m = guard
            .memberships
            .iter_mut()
            .find(|m| m.workspace_id == workspace_id && m.user_id == user_id)
            .ok_or_else(|| DomainError::NotFound("Membership not found".into()))?;
        m.role = role;
        m.custom_role_id = custom_role_id;
        Ok(m.clone())
    }

    async fn delete_membership(
        &self,
        workspace_id: Uuid,
        user_id: Uuid,
    ) -> Result<(), DomainError> {
        let mut guard = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        let before = guard.memberships.len();
        guard
            .memberships
            .retain(|m| !(m.workspace_id == workspace_id && m.user_id == user_id));
        if guard.memberships.len() == before {
            return Err(DomainError::NotFound("Membership not found".into()));
        }
        Ok(())
    }

    async fn list_custom_roles(&self, workspace_id: Uuid) -> Result<Vec<CustomRole>, DomainError> {
        let guard = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        let mut out: Vec<CustomRole> = guard
            .custom_roles
            .values()
            .filter(|r| r.workspace_id == workspace_id)
            .cloned()
            .collect();
        out.sort_by_key(|r| r.created_at);
        Ok(out)
    }

    async fn create_custom_role(&self, role: CustomRole) -> Result<CustomRole, DomainError> {
        let mut guard = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        if guard
            .custom_roles
            .values()
            .any(|r| r.workspace_id == role.workspace_id && r.slug == role.slug)
        {
            return Err(DomainError::Conflict(
                "A role with this name already exists in the workspace".into(),
            ));
        }
        guard.custom_roles.insert(role.id, role.clone());
        Ok(role)
    }

    async fn update_custom_role(
        &self,
        workspace_id: Uuid,
        role_id: Uuid,
        name: String,
        description: String,
        permissions: Vec<String>,
    ) -> Result<CustomRole, DomainError> {
        let mut guard = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        let role = guard
            .custom_roles
            .get_mut(&role_id)
            .filter(|r| r.workspace_id == workspace_id)
            .ok_or_else(|| DomainError::NotFound("Custom role not found".into()))?;
        role.name = name;
        role.description = description;
        role.permissions = permissions;
        Ok(role.clone())
    }

    async fn delete_custom_role(
        &self,
        workspace_id: Uuid,
        role_id: Uuid,
    ) -> Result<(), DomainError> {
        let mut guard = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        let existed = guard
            .custom_roles
            .get(&role_id)
            .is_some_and(|r| r.workspace_id == workspace_id);
        if !existed {
            return Err(DomainError::NotFound("Custom role not found".into()));
        }
        guard.custom_roles.remove(&role_id);
        for m in &mut guard.memberships {
            if m.custom_role_id == Some(role_id) {
                m.custom_role_id = None;
            }
        }
        Ok(())
    }

    async fn get_branding(&self) -> Result<Option<InstanceBranding>, DomainError> {
        let guard = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        Ok(guard.branding.clone())
    }

    async fn save_branding(
        &self,
        branding: InstanceBranding,
    ) -> Result<InstanceBranding, DomainError> {
        let mut guard = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        guard.branding = Some(branding.clone());
        Ok(branding)
    }

    async fn has_real_users(&self) -> Result<bool, DomainError> {
        let guard = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        Ok(guard.users.values().any(|u| !u.is_sandbox))
    }

    async fn create_email_otp(&self, otp: EmailOtp) -> Result<EmailOtp, DomainError> {
        let mut guard = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        guard.email_otps.push(otp.clone());
        Ok(otp)
    }

    async fn find_latest_active_otp(
        &self,
        email: &str,
        purpose: &str,
    ) -> Result<Option<EmailOtp>, DomainError> {
        let guard = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        let now = chrono::Utc::now();
        Ok(guard
            .email_otps
            .iter()
            .filter(|o| {
                o.email == email
                    && o.purpose == purpose
                    && o.consumed_at.is_none()
                    && o.expires_at > now
            })
            .max_by_key(|o| o.created_at)
            .cloned())
    }

    async fn increment_otp_attempts(&self, otp_id: Uuid) -> Result<(), DomainError> {
        let mut guard = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        if let Some(o) = guard.email_otps.iter_mut().find(|o| o.id == otp_id) {
            o.attempts += 1;
        }
        Ok(())
    }

    async fn consume_otp(&self, otp_id: Uuid) -> Result<(), DomainError> {
        let mut guard = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Repository lock poisoned".into()))?;
        if let Some(o) = guard.email_otps.iter_mut().find(|o| o.id == otp_id) {
            o.consumed_at = Some(chrono::Utc::now());
        }
        Ok(())
    }
}

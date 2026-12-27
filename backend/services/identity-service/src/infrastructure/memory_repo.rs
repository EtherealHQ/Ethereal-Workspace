use crate::domain::{
    entities::{InstanceBranding, MemberView, Membership, User, Workspace},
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
    branding: Option<InstanceBranding>,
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
                out.push(MemberView {
                    membership_id: m.id,
                    workspace_id: m.workspace_id,
                    user_id: u.id,
                    email: u.email.clone(),
                    full_name: u.full_name.clone(),
                    avatar_url: u.avatar_url.clone(),
                    role: m.role,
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
}

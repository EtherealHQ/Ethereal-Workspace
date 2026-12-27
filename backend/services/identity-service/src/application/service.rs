use crate::application::dto::{
    AdminResetPasswordInput, AuthResponse, ChangePasswordInput, CreateCustomRoleInput,
    CreateMcpTokenInput, CreateWorkspaceInput, InitialSetupInput, InviteMemberInput, LoginInput,
    McpTokenResponse, MeResponse, OtpRequestedResponse, RegisterInput, RequestOtpInput,
    ResetPasswordWithOtpInput, SwitchWorkspaceInput, UpdateBrandingInput, UpdateCustomRoleInput,
    UpdateMemberRoleInput, UserDto, WorkspaceSummaryDto,
};
use crate::domain::{
    entities::{
        slugify, CustomRole, EmailOtp, InstanceBranding, MemberView, Membership, User, Workspace,
    },
    repositories::{IdentityRepository, PasswordHasher},
};
use chrono::{Duration, Utc};
use shared_kernel::{
    DomainError, EmailMessage, EmailService, JwtService, RequestContext, WorkspaceRole,
};
use std::sync::Arc;
use uuid::Uuid;

#[derive(Clone)]
pub struct IdentityUseCases {
    repo: Arc<dyn IdentityRepository>,
    hasher: Arc<dyn PasswordHasher>,
    jwt: JwtService,
}

impl IdentityUseCases {
    pub fn new(
        repo: Arc<dyn IdentityRepository>,
        hasher: Arc<dyn PasswordHasher>,
        jwt: JwtService,
    ) -> Self {
        Self { repo, hasher, jwt }
    }

    pub fn jwt_service(&self) -> &JwtService {
        &self.jwt
    }

    pub async fn register(&self, input: RegisterInput) -> Result<AuthResponse, DomainError> {
        let email = normalize_email(&input.email)?;
        let full_name = input.full_name.trim().to_string();
        if full_name.is_empty() {
            return Err(DomainError::Validation("Full name is required".into()));
        }
        if input.password.len() < 8 {
            return Err(DomainError::Validation(
                "Password must be at least 8 characters".into(),
            ));
        }

        if self.repo.find_user_by_email(&email).await?.is_some() {
            return Err(DomainError::Conflict(format!(
                "An account with email '{email}' already exists"
            )));
        }

        let now = Utc::now();
        let password_hash = self.hasher.hash_password(&input.password)?;
        let user = self
            .repo
            .create_user(User {
                id: Uuid::new_v4(),
                email: email.clone(),
                full_name: full_name.clone(),
                password_hash,
                avatar_url: None,
                is_sandbox: false,
                must_change_password: false,
                created_at: now,
                updated_at: now,
            })
            .await?;

        let ws_name = input
            .workspace_name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToString::to_string)
            .unwrap_or_else(|| format!("{full_name}'s Workspace"));

        let workspace = self
            .create_unique_workspace(&ws_name, "layers", false, user.id)
            .await?;

        self.repo
            .create_membership(Membership {
                id: Uuid::new_v4(),
                workspace_id: workspace.id,
                user_id: user.id,
                role: WorkspaceRole::Owner,
                custom_role_id: None,
                created_at: now,
            })
            .await?;

        let access_token = self.jwt.sign(
            user.id,
            user.email.clone(),
            workspace.id,
            WorkspaceRole::Owner,
            false,
        )?;

        let active_workspace = WorkspaceSummaryDto::from_pair(workspace, WorkspaceRole::Owner);
        Ok(AuthResponse {
            access_token,
            token_type: "Bearer".to_string(),
            user: user.into(),
            workspaces: vec![active_workspace.clone()],
            active_workspace,
        })
    }

    pub async fn login(&self, input: LoginInput) -> Result<AuthResponse, DomainError> {
        let email = normalize_email(&input.email)?;
        let user = self
            .repo
            .find_user_by_email(&email)
            .await?
            .ok_or_else(|| DomainError::Unauthorized("Invalid email or password".into()))?;

        let valid = self
            .hasher
            .verify_password(&input.password, &user.password_hash)?;
        if !valid {
            return Err(DomainError::Unauthorized(
                "Invalid email or password".into(),
            ));
        }

        let workspaces_raw = self.repo.list_workspaces_for_user(user.id).await?;
        let (first_ws, first_role) = workspaces_raw.first().cloned().ok_or_else(|| {
            DomainError::Internal("User has no workspace memberships".to_string())
        })?;

        let access_token = self.jwt.sign(
            user.id,
            user.email.clone(),
            first_ws.id,
            first_role,
            user.is_sandbox,
        )?;

        let workspaces: Vec<WorkspaceSummaryDto> = workspaces_raw
            .into_iter()
            .map(|(ws, role)| WorkspaceSummaryDto::from_pair(ws, role))
            .collect();
        let active_workspace = WorkspaceSummaryDto::from_pair(first_ws, first_role);

        Ok(AuthResponse {
            access_token,
            token_type: "Bearer".to_string(),
            user: user.into(),
            active_workspace,
            workspaces,
        })
    }

    /// One-Click Demo / Sandbox Mode: provisions an isolated ephemeral user + workspace
    /// so OSS visitors & startup prospects can explore without affecting real data.
    pub async fn start_sandbox(&self) -> Result<AuthResponse, DomainError> {
        let now = Utc::now();
        let short_id = &Uuid::new_v4().simple().to_string()[..8];
        let email = format!("sandbox-{short_id}@demo.ethereal.local");
        let password_hash = self.hasher.hash_password(&format!("sandbox-{short_id}"))?;

        let user = self
            .repo
            .create_user(User {
                id: Uuid::new_v4(),
                email,
                full_name: format!("Demo Explorer ({short_id})"),
                password_hash,
                avatar_url: None,
                is_sandbox: true,
                must_change_password: false,
                created_at: now,
                updated_at: now,
            })
            .await?;

        let workspace = self
            .create_unique_workspace(
                &format!("Ethereal Sandbox {short_id}"),
                "sparkles",
                true,
                user.id,
            )
            .await?;

        self.repo
            .create_membership(Membership {
                id: Uuid::new_v4(),
                workspace_id: workspace.id,
                user_id: user.id,
                role: WorkspaceRole::Owner,
                custom_role_id: None,
                created_at: now,
            })
            .await?;

        let access_token = self.jwt.sign(
            user.id,
            user.email.clone(),
            workspace.id,
            WorkspaceRole::Owner,
            true,
        )?;

        let active_workspace = WorkspaceSummaryDto::from_pair(workspace, WorkspaceRole::Owner);
        Ok(AuthResponse {
            access_token,
            token_type: "Bearer".to_string(),
            user: user.into(),
            workspaces: vec![active_workspace.clone()],
            active_workspace,
        })
    }

    pub async fn get_me(&self, ctx: &RequestContext) -> Result<MeResponse, DomainError> {
        let user = self
            .repo
            .find_user_by_id(ctx.user_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("User not found".into()))?;

        let workspaces = self
            .repo
            .list_workspaces_for_user(ctx.user_id)
            .await?
            .into_iter()
            .map(|(ws, role)| WorkspaceSummaryDto::from_pair(ws, role))
            .collect();

        Ok(MeResponse {
            user: UserDto::from(user),
            active_workspace_id: ctx.workspace_id,
            active_role: ctx.role,
            workspaces,
        })
    }

    pub async fn list_workspaces(
        &self,
        ctx: &RequestContext,
    ) -> Result<Vec<WorkspaceSummaryDto>, DomainError> {
        let list = self.repo.list_workspaces_for_user(ctx.user_id).await?;
        Ok(list
            .into_iter()
            .map(|(ws, role)| WorkspaceSummaryDto::from_pair(ws, role))
            .collect())
    }

    pub async fn create_workspace(
        &self,
        ctx: &RequestContext,
        input: CreateWorkspaceInput,
    ) -> Result<WorkspaceSummaryDto, DomainError> {
        let name = input.name.trim().to_string();
        if name.is_empty() {
            return Err(DomainError::Validation("Workspace name is required".into()));
        }
        let icon = input
            .icon
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("layers");

        let workspace = self
            .create_unique_workspace(&name, icon, ctx.is_sandbox, ctx.user_id)
            .await?;

        self.repo
            .create_membership(Membership {
                id: Uuid::new_v4(),
                workspace_id: workspace.id,
                user_id: ctx.user_id,
                role: WorkspaceRole::Owner,
                custom_role_id: None,
                created_at: Utc::now(),
            })
            .await?;

        Ok(WorkspaceSummaryDto::from_pair(
            workspace,
            WorkspaceRole::Owner,
        ))
    }

    pub async fn switch_workspace(
        &self,
        ctx: &RequestContext,
        input: SwitchWorkspaceInput,
    ) -> Result<AuthResponse, DomainError> {
        let membership = self
            .repo
            .find_membership(input.workspace_id, ctx.user_id)
            .await?
            .ok_or_else(|| {
                DomainError::Forbidden("You are not a member of the target workspace".into())
            })?;

        let user = self
            .repo
            .find_user_by_id(ctx.user_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("User not found".into()))?;

        let workspace = self
            .repo
            .find_workspace_by_id(input.workspace_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Workspace not found".into()))?;

        let access_token = self.jwt.sign(
            user.id,
            user.email.clone(),
            workspace.id,
            membership.role,
            workspace.is_sandbox,
        )?;

        let workspaces = self
            .repo
            .list_workspaces_for_user(user.id)
            .await?
            .into_iter()
            .map(|(ws, role)| WorkspaceSummaryDto::from_pair(ws, role))
            .collect();

        Ok(AuthResponse {
            access_token,
            token_type: "Bearer".to_string(),
            user: user.into(),
            active_workspace: WorkspaceSummaryDto::from_pair(workspace, membership.role),
            workspaces,
        })
    }

    pub async fn list_members(
        &self,
        ctx: &RequestContext,
        workspace_id: Uuid,
    ) -> Result<Vec<MemberView>, DomainError> {
        self.ensure_member(workspace_id, ctx.user_id).await?;
        self.repo.list_members(workspace_id).await
    }

    pub async fn invite_member(
        &self,
        ctx: &RequestContext,
        workspace_id: Uuid,
        input: InviteMemberInput,
    ) -> Result<MemberView, DomainError> {
        let actor_membership = self.ensure_member(workspace_id, ctx.user_id).await?;
        if !actor_membership.role.can_manage_members() {
            return Err(DomainError::Forbidden(
                "Only workspace owners or admins can invite members".into(),
            ));
        }
        if input.role == WorkspaceRole::Owner && actor_membership.role != WorkspaceRole::Owner {
            return Err(DomainError::Forbidden(
                "Only a workspace owner can assign the owner role".into(),
            ));
        }

        let email = normalize_email(&input.email)?;
        let now = Utc::now();

        let target_user = match self.repo.find_user_by_email(&email).await? {
            Some(existing) => {
                // If an admin provides a new default password when re-adding a user who has
                // no active workspaces, update their temporary password so they can sign in!
                if let Some(raw_pw) = input
                    .password
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| s.len() >= 8)
                {
                    let existing_ws = self.repo.list_workspaces_for_user(existing.id).await?;
                    if existing_ws.is_empty() {
                        let next_hash = self.hasher.hash_password(raw_pw)?;
                        self.repo
                            .update_user_password(existing.id, next_hash, !ctx.is_sandbox)
                            .await?
                    } else {
                        existing
                    }
                } else {
                    existing
                }
            }
            None => {
                let default_name = input
                    .full_name
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(ToString::to_string)
                    .unwrap_or_else(|| email.split('@').next().unwrap_or("Teammate").to_string());
                let raw_pass = input
                    .password
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(|p| {
                        if p.len() < 8 {
                            Err(DomainError::Validation(
                                "Default password must be at least 8 characters".into(),
                            ))
                        } else {
                            Ok(p.to_string())
                        }
                    })
                    .transpose()?
                    .unwrap_or_else(|| Uuid::new_v4().to_string());
                let pass_hash = self.hasher.hash_password(&raw_pass)?;
                self.repo
                    .create_user(User {
                        id: Uuid::new_v4(),
                        email: email.clone(),
                        full_name: default_name,
                        password_hash: pass_hash,
                        avatar_url: None,
                        is_sandbox: ctx.is_sandbox,
                        must_change_password: !ctx.is_sandbox,
                        created_at: now,
                        updated_at: now,
                    })
                    .await?
            }
        };

        if self
            .repo
            .find_membership(workspace_id, target_user.id)
            .await?
            .is_some()
        {
            return Err(DomainError::Conflict(format!(
                "User '{email}' is already a member of this workspace"
            )));
        }

        let membership = self
            .repo
            .create_membership(Membership {
                id: Uuid::new_v4(),
                workspace_id,
                user_id: target_user.id,
                role: input.role,
                custom_role_id: input.custom_role_id,
                created_at: now,
            })
            .await?;

        let custom_role_meta = if let Some(cid) = membership.custom_role_id {
            self.repo
                .list_custom_roles(workspace_id)
                .await?
                .into_iter()
                .find(|r| r.id == cid)
        } else {
            None
        };

        let email_svc = EmailService::from_env();
        let role_label = custom_role_meta
            .as_ref()
            .map(|r| r.name.clone())
            .unwrap_or_else(|| input.role.to_string());
        let _ = email_svc
            .send(EmailMessage {
                workspace_id,
                to: target_user.email.clone(),
                subject: format!("Your workspace account is ready ({role_label})"),
                body_text: format!(
                    "Hi {},\n\n{} created your workspace account with role '{}'.\nSign in with your email and the temporary password provided by your administrator, then update your password on first login.",
                    target_user.full_name, ctx.email, role_label
                ),
                event_type: "member_invited".into(),
            })
            .await;

        Ok(MemberView {
            membership_id: membership.id,
            workspace_id,
            user_id: target_user.id,
            email: target_user.email,
            full_name: target_user.full_name,
            avatar_url: target_user.avatar_url,
            role: membership.role,
            custom_role_id: membership.custom_role_id,
            custom_role_name: custom_role_meta.as_ref().map(|r| r.name.clone()),
            permissions: custom_role_meta.map(|r| r.permissions).unwrap_or_default(),
            joined_at: membership.created_at,
        })
    }

    pub async fn update_member_role(
        &self,
        ctx: &RequestContext,
        workspace_id: Uuid,
        target_user_id: Uuid,
        input: UpdateMemberRoleInput,
    ) -> Result<Membership, DomainError> {
        let actor = self.ensure_member(workspace_id, ctx.user_id).await?;
        if !actor.role.can_manage_members() {
            return Err(DomainError::Forbidden(
                "Only workspace owners or admins can update member roles".into(),
            ));
        }

        let target = self
            .repo
            .find_membership(workspace_id, target_user_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Member not found in workspace".into()))?;

        if target.role == WorkspaceRole::Owner && actor.role != WorkspaceRole::Owner {
            return Err(DomainError::Forbidden(
                "Only an owner can modify another owner's role".into(),
            ));
        }
        if target_user_id == ctx.user_id
            && actor.role == WorkspaceRole::Owner
            && input.role != WorkspaceRole::Owner
        {
            let owners = self
                .repo
                .list_members(workspace_id)
                .await?
                .into_iter()
                .filter(|m| m.role == WorkspaceRole::Owner)
                .count();
            if owners <= 1 {
                return Err(DomainError::Validation(
                    "Cannot demote the last workspace owner".into(),
                ));
            }
        }

        self.repo
            .update_member_role(
                workspace_id,
                target_user_id,
                input.role,
                input.custom_role_id,
            )
            .await
    }

    pub async fn remove_member(
        &self,
        ctx: &RequestContext,
        workspace_id: Uuid,
        target_user_id: Uuid,
    ) -> Result<(), DomainError> {
        let actor = self.ensure_member(workspace_id, ctx.user_id).await?;
        if !actor.role.can_manage_members() && ctx.user_id != target_user_id {
            return Err(DomainError::Forbidden(
                "Insufficient permissions to remove this member".into(),
            ));
        }

        let target = self
            .repo
            .find_membership(workspace_id, target_user_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Member not found in workspace".into()))?;

        if target.role == WorkspaceRole::Owner {
            let owners = self
                .repo
                .list_members(workspace_id)
                .await?
                .into_iter()
                .filter(|m| m.role == WorkspaceRole::Owner)
                .count();
            if owners <= 1 {
                return Err(DomainError::Validation(
                    "Cannot remove the last workspace owner".into(),
                ));
            }
        }

        self.repo
            .delete_membership(workspace_id, target_user_id)
            .await
    }

    pub async fn admin_reset_member_password(
        &self,
        ctx: &RequestContext,
        workspace_id: Uuid,
        target_user_id: Uuid,
        input: AdminResetPasswordInput,
    ) -> Result<UserDto, DomainError> {
        let actor = self.ensure_member(workspace_id, ctx.user_id).await?;
        if !actor.role.can_manage_members() {
            return Err(DomainError::Forbidden(
                "Only workspace owners or admins can reset member passwords".into(),
            ));
        }
        let new_pw = input.new_password.trim();
        if new_pw.len() < 8 {
            return Err(DomainError::Validation(
                "Temporary password must be at least 8 characters".into(),
            ));
        }
        let target_membership = self
            .repo
            .find_membership(workspace_id, target_user_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Member not found in workspace".into()))?;
        if target_membership.role == WorkspaceRole::Owner && actor.role != WorkspaceRole::Owner {
            return Err(DomainError::Forbidden(
                "Only an owner can reset another owner's password".into(),
            ));
        }

        let next_hash = self.hasher.hash_password(new_pw)?;
        let updated = self
            .repo
            .update_user_password(target_user_id, next_hash, true)
            .await?;

        let email_svc = EmailService::from_env();
        let _ = email_svc
            .send(EmailMessage {
                workspace_id,
                to: updated.email.clone(),
                subject: "Your workspace password has been reset by an administrator".into(),
                body_text: format!(
                    "Hi {},\n\n{} reset your workspace password. Sign in with the temporary password provided by your administrator and update it on first login.",
                    updated.full_name, ctx.email
                ),
                event_type: "password_reset_admin".into(),
            })
            .await;

        Ok(UserDto::from(updated))
    }

    pub async fn request_email_otp(
        &self,
        input: RequestOtpInput,
    ) -> Result<OtpRequestedResponse, DomainError> {
        let email = normalize_email(&input.email)?;
        let purpose = input.purpose.trim();
        if purpose != "forgot_password" && purpose != "change_password" {
            return Err(DomainError::Validation(
                "Invalid OTP purpose (expected forgot_password or change_password)".into(),
            ));
        }

        let mut provider = "sandbox-outbox".to_string();
        if let Some(user) = self.repo.find_user_by_email(&email).await? {
            let now = Utc::now();
            let code_num = (Uuid::new_v4().as_u128() % 1_000_000) as u32;
            let code = format!("{code_num:06}");
            let code_hash = self.hasher.hash_password(&code)?;

            self.repo
                .create_email_otp(EmailOtp {
                    id: Uuid::new_v4(),
                    user_id: user.id,
                    email: email.clone(),
                    purpose: purpose.to_string(),
                    code_hash,
                    attempts: 0,
                    expires_at: now + Duration::minutes(10),
                    consumed_at: None,
                    created_at: now,
                })
                .await?;

            let branding = self
                .get_branding()
                .await
                .unwrap_or_else(|_| InstanceBranding::from_env());
            let action_label = if purpose == "forgot_password" {
                "reset your password"
            } else {
                "confirm your password change"
            };
            let email_svc = EmailService::from_env();
            let sent = email_svc
                .send(EmailMessage {
                    workspace_id: Uuid::nil(),
                    to: user.email.clone(),
                    subject: format!("{} — Your verification code is {}", branding.app_name, code),
                    body_text: format!(
                        "Hi {},\n\nUse the following 6-digit verification code to {} on {}:\n\n    {}\n\nThis code expires in 10 minutes. If you did not request this, you can safely ignore this email.",
                        user.full_name, action_label, branding.app_name, code
                    ),
                    event_type: format!("otp_{purpose}"),
                })
                .await;
            provider = sent.provider;
        }

        Ok(OtpRequestedResponse {
            sent: true,
            expires_in_secs: 600,
            delivery_provider: provider,
            message: "If an account exists for that email, a 6-digit verification code has been sent (valid for 10 minutes).".into(),
        })
    }

    async fn verify_and_consume_otp(
        &self,
        email: &str,
        purpose: &str,
        otp_code: &str,
    ) -> Result<Uuid, DomainError> {
        let code = otp_code.trim();
        if code.len() != 6 || !code.chars().all(|c| c.is_ascii_digit()) {
            return Err(DomainError::Validation(
                "Please enter the 6-digit verification code from your email".into(),
            ));
        }

        let otp = self
            .repo
            .find_latest_active_otp(email, purpose)
            .await?
            .ok_or_else(|| {
                DomainError::Unauthorized(
                    "Verification code expired or not found. Please request a new OTP.".into(),
                )
            })?;

        if otp.attempts >= 5 {
            return Err(DomainError::Unauthorized(
                "Too many invalid OTP attempts. Please request a new verification code.".into(),
            ));
        }

        if !self.hasher.verify_password(code, &otp.code_hash)? {
            let _ = self.repo.increment_otp_attempts(otp.id).await;
            return Err(DomainError::Unauthorized(
                "Invalid 6-digit verification code. Please check your email and try again.".into(),
            ));
        }

        self.repo.consume_otp(otp.id).await?;
        Ok(otp.user_id)
    }

    pub async fn reset_password_with_otp(
        &self,
        input: ResetPasswordWithOtpInput,
    ) -> Result<UserDto, DomainError> {
        let email = normalize_email(&input.email)?;
        if input.new_password.len() < 8 {
            return Err(DomainError::Validation(
                "New password must be at least 8 characters".into(),
            ));
        }
        let user_id = self
            .verify_and_consume_otp(&email, "forgot_password", &input.otp_code)
            .await?;
        let next_hash = self.hasher.hash_password(&input.new_password)?;
        let updated = self
            .repo
            .update_user_password(user_id, next_hash, false)
            .await?;
        Ok(UserDto::from(updated))
    }

    pub async fn create_mcp_token(
        &self,
        ctx: &RequestContext,
        input: CreateMcpTokenInput,
    ) -> Result<McpTokenResponse, DomainError> {
        if ctx.role != WorkspaceRole::Owner {
            return Err(DomainError::Forbidden(
                "Only workspace Owners can generate MCP tokens".into(),
            ));
        }

        let expiry = input.expiry.trim().to_ascii_lowercase();
        let (ttl_secs, expires_at) = match expiry.as_str() {
            "daily" => (86_400_i64, Some(Utc::now() + Duration::days(1))),
            "weekly" => (604_800_i64, Some(Utc::now() + Duration::days(7))),
            "monthly" => (2_592_000_i64, Some(Utc::now() + Duration::days(30))),
            "never" => (315_360_000_i64, None), // 10 years (non-expiring)
            _ => {
                return Err(DomainError::Validation(
                    "Invalid expiry option (expected daily, weekly, monthly, or never)".into(),
                ));
            }
        };

        let token = self.jwt.sign_with_ttl(
            ctx.user_id,
            ctx.email.clone(),
            ctx.workspace_id,
            ctx.role,
            ctx.is_sandbox,
            ttl_secs,
        )?;

        Ok(McpTokenResponse {
            token,
            expiry,
            expires_at,
        })
    }

    pub async fn change_password(
        &self,
        ctx: &RequestContext,
        input: ChangePasswordInput,
    ) -> Result<UserDto, DomainError> {
        if input.new_password.len() < 8 {
            return Err(DomainError::Validation(
                "New password must be at least 8 characters".into(),
            ));
        }
        let user = self
            .repo
            .find_user_by_id(ctx.user_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("User not found".into()))?;

        let otp = input
            .otp_code
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty());
        let curr = input.current_password.as_deref().filter(|s| !s.is_empty());

        match (otp, curr) {
            (Some(code), _) => {
                let _ = self
                    .verify_and_consume_otp(&user.email, "change_password", code)
                    .await?;
            }
            (None, Some(curr_pw)) => {
                if !self.hasher.verify_password(curr_pw, &user.password_hash)? {
                    return Err(DomainError::Unauthorized(
                        "Current password is incorrect".into(),
                    ));
                }
            }
            (None, None) => {
                return Err(DomainError::Validation(
                    "Verify with either a 6-digit Email OTP or your current password".into(),
                ));
            }
        }

        let next_hash = self.hasher.hash_password(&input.new_password)?;
        let updated = self
            .repo
            .update_user_password(ctx.user_id, next_hash, false)
            .await?;
        Ok(UserDto::from(updated))
    }

    pub async fn list_custom_roles(
        &self,
        ctx: &RequestContext,
        workspace_id: Uuid,
    ) -> Result<Vec<CustomRole>, DomainError> {
        let _ = self.ensure_member(workspace_id, ctx.user_id).await?;
        self.repo.list_custom_roles(workspace_id).await
    }

    pub async fn create_custom_role(
        &self,
        ctx: &RequestContext,
        workspace_id: Uuid,
        input: CreateCustomRoleInput,
    ) -> Result<CustomRole, DomainError> {
        let actor = self.ensure_member(workspace_id, ctx.user_id).await?;
        if !actor.role.can_manage_members() {
            return Err(DomainError::Forbidden(
                "Only workspace owners or admins can create custom roles".into(),
            ));
        }
        let name = input.name.trim();
        if name.is_empty() || name.len() > 64 {
            return Err(DomainError::Validation(
                "Role name must be between 1 and 64 characters".into(),
            ));
        }
        let slug = slugify(name);
        if slug.is_empty() {
            return Err(DomainError::Validation("Invalid role name".into()));
        }
        let permissions: Vec<String> = input
            .permissions
            .into_iter()
            .map(|p| p.trim().to_string())
            .filter(|p| !p.is_empty())
            .collect();
        self.repo
            .create_custom_role(CustomRole {
                id: Uuid::new_v4(),
                workspace_id,
                slug,
                name: name.to_string(),
                description: input.description.unwrap_or_default().trim().to_string(),
                permissions,
                is_system: false,
                created_at: Utc::now(),
            })
            .await
    }

    pub async fn update_custom_role(
        &self,
        ctx: &RequestContext,
        workspace_id: Uuid,
        role_id: Uuid,
        input: UpdateCustomRoleInput,
    ) -> Result<CustomRole, DomainError> {
        let actor = self.ensure_member(workspace_id, ctx.user_id).await?;
        if !actor.role.can_manage_members() {
            return Err(DomainError::Forbidden(
                "Only workspace owners or admins can update custom roles".into(),
            ));
        }
        let name = input.name.trim();
        if name.is_empty() || name.len() > 64 {
            return Err(DomainError::Validation(
                "Role name must be between 1 and 64 characters".into(),
            ));
        }
        let permissions: Vec<String> = input
            .permissions
            .into_iter()
            .map(|p| p.trim().to_string())
            .filter(|p| !p.is_empty())
            .collect();
        self.repo
            .update_custom_role(
                workspace_id,
                role_id,
                name.to_string(),
                input.description.unwrap_or_default().trim().to_string(),
                permissions,
            )
            .await
    }

    pub async fn delete_custom_role(
        &self,
        ctx: &RequestContext,
        workspace_id: Uuid,
        role_id: Uuid,
    ) -> Result<(), DomainError> {
        let actor = self.ensure_member(workspace_id, ctx.user_id).await?;
        if !actor.role.can_manage_members() {
            return Err(DomainError::Forbidden(
                "Only workspace owners or admins can delete custom roles".into(),
            ));
        }
        self.repo.delete_custom_role(workspace_id, role_id).await
    }

    pub async fn get_branding(&self) -> Result<InstanceBranding, DomainError> {
        let env_force_disable_sandbox =
            std::env::var("ENABLE_SANDBOX_MODE").ok().is_some_and(|s| {
                matches!(s.trim().to_ascii_lowercase().as_str(), "false" | "0" | "no")
            });

        if let Some(mut saved) = self.repo.get_branding().await? {
            if env_force_disable_sandbox {
                saved.sandbox_enabled = false;
            }
            return Ok(saved);
        }
        let mut fallback = InstanceBranding::from_env();
        fallback.setup_completed = self.repo.has_real_users().await?;
        if env_force_disable_sandbox {
            fallback.sandbox_enabled = false;
        }
        Ok(fallback)
    }

    pub async fn update_branding(
        &self,
        ctx: &RequestContext,
        input: UpdateBrandingInput,
    ) -> Result<InstanceBranding, DomainError> {
        if !ctx.role.can_manage_members() {
            return Err(DomainError::Forbidden(
                "Only workspace owners or admins can update instance branding".into(),
            ));
        }

        let mut current = self.get_branding().await?;
        if let Some(name) = input.app_name {
            let trimmed = name.trim();
            if trimmed.is_empty() || trimmed.len() > 80 {
                return Err(DomainError::Validation(
                    "Brand name must be between 1 and 80 characters".into(),
                ));
            }
            current.app_name = trimmed.to_string();
        }
        if let Some(tagline) = input.tagline {
            let trimmed = tagline.trim();
            if trimmed.len() > 200 {
                return Err(DomainError::Validation(
                    "Tagline must be 200 characters or fewer".into(),
                ));
            }
            current.tagline = trimmed.to_string();
        }
        if let Some(url) = input.login_logo_url {
            current.login_logo_url = normalize_logo_url(&url)?;
        }
        if let Some(url) = input.console_logo_url {
            current.console_logo_url = normalize_logo_url(&url)?;
        }
        if let Some(theme) = input.default_theme {
            let trimmed = theme.trim();
            if !trimmed.is_empty() && trimmed.len() <= 80 {
                current.default_theme = trimmed.to_string();
            }
        }
        if let Some(sandbox_enabled) = input.sandbox_enabled {
            current.sandbox_enabled = sandbox_enabled;
        }
        if let Some(mcp_enabled) = input.mcp_enabled {
            if ctx.role != WorkspaceRole::Owner {
                return Err(DomainError::Forbidden(
                    "Only the workspace Owner can enable or disable the MCP server".into(),
                ));
            }
            current.mcp_enabled = mcp_enabled;
        }
        current.setup_completed = true;
        current.updated_at = Utc::now();

        self.repo.save_branding(current).await
    }

    pub async fn complete_initial_setup(
        &self,
        input: InitialSetupInput,
    ) -> Result<AuthResponse, DomainError> {
        let current = self.get_branding().await?;
        if current.setup_completed || self.repo.has_real_users().await? {
            return Err(DomainError::Conflict(
                "Instance setup has already been completed".into(),
            ));
        }

        let app_name = input.app_name.trim();
        if app_name.is_empty() || app_name.len() > 80 {
            return Err(DomainError::Validation(
                "Brand name must be between 1 and 80 characters".into(),
            ));
        }

        let login_logo_url = match input.login_logo_url {
            Some(ref u) => normalize_logo_url(u)?,
            None => current.login_logo_url.clone(),
        };
        let console_logo_url = match input.console_logo_url {
            Some(ref u) => normalize_logo_url(u)?,
            None => login_logo_url
                .clone()
                .or_else(|| current.console_logo_url.clone()),
        };

        let auth = self
            .register(RegisterInput {
                email: input.admin_email,
                full_name: input.admin_full_name,
                password: input.admin_password,
                workspace_name: input
                    .workspace_name
                    .filter(|s| !s.trim().is_empty())
                    .or_else(|| Some(app_name.to_string())),
            })
            .await?;

        let branding = InstanceBranding {
            app_name: app_name.to_string(),
            tagline: input
                .tagline
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or(current.tagline),
            login_logo_url,
            console_logo_url,
            default_theme: input
                .default_theme
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or(current.default_theme),
            sandbox_enabled: input.sandbox_enabled.unwrap_or(current.sandbox_enabled),
            mcp_enabled: current.mcp_enabled,
            setup_completed: true,
            updated_at: Utc::now(),
        };
        let _ = self.repo.save_branding(branding).await?;

        Ok(auth)
    }

    async fn ensure_member(
        &self,
        workspace_id: Uuid,
        user_id: Uuid,
    ) -> Result<Membership, DomainError> {
        self.repo
            .find_membership(workspace_id, user_id)
            .await?
            .ok_or_else(|| DomainError::Forbidden("Not a member of this workspace".into()))
    }

    async fn create_unique_workspace(
        &self,
        name: &str,
        icon: &str,
        is_sandbox: bool,
        created_by: Uuid,
    ) -> Result<Workspace, DomainError> {
        let base_slug = {
            let s = slugify(name);
            if s.is_empty() {
                "workspace".to_string()
            } else {
                s
            }
        };

        let slug = if self
            .repo
            .find_workspace_by_slug(&base_slug)
            .await?
            .is_some()
        {
            let suffix = &Uuid::new_v4().simple().to_string()[..6];
            format!("{base_slug}-{suffix}")
        } else {
            base_slug
        };

        let now = Utc::now();
        self.repo
            .create_workspace(Workspace {
                id: Uuid::new_v4(),
                name: name.to_string(),
                slug,
                icon: icon.to_string(),
                is_sandbox,
                created_by,
                created_at: now,
                updated_at: now,
            })
            .await
    }
}

fn normalize_email(raw: &str) -> Result<String, DomainError> {
    let trimmed = raw.trim().to_ascii_lowercase();
    if trimmed.is_empty() || !trimmed.contains('@') || !trimmed.contains('.') {
        return Err(DomainError::Validation(
            "Valid email address is required".into(),
        ));
    }
    Ok(trimmed)
}

fn normalize_logo_url(raw: &str) -> Result<Option<String>, DomainError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }
    if trimmed.len() > 262_144 {
        return Err(DomainError::Validation(
            "Logo image/URL exceeds maximum 256 KB size".into(),
        ));
    }
    if trimmed.starts_with("https://")
        || trimmed.starts_with("http://")
        || trimmed.starts_with('/')
        || trimmed.starts_with("data:image/")
    {
        Ok(Some(trimmed.to_string()))
    } else {
        Err(DomainError::Validation(
            "Logo must be an https://, http://, relative /, or data:image/ URL".into(),
        ))
    }
}

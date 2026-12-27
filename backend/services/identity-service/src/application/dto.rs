use crate::domain::entities::{User, Workspace};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use shared_kernel::WorkspaceRole;
use uuid::Uuid;

#[derive(Debug, Clone, Deserialize)]
pub struct RegisterInput {
    pub email: String,
    pub full_name: String,
    pub password: String,
    pub workspace_name: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LoginInput {
    pub email: String,
    pub password: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateWorkspaceInput {
    pub name: String,
    pub icon: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SwitchWorkspaceInput {
    pub workspace_id: Uuid,
}

#[derive(Debug, Clone, Deserialize)]
pub struct InviteMemberInput {
    pub email: String,
    pub full_name: Option<String>,
    pub role: WorkspaceRole,
    pub password: Option<String>,
    pub custom_role_id: Option<Uuid>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateMemberRoleInput {
    pub role: WorkspaceRole,
    pub custom_role_id: Option<Uuid>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AdminResetPasswordInput {
    pub new_password: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ChangePasswordInput {
    pub current_password: Option<String>,
    pub otp_code: Option<String>,
    pub new_password: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct RequestOtpInput {
    pub email: String,
    pub purpose: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ResetPasswordWithOtpInput {
    pub email: String,
    pub otp_code: String,
    pub new_password: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct OtpRequestedResponse {
    pub sent: bool,
    pub expires_in_secs: u64,
    pub delivery_provider: String,
    pub message: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateMcpTokenInput {
    pub expiry: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct McpTokenResponse {
    pub token: String,
    pub expiry: String,
    pub expires_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateCustomRoleInput {
    pub name: String,
    pub description: Option<String>,
    pub permissions: Vec<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateCustomRoleInput {
    pub name: String,
    pub description: Option<String>,
    pub permissions: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserDto {
    pub id: Uuid,
    pub email: String,
    pub full_name: String,
    pub avatar_url: Option<String>,
    pub is_sandbox: bool,
    pub must_change_password: bool,
    pub created_at: DateTime<Utc>,
}

impl From<User> for UserDto {
    fn from(u: User) -> Self {
        Self {
            id: u.id,
            email: u.email,
            full_name: u.full_name,
            avatar_url: u.avatar_url,
            is_sandbox: u.is_sandbox,
            must_change_password: u.must_change_password,
            created_at: u.created_at,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkspaceSummaryDto {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub icon: String,
    pub role: WorkspaceRole,
    pub is_sandbox: bool,
    pub created_at: DateTime<Utc>,
}

impl WorkspaceSummaryDto {
    pub fn from_pair(ws: Workspace, role: WorkspaceRole) -> Self {
        Self {
            id: ws.id,
            name: ws.name,
            slug: ws.slug,
            icon: ws.icon,
            role,
            is_sandbox: ws.is_sandbox,
            created_at: ws.created_at,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthResponse {
    pub access_token: String,
    pub token_type: String,
    pub user: UserDto,
    pub active_workspace: WorkspaceSummaryDto,
    pub workspaces: Vec<WorkspaceSummaryDto>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MeResponse {
    pub user: UserDto,
    pub active_workspace_id: Uuid,
    pub active_role: WorkspaceRole,
    pub workspaces: Vec<WorkspaceSummaryDto>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateBrandingInput {
    pub app_name: Option<String>,
    pub tagline: Option<String>,
    pub login_logo_url: Option<String>,
    pub console_logo_url: Option<String>,
    pub default_theme: Option<String>,
    pub sandbox_enabled: Option<bool>,
    pub mcp_enabled: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct InitialSetupInput {
    pub app_name: String,
    pub tagline: Option<String>,
    pub login_logo_url: Option<String>,
    pub console_logo_url: Option<String>,
    pub default_theme: Option<String>,
    pub sandbox_enabled: Option<bool>,
    pub admin_email: String,
    pub admin_full_name: String,
    pub admin_password: String,
    pub workspace_name: Option<String>,
}

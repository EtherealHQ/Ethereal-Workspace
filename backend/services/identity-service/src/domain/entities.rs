use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use shared_kernel::WorkspaceRole;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: Uuid,
    pub email: String,
    pub full_name: String,
    #[serde(skip_serializing)]
    pub password_hash: String,
    pub avatar_url: Option<String>,
    pub is_sandbox: bool,
    pub must_change_password: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Workspace {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub icon: String,
    pub is_sandbox: bool,
    pub created_by: Uuid,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Membership {
    pub id: Uuid,
    pub workspace_id: Uuid,
    pub user_id: Uuid,
    pub role: WorkspaceRole,
    pub custom_role_id: Option<Uuid>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CustomRole {
    pub id: Uuid,
    pub workspace_id: Uuid,
    pub slug: String,
    pub name: String,
    pub description: String,
    pub permissions: Vec<String>,
    pub is_system: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemberView {
    pub membership_id: Uuid,
    pub workspace_id: Uuid,
    pub user_id: Uuid,
    pub email: String,
    pub full_name: String,
    pub avatar_url: Option<String>,
    pub role: WorkspaceRole,
    pub custom_role_id: Option<Uuid>,
    pub custom_role_name: Option<String>,
    pub permissions: Vec<String>,
    pub joined_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InstanceBranding {
    pub app_name: String,
    pub tagline: String,
    pub login_logo_url: Option<String>,
    pub console_logo_url: Option<String>,
    pub default_theme: String,
    pub sandbox_enabled: bool,
    pub mcp_enabled: bool,
    pub setup_completed: bool,
    pub updated_at: DateTime<Utc>,
}

impl InstanceBranding {
    pub fn from_env() -> Self {
        let app_name = std::env::var("APP_NAME")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "Ethereal Workspace".to_string());
        let tagline = std::env::var("APP_TAGLINE")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| {
                "Projects, Kanban boards, and nested team documentation in one place.".to_string()
            });
        let shared_logo = std::env::var("APP_LOGO_URL")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        let login_logo_url = std::env::var("APP_LOGIN_LOGO_URL")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .or_else(|| shared_logo.clone());
        let console_logo_url = std::env::var("APP_CONSOLE_LOGO_URL")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .or(shared_logo);
        let default_theme = std::env::var("DEFAULT_THEME")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "claude-plus.css".to_string());
        let sandbox_enabled = std::env::var("ENABLE_SANDBOX_MODE")
            .ok()
            .map(|s| !matches!(s.trim().to_ascii_lowercase().as_str(), "false" | "0" | "no"))
            .unwrap_or(true);
        let mcp_enabled = std::env::var("ENABLE_MCP_SERVER").ok().is_some_and(|s| {
            matches!(s.trim().to_ascii_lowercase().as_str(), "true" | "1" | "yes")
        });

        Self {
            app_name,
            tagline,
            login_logo_url,
            console_logo_url,
            default_theme,
            sandbox_enabled,
            mcp_enabled,
            setup_completed: false,
            updated_at: Utc::now(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmailOtp {
    pub id: Uuid,
    pub user_id: Uuid,
    pub email: String,
    pub purpose: String,
    #[serde(skip_serializing)]
    pub code_hash: String,
    pub attempts: i32,
    pub expires_at: DateTime<Utc>,
    pub consumed_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

/// Normalizes a workspace name into a URL-safe slug.
pub fn slugify(input: &str) -> String {
    let mut slug = String::with_capacity(input.len());
    let mut prev_dash = false;
    for ch in input.trim().chars() {
        if ch.is_ascii_alphanumeric() {
            slug.push(ch.to_ascii_lowercase());
            prev_dash = false;
        } else if !prev_dash && !slug.is_empty() {
            slug.push('-');
            prev_dash = true;
        }
    }
    slug.trim_matches('-').to_string()
}

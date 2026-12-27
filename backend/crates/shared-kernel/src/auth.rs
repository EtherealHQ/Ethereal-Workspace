use crate::error::DomainError;
use chrono::{Duration, Utc};
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use std::fmt;
use std::str::FromStr;
use uuid::Uuid;

pub const HEADER_USER_ID: &str = "x-user-id";
pub const HEADER_USER_EMAIL: &str = "x-user-email";
pub const HEADER_WORKSPACE_ID: &str = "x-workspace-id";
pub const HEADER_WORKSPACE_ROLE: &str = "x-workspace-role";
pub const HEADER_SANDBOX_MODE: &str = "x-sandbox-mode";
pub const HEADER_REQUEST_ID: &str = "x-request-id";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum WorkspaceRole {
    Owner,
    Admin,
    ProjectManager,
    #[serde(alias = "member")]
    Developer,
    Qa,
    #[serde(alias = "guest")]
    Viewer,
}

impl WorkspaceRole {
    pub fn can_manage_members(self) -> bool {
        matches!(self, Self::Owner | Self::Admin)
    }

    pub fn can_manage_sprints(self) -> bool {
        matches!(self, Self::Owner | Self::Admin | Self::ProjectManager)
    }

    pub fn can_assign_issues(self) -> bool {
        matches!(
            self,
            Self::Owner | Self::Admin | Self::ProjectManager | Self::Developer | Self::Qa
        )
    }

    pub fn can_write_content(self) -> bool {
        !matches!(self, Self::Viewer)
    }

    pub fn can_manage_workspace(self) -> bool {
        matches!(self, Self::Owner | Self::Admin)
    }
}

impl fmt::Display for WorkspaceRole {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Owner => write!(f, "owner"),
            Self::Admin => write!(f, "admin"),
            Self::ProjectManager => write!(f, "project_manager"),
            Self::Developer => write!(f, "developer"),
            Self::Qa => write!(f, "qa"),
            Self::Viewer => write!(f, "viewer"),
        }
    }
}

impl FromStr for WorkspaceRole {
    type Err = DomainError;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.to_ascii_lowercase().as_str() {
            "owner" => Ok(Self::Owner),
            "admin" => Ok(Self::Admin),
            "project_manager" | "pm" | "scrum_master" => Ok(Self::ProjectManager),
            "developer" | "member" | "engineer" => Ok(Self::Developer),
            "qa" | "tester" => Ok(Self::Qa),
            "viewer" | "guest" => Ok(Self::Viewer),
            other => Err(DomainError::Validation(format!(
                "Invalid workspace role: {other}"
            ))),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JwtClaims {
    pub sub: Uuid,
    pub email: String,
    pub workspace_id: Uuid,
    pub role: WorkspaceRole,
    pub is_sandbox: bool,
    pub iss: String,
    pub iat: i64,
    pub exp: i64,
}

#[derive(Debug, Clone)]
pub struct RequestContext {
    pub user_id: Uuid,
    pub email: String,
    pub workspace_id: Uuid,
    pub role: WorkspaceRole,
    pub is_sandbox: bool,
    pub request_id: String,
}

#[derive(Debug, Clone)]
pub struct JwtConfig {
    pub secret: String,
    pub issuer: String,
    pub access_ttl_secs: i64,
}

impl JwtConfig {
    pub fn from_env() -> Self {
        let secret = std::env::var("JWT_SECRET").unwrap_or_else(|_| {
            "ethereal-dev-super-secret-change-in-production-min-32-chars".to_string()
        });
        let issuer =
            std::env::var("JWT_ISSUER").unwrap_or_else(|_| "ethereal-workspace".to_string());
        let access_ttl_secs = std::env::var("JWT_ACCESS_TTL_SECS")
            .ok()
            .and_then(|v| v.parse::<i64>().ok())
            .unwrap_or(86_400);

        Self {
            secret,
            issuer,
            access_ttl_secs,
        }
    }
}

#[derive(Clone)]
pub struct JwtService {
    config: JwtConfig,
}

impl JwtService {
    pub fn new(config: JwtConfig) -> Self {
        Self { config }
    }

    pub fn sign(
        &self,
        user_id: Uuid,
        email: String,
        workspace_id: Uuid,
        role: WorkspaceRole,
        is_sandbox: bool,
    ) -> Result<String, DomainError> {
        self.sign_with_ttl(
            user_id,
            email,
            workspace_id,
            role,
            is_sandbox,
            self.config.access_ttl_secs,
        )
    }

    pub fn sign_with_ttl(
        &self,
        user_id: Uuid,
        email: String,
        workspace_id: Uuid,
        role: WorkspaceRole,
        is_sandbox: bool,
        ttl_secs: i64,
    ) -> Result<String, DomainError> {
        let now = Utc::now();
        let exp = now + Duration::seconds(ttl_secs);
        let claims = JwtClaims {
            sub: user_id,
            email,
            workspace_id,
            role,
            is_sandbox,
            iss: self.config.issuer.clone(),
            iat: now.timestamp(),
            exp: exp.timestamp(),
        };

        encode(
            &Header::default(),
            &claims,
            &EncodingKey::from_secret(self.config.secret.as_bytes()),
        )
        .map_err(|e| DomainError::Internal(format!("Failed to sign JWT: {e}")))
    }

    pub fn verify(&self, token: &str) -> Result<JwtClaims, DomainError> {
        let mut validation = Validation::default();
        validation.set_issuer(&[&self.config.issuer]);

        decode::<JwtClaims>(
            token,
            &DecodingKey::from_secret(self.config.secret.as_bytes()),
            &validation,
        )
        .map(|data| data.claims)
        .map_err(|e| DomainError::Unauthorized(format!("Invalid or expired token: {e}")))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn jwt_sign_and_verify_roundtrip() {
        let service = JwtService::new(JwtConfig {
            secret: "test-secret-key-with-sufficient-entropy-32bytes".to_string(),
            issuer: "ethereal-test".to_string(),
            access_ttl_secs: 3600,
        });

        let user_id = Uuid::new_v4();
        let workspace_id = Uuid::new_v4();
        let token = service
            .sign(
                user_id,
                "architect@ethereal.dev".to_string(),
                workspace_id,
                WorkspaceRole::Owner,
                false,
            )
            .expect("should sign token");

        let claims = service.verify(&token).expect("should verify token");
        assert_eq!(claims.sub, user_id);
        assert_eq!(claims.workspace_id, workspace_id);
        assert_eq!(claims.role, WorkspaceRole::Owner);
        assert!(!claims.is_sandbox);
    }

    #[test]
    fn role_permissions_work() {
        assert!(WorkspaceRole::Owner.can_manage_members());
        assert!(WorkspaceRole::Admin.can_manage_members());
        assert!(WorkspaceRole::ProjectManager.can_manage_sprints());
        assert!(!WorkspaceRole::Developer.can_manage_members());
        assert!(WorkspaceRole::Developer.can_write_content());
        assert!(WorkspaceRole::Qa.can_write_content());
        assert!(!WorkspaceRole::Viewer.can_write_content());
    }
}

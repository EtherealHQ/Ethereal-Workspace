use crate::application::IdentityUseCases;
use axum::{
    extract::FromRequestParts,
    http::{header::AUTHORIZATION, request::Parts},
};
use shared_kernel::{
    DomainError, RequestContext, WorkspaceRole, HEADER_REQUEST_ID, HEADER_SANDBOX_MODE,
    HEADER_USER_EMAIL, HEADER_USER_ID, HEADER_WORKSPACE_ID, HEADER_WORKSPACE_ROLE,
};
use std::str::FromStr;
use uuid::Uuid;

pub struct AuthContext(pub RequestContext);

impl FromRequestParts<IdentityUseCases> for AuthContext {
    type Rejection = DomainError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &IdentityUseCases,
    ) -> Result<Self, Self::Rejection> {
        let request_id = parts
            .headers
            .get(HEADER_REQUEST_ID)
            .and_then(|v| v.to_str().ok())
            .map(ToString::to_string)
            .unwrap_or_else(|| Uuid::new_v4().to_string());

        // 1. Prefer Bearer JWT if present (works standalone & in Vercel serverless adapter)
        if let Some(auth_header) = parts
            .headers
            .get(AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
        {
            let token = auth_header.strip_prefix("Bearer ").ok_or_else(|| {
                DomainError::Unauthorized("Authorization header must use Bearer scheme".into())
            })?;
            let claims = state.jwt_service().verify(token)?;
            return Ok(Self(RequestContext {
                user_id: claims.sub,
                email: claims.email,
                workspace_id: claims.workspace_id,
                role: claims.role,
                is_sandbox: claims.is_sandbox,
                request_id,
            }));
        }

        // 2. Fallback to trusted internal headers forwarded by api-gateway
        let user_id_raw = parts
            .headers
            .get(HEADER_USER_ID)
            .and_then(|v| v.to_str().ok())
            .ok_or_else(|| {
                DomainError::Unauthorized("Missing authentication credentials".into())
            })?;
        let user_id = Uuid::parse_str(user_id_raw)
            .map_err(|_| DomainError::Unauthorized("Invalid x-user-id header".into()))?;

        let workspace_id_raw = parts
            .headers
            .get(HEADER_WORKSPACE_ID)
            .and_then(|v| v.to_str().ok())
            .ok_or_else(|| DomainError::Unauthorized("Missing x-workspace-id header".into()))?;
        let workspace_id = Uuid::parse_str(workspace_id_raw)
            .map_err(|_| DomainError::Unauthorized("Invalid x-workspace-id header".into()))?;

        let role_raw = parts
            .headers
            .get(HEADER_WORKSPACE_ROLE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("member");
        let role = WorkspaceRole::from_str(role_raw)?;

        let email = parts
            .headers
            .get(HEADER_USER_EMAIL)
            .and_then(|v| v.to_str().ok())
            .unwrap_or_default()
            .to_string();

        let is_sandbox = parts
            .headers
            .get(HEADER_SANDBOX_MODE)
            .and_then(|v| v.to_str().ok())
            .map(|v| v == "true" || v == "1")
            .unwrap_or(false);

        Ok(Self(RequestContext {
            user_id,
            email,
            workspace_id,
            role,
            is_sandbox,
            request_id,
        }))
    }
}

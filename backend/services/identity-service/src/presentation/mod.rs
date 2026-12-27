pub mod extractors;
pub mod handlers;

use crate::application::IdentityUseCases;
use axum::{
    routing::{get, patch, post},
    Router,
};
use tower_http::trace::TraceLayer;

pub fn api_router(use_cases: IdentityUseCases) -> Router {
    Router::new()
        .route("/branding", get(handlers::get_branding))
        .route("/branding/setup", post(handlers::complete_initial_setup))
        .route("/branding/settings", patch(handlers::update_branding))
        .route("/auth/register", post(handlers::register))
        .route("/auth/login", post(handlers::login))
        .route("/auth/sandbox", post(handlers::start_sandbox))
        .route("/auth/otp/request", post(handlers::request_email_otp))
        .route(
            "/auth/otp/reset-password",
            post(handlers::reset_password_with_otp),
        )
        .route("/auth/me", get(handlers::get_me))
        .route("/auth/mcp-token", post(handlers::create_mcp_token))
        .route("/auth/change-password", post(handlers::change_password))
        .route(
            "/workspaces",
            get(handlers::list_workspaces).post(handlers::create_workspace),
        )
        .route("/workspaces/switch", post(handlers::switch_workspace))
        .route(
            "/workspaces/{workspace_id}/members",
            get(handlers::list_members).post(handlers::invite_member),
        )
        .route(
            "/workspaces/{workspace_id}/members/{user_id}",
            patch(handlers::update_member_role).delete(handlers::remove_member),
        )
        .route(
            "/workspaces/{workspace_id}/members/{user_id}/reset-password",
            post(handlers::admin_reset_member_password),
        )
        .route(
            "/workspaces/{workspace_id}/roles",
            get(handlers::list_custom_roles).post(handlers::create_custom_role),
        )
        .route(
            "/workspaces/{workspace_id}/roles/{role_id}",
            patch(handlers::update_custom_role).delete(handlers::delete_custom_role),
        )
        .layer(TraceLayer::new_for_http())
        .with_state(use_cases)
}

pub fn router(use_cases: IdentityUseCases) -> Router {
    api_router(use_cases).route("/health", get(handlers::health))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infrastructure::{Argon2PasswordHasher, InMemoryIdentityRepository};
    use axum::{
        body::{to_bytes, Body},
        http::{header, Method, Request, StatusCode},
    };
    use serde_json::{json, Value};
    use shared_kernel::{JwtConfig, JwtService};
    use std::sync::Arc;
    use tower::ServiceExt;

    fn test_app() -> Router {
        let repo = Arc::new(InMemoryIdentityRepository::new());
        let hasher = Arc::new(Argon2PasswordHasher);
        let jwt = JwtService::new(JwtConfig {
            secret: "test-identity-secret-key-min-32-chars!!".into(),
            issuer: "ethereal-test".into(),
            access_ttl_secs: 3600,
        });
        router(IdentityUseCases::new(repo, hasher, jwt))
    }

    async fn send_json(
        app: &Router,
        method: Method,
        uri: &str,
        bearer: Option<&str>,
        payload: Option<Value>,
    ) -> (StatusCode, Value) {
        let mut builder = Request::builder()
            .method(method)
            .uri(uri)
            .header(header::CONTENT_TYPE, "application/json");
        if let Some(token) = bearer {
            builder = builder.header(header::AUTHORIZATION, format!("Bearer {token}"));
        }
        let body = match payload {
            Some(v) => Body::from(v.to_string()),
            None => Body::empty(),
        };
        let resp = app
            .clone()
            .oneshot(builder.body(body).expect("valid request"))
            .await
            .expect("service response");
        let status = resp.status();
        let bytes = to_bytes(resp.into_body(), usize::MAX)
            .await
            .expect("read body");
        let json: Value = serde_json::from_slice(&bytes).expect("valid json");
        (status, json)
    }

    #[tokio::test]
    async fn full_auth_workspace_rbac_and_sandbox_flow() {
        let app = test_app();

        // 1. Register founder account
        let (status, reg) = send_json(
            &app,
            Method::POST,
            "/auth/register",
            None,
            Some(json!({
                "email": "founder@startup.dev",
                "full_name": "Saeful Founder",
                "password": "supersecurepassword",
                "workspace_name": "Ethereal HQ"
            })),
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        let token = reg["data"]["access_token"].as_str().unwrap().to_string();
        let ws_id = reg["data"]["active_workspace"]["id"]
            .as_str()
            .unwrap()
            .to_string();
        assert_eq!(reg["data"]["active_workspace"]["slug"], "ethereal-hq");

        // 2. Login with wrong password fails 401
        let (status, _) = send_json(
            &app,
            Method::POST,
            "/auth/login",
            None,
            Some(json!({
                "email": "founder@startup.dev",
                "password": "wrongpassword"
            })),
        )
        .await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);

        // 3. Login with valid password succeeds
        let (status, login) = send_json(
            &app,
            Method::POST,
            "/auth/login",
            None,
            Some(json!({
                "email": "founder@startup.dev",
                "password": "supersecurepassword"
            })),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(login["data"]["user"]["email"], "founder@startup.dev");

        // 4. GET /auth/me returns active workspace & profile
        let (status, me) = send_json(&app, Method::GET, "/auth/me", Some(&token), None).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(me["data"]["active_role"], "owner");

        // 5. Invite a teammate as member
        let (status, invited) = send_json(
            &app,
            Method::POST,
            &format!("/workspaces/{ws_id}/members"),
            Some(&token),
            Some(json!({
                "email": "engineer@startup.dev",
                "full_name": "Lead Engineer",
                "role": "member"
            })),
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        let member_user_id = invited["data"]["user_id"].as_str().unwrap().to_string();

        // 6. Promote teammate to admin
        let (status, updated) = send_json(
            &app,
            Method::PATCH,
            &format!("/workspaces/{ws_id}/members/{member_user_id}"),
            Some(&token),
            Some(json!({ "role": "admin" })),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(updated["data"]["role"], "admin");

        // 7. Create second workspace & switch into it
        let (status, ws2) = send_json(
            &app,
            Method::POST,
            "/workspaces",
            Some(&token),
            Some(json!({ "name": "Design Lab", "icon": "palette" })),
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        let ws2_id = ws2["data"]["id"].as_str().unwrap().to_string();

        let (status, switched) = send_json(
            &app,
            Method::POST,
            "/workspaces/switch",
            Some(&token),
            Some(json!({ "workspace_id": ws2_id })),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(switched["data"]["active_workspace"]["name"], "Design Lab");

        // 8. One-Click Sandbox Mode provisions isolated sandbox session
        let (status, sandbox) = send_json(&app, Method::POST, "/auth/sandbox", None, None).await;
        assert_eq!(status, StatusCode::CREATED);
        assert_eq!(sandbox["data"]["user"]["is_sandbox"], true);
        assert_eq!(sandbox["data"]["active_workspace"]["is_sandbox"], true);
    }
}

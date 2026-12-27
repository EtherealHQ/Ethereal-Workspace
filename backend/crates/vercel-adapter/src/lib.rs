pub mod mcp;

use axum::{
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use shared_kernel::{check_pg_health, ApiResponse, HealthResponse};
use sqlx::PgPool;
use tower_http::cors::{Any, CorsLayer};

/// Builds the unified Dual-Target Serverless Axum router for 100% Vercel deployment
/// using in-memory repositories (ideal for local testing and ephemeral previews).
///
/// Mounts `identity-service`, `project-service`, and `docs-service` under `/api/v1/*`
/// matching the exact route contract of `api-gateway` — ZERO duplicated business logic.
pub fn build_serverless_router() -> Router {
    compose_api_v1(
        identity_service::build_api_router(),
        project_service::build_api_router(),
        docs_service::build_api_router(),
        None,
    )
}

/// Builds the production Dual-Target Serverless Axum router backed by Supabase PostgreSQL.
pub fn build_serverless_router_with_pool(pool: PgPool) -> Router {
    compose_api_v1(
        identity_service::build_api_router_with_pool(pool.clone()),
        project_service::build_api_router_with_pool(pool.clone()),
        docs_service::build_api_router_with_pool(pool.clone()),
        Some(pool),
    )
}

fn compose_api_v1(
    identity: Router,
    projects: Router,
    docs: Router,
    pool: Option<PgPool>,
) -> Router {
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    let keepalive_pool = pool.clone();
    let keepalive_handler = move || {
        let pool = keepalive_pool.clone();
        async move {
            match pool {
                Some(p) => match check_pg_health(&p).await {
                    Ok(()) => (
                        StatusCode::OK,
                        Json(ApiResponse::ok(serde_json::json!({
                            "status": "alive",
                            "database": "postgres",
                            "version": env!("CARGO_PKG_VERSION"),
                            "timestamp": chrono::Utc::now()
                        }))),
                    ),
                    Err(_) => (
                        StatusCode::SERVICE_UNAVAILABLE,
                        Json(ApiResponse::ok(serde_json::json!({
                            "status": "degraded",
                            "database": "postgres",
                            "timestamp": chrono::Utc::now()
                        }))),
                    ),
                },
                None => (
                    StatusCode::OK,
                    Json(ApiResponse::ok(serde_json::json!({
                        "status": "alive",
                        "database": "memory",
                        "version": env!("CARGO_PKG_VERSION"),
                        "timestamp": chrono::Utc::now()
                    }))),
                ),
            }
        }
    };

    // Strip duplicate `/health` routes from nested services by nesting under `/api/v1`
    // after exposing dedicated service health endpoints + unified `/api/v1/health`.
    let api_v1 = Router::new()
        .route("/health", get(serverless_health))
        .route("/cron/keepalive", get(keepalive_handler))
        .merge(identity)
        .merge(projects)
        .merge(docs);

    let mcp_state = mcp::build_mcp_state(api_v1.clone());
    let mcp_route = Router::new()
        .route("/mcp", post(mcp::mcp_handler))
        .with_state(mcp_state);

    Router::new()
        .route("/health", get(serverless_health))
        .nest("/api/v1", api_v1.merge(mcp_route))
        .layer(cors)
}

async fn serverless_health() -> Json<ApiResponse<HealthResponse>> {
    Json(ApiResponse::ok(HealthResponse::healthy(
        "ethereal-vercel-adapter",
    )))
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        body::{to_bytes, Body},
        http::{header, Method, Request, StatusCode},
    };
    use serde_json::{json, Value};
    use tower::ServiceExt;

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
        let body = payload
            .map(|v| Body::from(v.to_string()))
            .unwrap_or_else(Body::empty);
        let resp = app
            .clone()
            .oneshot(builder.body(body).expect("valid request"))
            .await
            .expect("router response");
        let status = resp.status();
        let bytes = to_bytes(resp.into_body(), usize::MAX)
            .await
            .expect("read body");
        (status, serde_json::from_slice(&bytes).expect("valid json"))
    }

    #[tokio::test]
    async fn full_e2e_startup_workspace_lifecycle_and_sandbox_isolation() {
        let app = build_serverless_router();

        // 1. Health & Public Templates
        let (st, _) = send_json(&app, Method::GET, "/health", None, None).await;
        assert_eq!(st, StatusCode::OK);
        let (st, tpls) = send_json(&app, Method::GET, "/api/v1/templates", None, None).await;
        assert_eq!(st, StatusCode::OK);
        assert!(tpls["data"].as_array().unwrap().len() >= 4);

        // 2. Register Founder Workspace
        let (st, reg) = send_json(
            &app,
            Method::POST,
            "/api/v1/auth/register",
            None,
            Some(json!({
                "email": "ceo@ethereal-startup.dev",
                "full_name": "Startup Founder",
                "password": "productionpassword123",
                "workspace_name": "Ethereal Startup"
            })),
        )
        .await;
        assert_eq!(st, StatusCode::CREATED);
        let token = reg["data"]["access_token"].as_str().unwrap().to_string();

        // 3. Create Project
        let (st, proj) = send_json(
            &app,
            Method::POST,
            "/api/v1/projects",
            Some(&token),
            Some(json!({ "key": "ETH", "name": "v1 Launch" })),
        )
        .await;
        assert_eq!(st, StatusCode::CREATED);
        let project_id = proj["data"]["id"].as_str().unwrap().to_string();

        // 4. Create & Complete Kanban Task
        let (st, task) = send_json(
            &app,
            Method::POST,
            "/api/v1/tasks",
            Some(&token),
            Some(json!({
                "project_id": project_id,
                "title": "Deploy v1.0.0 to Vercel and VM",
                "priority": "urgent",
                "status": "in_progress"
            })),
        )
        .await;
        assert_eq!(st, StatusCode::CREATED);
        let task_id = task["data"]["id"].as_str().unwrap().to_string();

        let (st, _) = send_json(
            &app,
            Method::PATCH,
            &format!("/api/v1/tasks/{task_id}/move"),
            Some(&token),
            Some(json!({ "status": "done", "position": 100 })),
        )
        .await;
        assert_eq!(st, StatusCode::OK);

        // 5. Create Linked Notion PRD Doc & Search it
        let (st, doc) = send_json(
            &app,
            Method::POST,
            "/api/v1/docs",
            Some(&token),
            Some(json!({
                "title": "v1.0 Launch PRD",
                "template_id": "prd",
                "project_id": project_id
            })),
        )
        .await;
        assert_eq!(st, StatusCode::CREATED);
        assert_eq!(doc["data"]["project_id"], project_id);

        let (st, hits) = send_json(
            &app,
            Method::GET,
            "/api/v1/docs/search?q=Requirements",
            Some(&token),
            None,
        )
        .await;
        assert_eq!(st, StatusCode::OK);
        assert_eq!(hits["data"].as_array().unwrap().len(), 1);

        // 6. Verify Dashboard KPIs
        let (st, dash) =
            send_json(&app, Method::GET, "/api/v1/dashboard", Some(&token), None).await;
        assert_eq!(st, StatusCode::OK);
        assert_eq!(dash["data"]["kpis"]["active_projects"], 1);
        assert_eq!(dash["data"]["kpis"]["completed_this_week"], 1);

        // 7. Sandbox Tenant Isolation: Sandbox user MUST see 0 founder projects
        let (st, sandbox) = send_json(&app, Method::POST, "/api/v1/auth/sandbox", None, None).await;
        assert_eq!(st, StatusCode::CREATED);
        let sandbox_token = sandbox["data"]["access_token"].as_str().unwrap();

        let (st, sandbox_projects) = send_json(
            &app,
            Method::GET,
            "/api/v1/projects",
            Some(sandbox_token),
            None,
        )
        .await;
        assert_eq!(st, StatusCode::OK);
        assert_eq!(sandbox_projects["data"].as_array().unwrap().len(), 0);
    }
}

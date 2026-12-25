use axum::{routing::get, Json, Router};
use shared_kernel::{ApiResponse, HealthResponse};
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
    )
}

/// Builds the production Dual-Target Serverless Axum router backed by Supabase PostgreSQL.
pub fn build_serverless_router_with_pool(pool: PgPool) -> Router {
    compose_api_v1(
        identity_service::build_api_router_with_pool(pool.clone()),
        project_service::build_api_router_with_pool(pool.clone()),
        docs_service::build_api_router_with_pool(pool),
    )
}

fn compose_api_v1(identity: Router, projects: Router, docs: Router) -> Router {
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    // Strip duplicate `/health` routes from nested services by nesting under `/api/v1`
    // after exposing dedicated service health endpoints + unified `/api/v1/health`.
    let api_v1 = Router::new()
        .route("/health", get(serverless_health))
        .merge(identity)
        .merge(projects)
        .merge(docs);

    Router::new()
        .route("/health", get(serverless_health))
        .nest("/api/v1", api_v1)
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
        body::Body,
        http::{Method, Request, StatusCode},
    };
    use tower::ServiceExt;

    #[tokio::test]
    async fn serverless_router_serves_unified_api_v1_routes() {
        let app = build_serverless_router();

        // Healthcheck
        let resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/health")
                    .body(Body::empty())
                    .expect("valid request"),
            )
            .await
            .expect("router response");
        assert_eq!(resp.status(), StatusCode::OK);

        // Public templates endpoint from docs-service under /api/v1/templates
        let resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/templates")
                    .body(Body::empty())
                    .expect("valid request"),
            )
            .await
            .expect("router response");
        assert_eq!(resp.status(), StatusCode::OK);

        // Public sandbox endpoint from identity-service under /api/v1/auth/sandbox
        let resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .method(Method::POST)
                    .uri("/api/v1/auth/sandbox")
                    .body(Body::empty())
                    .expect("valid request"),
            )
            .await
            .expect("router response");
        assert_eq!(resp.status(), StatusCode::CREATED);
    }
}

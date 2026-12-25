use axum::{routing::get, Json, Router};
use shared_kernel::{ApiResponse, HealthResponse};
use tower_http::cors::{Any, CorsLayer};

/// Builds the unified Dual-Target Serverless Axum router for 100% Vercel deployment.
///
/// Reuses the exact transport-agnostic routers exported by `identity-service`,
/// `project-service`, and `docs-service` with ZERO duplicated business logic.
pub fn build_serverless_router() -> Router {
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    Router::new()
        .route("/api/v1/health", get(serverless_health))
        .nest("/api/v1/identity", identity_service::build_router())
        .nest("/api/v1/projects", project_service::build_router())
        .nest("/api/v1/docs", docs_service::build_router())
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
        http::{Request, StatusCode},
    };
    use tower::ServiceExt;

    #[tokio::test]
    async fn serverless_router_serves_all_microservice_health_endpoints() {
        let app = build_serverless_router();

        for path in [
            "/api/v1/health",
            "/api/v1/identity/health",
            "/api/v1/projects/health",
            "/api/v1/docs/health",
        ] {
            let response = app
                .clone()
                .oneshot(
                    Request::builder()
                        .uri(path)
                        .body(Body::empty())
                        .expect("valid request"),
                )
                .await
                .expect("router response");

            assert_eq!(
                response.status(),
                StatusCode::OK,
                "expected 200 OK for {path}"
            );
        }
    }
}

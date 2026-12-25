use axum::{routing::get, Json, Router};
use shared_kernel::{ApiResponse, HealthResponse};

pub fn router() -> Router {
    Router::new().route("/health", get(health))
}

async fn health() -> Json<ApiResponse<HealthResponse>> {
    Json(ApiResponse::ok(HealthResponse::healthy("identity-service")))
}

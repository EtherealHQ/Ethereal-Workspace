pub mod application;
pub mod domain;
pub mod infrastructure;
pub mod presentation;

use crate::application::ProjectUseCases;
use crate::infrastructure::{InMemoryProjectRepository, PostgresProjectRepository};
use axum::{http::StatusCode, routing::get, Json, Router};
use shared_kernel::{check_pg_health, ApiResponse, JwtConfig, JwtService, ReadinessResponse};
use sqlx::PgPool;
use std::sync::Arc;

pub fn build_router() -> Router {
    let repo = Arc::new(InMemoryProjectRepository::new());
    let jwt = JwtService::new(JwtConfig::from_env());
    presentation::router(ProjectUseCases::new(repo, jwt)).route(
        "/ready",
        get(|| async {
            Json(ApiResponse::ok(ReadinessResponse::ready(
                "project-service",
                "memory",
            )))
        }),
    )
}

pub fn build_api_router() -> Router {
    let repo = Arc::new(InMemoryProjectRepository::new());
    let jwt = JwtService::new(JwtConfig::from_env());
    presentation::api_router(ProjectUseCases::new(repo, jwt))
}

pub fn build_router_with_pool(pool: PgPool) -> Router {
    let repo = Arc::new(PostgresProjectRepository::new(pool.clone()));
    let jwt = JwtService::new(JwtConfig::from_env());
    presentation::router(ProjectUseCases::new(repo, jwt)).route(
        "/ready",
        get(move || {
            let pool = pool.clone();
            async move {
                match check_pg_health(&pool).await {
                    Ok(()) => (
                        StatusCode::OK,
                        Json(ApiResponse::ok(ReadinessResponse::ready(
                            "project-service",
                            "postgres",
                        ))),
                    ),
                    Err(_) => (
                        StatusCode::SERVICE_UNAVAILABLE,
                        Json(ApiResponse::ok(ReadinessResponse {
                            service: "project-service".into(),
                            status: "degraded".into(),
                            storage: "postgres".into(),
                            version: env!("CARGO_PKG_VERSION").into(),
                            timestamp: chrono::Utc::now(),
                        })),
                    ),
                }
            }
        }),
    )
}

pub fn build_api_router_with_pool(pool: PgPool) -> Router {
    let repo = Arc::new(PostgresProjectRepository::new(pool));
    let jwt = JwtService::new(JwtConfig::from_env());
    presentation::api_router(ProjectUseCases::new(repo, jwt))
}

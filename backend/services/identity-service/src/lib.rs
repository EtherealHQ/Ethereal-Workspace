pub mod application;
pub mod domain;
pub mod infrastructure;
pub mod presentation;

use crate::application::IdentityUseCases;
use crate::infrastructure::{
    Argon2PasswordHasher, InMemoryIdentityRepository, PostgresIdentityRepository,
};
use axum::{http::StatusCode, routing::get, Json, Router};
use shared_kernel::{check_pg_health, ApiResponse, JwtConfig, JwtService, ReadinessResponse};
use sqlx::PgPool;
use std::sync::Arc;

pub fn build_router() -> Router {
    let repo = Arc::new(InMemoryIdentityRepository::new());
    let hasher = Arc::new(Argon2PasswordHasher);
    let jwt = JwtService::new(JwtConfig::from_env());
    presentation::router(IdentityUseCases::new(repo, hasher, jwt)).route(
        "/ready",
        get(|| async {
            Json(ApiResponse::ok(ReadinessResponse::ready(
                "identity-service",
                "memory",
            )))
        }),
    )
}

pub fn build_api_router() -> Router {
    let repo = Arc::new(InMemoryIdentityRepository::new());
    let hasher = Arc::new(Argon2PasswordHasher);
    let jwt = JwtService::new(JwtConfig::from_env());
    presentation::api_router(IdentityUseCases::new(repo, hasher, jwt))
}

pub fn build_router_with_pool(pool: PgPool) -> Router {
    let repo = Arc::new(PostgresIdentityRepository::new(pool.clone()));
    let hasher = Arc::new(Argon2PasswordHasher);
    let jwt = JwtService::new(JwtConfig::from_env());
    presentation::router(IdentityUseCases::new(repo, hasher, jwt)).route(
        "/ready",
        get(move || {
            let pool = pool.clone();
            async move {
                match check_pg_health(&pool).await {
                    Ok(()) => (
                        StatusCode::OK,
                        Json(ApiResponse::ok(ReadinessResponse::ready(
                            "identity-service",
                            "postgres",
                        ))),
                    ),
                    Err(_) => (
                        StatusCode::SERVICE_UNAVAILABLE,
                        Json(ApiResponse::ok(ReadinessResponse {
                            service: "identity-service".into(),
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
    let repo = Arc::new(PostgresIdentityRepository::new(pool));
    let hasher = Arc::new(Argon2PasswordHasher);
    let jwt = JwtService::new(JwtConfig::from_env());
    presentation::api_router(IdentityUseCases::new(repo, hasher, jwt))
}

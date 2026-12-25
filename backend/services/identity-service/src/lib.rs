pub mod application;
pub mod domain;
pub mod infrastructure;
pub mod presentation;

use crate::application::IdentityUseCases;
use crate::infrastructure::{
    Argon2PasswordHasher, InMemoryIdentityRepository, PostgresIdentityRepository,
};
use axum::Router;
use shared_kernel::{JwtConfig, JwtService};
use sqlx::PgPool;
use std::sync::Arc;

pub fn build_router() -> Router {
    let repo = Arc::new(InMemoryIdentityRepository::new());
    let hasher = Arc::new(Argon2PasswordHasher);
    let jwt = JwtService::new(JwtConfig::from_env());
    presentation::router(IdentityUseCases::new(repo, hasher, jwt))
}

pub fn build_api_router() -> Router {
    let repo = Arc::new(InMemoryIdentityRepository::new());
    let hasher = Arc::new(Argon2PasswordHasher);
    let jwt = JwtService::new(JwtConfig::from_env());
    presentation::api_router(IdentityUseCases::new(repo, hasher, jwt))
}

pub fn build_router_with_pool(pool: PgPool) -> Router {
    let repo = Arc::new(PostgresIdentityRepository::new(pool));
    let hasher = Arc::new(Argon2PasswordHasher);
    let jwt = JwtService::new(JwtConfig::from_env());
    presentation::router(IdentityUseCases::new(repo, hasher, jwt))
}

pub fn build_api_router_with_pool(pool: PgPool) -> Router {
    let repo = Arc::new(PostgresIdentityRepository::new(pool));
    let hasher = Arc::new(Argon2PasswordHasher);
    let jwt = JwtService::new(JwtConfig::from_env());
    presentation::api_router(IdentityUseCases::new(repo, hasher, jwt))
}

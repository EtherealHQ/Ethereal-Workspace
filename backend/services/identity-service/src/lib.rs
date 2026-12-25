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

/// Transport-agnostic Axum router factory backed by In-Memory store (tests / local zero-DB dev).
pub fn build_router() -> Router {
    let repo = Arc::new(InMemoryIdentityRepository::new());
    let hasher = Arc::new(Argon2PasswordHasher);
    let jwt = JwtService::new(JwtConfig::from_env());
    let use_cases = IdentityUseCases::new(repo, hasher, jwt);
    presentation::router(use_cases)
}

/// Transport-agnostic Axum router factory backed by Supabase/PostgreSQL `PgPool`.
/// Works identically on VM/Docker binaries AND Vercel Serverless Functions.
pub fn build_router_with_pool(pool: PgPool) -> Router {
    let repo = Arc::new(PostgresIdentityRepository::new(pool));
    let hasher = Arc::new(Argon2PasswordHasher);
    let jwt = JwtService::new(JwtConfig::from_env());
    let use_cases = IdentityUseCases::new(repo, hasher, jwt);
    presentation::router(use_cases)
}

pub mod application;
pub mod domain;
pub mod infrastructure;
pub mod presentation;

use crate::application::ProjectUseCases;
use crate::infrastructure::{InMemoryProjectRepository, PostgresProjectRepository};
use axum::Router;
use shared_kernel::{JwtConfig, JwtService};
use sqlx::PgPool;
use std::sync::Arc;

/// Transport-agnostic Axum router factory backed by In-Memory store (tests / zero-DB dev).
pub fn build_router() -> Router {
    let repo = Arc::new(InMemoryProjectRepository::new());
    let jwt = JwtService::new(JwtConfig::from_env());
    presentation::router(ProjectUseCases::new(repo, jwt))
}

/// Transport-agnostic Axum router factory backed by Supabase/PostgreSQL `PgPool`.
/// Works identically on VM/Docker binaries AND Vercel Serverless Functions.
pub fn build_router_with_pool(pool: PgPool) -> Router {
    let repo = Arc::new(PostgresProjectRepository::new(pool));
    let jwt = JwtService::new(JwtConfig::from_env());
    presentation::router(ProjectUseCases::new(repo, jwt))
}

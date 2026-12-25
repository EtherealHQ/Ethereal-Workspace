pub mod application;
pub mod domain;
pub mod infrastructure;
pub mod presentation;

use crate::application::DocsUseCases;
use crate::infrastructure::{InMemoryDocsRepository, PostgresDocsRepository};
use axum::Router;
use shared_kernel::{JwtConfig, JwtService};
use sqlx::PgPool;
use std::sync::Arc;

pub fn build_router() -> Router {
    let repo = Arc::new(InMemoryDocsRepository::new());
    let jwt = JwtService::new(JwtConfig::from_env());
    presentation::router(DocsUseCases::new(repo, jwt))
}

pub fn build_api_router() -> Router {
    let repo = Arc::new(InMemoryDocsRepository::new());
    let jwt = JwtService::new(JwtConfig::from_env());
    presentation::api_router(DocsUseCases::new(repo, jwt))
}

pub fn build_router_with_pool(pool: PgPool) -> Router {
    let repo = Arc::new(PostgresDocsRepository::new(pool));
    let jwt = JwtService::new(JwtConfig::from_env());
    presentation::router(DocsUseCases::new(repo, jwt))
}

pub fn build_api_router_with_pool(pool: PgPool) -> Router {
    let repo = Arc::new(PostgresDocsRepository::new(pool));
    let jwt = JwtService::new(JwtConfig::from_env());
    presentation::api_router(DocsUseCases::new(repo, jwt))
}

pub mod application;
pub mod domain;
pub mod infrastructure;
pub mod presentation;

use axum::Router;

/// Transport-agnostic Axum router factory for Dual-Target deployment (VM/Docker + Vercel Serverless).
pub fn build_router() -> Router {
    presentation::router()
}

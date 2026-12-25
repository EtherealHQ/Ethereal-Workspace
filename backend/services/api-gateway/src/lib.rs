pub mod application;
pub mod domain;
pub mod infrastructure;
pub mod presentation;

use crate::application::GatewayService;
use crate::domain::GatewayConfig;
use axum::Router;
use shared_kernel::{JwtConfig, JwtService};

/// Transport-agnostic Axum router factory for api-gateway.
pub fn build_router() -> Router {
    let config = GatewayConfig::from_env();
    let jwt = JwtService::new(JwtConfig::from_env());
    presentation::router(GatewayService::new(config, jwt))
}

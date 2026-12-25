mod application;
mod domain;
mod infrastructure;
mod presentation;

use shared_kernel::init_tracing;
use std::net::SocketAddr;
use tokio::net::TcpListener;
use tracing::info;

#[tokio::main]
async fn main() {
    let _ = dotenvy::dotenv();
    init_tracing("identity_service");

    let host = std::env::var("SERVICE_HOST")
        .or_else(|_| std::env::var("IDENTITY_SERVICE_HOST"))
        .unwrap_or_else(|_| "0.0.0.0".to_string());
    let port: u16 = std::env::var("SERVICE_PORT")
        .or_else(|_| std::env::var("IDENTITY_SERVICE_PORT"))
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(8081);

    let addr: SocketAddr = format!("{host}:{port}")
        .parse()
        .expect("valid bind address");

    let app = presentation::router();
    info!("identity-service listening on http://{addr}");

    let listener = TcpListener::bind(addr)
        .await
        .expect("failed to bind identity-service listener");

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("identity-service server error");
}

async fn shutdown_signal() {
    let _ = tokio::signal::ctrl_c().await;
    info!("identity-service shutting down gracefully");
}

use identity_service::{build_router, build_router_with_pool};
use shared_kernel::{create_pg_pool, init_tracing, DbConfig};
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

    let storage_mode = std::env::var("STORAGE_MODE").unwrap_or_else(|_| "memory".to_string());
    let app = if storage_mode.eq_ignore_ascii_case("postgres") {
        let db_cfg =
            DbConfig::from_env().expect("DATABASE_URL required when STORAGE_MODE=postgres");
        let pool = create_pg_pool(&db_cfg)
            .await
            .expect("failed to connect to PostgreSQL/Supabase");
        info!("identity-service connected to PostgreSQL/Supabase (schema: identity.*)");
        build_router_with_pool(pool)
    } else {
        info!("identity-service running in in-memory sandbox mode");
        build_router()
    };

    let addr: SocketAddr = format!("{host}:{port}")
        .parse()
        .expect("valid bind address");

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

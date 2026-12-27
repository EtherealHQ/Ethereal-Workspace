use shared_kernel::{create_pg_pool, init_tracing, DbConfig};
use tower::ServiceBuilder;
use vercel_adapter::{build_serverless_router, build_serverless_router_with_pool};
use vercel_runtime::{axum::VercelLayer, run, Error};

#[tokio::main]
async fn main() -> Result<(), Error> {
    init_tracing("ethereal-vercel-api");

    let storage_mode = std::env::var("STORAGE_MODE")
        .unwrap_or_else(|_| "postgres".to_string())
        .to_ascii_lowercase();

    let app = if storage_mode != "memory" {
        match DbConfig::from_env() {
            Ok(cfg) => match create_pg_pool(&cfg).await {
                Ok(pool) => {
                    tracing::info!("Vercel serverless API connected to PostgreSQL/Supabase");
                    build_serverless_router_with_pool(pool)
                }
                Err(err) => {
                    tracing::error!(error = %err, "Failed to connect to PostgreSQL; falling back to in-memory mode");
                    build_serverless_router()
                }
            },
            Err(err) => {
                tracing::warn!(error = %err, "DATABASE_URL not configured; running in in-memory mode");
                build_serverless_router()
            }
        }
    } else {
        tracing::info!("Vercel serverless API running in in-memory sandbox mode");
        build_serverless_router()
    };

    let service = ServiceBuilder::new()
        .layer(VercelLayer::new())
        .service(app);
    run(service).await
}

use crate::error::DomainError;
use sqlx::{
    postgres::{PgConnectOptions, PgPoolOptions},
    PgPool,
};
use std::{str::FromStr, time::Duration};

/// Database configuration compatible with both local PostgreSQL 16 and Supabase Pooler.
///
/// - `database_url`: Runtime URL. For Supabase, use the Transaction Pooler (port 6543).
///   Prepared statement caching is disabled (`statement_cache_capacity(0)`) so PgBouncer
///   transaction pooling works without prepared-statement collisions.
/// - `direct_url`: Direct/Session URL (port 5432) used for running SQL migrations.
#[derive(Debug, Clone)]
pub struct DbConfig {
    pub database_url: String,
    pub direct_url: Option<String>,
    pub max_connections: u32,
    pub acquire_timeout_secs: u64,
    pub disable_statement_cache: bool,
}

impl DbConfig {
    pub fn from_env() -> Result<Self, DomainError> {
        let database_url = std::env::var("DATABASE_URL").map_err(|_| {
            DomainError::Internal("DATABASE_URL environment variable is not set".into())
        })?;
        let direct_url = std::env::var("DIRECT_URL").ok().filter(|v| !v.is_empty());
        let max_connections = std::env::var("DB_MAX_CONNECTIONS")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(5);
        let acquire_timeout_secs = std::env::var("DB_ACQUIRE_TIMEOUT_SECS")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(10);
        // Default to true so Supabase Transaction Pooler (PgBouncer) works out of the box.
        let disable_statement_cache = std::env::var("DB_DISABLE_STATEMENT_CACHE")
            .ok()
            .map(|v| v != "false" && v != "0")
            .unwrap_or(true);

        Ok(Self {
            database_url,
            direct_url,
            max_connections,
            acquire_timeout_secs,
            disable_statement_cache,
        })
    }

    pub fn migration_url(&self) -> &str {
        self.direct_url.as_deref().unwrap_or(&self.database_url)
    }
}

/// Builds a `PgPool` tuned for Supabase Transaction Pooler and Serverless/VM environments.
pub async fn create_pg_pool(config: &DbConfig) -> Result<PgPool, DomainError> {
    let mut options = PgConnectOptions::from_str(&config.database_url)
        .map_err(|e| DomainError::Internal(format!("Invalid DATABASE_URL: {e}")))?;

    if config.disable_statement_cache {
        options = options.statement_cache_capacity(0);
    }

    PgPoolOptions::new()
        .max_connections(config.max_connections)
        .min_connections(0)
        .idle_timeout(Duration::from_secs(30))
        .max_lifetime(Duration::from_secs(300))
        .acquire_timeout(Duration::from_secs(config.acquire_timeout_secs))
        .connect_with(options)
        .await
        .map_err(|e| DomainError::Internal(format!("Failed to connect to PostgreSQL: {e}")))
}

/// Checks database connectivity for `/ready` readiness probes.
pub async fn check_pg_health(pool: &PgPool) -> Result<(), DomainError> {
    sqlx::query("SELECT 1")
        .persistent(false)
        .execute(pool)
        .await
        .map(|_| ())
        .map_err(|e| DomainError::Internal(format!("Database health check failed: {e}")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migration_url_prefers_direct_url() {
        let cfg = DbConfig {
            database_url: "postgres://u:p@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres"
                .into(),
            direct_url: Some(
                "postgres://u:p@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres".into(),
            ),
            max_connections: 5,
            acquire_timeout_secs: 10,
            disable_statement_cache: true,
        };
        assert!(cfg.migration_url().contains(":5432/"));
    }
}

use crate::domain::{resolve_route, GatewayConfig};
use crate::infrastructure::{proxy::UpstreamResponse, RateLimiter, UpstreamClient};
use axum::http::Method;
use serde::Serialize;
use serde_json::Value;
use shared_kernel::{DomainError, JwtClaims, JwtService};
use std::sync::Arc;
use std::time::Duration;

#[derive(Clone)]
pub struct GatewayService {
    pub config: GatewayConfig,
    pub client: UpstreamClient,
    pub jwt: JwtService,
    pub limiter: Arc<RateLimiter>,
}

#[derive(Debug, Clone, Serialize)]
pub struct UnifiedSearchResult {
    pub query: String,
    pub projects: Vec<Value>,
    pub tasks: Vec<Value>,
    pub docs: Vec<Value>,
}

impl GatewayService {
    pub fn new(config: GatewayConfig, jwt: JwtService) -> Self {
        let client = UpstreamClient::new(config.upstream_timeout_secs);
        let limiter = Arc::new(RateLimiter::new(
            config.rate_limit_per_minute,
            Duration::from_secs(60),
        ));
        Self {
            config,
            client,
            jwt,
            limiter,
        }
    }

    pub fn verify_token(&self, bearer_token: Option<&str>) -> Result<JwtClaims, DomainError> {
        let token = bearer_token.ok_or_else(|| {
            DomainError::Unauthorized("Missing Authorization Bearer token".into())
        })?;
        self.jwt.verify(token)
    }

    pub fn check_rate_limit(&self, key: &str) -> bool {
        self.limiter.check(key)
    }

    #[allow(clippy::too_many_arguments)]
    pub async fn proxy_request(
        &self,
        subpath: &str,
        query: Option<&str>,
        method: Method,
        body: Vec<u8>,
        content_type: Option<&str>,
        auth_header: Option<&str>,
        bearer_token: Option<&str>,
        request_id: &str,
    ) -> Result<UpstreamResponse, DomainError> {
        let resolution = resolve_route(subpath).ok_or_else(|| {
            DomainError::NotFound(format!("Unknown API route: /api/v1/{subpath}"))
        })?;

        let claims = if resolution.requires_auth {
            Some(self.verify_token(bearer_token)?)
        } else {
            bearer_token.and_then(|t| self.jwt.verify(t).ok())
        };

        let base = self
            .config
            .base_url(resolution.upstream)
            .trim_end_matches('/');
        let target_url = match query {
            Some(q) if !q.is_empty() => format!("{base}{}?{q}", resolution.downstream_path),
            _ => format!("{base}{}", resolution.downstream_path),
        };

        self.client
            .forward(
                method,
                &target_url,
                body,
                content_type,
                auth_header,
                claims.as_ref(),
                request_id,
            )
            .await
    }

    /// Unified Global Search (`Cmd + K`) fanning out concurrently to `project-service` and `docs-service`.
    pub async fn unified_search(
        &self,
        query: &str,
        claims: &JwtClaims,
        request_id: &str,
    ) -> Result<UnifiedSearchResult, DomainError> {
        let trimmed = query.trim();
        if trimmed.is_empty() {
            return Ok(UnifiedSearchResult {
                query: String::new(),
                projects: Vec::new(),
                tasks: Vec::new(),
                docs: Vec::new(),
            });
        }

        let proj_base = self.config.project_url.trim_end_matches('/');
        let docs_base = self.config.docs_url.trim_end_matches('/');
        let encoded_q = urlencoding_minimal(trimmed);

        let projects_url = format!("{proj_base}/projects");
        let tasks_url = format!("{proj_base}/tasks?q={encoded_q}");
        let docs_url = format!("{docs_base}/docs/search?q={encoded_q}&limit=10");

        let (proj_res, tasks_res, docs_res) = tokio::join!(
            self.client.get_json(&projects_url, claims, request_id),
            self.client.get_json(&tasks_url, claims, request_id),
            self.client.get_json(&docs_url, claims, request_id),
        );

        let q_lower = trimmed.to_ascii_lowercase();
        let projects = proj_res
            .ok()
            .and_then(|v| v["data"].as_array().cloned())
            .unwrap_or_default()
            .into_iter()
            .filter(|p| {
                p["name"]
                    .as_str()
                    .map(|s| s.to_ascii_lowercase().contains(&q_lower))
                    .unwrap_or(false)
                    || p["key"]
                        .as_str()
                        .map(|s| s.to_ascii_lowercase().contains(&q_lower))
                        .unwrap_or(false)
            })
            .take(8)
            .collect();

        let tasks = tasks_res
            .ok()
            .and_then(|v| v["data"].as_array().cloned())
            .unwrap_or_default()
            .into_iter()
            .take(10)
            .collect();

        let docs = docs_res
            .ok()
            .and_then(|v| v["data"].as_array().cloned())
            .unwrap_or_default()
            .into_iter()
            .take(10)
            .collect();

        Ok(UnifiedSearchResult {
            query: trimmed.to_string(),
            projects,
            tasks,
            docs,
        })
    }
}

fn urlencoding_minimal(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for byte in input.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            out.push(byte as char);
        } else if byte == b' ' {
            out.push_str("%20");
        } else {
            out.push_str(&format!("%{byte:02X}"));
        }
    }
    out
}

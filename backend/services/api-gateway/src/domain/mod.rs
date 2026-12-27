//! Domain layer for api-gateway: route resolution policies & upstream service contracts.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UpstreamService {
    Identity,
    Projects,
    Docs,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RouteResolution {
    pub upstream: UpstreamService,
    pub downstream_path: String,
    pub requires_auth: bool,
}

#[derive(Debug, Clone)]
pub struct GatewayConfig {
    pub identity_url: String,
    pub project_url: String,
    pub docs_url: String,
    pub cors_allowed_origins: Vec<String>,
    pub rate_limit_per_minute: usize,
    pub upstream_timeout_secs: u64,
}

impl GatewayConfig {
    pub fn from_env() -> Self {
        let identity_url = std::env::var("IDENTITY_SERVICE_URL")
            .unwrap_or_else(|_| "http://localhost:8081".to_string());
        let project_url = std::env::var("PROJECT_SERVICE_URL")
            .unwrap_or_else(|_| "http://localhost:8082".to_string());
        let docs_url = std::env::var("DOCS_SERVICE_URL")
            .unwrap_or_else(|_| "http://localhost:8083".to_string());
        let cors_allowed_origins = std::env::var("CORS_ALLOWED_ORIGINS")
            .unwrap_or_else(|_| "http://localhost:5173,http://localhost:4321".to_string())
            .split(',')
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToString::to_string)
            .collect();
        let rate_limit_per_minute = std::env::var("RATE_LIMIT_PER_MINUTE")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(180);
        let upstream_timeout_secs = std::env::var("UPSTREAM_TIMEOUT_SECS")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(15);

        Self {
            identity_url,
            project_url,
            docs_url,
            cors_allowed_origins,
            rate_limit_per_minute,
            upstream_timeout_secs,
        }
    }

    pub fn base_url(&self, service: UpstreamService) -> &str {
        match service {
            UpstreamService::Identity => &self.identity_url,
            UpstreamService::Projects => &self.project_url,
            UpstreamService::Docs => &self.docs_url,
        }
    }
}

/// Resolves an `/api/v1/...` subpath (without `/api/v1` prefix) to its owning microservice.
pub fn resolve_route(subpath: &str) -> Option<RouteResolution> {
    let normalized = if subpath.starts_with('/') {
        subpath.to_string()
    } else {
        format!("/{subpath}")
    };

    // Public routes (no JWT required)
    if normalized == "/auth/register"
        || normalized == "/auth/login"
        || normalized == "/auth/sandbox"
        || normalized == "/auth/otp/request"
        || normalized == "/auth/otp/reset-password"
        || normalized == "/branding"
        || normalized == "/branding/setup"
    {
        return Some(RouteResolution {
            upstream: UpstreamService::Identity,
            downstream_path: normalized,
            requires_auth: false,
        });
    }
    if normalized == "/templates" {
        return Some(RouteResolution {
            upstream: UpstreamService::Docs,
            downstream_path: normalized,
            requires_auth: false,
        });
    }

    // Protected Identity routes
    if normalized.starts_with("/auth/")
        || normalized == "/branding/settings"
        || normalized == "/workspaces"
        || normalized.starts_with("/workspaces/")
    {
        return Some(RouteResolution {
            upstream: UpstreamService::Identity,
            downstream_path: normalized,
            requires_auth: true,
        });
    }

    // Protected Project / Kanban / Dashboard / Notifications routes
    if normalized == "/dashboard"
        || normalized == "/projects"
        || normalized.starts_with("/projects/")
        || normalized == "/labels"
        || normalized.starts_with("/labels/")
        || normalized == "/tasks"
        || normalized.starts_with("/tasks/")
        || normalized == "/notifications"
        || normalized.starts_with("/notifications/")
        || normalized == "/shortcuts"
        || normalized.starts_with("/shortcuts/")
        || normalized == "/storage"
        || normalized.starts_with("/storage/")
        || normalized == "/vault"
        || normalized.starts_with("/vault/")
    {
        return Some(RouteResolution {
            upstream: UpstreamService::Projects,
            downstream_path: normalized,
            requires_auth: true,
        });
    }

    // Protected Docs / Notion Wiki routes
    if normalized == "/docs" || normalized.starts_with("/docs/") {
        return Some(RouteResolution {
            upstream: UpstreamService::Docs,
            downstream_path: normalized,
            requires_auth: true,
        });
    }

    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn route_resolution_maps_public_and_protected_services() {
        let login = resolve_route("auth/login").expect("login route");
        assert_eq!(login.upstream, UpstreamService::Identity);
        assert!(!login.requires_auth);

        let tasks = resolve_route("tasks/123/move").expect("tasks route");
        assert_eq!(tasks.upstream, UpstreamService::Projects);
        assert!(tasks.requires_auth);

        let docs = resolve_route("docs/tree").expect("docs route");
        assert_eq!(docs.upstream, UpstreamService::Docs);
        assert!(docs.requires_auth);

        assert!(resolve_route("unknown/path").is_none());
    }
}

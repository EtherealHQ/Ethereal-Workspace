use crate::application::{GatewayService, UnifiedSearchResult};
use crate::infrastructure::proxy::extract_bearer;
use axum::{
    body::{to_bytes, Body},
    extract::{Path, Query, State},
    http::{header, HeaderMap, HeaderName, HeaderValue, Method, Request, StatusCode},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{any, get},
    Json, Router,
};
use serde::Deserialize;
use shared_kernel::{
    ApiErrorBody, ApiResponse, DomainError, HealthResponse, ReadinessResponse, HEADER_REQUEST_ID,
};
use tower_http::{
    cors::{AllowOrigin, CorsLayer},
    limit::RequestBodyLimitLayer,
    trace::TraceLayer,
};
use uuid::Uuid;

#[derive(Debug, Deserialize)]
struct SearchQuery {
    q: String,
}

pub fn router(gateway: GatewayService) -> Router {
    let origins: Vec<HeaderValue> = gateway
        .config
        .cors_allowed_origins
        .iter()
        .filter_map(|o| HeaderValue::from_str(o).ok())
        .collect();

    let cors = if origins.is_empty() {
        CorsLayer::permissive()
    } else {
        CorsLayer::new()
            .allow_origin(AllowOrigin::list(origins))
            .allow_methods([
                Method::GET,
                Method::POST,
                Method::PUT,
                Method::PATCH,
                Method::DELETE,
                Method::OPTIONS,
            ])
            .allow_headers([
                header::AUTHORIZATION,
                header::CONTENT_TYPE,
                header::ACCEPT,
                header::HeaderName::from_static(HEADER_REQUEST_ID),
            ])
            .allow_credentials(true)
    };

    Router::new()
        .route("/health", get(health))
        .route("/ready", get(ready))
        .route("/api/v1/search", get(unified_search))
        .route("/api/v1/{*rest}", any(proxy_handler))
        .layer(middleware::from_fn(security_headers_middleware))
        .layer(RequestBodyLimitLayer::new(2 * 1024 * 1024))
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(gateway)
}

async fn security_headers_middleware(req: Request<Body>, next: Next) -> Response {
    let mut res = next.run(req).await;
    let headers = res.headers_mut();
    headers.insert(
        HeaderName::from_static("x-content-type-options"),
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(
        HeaderName::from_static("x-frame-options"),
        HeaderValue::from_static("DENY"),
    );
    headers.insert(
        HeaderName::from_static("referrer-policy"),
        HeaderValue::from_static("strict-origin-when-cross-origin"),
    );
    res
}

async fn health() -> Json<ApiResponse<HealthResponse>> {
    Json(ApiResponse::ok(HealthResponse::healthy("api-gateway")))
}

async fn ready() -> Json<ApiResponse<ReadinessResponse>> {
    Json(ApiResponse::ok(ReadinessResponse::ready(
        "api-gateway",
        "proxy",
    )))
}

async fn unified_search(
    State(gw): State<GatewayService>,
    headers: HeaderMap,
    Query(query): Query<SearchQuery>,
) -> Result<Json<ApiResponse<UnifiedSearchResult>>, DomainError> {
    let request_id = request_id_from(&headers);
    let bearer = extract_bearer(&headers);
    let claims = gw.verify_token(bearer)?;

    if !gw.check_rate_limit(&claims.sub.to_string()) {
        return Err(DomainError::Validation("Rate limit exceeded".into()));
    }

    let result = gw.unified_search(&query.q, &claims, &request_id).await?;
    Ok(Json(ApiResponse::ok(result).with_request_id(request_id)))
}

async fn proxy_handler(
    State(gw): State<GatewayService>,
    Path(rest): Path<String>,
    req: Request<Body>,
) -> Response {
    let (parts, body) = req.into_parts();
    let request_id = request_id_from(&parts.headers);
    let bearer = extract_bearer(&parts.headers).map(ToString::to_string);

    let rate_key = bearer
        .as_deref()
        .and_then(|t| gw.jwt.verify(t).ok())
        .map(|c| c.sub.to_string())
        .unwrap_or_else(|| "anonymous".to_string());

    if !gw.check_rate_limit(&rate_key) {
        let body = ApiErrorBody {
            success: false,
            code: "RATE_LIMITED".to_string(),
            message: "Too many requests, please slow down".to_string(),
        };
        return (StatusCode::TOO_MANY_REQUESTS, Json(body)).into_response();
    }

    let content_type = parts
        .headers
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .map(ToString::to_string);
    let auth_header = parts
        .headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .map(ToString::to_string);
    let query = parts.uri.query().map(ToString::to_string);

    let body_bytes = match to_bytes(body, 2 * 1024 * 1024).await {
        Ok(b) => b.to_vec(),
        Err(_) => {
            return DomainError::Validation("Request body exceeds 2MB limit".into()).into_response()
        }
    };

    match gw
        .proxy_request(
            &rest,
            query.as_deref(),
            parts.method,
            body_bytes,
            content_type.as_deref(),
            auth_header.as_deref(),
            bearer.as_deref(),
            &request_id,
        )
        .await
    {
        Ok(upstream) => {
            let mut builder = Response::builder().status(upstream.status);
            if let Ok(rid) = HeaderValue::from_str(&request_id) {
                builder = builder.header(HEADER_REQUEST_ID, rid);
            }
            if let Some(ct) = upstream.content_type {
                if let Ok(val) = HeaderValue::from_str(&ct) {
                    builder = builder.header(header::CONTENT_TYPE, val);
                }
            }
            builder
                .body(Body::from(upstream.body))
                .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
        }
        Err(err) => err.into_response(),
    }
}

fn request_id_from(headers: &HeaderMap) -> String {
    headers
        .get(HEADER_REQUEST_ID)
        .and_then(|v| v.to_str().ok())
        .map(ToString::to_string)
        .unwrap_or_else(|| Uuid::new_v4().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::GatewayConfig;
    use shared_kernel::{JwtConfig, JwtService};
    use tower::ServiceExt;

    fn test_gateway(rate_limit: usize) -> Router {
        let cfg = GatewayConfig {
            identity_url: "http://127.0.0.1:19991".into(),
            project_url: "http://127.0.0.1:19992".into(),
            docs_url: "http://127.0.0.1:19993".into(),
            cors_allowed_origins: vec!["http://localhost:5173".into()],
            rate_limit_per_minute: rate_limit,
            upstream_timeout_secs: 2,
        };
        let jwt = JwtService::new(JwtConfig {
            secret: "test-gateway-secret-key-min-32-chars!!!".into(),
            issuer: "ethereal-test".into(),
            access_ttl_secs: 3600,
        });
        router(GatewayService::new(cfg, jwt))
    }

    #[tokio::test]
    async fn gateway_health_and_auth_guard_work() {
        let app = test_gateway(100);

        let resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/health")
                    .body(Body::empty())
                    .expect("req"),
            )
            .await
            .expect("resp");
        assert_eq!(resp.status(), StatusCode::OK);

        // Protected route without Bearer token must return 401
        let resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/projects")
                    .body(Body::empty())
                    .expect("req"),
            )
            .await
            .expect("resp");
        assert_eq!(resp.status(), StatusCode::UNAUTHORIZED);
    }

    #[tokio::test]
    async fn gateway_enforces_rate_limiting() {
        let app = test_gateway(1);

        let _ = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/projects")
                    .body(Body::empty())
                    .expect("req"),
            )
            .await
            .expect("resp");

        let resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/projects")
                    .body(Body::empty())
                    .expect("req"),
            )
            .await
            .expect("resp");
        assert_eq!(resp.status(), StatusCode::TOO_MANY_REQUESTS);
    }
}

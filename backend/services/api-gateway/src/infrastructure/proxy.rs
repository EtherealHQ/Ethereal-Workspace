use axum::http::{HeaderMap, Method, StatusCode};
use shared_kernel::{
    DomainError, JwtClaims, HEADER_REQUEST_ID, HEADER_SANDBOX_MODE, HEADER_USER_EMAIL,
    HEADER_USER_ID, HEADER_WORKSPACE_ID, HEADER_WORKSPACE_ROLE,
};
use std::time::Duration;

#[derive(Clone)]
pub struct UpstreamClient {
    client: reqwest::Client,
}

pub struct UpstreamResponse {
    pub status: StatusCode,
    pub content_type: Option<String>,
    pub body: Vec<u8>,
}

impl UpstreamClient {
    pub fn new(timeout_secs: u64) -> Self {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(timeout_secs))
            .build()
            .expect("failed to build reqwest client");
        Self { client }
    }

    #[allow(clippy::too_many_arguments)]
    pub async fn forward(
        &self,
        method: Method,
        url: &str,
        body: Vec<u8>,
        content_type: Option<&str>,
        auth_header: Option<&str>,
        claims: Option<&JwtClaims>,
        request_id: &str,
    ) -> Result<UpstreamResponse, DomainError> {
        let req_method = reqwest::Method::from_bytes(method.as_str().as_bytes())
            .map_err(|e| DomainError::Internal(format!("Invalid HTTP method: {e}")))?;

        let mut req = self.client.request(req_method, url);
        req = req.header(HEADER_REQUEST_ID, request_id);

        if let Some(ct) = content_type {
            req = req.header("content-type", ct);
        }
        if let Some(auth) = auth_header {
            req = req.header("authorization", auth);
        }
        if let Some(c) = claims {
            req = req
                .header(HEADER_USER_ID, c.sub.to_string())
                .header(HEADER_USER_EMAIL, &c.email)
                .header(HEADER_WORKSPACE_ID, c.workspace_id.to_string())
                .header(HEADER_WORKSPACE_ROLE, c.role.to_string())
                .header(HEADER_SANDBOX_MODE, c.is_sandbox.to_string());
        }

        if !body.is_empty() {
            req = req.body(body);
        }

        let resp = req
            .send()
            .await
            .map_err(|e| DomainError::BadGateway(format!("Upstream service unavailable: {e}")))?;

        let status = StatusCode::from_u16(resp.status().as_u16())
            .unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
        let resp_ct = resp
            .headers()
            .get("content-type")
            .and_then(|v| v.to_str().ok())
            .map(ToString::to_string);
        let resp_body = resp
            .bytes()
            .await
            .map_err(|e| DomainError::BadGateway(format!("Failed reading upstream body: {e}")))?
            .to_vec();

        Ok(UpstreamResponse {
            status,
            content_type: resp_ct,
            body: resp_body,
        })
    }

    pub async fn get_json(
        &self,
        url: &str,
        claims: &JwtClaims,
        request_id: &str,
    ) -> Result<serde_json::Value, DomainError> {
        let res = self
            .forward(
                Method::GET,
                url,
                Vec::new(),
                None,
                None,
                Some(claims),
                request_id,
            )
            .await?;
        if !res.status.is_success() {
            return Ok(serde_json::json!({ "data": [] }));
        }
        serde_json::from_slice(&res.body)
            .map_err(|e| DomainError::BadGateway(format!("Invalid JSON from upstream: {e}")))
    }
}

pub fn extract_bearer(headers: &HeaderMap) -> Option<&str> {
    headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.strip_prefix("Bearer "))
}

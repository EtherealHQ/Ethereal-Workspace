pub mod extractors;
pub mod handlers;

use crate::application::DocsUseCases;
use axum::{
    routing::{get, patch},
    Router,
};
use tower_http::trace::TraceLayer;

pub fn api_router(use_cases: DocsUseCases) -> Router {
    Router::new()
        .route("/templates", get(handlers::list_templates))
        .route("/docs", get(handlers::list_docs).post(handlers::create_doc))
        .route("/docs/tree", get(handlers::get_tree))
        .route("/docs/search", get(handlers::search_docs))
        .route(
            "/docs/{doc_id}",
            get(handlers::get_doc_detail)
                .patch(handlers::update_doc)
                .delete(handlers::delete_doc),
        )
        .route("/docs/{doc_id}/move", patch(handlers::move_doc))
        .route("/docs/{doc_id}/favorite", patch(handlers::toggle_favorite))
        .layer(TraceLayer::new_for_http())
        .with_state(use_cases)
}

pub fn router(use_cases: DocsUseCases) -> Router {
    api_router(use_cases).route("/health", get(handlers::health))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infrastructure::InMemoryDocsRepository;
    use axum::{
        body::{to_bytes, Body},
        http::{header, Method, Request, StatusCode},
    };
    use serde_json::{json, Value};
    use shared_kernel::{JwtConfig, JwtService, WorkspaceRole};
    use std::sync::Arc;
    use tower::ServiceExt;
    use uuid::Uuid;

    fn test_setup() -> (Router, String) {
        let repo = Arc::new(InMemoryDocsRepository::new());
        let jwt = JwtService::new(JwtConfig {
            secret: "test-docs-secret-key-min-32-chars!!!!!!".into(),
            issuer: "ethereal-test".into(),
            access_ttl_secs: 3600,
        });
        let token = jwt
            .sign(
                Uuid::new_v4(),
                "founder@startup.dev".into(),
                Uuid::new_v4(),
                WorkspaceRole::Owner,
                false,
            )
            .expect("sign token");
        (router(DocsUseCases::new(repo, jwt)), token)
    }

    async fn send_json(
        app: &Router,
        method: Method,
        uri: &str,
        token: &str,
        payload: Option<Value>,
    ) -> (StatusCode, Value) {
        let body = payload
            .map(|v| Body::from(v.to_string()))
            .unwrap_or_else(Body::empty);
        let req = Request::builder()
            .method(method)
            .uri(uri)
            .header(header::CONTENT_TYPE, "application/json")
            .header(header::AUTHORIZATION, format!("Bearer {token}"))
            .body(body)
            .expect("valid request");
        let resp = app.clone().oneshot(req).await.expect("response");
        let status = resp.status();
        let bytes = to_bytes(resp.into_body(), usize::MAX)
            .await
            .expect("read body");
        (status, serde_json::from_slice(&bytes).expect("valid json"))
    }

    #[tokio::test]
    async fn full_notion_wiki_tree_templates_locking_cycle_and_search_flow() {
        let (app, token) = test_setup();

        // 1. Built-in Notion templates available
        let (status, tpls) = send_json(&app, Method::GET, "/templates", &token, None).await;
        assert_eq!(status, StatusCode::OK);
        assert!(tpls["data"].as_array().unwrap().len() >= 4);

        // 2. Create Root Engineering Handbook using PRD template
        let project_id = Uuid::new_v4();
        let (status, root) = send_json(
            &app,
            Method::POST,
            "/docs",
            &token,
            Some(json!({
                "title": "Engineering Handbook",
                "template_id": "prd",
                "project_id": project_id,
                "tags": ["architecture", "onboarding"]
            })),
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        let root_id = root["data"]["id"].as_str().unwrap().to_string();
        assert_eq!(root["data"]["version"], 1);
        assert!(root["data"]["content_md"]
            .as_str()
            .unwrap()
            .contains("Product Requirements"));

        // 3. Create nested Child Page under Root
        let (status, child) = send_json(
            &app,
            Method::POST,
            "/docs",
            &token,
            Some(json!({
                "title": "Supabase Pooler Runbook",
                "parent_id": root_id,
                "content_md": "Always disable prepared statement cache on PgBouncer port 6543."
            })),
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        let child_id = child["data"]["id"].as_str().unwrap().to_string();

        // 4. Verify Nested Tree & Breadcrumbs
        let (status, tree) = send_json(&app, Method::GET, "/docs/tree", &token, None).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(tree["data"].as_array().unwrap().len(), 1);
        assert_eq!(tree["data"][0]["children"].as_array().unwrap().len(), 1);

        let (status, detail) = send_json(
            &app,
            Method::GET,
            &format!("/docs/{child_id}"),
            &token,
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(
            detail["data"]["breadcrumbs"][0]["title"],
            "Engineering Handbook"
        );

        // 5. Cycle prevention: moving root inside its own child MUST fail 400
        let (status, _) = send_json(
            &app,
            Method::PATCH,
            &format!("/docs/{root_id}/move"),
            &token,
            Some(json!({ "parent_id": child_id, "position": 100 })),
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);

        // 6. Optimistic locking: auto-save with stale expected_version MUST fail 409
        let (status, updated) = send_json(
            &app,
            Method::PATCH,
            &format!("/docs/{child_id}"),
            &token,
            Some(json!({
                "content_md": "Updated Supabase PgBouncer runbook with direct migration URL.",
                "expected_version": 1
            })),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(updated["data"]["version"], 2);

        let (status, _) = send_json(
            &app,
            Method::PATCH,
            &format!("/docs/{child_id}"),
            &token,
            Some(json!({
                "content_md": "Stale overwrite attempt",
                "expected_version": 1
            })),
        )
        .await;
        assert_eq!(status, StatusCode::CONFLICT);

        // 7. Toggle Favorite
        let (status, fav) = send_json(
            &app,
            Method::PATCH,
            &format!("/docs/{child_id}/favorite"),
            &token,
            Some(json!({ "is_favorite": true })),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(fav["data"]["is_favorite"], true);

        // 8. Full-Text Search finds PgBouncer doc
        let (status, search) =
            send_json(&app, Method::GET, "/docs/search?q=PgBouncer", &token, None).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(search["data"].as_array().unwrap().len(), 1);
        assert_eq!(search["data"][0]["title"], "Supabase Pooler Runbook");
    }
}

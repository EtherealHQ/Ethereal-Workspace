pub mod extractors;
pub mod handlers;

use crate::application::ProjectUseCases;
use axum::{
    routing::{get, patch, post},
    Router,
};
use tower_http::trace::TraceLayer;

pub fn api_router(use_cases: ProjectUseCases) -> Router {
    Router::new()
        .route("/dashboard", get(handlers::dashboard))
        .route(
            "/projects",
            get(handlers::list_projects).post(handlers::create_project),
        )
        .route(
            "/projects/{project_id}",
            get(handlers::get_project)
                .patch(handlers::update_project)
                .delete(handlers::delete_project),
        )
        .route(
            "/projects/{project_id}/cycles",
            get(handlers::list_cycles).post(handlers::create_cycle),
        )
        .route(
            "/projects/{project_id}/cycles/{cycle_id}",
            patch(handlers::update_cycle),
        )
        .route(
            "/labels",
            get(handlers::list_labels).post(handlers::create_label),
        )
        .route(
            "/tasks",
            get(handlers::list_tasks).post(handlers::create_task),
        )
        .route(
            "/tasks/{task_id}",
            get(handlers::get_task_detail)
                .patch(handlers::update_task)
                .delete(handlers::delete_task),
        )
        .route("/tasks/{task_id}/move", patch(handlers::move_task))
        .route("/tasks/{task_id}/subtasks", post(handlers::create_subtask))
        .route(
            "/tasks/{task_id}/subtasks/{subtask_id}",
            patch(handlers::toggle_subtask).delete(handlers::delete_subtask),
        )
        .route("/tasks/{task_id}/comments", post(handlers::add_comment))
        .route("/notifications", get(handlers::list_notifications))
        .route("/notifications/send", post(handlers::send_notification))
        .route(
            "/shortcuts",
            get(handlers::list_shortcuts).post(handlers::create_shortcut),
        )
        .route(
            "/shortcuts/{shortcut_id}",
            patch(handlers::update_shortcut).delete(handlers::delete_shortcut),
        )
        .route("/storage/status", get(handlers::storage_status))
        .route(
            "/storage/assets",
            get(handlers::list_storage_assets).post(handlers::upload_storage_asset),
        )
        .route(
            "/storage/assets/{asset_id}",
            axum::routing::delete(handlers::delete_storage_asset),
        )
        .route(
            "/storage/assets/{asset_id}/sign",
            post(handlers::sign_storage_asset),
        )
        .route(
            "/vault/secrets",
            get(handlers::list_vault_secrets).post(handlers::create_vault_secret),
        )
        .route(
            "/vault/secrets/{secret_id}",
            axum::routing::delete(handlers::delete_vault_secret),
        )
        .route(
            "/vault/secrets/{secret_id}/reveal",
            post(handlers::reveal_vault_secret),
        )
        .layer(axum::extract::DefaultBodyLimit::max(6 * 1024 * 1024))
        .layer(TraceLayer::new_for_http())
        .with_state(use_cases)
}

pub fn router(use_cases: ProjectUseCases) -> Router {
    api_router(use_cases).route("/health", get(handlers::health))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infrastructure::InMemoryProjectRepository;
    use axum::{
        body::{to_bytes, Body},
        http::{header, Method, Request, StatusCode},
    };
    use serde_json::{json, Value};
    use shared_kernel::{JwtConfig, JwtService, WorkspaceRole};
    use std::sync::Arc;
    use tower::ServiceExt;
    use uuid::Uuid;

    fn test_setup() -> (Router, String, Uuid) {
        let repo = Arc::new(InMemoryProjectRepository::new());
        let jwt = JwtService::new(JwtConfig {
            secret: "test-project-secret-key-min-32-chars!!!".into(),
            issuer: "ethereal-test".into(),
            access_ttl_secs: 3600,
        });
        let user_id = Uuid::new_v4();
        let workspace_id = Uuid::new_v4();
        let token = jwt
            .sign(
                user_id,
                "founder@startup.dev".into(),
                workspace_id,
                WorkspaceRole::Owner,
                false,
            )
            .expect("sign token");
        let app = router(ProjectUseCases::new(repo, jwt));
        (app, token, user_id)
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
    async fn full_kanban_subtasks_comments_and_dashboard_flow() {
        let (app, token, user_id) = test_setup();

        // 1. Create Project
        let (status, proj) = send_json(
            &app,
            Method::POST,
            "/projects",
            &token,
            Some(json!({
                "key": "ETH",
                "name": "Ethereal Core",
                "description": "Core workspace engine"
            })),
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        let project_id = proj["data"]["id"].as_str().unwrap().to_string();

        // 2. Create Label
        let (status, lbl) = send_json(
            &app,
            Method::POST,
            "/labels",
            &token,
            Some(json!({ "name": "backend", "color": "#22c55e" })),
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        let label_id = lbl["data"]["id"].as_str().unwrap().to_string();

        // 3. Create Task (auto identifier ETH-1)
        let (status, task) = send_json(
            &app,
            Method::POST,
            "/tasks",
            &token,
            Some(json!({
                "project_id": project_id,
                "title": "Implement Kanban drag-and-drop",
                "priority": "high",
                "status": "in_progress",
                "assignee_id": user_id,
                "assignee_name": "Saeful Founder",
                "label_ids": [label_id]
            })),
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        assert_eq!(task["data"]["identifier"], "ETH-1");
        let task_id = task["data"]["id"].as_str().unwrap().to_string();

        // 4. Add Subtask & toggle it completed
        let (status, sub) = send_json(
            &app,
            Method::POST,
            &format!("/tasks/{task_id}/subtasks"),
            &token,
            Some(json!({ "title": "Add position column ordering" })),
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        let sub_id = sub["data"]["id"].as_str().unwrap().to_string();

        let (status, toggled) = send_json(
            &app,
            Method::PATCH,
            &format!("/tasks/{task_id}/subtasks/{sub_id}"),
            &token,
            Some(json!({ "is_completed": true })),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(toggled["data"]["is_completed"], true);

        // 5. Add Comment
        let (status, _) = send_json(
            &app,
            Method::POST,
            &format!("/tasks/{task_id}/comments"),
            &token,
            Some(json!({ "body_md": "Ready for review!" })),
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);

        // 6. Move Task to Done via Kanban drag-and-drop endpoint
        let (status, moved) = send_json(
            &app,
            Method::PATCH,
            &format!("/tasks/{task_id}/move"),
            &token,
            Some(json!({ "status": "done", "position": 500 })),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(moved["data"]["status"], "done");
        assert!(moved["data"]["completed_at"].is_string());

        // 7. Verify Task Detail includes subtask, comment, and label
        let (status, detail) = send_json(
            &app,
            Method::GET,
            &format!("/tasks/{task_id}"),
            &token,
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(detail["data"]["subtasks"].as_array().unwrap().len(), 1);
        assert_eq!(detail["data"]["comments"].as_array().unwrap().len(), 1);
        assert_eq!(detail["data"]["labels"].as_array().unwrap().len(), 1);

        // 8. Verify Dashboard KPI aggregation
        let (status, dash) = send_json(&app, Method::GET, "/dashboard", &token, None).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(dash["data"]["kpis"]["active_projects"], 1);
        assert_eq!(dash["data"]["kpis"]["completed_this_week"], 1);
        assert!(!dash["data"]["recent_activity"]
            .as_array()
            .unwrap()
            .is_empty());
    }
}

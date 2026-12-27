use crate::application::{
    CreateCommentInput, CreateCycleInput, CreateLabelInput, CreateProjectInput,
    CreateShortcutInput, CreateSubtaskInput, CreateTaskInput, CreateVaultSecretInput,
    MoveTaskInput, ProjectUseCases, ToggleSubtaskInput, UpdateCycleInput, UpdateProjectInput,
    UpdateShortcutInput, UpdateTaskInput, UploadStorageAssetInput,
};
use crate::domain::{
    Comment, Cycle, DashboardSummary, Label, Project, Shortcut, StorageAsset, Subtask, Task,
    TaskDetailView, TaskFilter, VaultSecretView,
};
use crate::presentation::extractors::AuthContext;
use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use serde::Deserialize;
use serde_json::json;
use shared_kernel::{ApiResponse, DomainError, HealthResponse, SentEmailRecord};
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct SendNotificationInput {
    pub to: String,
    pub subject: String,
    pub body_text: String,
    pub event_type: Option<String>,
}

pub async fn list_notifications(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
) -> Result<Json<ApiResponse<Vec<SentEmailRecord>>>, DomainError> {
    let list = uc.list_notifications(&ctx).await?;
    Ok(Json(ApiResponse::ok(list).with_request_id(ctx.request_id)))
}

pub async fn send_notification(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Json(input): Json<SendNotificationInput>,
) -> Result<impl IntoResponse, DomainError> {
    let rec = uc
        .send_notification_email(
            &ctx,
            input.to,
            input.subject,
            input.body_text,
            input.event_type,
        )
        .await?;
    Ok(ApiResponse::ok(rec)
        .with_request_id(ctx.request_id)
        .into_status_response(StatusCode::CREATED))
}

pub async fn health() -> Json<ApiResponse<HealthResponse>> {
    Json(ApiResponse::ok(HealthResponse::healthy("project-service")))
}

pub async fn dashboard(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
) -> Result<Json<ApiResponse<DashboardSummary>>, DomainError> {
    let summary = uc.get_dashboard_summary(&ctx).await?;
    Ok(Json(
        ApiResponse::ok(summary).with_request_id(ctx.request_id),
    ))
}

pub async fn list_projects(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
) -> Result<Json<ApiResponse<Vec<Project>>>, DomainError> {
    let projects = uc.list_projects(&ctx).await?;
    Ok(Json(
        ApiResponse::ok(projects).with_request_id(ctx.request_id),
    ))
}

pub async fn get_project(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path(project_id): Path<Uuid>,
) -> Result<Json<ApiResponse<Project>>, DomainError> {
    let project = uc.get_project(&ctx, project_id).await?;
    Ok(Json(
        ApiResponse::ok(project).with_request_id(ctx.request_id),
    ))
}

pub async fn create_project(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Json(input): Json<CreateProjectInput>,
) -> Result<impl IntoResponse, DomainError> {
    let project = uc.create_project(&ctx, input).await?;
    Ok(ApiResponse::ok(project)
        .with_request_id(ctx.request_id)
        .into_status_response(StatusCode::CREATED))
}

pub async fn update_project(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path(project_id): Path<Uuid>,
    Json(input): Json<UpdateProjectInput>,
) -> Result<Json<ApiResponse<Project>>, DomainError> {
    let project = uc.update_project(&ctx, project_id, input).await?;
    Ok(Json(
        ApiResponse::ok(project).with_request_id(ctx.request_id),
    ))
}

pub async fn delete_project(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path(project_id): Path<Uuid>,
) -> Result<Json<ApiResponse<serde_json::Value>>, DomainError> {
    uc.delete_project(&ctx, project_id).await?;
    Ok(Json(
        ApiResponse::ok(json!({ "deleted": true })).with_request_id(ctx.request_id),
    ))
}

pub async fn list_cycles(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path(project_id): Path<Uuid>,
) -> Result<Json<ApiResponse<Vec<Cycle>>>, DomainError> {
    let cycles = uc.list_cycles(&ctx, project_id).await?;
    Ok(Json(
        ApiResponse::ok(cycles).with_request_id(ctx.request_id),
    ))
}

pub async fn create_cycle(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path(project_id): Path<Uuid>,
    Json(input): Json<CreateCycleInput>,
) -> Result<impl IntoResponse, DomainError> {
    let cycle = uc.create_cycle(&ctx, project_id, input).await?;
    Ok(ApiResponse::ok(cycle)
        .with_request_id(ctx.request_id)
        .into_status_response(StatusCode::CREATED))
}

pub async fn update_cycle(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path((project_id, cycle_id)): Path<(Uuid, Uuid)>,
    Json(input): Json<UpdateCycleInput>,
) -> Result<Json<ApiResponse<Cycle>>, DomainError> {
    let cycle = uc.update_cycle(&ctx, project_id, cycle_id, input).await?;
    Ok(Json(ApiResponse::ok(cycle).with_request_id(ctx.request_id)))
}

pub async fn list_labels(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
) -> Result<Json<ApiResponse<Vec<Label>>>, DomainError> {
    let labels = uc.list_labels(&ctx).await?;
    Ok(Json(
        ApiResponse::ok(labels).with_request_id(ctx.request_id),
    ))
}

pub async fn create_label(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Json(input): Json<CreateLabelInput>,
) -> Result<impl IntoResponse, DomainError> {
    let label = uc.create_label(&ctx, input).await?;
    Ok(ApiResponse::ok(label)
        .with_request_id(ctx.request_id)
        .into_status_response(StatusCode::CREATED))
}

pub async fn list_tasks(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Query(filter): Query<TaskFilter>,
) -> Result<Json<ApiResponse<Vec<Task>>>, DomainError> {
    let tasks = uc.list_tasks(&ctx, filter).await?;
    Ok(Json(ApiResponse::ok(tasks).with_request_id(ctx.request_id)))
}

pub async fn get_task_detail(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path(task_id): Path<Uuid>,
) -> Result<Json<ApiResponse<TaskDetailView>>, DomainError> {
    let detail = uc.get_task_detail(&ctx, task_id).await?;
    Ok(Json(
        ApiResponse::ok(detail).with_request_id(ctx.request_id),
    ))
}

pub async fn create_task(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Json(input): Json<CreateTaskInput>,
) -> Result<impl IntoResponse, DomainError> {
    let task = uc.create_task(&ctx, input).await?;
    Ok(ApiResponse::ok(task)
        .with_request_id(ctx.request_id)
        .into_status_response(StatusCode::CREATED))
}

pub async fn update_task(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path(task_id): Path<Uuid>,
    Json(input): Json<UpdateTaskInput>,
) -> Result<Json<ApiResponse<Task>>, DomainError> {
    let task = uc.update_task(&ctx, task_id, input).await?;
    Ok(Json(ApiResponse::ok(task).with_request_id(ctx.request_id)))
}

pub async fn move_task(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path(task_id): Path<Uuid>,
    Json(input): Json<MoveTaskInput>,
) -> Result<Json<ApiResponse<Task>>, DomainError> {
    let task = uc.move_task(&ctx, task_id, input).await?;
    Ok(Json(ApiResponse::ok(task).with_request_id(ctx.request_id)))
}

pub async fn delete_task(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path(task_id): Path<Uuid>,
) -> Result<Json<ApiResponse<serde_json::Value>>, DomainError> {
    uc.delete_task(&ctx, task_id).await?;
    Ok(Json(
        ApiResponse::ok(json!({ "deleted": true })).with_request_id(ctx.request_id),
    ))
}

pub async fn create_subtask(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path(task_id): Path<Uuid>,
    Json(input): Json<CreateSubtaskInput>,
) -> Result<impl IntoResponse, DomainError> {
    let sub = uc.create_subtask(&ctx, task_id, input).await?;
    Ok(ApiResponse::ok(sub)
        .with_request_id(ctx.request_id)
        .into_status_response(StatusCode::CREATED))
}

pub async fn toggle_subtask(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path((task_id, subtask_id)): Path<(Uuid, Uuid)>,
    Json(input): Json<ToggleSubtaskInput>,
) -> Result<Json<ApiResponse<Subtask>>, DomainError> {
    let sub = uc.toggle_subtask(&ctx, task_id, subtask_id, input).await?;
    Ok(Json(ApiResponse::ok(sub).with_request_id(ctx.request_id)))
}

pub async fn delete_subtask(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path((task_id, subtask_id)): Path<(Uuid, Uuid)>,
) -> Result<Json<ApiResponse<serde_json::Value>>, DomainError> {
    uc.delete_subtask(&ctx, task_id, subtask_id).await?;
    Ok(Json(
        ApiResponse::ok(json!({ "deleted": true })).with_request_id(ctx.request_id),
    ))
}

pub async fn add_comment(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path(task_id): Path<Uuid>,
    Json(input): Json<CreateCommentInput>,
) -> Result<impl IntoResponse, DomainError> {
    let comment: Comment = uc.add_comment(&ctx, task_id, input).await?;
    Ok(ApiResponse::ok(comment)
        .with_request_id(ctx.request_id)
        .into_status_response(StatusCode::CREATED))
}

#[derive(Debug, Default, Deserialize)]
pub struct ShortcutListQuery {
    pub project_id: Option<Uuid>,
    pub scope: Option<String>,
}

pub async fn list_shortcuts(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Query(query): Query<ShortcutListQuery>,
) -> Result<Json<ApiResponse<Vec<Shortcut>>>, DomainError> {
    let workspace_only = query.scope.as_deref() == Some("workspace");
    let list = uc
        .list_shortcuts(&ctx, query.project_id, workspace_only)
        .await?;
    Ok(Json(ApiResponse::ok(list).with_request_id(ctx.request_id)))
}

pub async fn create_shortcut(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Json(input): Json<CreateShortcutInput>,
) -> Result<impl IntoResponse, DomainError> {
    let shortcut = uc.create_shortcut(&ctx, input).await?;
    Ok(ApiResponse::ok(shortcut)
        .with_request_id(ctx.request_id)
        .into_status_response(StatusCode::CREATED))
}

pub async fn update_shortcut(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path(shortcut_id): Path<Uuid>,
    Json(input): Json<UpdateShortcutInput>,
) -> Result<Json<ApiResponse<Shortcut>>, DomainError> {
    let shortcut = uc.update_shortcut(&ctx, shortcut_id, input).await?;
    Ok(Json(
        ApiResponse::ok(shortcut).with_request_id(ctx.request_id),
    ))
}

pub async fn delete_shortcut(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path(shortcut_id): Path<Uuid>,
) -> Result<Json<ApiResponse<serde_json::Value>>, DomainError> {
    uc.delete_shortcut(&ctx, shortcut_id).await?;
    Ok(Json(
        ApiResponse::ok(json!({ "deleted": true })).with_request_id(ctx.request_id),
    ))
}

#[derive(Debug, Default, Deserialize)]
pub struct StorageListQuery {
    pub folder: Option<String>,
}

pub async fn storage_status(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
) -> Result<Json<ApiResponse<serde_json::Value>>, DomainError> {
    Ok(Json(
        ApiResponse::ok(json!({
            "configured": uc.storage_configured(),
            "max_upload_mb": 4
        }))
        .with_request_id(ctx.request_id),
    ))
}

pub async fn list_storage_assets(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Query(query): Query<StorageListQuery>,
) -> Result<Json<ApiResponse<Vec<StorageAsset>>>, DomainError> {
    let list = uc
        .list_storage_assets(&ctx, query.folder.as_deref())
        .await?;
    Ok(Json(ApiResponse::ok(list).with_request_id(ctx.request_id)))
}

pub async fn upload_storage_asset(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Json(input): Json<UploadStorageAssetInput>,
) -> Result<impl IntoResponse, DomainError> {
    let asset = uc.upload_storage_asset(&ctx, input).await?;
    Ok(ApiResponse::ok(asset)
        .with_request_id(ctx.request_id)
        .into_status_response(StatusCode::CREATED))
}

pub async fn sign_storage_asset(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path(asset_id): Path<Uuid>,
) -> Result<Json<ApiResponse<serde_json::Value>>, DomainError> {
    let signed_url = uc.sign_storage_asset(&ctx, asset_id).await?;
    Ok(Json(
        ApiResponse::ok(json!({ "url": signed_url, "expires_in_secs": 60 }))
            .with_request_id(ctx.request_id),
    ))
}

pub async fn delete_storage_asset(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path(asset_id): Path<Uuid>,
) -> Result<Json<ApiResponse<serde_json::Value>>, DomainError> {
    uc.delete_storage_asset(&ctx, asset_id).await?;
    Ok(Json(
        ApiResponse::ok(json!({ "deleted": true })).with_request_id(ctx.request_id),
    ))
}

pub async fn list_vault_secrets(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
) -> Result<Json<ApiResponse<Vec<VaultSecretView>>>, DomainError> {
    let list = uc.list_vault_secrets(&ctx).await?;
    Ok(Json(ApiResponse::ok(list).with_request_id(ctx.request_id)))
}

pub async fn create_vault_secret(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Json(input): Json<CreateVaultSecretInput>,
) -> Result<impl IntoResponse, DomainError> {
    let secret = uc.create_vault_secret(&ctx, input).await?;
    Ok(ApiResponse::ok(secret)
        .with_request_id(ctx.request_id)
        .into_status_response(StatusCode::CREATED))
}

pub async fn reveal_vault_secret(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path(secret_id): Path<Uuid>,
) -> Result<Json<ApiResponse<serde_json::Value>>, DomainError> {
    let value = uc.reveal_vault_secret(&ctx, secret_id).await?;
    Ok(Json(
        ApiResponse::ok(json!({ "value": value })).with_request_id(ctx.request_id),
    ))
}

pub async fn delete_vault_secret(
    State(uc): State<ProjectUseCases>,
    AuthContext(ctx): AuthContext,
    Path(secret_id): Path<Uuid>,
) -> Result<Json<ApiResponse<serde_json::Value>>, DomainError> {
    uc.delete_vault_secret(&ctx, secret_id).await?;
    Ok(Json(
        ApiResponse::ok(json!({ "deleted": true })).with_request_id(ctx.request_id),
    ))
}

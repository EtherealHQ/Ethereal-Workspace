use crate::application::{
    CreateDocInput, DocsUseCases, MoveDocInput, SearchDocsQuery, ToggleFavoriteInput,
    UpdateDocInput,
};
use crate::domain::{DocDetailView, DocFilter, DocSearchHit, DocTemplate, DocTreeNode, Document};
use crate::presentation::extractors::AuthContext;
use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use serde_json::json;
use shared_kernel::{ApiResponse, DomainError, HealthResponse};
use uuid::Uuid;

pub async fn health() -> Json<ApiResponse<HealthResponse>> {
    Json(ApiResponse::ok(HealthResponse::healthy("docs-service")))
}

pub async fn list_templates(State(uc): State<DocsUseCases>) -> Json<ApiResponse<Vec<DocTemplate>>> {
    Json(ApiResponse::ok(uc.list_templates()))
}

pub async fn list_docs(
    State(uc): State<DocsUseCases>,
    AuthContext(ctx): AuthContext,
    Query(filter): Query<DocFilter>,
) -> Result<Json<ApiResponse<Vec<Document>>>, DomainError> {
    let docs = uc.list_docs(&ctx, filter).await?;
    Ok(Json(ApiResponse::ok(docs).with_request_id(ctx.request_id)))
}

pub async fn get_tree(
    State(uc): State<DocsUseCases>,
    AuthContext(ctx): AuthContext,
) -> Result<Json<ApiResponse<Vec<DocTreeNode>>>, DomainError> {
    let tree = uc.get_tree(&ctx).await?;
    Ok(Json(ApiResponse::ok(tree).with_request_id(ctx.request_id)))
}

pub async fn search_docs(
    State(uc): State<DocsUseCases>,
    AuthContext(ctx): AuthContext,
    Query(query): Query<SearchDocsQuery>,
) -> Result<Json<ApiResponse<Vec<DocSearchHit>>>, DomainError> {
    let hits = uc
        .search_docs(&ctx, &query.q, query.limit.unwrap_or(20))
        .await?;
    Ok(Json(ApiResponse::ok(hits).with_request_id(ctx.request_id)))
}

pub async fn get_doc_detail(
    State(uc): State<DocsUseCases>,
    AuthContext(ctx): AuthContext,
    Path(doc_id): Path<Uuid>,
) -> Result<Json<ApiResponse<DocDetailView>>, DomainError> {
    let detail = uc.get_doc_detail(&ctx, doc_id).await?;
    Ok(Json(
        ApiResponse::ok(detail).with_request_id(ctx.request_id),
    ))
}

pub async fn create_doc(
    State(uc): State<DocsUseCases>,
    AuthContext(ctx): AuthContext,
    Json(input): Json<CreateDocInput>,
) -> Result<impl IntoResponse, DomainError> {
    let doc = uc.create_doc(&ctx, input).await?;
    Ok(ApiResponse::ok(doc)
        .with_request_id(ctx.request_id)
        .into_status_response(StatusCode::CREATED))
}

pub async fn update_doc(
    State(uc): State<DocsUseCases>,
    AuthContext(ctx): AuthContext,
    Path(doc_id): Path<Uuid>,
    Json(input): Json<UpdateDocInput>,
) -> Result<Json<ApiResponse<Document>>, DomainError> {
    let doc = uc.update_doc(&ctx, doc_id, input).await?;
    Ok(Json(ApiResponse::ok(doc).with_request_id(ctx.request_id)))
}

pub async fn move_doc(
    State(uc): State<DocsUseCases>,
    AuthContext(ctx): AuthContext,
    Path(doc_id): Path<Uuid>,
    Json(input): Json<MoveDocInput>,
) -> Result<Json<ApiResponse<Document>>, DomainError> {
    let doc = uc.move_doc(&ctx, doc_id, input).await?;
    Ok(Json(ApiResponse::ok(doc).with_request_id(ctx.request_id)))
}

pub async fn toggle_favorite(
    State(uc): State<DocsUseCases>,
    AuthContext(ctx): AuthContext,
    Path(doc_id): Path<Uuid>,
    Json(input): Json<ToggleFavoriteInput>,
) -> Result<Json<ApiResponse<Document>>, DomainError> {
    let doc = uc.toggle_favorite(&ctx, doc_id, input).await?;
    Ok(Json(ApiResponse::ok(doc).with_request_id(ctx.request_id)))
}

pub async fn delete_doc(
    State(uc): State<DocsUseCases>,
    AuthContext(ctx): AuthContext,
    Path(doc_id): Path<Uuid>,
) -> Result<Json<ApiResponse<serde_json::Value>>, DomainError> {
    uc.delete_doc(&ctx, doc_id).await?;
    Ok(Json(
        ApiResponse::ok(json!({ "deleted": true })).with_request_id(ctx.request_id),
    ))
}

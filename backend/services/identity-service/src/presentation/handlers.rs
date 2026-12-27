use crate::application::{
    AdminResetPasswordInput, AuthResponse, ChangePasswordInput, CreateCustomRoleInput,
    CreateMcpTokenInput, CreateWorkspaceInput, IdentityUseCases, InitialSetupInput,
    InviteMemberInput, LoginInput, McpTokenResponse, MeResponse, OtpRequestedResponse,
    RegisterInput, RequestOtpInput, ResetPasswordWithOtpInput, SwitchWorkspaceInput,
    UpdateBrandingInput, UpdateCustomRoleInput, UpdateMemberRoleInput, UserDto,
    WorkspaceSummaryDto,
};
use crate::domain::{CustomRole, InstanceBranding, MemberView, Membership};
use crate::presentation::extractors::AuthContext;
use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use serde_json::json;
use shared_kernel::{ApiResponse, DomainError, HealthResponse};
use uuid::Uuid;

pub async fn health() -> Json<ApiResponse<HealthResponse>> {
    Json(ApiResponse::ok(HealthResponse::healthy("identity-service")))
}

pub async fn register(
    State(uc): State<IdentityUseCases>,
    Json(input): Json<RegisterInput>,
) -> Result<impl IntoResponse, DomainError> {
    let res: AuthResponse = uc.register(input).await?;
    Ok(ApiResponse::ok(res).into_status_response(StatusCode::CREATED))
}

pub async fn login(
    State(uc): State<IdentityUseCases>,
    Json(input): Json<LoginInput>,
) -> Result<Json<ApiResponse<AuthResponse>>, DomainError> {
    let res = uc.login(input).await?;
    Ok(Json(ApiResponse::ok(res)))
}

pub async fn start_sandbox(
    State(uc): State<IdentityUseCases>,
) -> Result<impl IntoResponse, DomainError> {
    let res = uc.start_sandbox().await?;
    Ok(ApiResponse::ok(res).into_status_response(StatusCode::CREATED))
}

pub async fn get_me(
    State(uc): State<IdentityUseCases>,
    AuthContext(ctx): AuthContext,
) -> Result<Json<ApiResponse<MeResponse>>, DomainError> {
    let res = uc.get_me(&ctx).await?;
    Ok(Json(ApiResponse::ok(res).with_request_id(ctx.request_id)))
}

pub async fn list_workspaces(
    State(uc): State<IdentityUseCases>,
    AuthContext(ctx): AuthContext,
) -> Result<Json<ApiResponse<Vec<WorkspaceSummaryDto>>>, DomainError> {
    let res = uc.list_workspaces(&ctx).await?;
    Ok(Json(ApiResponse::ok(res).with_request_id(ctx.request_id)))
}

pub async fn create_workspace(
    State(uc): State<IdentityUseCases>,
    AuthContext(ctx): AuthContext,
    Json(input): Json<CreateWorkspaceInput>,
) -> Result<impl IntoResponse, DomainError> {
    let res = uc.create_workspace(&ctx, input).await?;
    Ok(ApiResponse::ok(res)
        .with_request_id(ctx.request_id)
        .into_status_response(StatusCode::CREATED))
}

pub async fn switch_workspace(
    State(uc): State<IdentityUseCases>,
    AuthContext(ctx): AuthContext,
    Json(input): Json<SwitchWorkspaceInput>,
) -> Result<Json<ApiResponse<AuthResponse>>, DomainError> {
    let res = uc.switch_workspace(&ctx, input).await?;
    Ok(Json(ApiResponse::ok(res).with_request_id(ctx.request_id)))
}

pub async fn list_members(
    State(uc): State<IdentityUseCases>,
    AuthContext(ctx): AuthContext,
    Path(workspace_id): Path<Uuid>,
) -> Result<Json<ApiResponse<Vec<MemberView>>>, DomainError> {
    let res = uc.list_members(&ctx, workspace_id).await?;
    Ok(Json(ApiResponse::ok(res).with_request_id(ctx.request_id)))
}

pub async fn invite_member(
    State(uc): State<IdentityUseCases>,
    AuthContext(ctx): AuthContext,
    Path(workspace_id): Path<Uuid>,
    Json(input): Json<InviteMemberInput>,
) -> Result<impl IntoResponse, DomainError> {
    let res = uc.invite_member(&ctx, workspace_id, input).await?;
    Ok(ApiResponse::ok(res)
        .with_request_id(ctx.request_id)
        .into_status_response(StatusCode::CREATED))
}

pub async fn update_member_role(
    State(uc): State<IdentityUseCases>,
    AuthContext(ctx): AuthContext,
    Path((workspace_id, user_id)): Path<(Uuid, Uuid)>,
    Json(input): Json<UpdateMemberRoleInput>,
) -> Result<Json<ApiResponse<Membership>>, DomainError> {
    let res = uc
        .update_member_role(&ctx, workspace_id, user_id, input)
        .await?;
    Ok(Json(ApiResponse::ok(res).with_request_id(ctx.request_id)))
}

pub async fn remove_member(
    State(uc): State<IdentityUseCases>,
    AuthContext(ctx): AuthContext,
    Path((workspace_id, user_id)): Path<(Uuid, Uuid)>,
) -> Result<Json<ApiResponse<serde_json::Value>>, DomainError> {
    uc.remove_member(&ctx, workspace_id, user_id).await?;
    Ok(Json(
        ApiResponse::ok(json!({ "removed": true })).with_request_id(ctx.request_id),
    ))
}

pub async fn admin_reset_member_password(
    State(uc): State<IdentityUseCases>,
    AuthContext(ctx): AuthContext,
    Path((workspace_id, user_id)): Path<(Uuid, Uuid)>,
    Json(input): Json<AdminResetPasswordInput>,
) -> Result<Json<ApiResponse<UserDto>>, DomainError> {
    let res = uc
        .admin_reset_member_password(&ctx, workspace_id, user_id, input)
        .await?;
    Ok(Json(ApiResponse::ok(res).with_request_id(ctx.request_id)))
}

pub async fn get_branding(
    State(uc): State<IdentityUseCases>,
) -> Result<Json<ApiResponse<InstanceBranding>>, DomainError> {
    let res = uc.get_branding().await?;
    Ok(Json(ApiResponse::ok(res)))
}

pub async fn update_branding(
    State(uc): State<IdentityUseCases>,
    AuthContext(ctx): AuthContext,
    Json(input): Json<UpdateBrandingInput>,
) -> Result<Json<ApiResponse<InstanceBranding>>, DomainError> {
    let res = uc.update_branding(&ctx, input).await?;
    Ok(Json(ApiResponse::ok(res).with_request_id(ctx.request_id)))
}

pub async fn complete_initial_setup(
    State(uc): State<IdentityUseCases>,
    Json(input): Json<InitialSetupInput>,
) -> Result<impl IntoResponse, DomainError> {
    let res = uc.complete_initial_setup(input).await?;
    Ok(ApiResponse::ok(res).into_status_response(StatusCode::CREATED))
}

pub async fn request_email_otp(
    State(uc): State<IdentityUseCases>,
    Json(input): Json<RequestOtpInput>,
) -> Result<Json<ApiResponse<OtpRequestedResponse>>, DomainError> {
    let res = uc.request_email_otp(input).await?;
    Ok(Json(ApiResponse::ok(res)))
}

pub async fn reset_password_with_otp(
    State(uc): State<IdentityUseCases>,
    Json(input): Json<ResetPasswordWithOtpInput>,
) -> Result<Json<ApiResponse<UserDto>>, DomainError> {
    let res = uc.reset_password_with_otp(input).await?;
    Ok(Json(ApiResponse::ok(res)))
}

pub async fn create_mcp_token(
    State(uc): State<IdentityUseCases>,
    AuthContext(ctx): AuthContext,
    Json(input): Json<CreateMcpTokenInput>,
) -> Result<Json<ApiResponse<McpTokenResponse>>, DomainError> {
    let res = uc.create_mcp_token(&ctx, input).await?;
    Ok(Json(ApiResponse::ok(res).with_request_id(ctx.request_id)))
}

pub async fn change_password(
    State(uc): State<IdentityUseCases>,
    AuthContext(ctx): AuthContext,
    Json(input): Json<ChangePasswordInput>,
) -> Result<Json<ApiResponse<UserDto>>, DomainError> {
    let res = uc.change_password(&ctx, input).await?;
    Ok(Json(ApiResponse::ok(res).with_request_id(ctx.request_id)))
}

pub async fn list_custom_roles(
    State(uc): State<IdentityUseCases>,
    AuthContext(ctx): AuthContext,
    Path(workspace_id): Path<Uuid>,
) -> Result<Json<ApiResponse<Vec<CustomRole>>>, DomainError> {
    let res = uc.list_custom_roles(&ctx, workspace_id).await?;
    Ok(Json(ApiResponse::ok(res).with_request_id(ctx.request_id)))
}

pub async fn create_custom_role(
    State(uc): State<IdentityUseCases>,
    AuthContext(ctx): AuthContext,
    Path(workspace_id): Path<Uuid>,
    Json(input): Json<CreateCustomRoleInput>,
) -> Result<impl IntoResponse, DomainError> {
    let res = uc.create_custom_role(&ctx, workspace_id, input).await?;
    Ok(ApiResponse::ok(res)
        .with_request_id(ctx.request_id)
        .into_status_response(StatusCode::CREATED))
}

pub async fn update_custom_role(
    State(uc): State<IdentityUseCases>,
    AuthContext(ctx): AuthContext,
    Path((workspace_id, role_id)): Path<(Uuid, Uuid)>,
    Json(input): Json<UpdateCustomRoleInput>,
) -> Result<Json<ApiResponse<CustomRole>>, DomainError> {
    let res = uc
        .update_custom_role(&ctx, workspace_id, role_id, input)
        .await?;
    Ok(Json(ApiResponse::ok(res).with_request_id(ctx.request_id)))
}

pub async fn delete_custom_role(
    State(uc): State<IdentityUseCases>,
    AuthContext(ctx): AuthContext,
    Path((workspace_id, role_id)): Path<(Uuid, Uuid)>,
) -> Result<Json<ApiResponse<serde_json::Value>>, DomainError> {
    uc.delete_custom_role(&ctx, workspace_id, role_id).await?;
    Ok(Json(
        ApiResponse::ok(json!({ "deleted": true })).with_request_id(ctx.request_id),
    ))
}

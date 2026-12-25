pub mod auth;
pub mod error;
pub mod events;
pub mod response;
pub mod telemetry;

pub use auth::{
    JwtClaims, JwtConfig, JwtService, RequestContext, WorkspaceRole, HEADER_REQUEST_ID,
    HEADER_SANDBOX_MODE, HEADER_USER_EMAIL, HEADER_USER_ID, HEADER_WORKSPACE_ID,
    HEADER_WORKSPACE_ROLE,
};
pub use error::{ApiErrorBody, DomainError};
pub use events::{DomainEvent, EventEnvelope};
pub use response::{ApiResponse, HealthResponse, PageMeta, PaginatedResponse};
pub use telemetry::init_tracing;

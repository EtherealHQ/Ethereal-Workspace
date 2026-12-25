pub mod auth;
pub mod db;
pub mod email;
pub mod error;
pub mod events;
pub mod response;
pub mod telemetry;

pub use auth::{
    JwtClaims, JwtConfig, JwtService, RequestContext, WorkspaceRole, HEADER_REQUEST_ID,
    HEADER_SANDBOX_MODE, HEADER_USER_EMAIL, HEADER_USER_ID, HEADER_WORKSPACE_ID,
    HEADER_WORKSPACE_ROLE,
};
pub use db::{check_pg_health, create_pg_pool, DbConfig};
pub use email::{EmailMessage, EmailService, SentEmailRecord};
pub use error::{ApiErrorBody, DomainError};
pub use events::{DomainEvent, EventEnvelope};
pub use response::{ApiResponse, HealthResponse, PageMeta, PaginatedResponse, ReadinessResponse};
pub use telemetry::init_tracing;

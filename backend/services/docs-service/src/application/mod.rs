pub mod dto;
pub mod service;

pub use dto::{CreateDocInput, MoveDocInput, SearchDocsQuery, ToggleFavoriteInput, UpdateDocInput};
pub use service::DocsUseCases;

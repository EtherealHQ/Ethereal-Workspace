use crate::domain::DocStatus;
use serde::Deserialize;
use uuid::Uuid;

#[derive(Debug, Clone, Deserialize)]
pub struct CreateDocInput {
    pub title: String,
    pub parent_id: Option<Uuid>,
    pub project_id: Option<Uuid>,
    pub icon: Option<String>,
    pub cover_url: Option<String>,
    pub content_md: Option<String>,
    pub status: Option<DocStatus>,
    pub tags: Option<Vec<String>>,
    /// Optional built-in Notion template id (`prd`, `meeting-notes`, `rfc`, `sprint-retro`)
    pub template_id: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateDocInput {
    pub title: Option<String>,
    pub icon: Option<String>,
    pub cover_url: Option<Option<String>>,
    pub content_md: Option<String>,
    pub project_id: Option<Option<Uuid>>,
    pub status: Option<DocStatus>,
    pub tags: Option<Vec<String>>,
    /// Optional optimistic locking version for safe Notion-style auto-save
    pub expected_version: Option<i32>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct MoveDocInput {
    pub parent_id: Option<Uuid>,
    pub position: i32,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ToggleFavoriteInput {
    pub is_favorite: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SearchDocsQuery {
    pub q: String,
    pub limit: Option<usize>,
}

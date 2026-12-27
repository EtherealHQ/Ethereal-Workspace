use crate::domain::{
    CycleStatus, IssueType, ProjectStatus, ShortcutCategory, TaskPriority, TaskStatus,
};
use chrono::{DateTime, NaiveDate, Utc};
use serde::Deserialize;
use uuid::Uuid;

#[derive(Debug, Clone, Deserialize)]
pub struct CreateProjectInput {
    pub key: String,
    pub name: String,
    pub description: Option<String>,
    pub icon: Option<String>,
    pub color: Option<String>,
    pub lead_id: Option<Uuid>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateProjectInput {
    pub name: Option<String>,
    pub description: Option<String>,
    pub status: Option<ProjectStatus>,
    pub icon: Option<String>,
    pub color: Option<String>,
    pub lead_id: Option<Uuid>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateCycleInput {
    pub name: String,
    pub start_date: NaiveDate,
    pub end_date: NaiveDate,
    pub status: Option<CycleStatus>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateCycleInput {
    pub name: Option<String>,
    pub start_date: Option<NaiveDate>,
    pub end_date: Option<NaiveDate>,
    pub status: Option<CycleStatus>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateLabelInput {
    pub name: String,
    pub color: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateTaskInput {
    pub project_id: Uuid,
    pub cycle_id: Option<Uuid>,
    pub title: String,
    pub description_md: Option<String>,
    pub issue_type: Option<IssueType>,
    pub story_points: Option<i32>,
    pub status: Option<TaskStatus>,
    pub priority: Option<TaskPriority>,
    pub assignee_id: Option<Uuid>,
    pub assignee_name: Option<String>,
    pub label_ids: Option<Vec<Uuid>>,
    pub due_date: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateTaskInput {
    pub title: Option<String>,
    pub description_md: Option<String>,
    pub issue_type: Option<IssueType>,
    pub story_points: Option<Option<i32>>,
    pub status: Option<TaskStatus>,
    pub priority: Option<TaskPriority>,
    pub cycle_id: Option<Option<Uuid>>,
    pub assignee_id: Option<Uuid>,
    pub assignee_name: Option<String>,
    pub label_ids: Option<Vec<Uuid>>,
    pub due_date: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct MoveTaskInput {
    pub status: TaskStatus,
    pub position: i32,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateSubtaskInput {
    pub title: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ToggleSubtaskInput {
    pub is_completed: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateCommentInput {
    pub body_md: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateShortcutInput {
    pub project_id: Option<Uuid>,
    pub title: String,
    pub url: String,
    pub category: Option<ShortcutCategory>,
    pub description: Option<String>,
    pub is_pinned: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateShortcutInput {
    pub title: Option<String>,
    pub url: Option<String>,
    pub category: Option<ShortcutCategory>,
    pub description: Option<Option<String>>,
    pub is_pinned: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UploadStorageAssetInput {
    pub file_name: String,
    pub mime_type: String,
    pub folder: Option<String>,
    pub visibility: Option<String>,
    pub data_base64: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateVaultSecretInput {
    pub title: String,
    pub category: Option<String>,
    pub value: String,
    pub notes: Option<String>,
}

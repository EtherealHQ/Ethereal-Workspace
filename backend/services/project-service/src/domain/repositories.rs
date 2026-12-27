use crate::domain::entities::{
    ActivityItem, Comment, Cycle, Label, Project, Shortcut, StorageAsset, Subtask, Task,
    TaskFilter, VaultSecret,
};
use async_trait::async_trait;
use shared_kernel::{DomainError, SentEmailRecord};
use uuid::Uuid;

#[async_trait]
pub trait ProjectRepository: Send + Sync {
    // Projects
    async fn create_project(&self, project: Project) -> Result<Project, DomainError>;
    async fn find_project(
        &self,
        workspace_id: Uuid,
        project_id: Uuid,
    ) -> Result<Option<Project>, DomainError>;
    async fn list_projects(&self, workspace_id: Uuid) -> Result<Vec<Project>, DomainError>;
    async fn update_project(&self, project: Project) -> Result<Project, DomainError>;
    async fn delete_project(&self, workspace_id: Uuid, project_id: Uuid)
        -> Result<(), DomainError>;

    // Cycles
    async fn create_cycle(&self, cycle: Cycle) -> Result<Cycle, DomainError>;
    async fn find_cycle(
        &self,
        workspace_id: Uuid,
        cycle_id: Uuid,
    ) -> Result<Option<Cycle>, DomainError>;
    async fn update_cycle(&self, cycle: Cycle) -> Result<Cycle, DomainError>;
    async fn list_cycles(
        &self,
        workspace_id: Uuid,
        project_id: Uuid,
    ) -> Result<Vec<Cycle>, DomainError>;

    // Labels
    async fn create_label(&self, label: Label) -> Result<Label, DomainError>;
    async fn list_labels(&self, workspace_id: Uuid) -> Result<Vec<Label>, DomainError>;

    // Tasks
    async fn next_task_number(
        &self,
        workspace_id: Uuid,
        project_id: Uuid,
    ) -> Result<usize, DomainError>;
    async fn create_task(&self, task: Task) -> Result<Task, DomainError>;
    async fn find_task(
        &self,
        workspace_id: Uuid,
        task_id: Uuid,
    ) -> Result<Option<Task>, DomainError>;
    async fn list_tasks(
        &self,
        workspace_id: Uuid,
        filter: &TaskFilter,
    ) -> Result<Vec<Task>, DomainError>;
    async fn update_task(&self, task: Task) -> Result<Task, DomainError>;
    async fn delete_task(&self, workspace_id: Uuid, task_id: Uuid) -> Result<(), DomainError>;

    // Subtasks
    async fn create_subtask(&self, subtask: Subtask) -> Result<Subtask, DomainError>;
    async fn list_subtasks(&self, task_id: Uuid) -> Result<Vec<Subtask>, DomainError>;
    async fn toggle_subtask(
        &self,
        task_id: Uuid,
        subtask_id: Uuid,
        is_completed: bool,
    ) -> Result<Subtask, DomainError>;
    async fn delete_subtask(&self, task_id: Uuid, subtask_id: Uuid) -> Result<(), DomainError>;

    // Comments
    async fn create_comment(&self, comment: Comment) -> Result<Comment, DomainError>;
    async fn list_comments(&self, task_id: Uuid) -> Result<Vec<Comment>, DomainError>;

    // Activity
    async fn record_activity(&self, item: ActivityItem) -> Result<(), DomainError>;
    async fn list_recent_activity(
        &self,
        workspace_id: Uuid,
        limit: usize,
    ) -> Result<Vec<ActivityItem>, DomainError>;

    // Persistent Notifications
    async fn record_notification(&self, record: SentEmailRecord) -> Result<(), DomainError>;
    async fn list_notifications(
        &self,
        workspace_id: Uuid,
        limit: usize,
    ) -> Result<Vec<SentEmailRecord>, DomainError>;

    // Jira-style Project Shortcuts & Workspace Quick Links
    async fn create_shortcut(&self, shortcut: Shortcut) -> Result<Shortcut, DomainError>;
    async fn find_shortcut(
        &self,
        workspace_id: Uuid,
        shortcut_id: Uuid,
    ) -> Result<Option<Shortcut>, DomainError>;
    async fn list_shortcuts(
        &self,
        workspace_id: Uuid,
        project_id: Option<Uuid>,
        workspace_only: bool,
    ) -> Result<Vec<Shortcut>, DomainError>;
    async fn update_shortcut(&self, shortcut: Shortcut) -> Result<Shortcut, DomainError>;
    async fn delete_shortcut(
        &self,
        workspace_id: Uuid,
        shortcut_id: Uuid,
    ) -> Result<(), DomainError>;

    // Workspace Storage Assets (CDN Media/Covers & Private Files)
    async fn create_storage_asset(&self, asset: StorageAsset) -> Result<StorageAsset, DomainError>;
    async fn find_storage_asset(
        &self,
        workspace_id: Uuid,
        asset_id: Uuid,
    ) -> Result<Option<StorageAsset>, DomainError>;
    async fn list_storage_assets(
        &self,
        workspace_id: Uuid,
        folder: Option<&str>,
        include_private: bool,
    ) -> Result<Vec<StorageAsset>, DomainError>;
    async fn delete_storage_asset(
        &self,
        workspace_id: Uuid,
        asset_id: Uuid,
    ) -> Result<(), DomainError>;

    // Internal Encrypted Vault Secrets (Owner/Admin only)
    async fn create_vault_secret(&self, secret: VaultSecret) -> Result<VaultSecret, DomainError>;
    async fn find_vault_secret(
        &self,
        workspace_id: Uuid,
        secret_id: Uuid,
    ) -> Result<Option<VaultSecret>, DomainError>;
    async fn list_vault_secrets(&self, workspace_id: Uuid)
        -> Result<Vec<VaultSecret>, DomainError>;
    async fn delete_vault_secret(
        &self,
        workspace_id: Uuid,
        secret_id: Uuid,
    ) -> Result<(), DomainError>;
}

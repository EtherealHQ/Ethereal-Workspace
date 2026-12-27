use crate::application::dto::{
    CreateCommentInput, CreateCycleInput, CreateLabelInput, CreateProjectInput,
    CreateShortcutInput, CreateSubtaskInput, CreateTaskInput, CreateVaultSecretInput,
    MoveTaskInput, ToggleSubtaskInput, UpdateCycleInput, UpdateProjectInput, UpdateShortcutInput,
    UpdateTaskInput, UploadStorageAssetInput,
};
use crate::domain::{
    ActivityItem, Comment, Cycle, CycleStatus, DashboardKpis, DashboardSummary, IssueType, Label,
    Project, ProjectRepository, ProjectStatus, Shortcut, ShortcutCategory, StorageAsset, Subtask,
    Task, TaskDetailView, TaskFilter, TaskPriority, TaskStatus, VaultSecret, VaultSecretView,
};
use crate::infrastructure::{
    decode_base64_payload, sanitize_filename, SupabaseStorageClient, VaultCrypto, PRIVATE_BUCKET,
    PUBLIC_BUCKET,
};
use chrono::{Duration, Utc};
use shared_kernel::{
    DomainError, EmailMessage, EmailService, JwtService, RequestContext, SentEmailRecord,
};
use std::sync::Arc;
use uuid::Uuid;

#[derive(Clone)]
pub struct ProjectUseCases {
    repo: Arc<dyn ProjectRepository>,
    jwt: JwtService,
    email: EmailService,
    storage: SupabaseStorageClient,
    vault_crypto: VaultCrypto,
}

impl ProjectUseCases {
    pub fn new(repo: Arc<dyn ProjectRepository>, jwt: JwtService) -> Self {
        Self {
            repo,
            jwt,
            email: EmailService::from_env(),
            storage: SupabaseStorageClient::from_env(),
            vault_crypto: VaultCrypto::from_env(),
        }
    }

    pub async fn list_notifications(
        &self,
        ctx: &RequestContext,
    ) -> Result<Vec<SentEmailRecord>, DomainError> {
        let mut persisted = self.repo.list_notifications(ctx.workspace_id, 40).await?;
        if persisted.is_empty() {
            persisted = self.email.list_for_workspace(ctx.workspace_id, 40);
        }
        Ok(persisted)
    }

    pub async fn send_notification_email(
        &self,
        ctx: &RequestContext,
        to: String,
        subject: String,
        body_text: String,
        event_type: Option<String>,
    ) -> Result<SentEmailRecord, DomainError> {
        Self::require_write(ctx)?;
        if !to.contains('@') {
            return Err(DomainError::Validation(
                "Valid recipient email is required".into(),
            ));
        }
        if subject.trim().is_empty() {
            return Err(DomainError::Validation("Email subject is required".into()));
        }
        let rec = self
            .email
            .send(EmailMessage {
                workspace_id: ctx.workspace_id,
                to: to.trim().to_string(),
                subject: subject.trim().to_string(),
                body_text,
                event_type: event_type
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| "manual_notification".into()),
            })
            .await;
        let _ = self.repo.record_notification(rec.clone()).await;
        Ok(rec)
    }

    pub fn jwt_service(&self) -> &JwtService {
        &self.jwt
    }

    fn require_write(ctx: &RequestContext) -> Result<(), DomainError> {
        if !ctx.role.can_write_content() {
            return Err(DomainError::Forbidden(
                "Guest members have read-only access".into(),
            ));
        }
        Ok(())
    }

    fn actor_display(ctx: &RequestContext) -> String {
        if !ctx.email.is_empty() {
            ctx.email.clone()
        } else {
            "Workspace Member".to_string()
        }
    }

    // --- Projects ---

    pub async fn list_projects(&self, ctx: &RequestContext) -> Result<Vec<Project>, DomainError> {
        self.repo.list_projects(ctx.workspace_id).await
    }

    pub async fn get_project(
        &self,
        ctx: &RequestContext,
        project_id: Uuid,
    ) -> Result<Project, DomainError> {
        self.repo
            .find_project(ctx.workspace_id, project_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Project not found".into()))
    }

    pub async fn create_project(
        &self,
        ctx: &RequestContext,
        input: CreateProjectInput,
    ) -> Result<Project, DomainError> {
        Self::require_write(ctx)?;
        let name = input.name.trim().to_string();
        let key = input.key.trim().to_ascii_uppercase();
        if name.is_empty() {
            return Err(DomainError::Validation("Project name is required".into()));
        }
        if key.len() < 2 || key.len() > 8 || !key.chars().all(|c| c.is_ascii_alphanumeric()) {
            return Err(DomainError::Validation(
                "Project key must be 2-8 alphanumeric characters (e.g. ETH, CORE)".into(),
            ));
        }

        let now = Utc::now();
        let project = self
            .repo
            .create_project(Project {
                id: Uuid::new_v4(),
                workspace_id: ctx.workspace_id,
                key,
                name: name.clone(),
                description: input.description.unwrap_or_default(),
                status: ProjectStatus::Active,
                icon: input.icon.unwrap_or_else(|| "folder-kanban".into()),
                color: input.color.unwrap_or_else(|| "#6366f1".into()),
                lead_id: input.lead_id.or(Some(ctx.user_id)),
                created_by: ctx.user_id,
                created_at: now,
                updated_at: now,
            })
            .await?;

        let _ = self
            .repo
            .record_activity(ActivityItem {
                id: Uuid::new_v4(),
                workspace_id: ctx.workspace_id,
                actor_id: ctx.user_id,
                actor_name: Self::actor_display(ctx),
                action: "created project".into(),
                target_type: "project".into(),
                target_id: project.id,
                target_title: project.name.clone(),
                created_at: now,
            })
            .await;

        Ok(project)
    }

    pub async fn update_project(
        &self,
        ctx: &RequestContext,
        project_id: Uuid,
        input: UpdateProjectInput,
    ) -> Result<Project, DomainError> {
        Self::require_write(ctx)?;
        let mut project = self.get_project(ctx, project_id).await?;
        if let Some(name) = input.name {
            let trimmed = name.trim();
            if trimmed.is_empty() {
                return Err(DomainError::Validation(
                    "Project name cannot be empty".into(),
                ));
            }
            project.name = trimmed.to_string();
        }
        if let Some(desc) = input.description {
            project.description = desc;
        }
        if let Some(status) = input.status {
            project.status = status;
        }
        if let Some(icon) = input.icon {
            project.icon = icon;
        }
        if let Some(color) = input.color {
            project.color = color;
        }
        if let Some(lead_id) = input.lead_id {
            project.lead_id = Some(lead_id);
        }
        project.updated_at = Utc::now();
        self.repo.update_project(project).await
    }

    pub async fn delete_project(
        &self,
        ctx: &RequestContext,
        project_id: Uuid,
    ) -> Result<(), DomainError> {
        Self::require_write(ctx)?;
        self.repo.delete_project(ctx.workspace_id, project_id).await
    }

    // --- Cycles ---

    pub async fn list_cycles(
        &self,
        ctx: &RequestContext,
        project_id: Uuid,
    ) -> Result<Vec<Cycle>, DomainError> {
        self.get_project(ctx, project_id).await?;
        self.repo.list_cycles(ctx.workspace_id, project_id).await
    }

    pub async fn create_cycle(
        &self,
        ctx: &RequestContext,
        project_id: Uuid,
        input: CreateCycleInput,
    ) -> Result<Cycle, DomainError> {
        Self::require_write(ctx)?;
        if !ctx.role.can_manage_sprints() {
            return Err(DomainError::Forbidden(
                "Only Owner, Admin, or Project Manager can manage sprints".into(),
            ));
        }
        self.get_project(ctx, project_id).await?;
        if input.name.trim().is_empty() {
            return Err(DomainError::Validation("Cycle name is required".into()));
        }
        if input.end_date < input.start_date {
            return Err(DomainError::Validation(
                "Cycle end_date must be on or after start_date".into(),
            ));
        }

        self.repo
            .create_cycle(Cycle {
                id: Uuid::new_v4(),
                workspace_id: ctx.workspace_id,
                project_id,
                name: input.name.trim().to_string(),
                start_date: input.start_date,
                end_date: input.end_date,
                status: input.status.unwrap_or(CycleStatus::Planned),
                created_at: Utc::now(),
            })
            .await
    }

    pub async fn update_cycle(
        &self,
        ctx: &RequestContext,
        project_id: Uuid,
        cycle_id: Uuid,
        input: UpdateCycleInput,
    ) -> Result<Cycle, DomainError> {
        Self::require_write(ctx)?;
        if !ctx.role.can_manage_sprints() {
            return Err(DomainError::Forbidden(
                "Only Owner, Admin, or Project Manager can manage sprints".into(),
            ));
        }
        self.get_project(ctx, project_id).await?;
        let mut cycle = self
            .repo
            .find_cycle(ctx.workspace_id, cycle_id)
            .await?
            .filter(|c| c.project_id == project_id)
            .ok_or_else(|| DomainError::NotFound("Sprint / cycle not found".into()))?;

        let prev_status = cycle.status;
        if let Some(name) = input.name {
            let trimmed = name.trim();
            if trimmed.is_empty() {
                return Err(DomainError::Validation("Cycle name cannot be empty".into()));
            }
            cycle.name = trimmed.to_string();
        }
        if let Some(sd) = input.start_date {
            cycle.start_date = sd;
        }
        if let Some(ed) = input.end_date {
            cycle.end_date = ed;
        }
        if cycle.end_date < cycle.start_date {
            return Err(DomainError::Validation(
                "Cycle end_date must be on or after start_date".into(),
            ));
        }
        if let Some(status) = input.status {
            cycle.status = status;
        }

        let updated = self.repo.update_cycle(cycle).await?;

        if prev_status != updated.status {
            let _ = self
                .email
                .send(EmailMessage {
                    workspace_id: ctx.workspace_id,
                    to: Self::actor_display(ctx),
                    subject: format!("Sprint '{}' is now {}", updated.name, updated.status),
                    body_text: format!(
                        "{} updated sprint '{}' ({} to {}) to status '{}'.",
                        Self::actor_display(ctx),
                        updated.name,
                        updated.start_date,
                        updated.end_date,
                        updated.status
                    ),
                    event_type: "sprint_status_changed".into(),
                })
                .await;
        }

        // Jira Sprint Completion: roll unfinished issues back to Backlog (cycle_id = None)
        if prev_status != CycleStatus::Completed && updated.status == CycleStatus::Completed {
            let sprint_tasks = self
                .repo
                .list_tasks(
                    ctx.workspace_id,
                    &TaskFilter {
                        project_id: Some(project_id),
                        cycle_id: Some(cycle_id),
                        ..TaskFilter::default()
                    },
                )
                .await?;
            for mut task in sprint_tasks {
                if task.status != TaskStatus::Done {
                    task.cycle_id = None;
                    task.updated_at = Utc::now();
                    let _ = self.repo.update_task(task).await;
                }
            }
        }

        Ok(updated)
    }

    // --- Labels ---

    pub async fn list_labels(&self, ctx: &RequestContext) -> Result<Vec<Label>, DomainError> {
        self.repo.list_labels(ctx.workspace_id).await
    }

    pub async fn create_label(
        &self,
        ctx: &RequestContext,
        input: CreateLabelInput,
    ) -> Result<Label, DomainError> {
        Self::require_write(ctx)?;
        let name = input.name.trim().to_string();
        if name.is_empty() {
            return Err(DomainError::Validation("Label name is required".into()));
        }
        self.repo
            .create_label(Label {
                id: Uuid::new_v4(),
                workspace_id: ctx.workspace_id,
                name,
                color: input.color.unwrap_or_else(|| "#71717a".into()),
                created_at: Utc::now(),
            })
            .await
    }

    // --- Tasks & Kanban ---

    pub async fn list_tasks(
        &self,
        ctx: &RequestContext,
        filter: TaskFilter,
    ) -> Result<Vec<Task>, DomainError> {
        self.repo.list_tasks(ctx.workspace_id, &filter).await
    }

    pub async fn get_task_detail(
        &self,
        ctx: &RequestContext,
        task_id: Uuid,
    ) -> Result<TaskDetailView, DomainError> {
        let task = self
            .repo
            .find_task(ctx.workspace_id, task_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Task not found".into()))?;
        let subtasks = self.repo.list_subtasks(task.id).await?;
        let comments = self.repo.list_comments(task.id).await?;
        let all_labels = self.repo.list_labels(ctx.workspace_id).await?;
        let labels = all_labels
            .into_iter()
            .filter(|l| task.label_ids.contains(&l.id))
            .collect();

        Ok(TaskDetailView {
            task,
            subtasks,
            comments,
            labels,
        })
    }

    pub async fn create_task(
        &self,
        ctx: &RequestContext,
        input: CreateTaskInput,
    ) -> Result<Task, DomainError> {
        Self::require_write(ctx)?;
        let title = input.title.trim().to_string();
        if title.is_empty() {
            return Err(DomainError::Validation("Task title is required".into()));
        }
        let project = self.get_project(ctx, input.project_id).await?;
        let seq = self
            .repo
            .next_task_number(ctx.workspace_id, project.id)
            .await?;
        let identifier = format!("{}-{seq}", project.key);
        let status = input.status.unwrap_or(TaskStatus::Todo);
        let now = Utc::now();

        if let Some(pts) = input.story_points {
            if !(0..=100).contains(&pts) {
                return Err(DomainError::Validation(
                    "Story points must be between 0 and 100".into(),
                ));
            }
        }

        let task = self
            .repo
            .create_task(Task {
                id: Uuid::new_v4(),
                workspace_id: ctx.workspace_id,
                project_id: project.id,
                cycle_id: input.cycle_id,
                identifier: identifier.clone(),
                title: title.clone(),
                description_md: input.description_md.unwrap_or_default(),
                issue_type: input.issue_type.unwrap_or(IssueType::Task),
                story_points: input.story_points,
                status,
                priority: input.priority.unwrap_or(TaskPriority::Medium),
                position: (seq as i32) * 1000,
                assignee_id: input.assignee_id,
                assignee_name: input.assignee_name,
                reporter_id: ctx.user_id,
                label_ids: input.label_ids.unwrap_or_default(),
                due_date: input.due_date,
                completed_at: if status == TaskStatus::Done {
                    Some(now)
                } else {
                    None
                },
                created_at: now,
                updated_at: now,
            })
            .await?;

        let _ = self
            .repo
            .record_activity(ActivityItem {
                id: Uuid::new_v4(),
                workspace_id: ctx.workspace_id,
                actor_id: ctx.user_id,
                actor_name: Self::actor_display(ctx),
                action: format!("created task {identifier}"),
                target_type: "task".into(),
                target_id: task.id,
                target_title: title,
                created_at: now,
            })
            .await;

        if let Some(ref assignee) = task.assignee_name {
            let _ = self
                .email
                .send(EmailMessage {
                    workspace_id: ctx.workspace_id,
                    to: format!(
                        "{}@workspace.local",
                        assignee.to_ascii_lowercase().replace(' ', ".")
                    ),
                    subject: format!("[{}] Assigned to you: {}", task.identifier, task.title),
                    body_text: format!(
                        "{} assigned issue {} ({}) to {} with priority {}.",
                        Self::actor_display(ctx),
                        task.identifier,
                        task.title,
                        assignee,
                        task.priority
                    ),
                    event_type: "issue_assigned".into(),
                })
                .await;
        }

        Ok(task)
    }

    pub async fn update_task(
        &self,
        ctx: &RequestContext,
        task_id: Uuid,
        input: UpdateTaskInput,
    ) -> Result<Task, DomainError> {
        Self::require_write(ctx)?;
        let mut task = self
            .repo
            .find_task(ctx.workspace_id, task_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Task not found".into()))?;

        let now = Utc::now();
        if let Some(title) = input.title {
            let trimmed = title.trim();
            if trimmed.is_empty() {
                return Err(DomainError::Validation("Task title cannot be empty".into()));
            }
            task.title = trimmed.to_string();
        }
        if let Some(desc) = input.description_md {
            task.description_md = desc;
        }
        if let Some(issue_type) = input.issue_type {
            task.issue_type = issue_type;
        }
        if let Some(story_points) = input.story_points {
            if let Some(pts) = story_points {
                if !(0..=100).contains(&pts) {
                    return Err(DomainError::Validation(
                        "Story points must be between 0 and 100".into(),
                    ));
                }
            }
            task.story_points = story_points;
        }
        if let Some(status) = input.status {
            if status == TaskStatus::Done && task.completed_at.is_none() {
                task.completed_at = Some(now);
            } else if status != TaskStatus::Done {
                task.completed_at = None;
            }
            task.status = status;
        }
        if let Some(priority) = input.priority {
            task.priority = priority;
        }
        if let Some(cycle_id) = input.cycle_id {
            task.cycle_id = cycle_id;
        }
        if let Some(assignee_id) = input.assignee_id {
            task.assignee_id = Some(assignee_id);
        }
        if let Some(assignee_name) = input.assignee_name {
            task.assignee_name = Some(assignee_name);
        }
        if let Some(label_ids) = input.label_ids {
            task.label_ids = label_ids;
        }
        if let Some(due_date) = input.due_date {
            task.due_date = Some(due_date);
        }
        task.updated_at = now;

        self.repo.update_task(task).await
    }

    pub async fn move_task(
        &self,
        ctx: &RequestContext,
        task_id: Uuid,
        input: MoveTaskInput,
    ) -> Result<Task, DomainError> {
        Self::require_write(ctx)?;
        let mut task = self
            .repo
            .find_task(ctx.workspace_id, task_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Task not found".into()))?;

        let prev_status = task.status;
        let now = Utc::now();
        task.status = input.status;
        task.position = input.position;
        if input.status == TaskStatus::Done && task.completed_at.is_none() {
            task.completed_at = Some(now);
        } else if input.status != TaskStatus::Done {
            task.completed_at = None;
        }
        task.updated_at = now;

        let updated = self.repo.update_task(task).await?;

        if prev_status != updated.status {
            let _ = self
                .repo
                .record_activity(ActivityItem {
                    id: Uuid::new_v4(),
                    workspace_id: ctx.workspace_id,
                    actor_id: ctx.user_id,
                    actor_name: Self::actor_display(ctx),
                    action: format!(
                        "moved {} from {} to {}",
                        updated.identifier, prev_status, updated.status
                    ),
                    target_type: "task".into(),
                    target_id: updated.id,
                    target_title: updated.title.clone(),
                    created_at: now,
                })
                .await;
        }

        Ok(updated)
    }

    pub async fn delete_task(
        &self,
        ctx: &RequestContext,
        task_id: Uuid,
    ) -> Result<(), DomainError> {
        Self::require_write(ctx)?;
        self.repo.delete_task(ctx.workspace_id, task_id).await
    }

    // --- Subtasks & Comments ---

    pub async fn create_subtask(
        &self,
        ctx: &RequestContext,
        task_id: Uuid,
        input: CreateSubtaskInput,
    ) -> Result<Subtask, DomainError> {
        Self::require_write(ctx)?;
        if input.title.trim().is_empty() {
            return Err(DomainError::Validation("Subtask title is required".into()));
        }
        self.repo
            .find_task(ctx.workspace_id, task_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Task not found".into()))?;

        let existing = self.repo.list_subtasks(task_id).await?;
        self.repo
            .create_subtask(Subtask {
                id: Uuid::new_v4(),
                task_id,
                title: input.title.trim().to_string(),
                is_completed: false,
                position: (existing.len() as i32 + 1) * 100,
                created_at: Utc::now(),
            })
            .await
    }

    pub async fn toggle_subtask(
        &self,
        ctx: &RequestContext,
        task_id: Uuid,
        subtask_id: Uuid,
        input: ToggleSubtaskInput,
    ) -> Result<Subtask, DomainError> {
        Self::require_write(ctx)?;
        self.repo
            .find_task(ctx.workspace_id, task_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Task not found".into()))?;
        self.repo
            .toggle_subtask(task_id, subtask_id, input.is_completed)
            .await
    }

    pub async fn delete_subtask(
        &self,
        ctx: &RequestContext,
        task_id: Uuid,
        subtask_id: Uuid,
    ) -> Result<(), DomainError> {
        Self::require_write(ctx)?;
        self.repo
            .find_task(ctx.workspace_id, task_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Task not found".into()))?;
        self.repo.delete_subtask(task_id, subtask_id).await
    }

    pub async fn add_comment(
        &self,
        ctx: &RequestContext,
        task_id: Uuid,
        input: CreateCommentInput,
    ) -> Result<Comment, DomainError> {
        Self::require_write(ctx)?;
        let body = input.body_md.trim().to_string();
        if body.is_empty() {
            return Err(DomainError::Validation("Comment body is required".into()));
        }
        let task = self
            .repo
            .find_task(ctx.workspace_id, task_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Task not found".into()))?;

        let now = Utc::now();
        let comment = self
            .repo
            .create_comment(Comment {
                id: Uuid::new_v4(),
                task_id: task.id,
                author_id: ctx.user_id,
                author_name: Self::actor_display(ctx),
                body_md: body,
                created_at: now,
            })
            .await?;

        let _ = self
            .repo
            .record_activity(ActivityItem {
                id: Uuid::new_v4(),
                workspace_id: ctx.workspace_id,
                actor_id: ctx.user_id,
                actor_name: Self::actor_display(ctx),
                action: format!("commented on {}", task.identifier),
                target_type: "task".into(),
                target_id: task.id,
                target_title: task.title.clone(),
                created_at: now,
            })
            .await;

        let _ = self
            .email
            .send(EmailMessage {
                workspace_id: ctx.workspace_id,
                to: task
                    .assignee_name
                    .as_deref()
                    .map(|n| {
                        format!(
                            "{}@workspace.local",
                            n.to_ascii_lowercase().replace(' ', ".")
                        )
                    })
                    .unwrap_or_else(|| Self::actor_display(ctx)),
                subject: format!("[{}] New comment on {}", task.identifier, task.title),
                body_text: format!(
                    "{} commented:\n\n{}",
                    Self::actor_display(ctx),
                    comment.body_md
                ),
                event_type: "issue_commented".into(),
            })
            .await;

        Ok(comment)
    }

    // --- Dashboard KPI Aggregation ---

    pub async fn get_dashboard_summary(
        &self,
        ctx: &RequestContext,
    ) -> Result<DashboardSummary, DomainError> {
        let default_filter = TaskFilter::default();
        let (projects, all_tasks, recent_activity) = tokio::try_join!(
            self.repo.list_projects(ctx.workspace_id),
            self.repo.list_tasks(ctx.workspace_id, &default_filter),
            self.repo.list_recent_activity(ctx.workspace_id, 15),
        )?;

        let active_projects = projects
            .iter()
            .filter(|p| p.status == ProjectStatus::Active)
            .count();
        let tasks_in_progress = all_tasks
            .iter()
            .filter(|t| t.status == TaskStatus::InProgress)
            .count();
        let week_ago = Utc::now() - Duration::days(7);
        let completed_this_week = all_tasks
            .iter()
            .filter(|t| {
                t.status == TaskStatus::Done
                    && t.completed_at.map(|c| c >= week_ago).unwrap_or(false)
            })
            .count();

        let my_tasks: Vec<Task> = all_tasks
            .iter()
            .filter(|t| t.assignee_id == Some(ctx.user_id) && t.status != TaskStatus::Done)
            .take(10)
            .cloned()
            .collect();

        let mut upcoming_deadlines: Vec<Task> = all_tasks
            .iter()
            .filter(|t| t.due_date.is_some() && t.status != TaskStatus::Done)
            .cloned()
            .collect();
        upcoming_deadlines.sort_by_key(|t| t.due_date);
        upcoming_deadlines.truncate(8);

        Ok(DashboardSummary {
            kpis: DashboardKpis {
                active_projects,
                tasks_in_progress,
                completed_this_week,
                total_tasks: all_tasks.len(),
            },
            my_tasks,
            upcoming_deadlines,
            recent_activity,
        })
    }

    // --- Jira-style Project Shortcuts & Workspace Quick Links ---

    fn validate_shortcut_url(raw: &str) -> Result<String, DomainError> {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            return Err(DomainError::Validation("Shortcut URL is required".into()));
        }
        let lower = trimmed.to_ascii_lowercase();
        if !lower.starts_with("https://") && !lower.starts_with("http://") {
            return Err(DomainError::Validation(
                "Shortcut URL must start with https:// or http://".into(),
            ));
        }
        Ok(trimmed.to_string())
    }

    pub async fn list_shortcuts(
        &self,
        ctx: &RequestContext,
        project_id: Option<Uuid>,
        workspace_only: bool,
    ) -> Result<Vec<Shortcut>, DomainError> {
        self.repo
            .list_shortcuts(ctx.workspace_id, project_id, workspace_only)
            .await
    }

    pub async fn create_shortcut(
        &self,
        ctx: &RequestContext,
        input: CreateShortcutInput,
    ) -> Result<Shortcut, DomainError> {
        if !ctx.role.can_write_content() {
            return Err(DomainError::Forbidden(
                "Viewer role cannot manage shortcuts".into(),
            ));
        }
        let title = input.title.trim();
        if title.is_empty() {
            return Err(DomainError::Validation("Shortcut title is required".into()));
        }
        let url = Self::validate_shortcut_url(&input.url)?;
        if let Some(pid) = input.project_id {
            self.repo
                .find_project(ctx.workspace_id, pid)
                .await?
                .ok_or_else(|| DomainError::NotFound("Project not found".into()))?;
        }
        let now = Utc::now();
        let shortcut = Shortcut {
            id: Uuid::new_v4(),
            workspace_id: ctx.workspace_id,
            project_id: input.project_id,
            title: title.to_string(),
            url,
            category: input.category.unwrap_or(ShortcutCategory::Custom),
            description: input
                .description
                .map(|d| d.trim().to_string())
                .filter(|d| !d.is_empty()),
            is_pinned: input.is_pinned.unwrap_or(false),
            created_by: ctx.user_id,
            created_at: now,
            updated_at: now,
        };
        let created = self.repo.create_shortcut(shortcut).await?;
        let _ = self
            .repo
            .record_activity(ActivityItem {
                id: Uuid::new_v4(),
                workspace_id: ctx.workspace_id,
                actor_id: ctx.user_id,
                actor_name: Self::actor_display(ctx),
                action: "added shortcut".into(),
                target_type: "shortcut".into(),
                target_id: created.id,
                target_title: created.title.clone(),
                created_at: now,
            })
            .await;
        Ok(created)
    }

    pub async fn update_shortcut(
        &self,
        ctx: &RequestContext,
        shortcut_id: Uuid,
        input: UpdateShortcutInput,
    ) -> Result<Shortcut, DomainError> {
        if !ctx.role.can_write_content() {
            return Err(DomainError::Forbidden(
                "Viewer role cannot manage shortcuts".into(),
            ));
        }
        let mut existing = self
            .repo
            .find_shortcut(ctx.workspace_id, shortcut_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Shortcut not found".into()))?;
        if let Some(title) = input.title {
            let trimmed = title.trim();
            if trimmed.is_empty() {
                return Err(DomainError::Validation(
                    "Shortcut title cannot be empty".into(),
                ));
            }
            existing.title = trimmed.to_string();
        }
        if let Some(url) = input.url {
            existing.url = Self::validate_shortcut_url(&url)?;
        }
        if let Some(cat) = input.category {
            existing.category = cat;
        }
        if let Some(desc) = input.description {
            existing.description = desc.map(|d| d.trim().to_string()).filter(|d| !d.is_empty());
        }
        if let Some(pinned) = input.is_pinned {
            existing.is_pinned = pinned;
        }
        existing.updated_at = Utc::now();
        self.repo.update_shortcut(existing).await
    }

    pub async fn delete_shortcut(
        &self,
        ctx: &RequestContext,
        shortcut_id: Uuid,
    ) -> Result<(), DomainError> {
        if !ctx.role.can_write_content() {
            return Err(DomainError::Forbidden(
                "Viewer role cannot delete shortcuts".into(),
            ));
        }
        self.repo
            .delete_shortcut(ctx.workspace_id, shortcut_id)
            .await
    }

    // --- Workspace Storage CDN & Confidential Private Files ---

    pub fn storage_configured(&self) -> bool {
        self.storage.is_configured()
    }

    pub async fn list_storage_assets(
        &self,
        ctx: &RequestContext,
        folder: Option<&str>,
    ) -> Result<Vec<StorageAsset>, DomainError> {
        let include_private = ctx.role.can_manage_workspace();
        if folder == Some("private") && !include_private {
            return Err(DomainError::Forbidden(
                "Only workspace Owners and Admins can access private vault files".into(),
            ));
        }
        self.repo
            .list_storage_assets(ctx.workspace_id, folder, include_private)
            .await
    }

    pub async fn upload_storage_asset(
        &self,
        ctx: &RequestContext,
        input: UploadStorageAssetInput,
    ) -> Result<StorageAsset, DomainError> {
        if !ctx.role.can_write_content() {
            return Err(DomainError::Forbidden(
                "Viewer role cannot upload files".into(),
            ));
        }
        let folder = match input
            .folder
            .as_deref()
            .unwrap_or("media")
            .to_ascii_lowercase()
            .as_str()
        {
            "covers" => "covers",
            "files" => "files",
            "private" => "private",
            _ => "media",
        }
        .to_string();

        let visibility = if folder == "private" || input.visibility.as_deref() == Some("private") {
            if !ctx.role.can_manage_workspace() {
                return Err(DomainError::Forbidden(
                    "Only workspace Owners and Admins can upload confidential vault files".into(),
                ));
            }
            "private".to_string()
        } else {
            "public".to_string()
        };

        let bytes = decode_base64_payload(&input.data_base64)?;
        let size_bytes = bytes.len() as i64;
        let safe_name = sanitize_filename(&input.file_name);
        let asset_id = Uuid::new_v4();
        let storage_path = format!("{}/{}/{}-{}", ctx.workspace_id, folder, asset_id, safe_name);
        let mime = input.mime_type.trim();
        let mime_type = if mime.is_empty() {
            "application/octet-stream".to_string()
        } else {
            mime.to_string()
        };

        let is_public = visibility == "public";
        let bucket = if is_public {
            PUBLIC_BUCKET
        } else {
            PRIVATE_BUCKET
        };

        let public_url = if ctx.is_sandbox && !self.storage.is_configured() {
            if is_public && mime_type.starts_with("image/") {
                Some(format!(
                    "data:{};base64,{}",
                    mime_type,
                    input
                        .data_base64
                        .split(";base64,")
                        .last()
                        .unwrap_or(&input.data_base64)
                ))
            } else {
                None
            }
        } else {
            self.storage
                .upload_object(bucket, is_public, &storage_path, &mime_type, bytes)
                .await?
        };

        let now = Utc::now();
        let asset = StorageAsset {
            id: asset_id,
            workspace_id: ctx.workspace_id,
            folder: folder.clone(),
            visibility,
            file_name: input.file_name.trim().to_string(),
            storage_path,
            public_url,
            mime_type,
            size_bytes,
            uploaded_by: ctx.user_id,
            uploaded_by_name: Self::actor_display(ctx),
            created_at: now,
        };
        let created = self.repo.create_storage_asset(asset).await?;
        let _ = self
            .repo
            .record_activity(ActivityItem {
                id: Uuid::new_v4(),
                workspace_id: ctx.workspace_id,
                actor_id: ctx.user_id,
                actor_name: Self::actor_display(ctx),
                action: format!("uploaded file to {folder}"),
                target_type: "storage".into(),
                target_id: created.id,
                target_title: created.file_name.clone(),
                created_at: now,
            })
            .await;
        Ok(created)
    }

    pub async fn sign_storage_asset(
        &self,
        ctx: &RequestContext,
        asset_id: Uuid,
    ) -> Result<String, DomainError> {
        let asset = self
            .repo
            .find_storage_asset(ctx.workspace_id, asset_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Storage asset not found".into()))?;
        if asset.visibility == "private" && !ctx.role.can_manage_workspace() {
            return Err(DomainError::Forbidden(
                "Only workspace Owners and Admins can access private vault files".into(),
            ));
        }
        if let Some(url) = asset.public_url {
            return Ok(url);
        }
        self.storage
            .create_signed_url(PRIVATE_BUCKET, &asset.storage_path, 60)
            .await
    }

    pub async fn delete_storage_asset(
        &self,
        ctx: &RequestContext,
        asset_id: Uuid,
    ) -> Result<(), DomainError> {
        if !ctx.role.can_write_content() {
            return Err(DomainError::Forbidden(
                "Viewer role cannot delete files".into(),
            ));
        }
        let asset = self
            .repo
            .find_storage_asset(ctx.workspace_id, asset_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Storage asset not found".into()))?;
        if asset.visibility == "private" && !ctx.role.can_manage_workspace() {
            return Err(DomainError::Forbidden(
                "Only workspace Owners and Admins can delete private vault files".into(),
            ));
        }
        let bucket = if asset.visibility == "public" {
            PUBLIC_BUCKET
        } else {
            PRIVATE_BUCKET
        };
        self.storage
            .delete_object(bucket, &asset.storage_path)
            .await;
        self.repo
            .delete_storage_asset(ctx.workspace_id, asset_id)
            .await
    }

    // --- Internal Encrypted Vault Secrets (AES-256-GCM, Owner/Admin only) ---

    pub async fn list_vault_secrets(
        &self,
        ctx: &RequestContext,
    ) -> Result<Vec<VaultSecretView>, DomainError> {
        if !ctx.role.can_manage_workspace() {
            return Err(DomainError::Forbidden(
                "Only workspace Owners and Admins can access Internal Vault secrets".into(),
            ));
        }
        let list = self.repo.list_vault_secrets(ctx.workspace_id).await?;
        Ok(list
            .into_iter()
            .map(|s| VaultSecretView {
                id: s.id,
                workspace_id: s.workspace_id,
                title: s.title,
                category: s.category,
                masked_value: "••••••••••••••••".to_string(),
                notes: s.notes,
                created_by: s.created_by,
                created_by_name: s.created_by_name,
                created_at: s.created_at,
                updated_at: s.updated_at,
            })
            .collect())
    }

    pub async fn create_vault_secret(
        &self,
        ctx: &RequestContext,
        input: CreateVaultSecretInput,
    ) -> Result<VaultSecretView, DomainError> {
        if !ctx.role.can_manage_workspace() {
            return Err(DomainError::Forbidden(
                "Only workspace Owners and Admins can create Internal Vault secrets".into(),
            ));
        }
        let title = input.title.trim();
        if title.is_empty() {
            return Err(DomainError::Validation("Secret title is required".into()));
        }
        if input.value.trim().is_empty() {
            return Err(DomainError::Validation("Secret value is required".into()));
        }
        let (ciphertext_b64, nonce_b64) = self.vault_crypto.encrypt(input.value.trim())?;
        let now = Utc::now();
        let secret = VaultSecret {
            id: Uuid::new_v4(),
            workspace_id: ctx.workspace_id,
            title: title.to_string(),
            category: input
                .category
                .as_deref()
                .unwrap_or("api_key")
                .trim()
                .to_ascii_lowercase(),
            ciphertext_b64,
            nonce_b64,
            notes: input
                .notes
                .map(|n| n.trim().to_string())
                .filter(|n| !n.is_empty()),
            created_by: ctx.user_id,
            created_by_name: Self::actor_display(ctx),
            created_at: now,
            updated_at: now,
        };
        let created = self.repo.create_vault_secret(secret).await?;
        let _ = self
            .repo
            .record_activity(ActivityItem {
                id: Uuid::new_v4(),
                workspace_id: ctx.workspace_id,
                actor_id: ctx.user_id,
                actor_name: Self::actor_display(ctx),
                action: "stored encrypted secret".into(),
                target_type: "vault".into(),
                target_id: created.id,
                target_title: created.title.clone(),
                created_at: now,
            })
            .await;
        Ok(VaultSecretView {
            id: created.id,
            workspace_id: created.workspace_id,
            title: created.title,
            category: created.category,
            masked_value: "••••••••••••••••".to_string(),
            notes: created.notes,
            created_by: created.created_by,
            created_by_name: created.created_by_name,
            created_at: created.created_at,
            updated_at: created.updated_at,
        })
    }

    pub async fn reveal_vault_secret(
        &self,
        ctx: &RequestContext,
        secret_id: Uuid,
    ) -> Result<String, DomainError> {
        if !ctx.role.can_manage_workspace() {
            return Err(DomainError::Forbidden(
                "Only workspace Owners and Admins can reveal Internal Vault secrets".into(),
            ));
        }
        let secret = self
            .repo
            .find_vault_secret(ctx.workspace_id, secret_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Vault secret not found".into()))?;
        let plain = self
            .vault_crypto
            .decrypt(&secret.ciphertext_b64, &secret.nonce_b64)?;
        let _ = self
            .repo
            .record_activity(ActivityItem {
                id: Uuid::new_v4(),
                workspace_id: ctx.workspace_id,
                actor_id: ctx.user_id,
                actor_name: Self::actor_display(ctx),
                action: "revealed encrypted secret".into(),
                target_type: "vault".into(),
                target_id: secret.id,
                target_title: secret.title,
                created_at: Utc::now(),
            })
            .await;
        Ok(plain)
    }

    pub async fn delete_vault_secret(
        &self,
        ctx: &RequestContext,
        secret_id: Uuid,
    ) -> Result<(), DomainError> {
        if !ctx.role.can_manage_workspace() {
            return Err(DomainError::Forbidden(
                "Only workspace Owners and Admins can delete Internal Vault secrets".into(),
            ));
        }
        self.repo
            .delete_vault_secret(ctx.workspace_id, secret_id)
            .await
    }
}

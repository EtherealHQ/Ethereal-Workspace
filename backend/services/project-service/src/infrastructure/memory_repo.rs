use crate::domain::{
    ActivityItem, Comment, Cycle, Label, Project, ProjectRepository, Shortcut, StorageAsset,
    Subtask, Task, TaskFilter, VaultSecret,
};
use async_trait::async_trait;
use shared_kernel::{DomainError, SentEmailRecord};
use std::{collections::HashMap, sync::RwLock};
use uuid::Uuid;

#[derive(Default)]
struct Store {
    projects: HashMap<Uuid, Project>,
    cycles: HashMap<Uuid, Cycle>,
    labels: HashMap<Uuid, Label>,
    tasks: HashMap<Uuid, Task>,
    task_counters: HashMap<Uuid, usize>,
    subtasks: HashMap<Uuid, Subtask>,
    comments: Vec<Comment>,
    activities: Vec<ActivityItem>,
    notifications: Vec<SentEmailRecord>,
    shortcuts: HashMap<Uuid, Shortcut>,
    storage_assets: HashMap<Uuid, StorageAsset>,
    vault_secrets: HashMap<Uuid, VaultSecret>,
}

#[derive(Default)]
pub struct InMemoryProjectRepository {
    store: RwLock<Store>,
}

impl InMemoryProjectRepository {
    pub fn new() -> Self {
        Self::default()
    }
}

#[async_trait]
impl ProjectRepository for InMemoryProjectRepository {
    async fn create_project(&self, project: Project) -> Result<Project, DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        if g.projects
            .values()
            .any(|p| p.workspace_id == project.workspace_id && p.key == project.key)
        {
            return Err(DomainError::Conflict(format!(
                "Project key '{}' already exists in workspace",
                project.key
            )));
        }
        g.projects.insert(project.id, project.clone());
        Ok(project)
    }

    async fn find_project(
        &self,
        workspace_id: Uuid,
        project_id: Uuid,
    ) -> Result<Option<Project>, DomainError> {
        let g = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        Ok(g.projects
            .get(&project_id)
            .filter(|p| p.workspace_id == workspace_id)
            .cloned())
    }

    async fn list_projects(&self, workspace_id: Uuid) -> Result<Vec<Project>, DomainError> {
        let g = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let mut list: Vec<Project> = g
            .projects
            .values()
            .filter(|p| p.workspace_id == workspace_id)
            .cloned()
            .collect();
        list.sort_by_key(|p| p.created_at);
        Ok(list)
    }

    async fn update_project(&self, project: Project) -> Result<Project, DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        if !g.projects.contains_key(&project.id) {
            return Err(DomainError::NotFound("Project not found".into()));
        }
        g.projects.insert(project.id, project.clone());
        Ok(project)
    }

    async fn delete_project(
        &self,
        workspace_id: Uuid,
        project_id: Uuid,
    ) -> Result<(), DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let exists = g
            .projects
            .get(&project_id)
            .map(|p| p.workspace_id == workspace_id)
            .unwrap_or(false);
        if !exists {
            return Err(DomainError::NotFound("Project not found".into()));
        }
        g.projects.remove(&project_id);
        g.tasks.retain(|_, t| t.project_id != project_id);
        g.cycles.retain(|_, c| c.project_id != project_id);
        Ok(())
    }

    async fn create_cycle(&self, cycle: Cycle) -> Result<Cycle, DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        g.cycles.insert(cycle.id, cycle.clone());
        Ok(cycle)
    }

    async fn find_cycle(
        &self,
        workspace_id: Uuid,
        cycle_id: Uuid,
    ) -> Result<Option<Cycle>, DomainError> {
        let g = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        Ok(g.cycles
            .get(&cycle_id)
            .filter(|c| c.workspace_id == workspace_id)
            .cloned())
    }

    async fn update_cycle(&self, cycle: Cycle) -> Result<Cycle, DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        if !g.cycles.contains_key(&cycle.id) {
            return Err(DomainError::NotFound("Cycle not found".into()));
        }
        g.cycles.insert(cycle.id, cycle.clone());
        Ok(cycle)
    }

    async fn list_cycles(
        &self,
        workspace_id: Uuid,
        project_id: Uuid,
    ) -> Result<Vec<Cycle>, DomainError> {
        let g = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let mut list: Vec<Cycle> = g
            .cycles
            .values()
            .filter(|c| c.workspace_id == workspace_id && c.project_id == project_id)
            .cloned()
            .collect();
        list.sort_by_key(|c| c.start_date);
        Ok(list)
    }

    async fn create_label(&self, label: Label) -> Result<Label, DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        if g.labels.values().any(|l| {
            l.workspace_id == label.workspace_id && l.name.eq_ignore_ascii_case(&label.name)
        }) {
            return Err(DomainError::Conflict(format!(
                "Label '{}' already exists",
                label.name
            )));
        }
        g.labels.insert(label.id, label.clone());
        Ok(label)
    }

    async fn list_labels(&self, workspace_id: Uuid) -> Result<Vec<Label>, DomainError> {
        let g = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let mut list: Vec<Label> = g
            .labels
            .values()
            .filter(|l| l.workspace_id == workspace_id)
            .cloned()
            .collect();
        list.sort_by(|a, b| a.name.cmp(&b.name));
        Ok(list)
    }

    async fn next_task_number(
        &self,
        _workspace_id: Uuid,
        project_id: Uuid,
    ) -> Result<usize, DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let entry = g.task_counters.entry(project_id).or_insert(0);
        *entry += 1;
        Ok(*entry)
    }

    async fn create_task(&self, task: Task) -> Result<Task, DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        g.tasks.insert(task.id, task.clone());
        Ok(task)
    }

    async fn find_task(
        &self,
        workspace_id: Uuid,
        task_id: Uuid,
    ) -> Result<Option<Task>, DomainError> {
        let g = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        Ok(g.tasks
            .get(&task_id)
            .filter(|t| t.workspace_id == workspace_id)
            .cloned())
    }

    async fn list_tasks(
        &self,
        workspace_id: Uuid,
        filter: &TaskFilter,
    ) -> Result<Vec<Task>, DomainError> {
        let g = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let query_lower = filter.q.as_ref().map(|q| q.trim().to_ascii_lowercase());

        let mut list: Vec<Task> = g
            .tasks
            .values()
            .filter(|t| t.workspace_id == workspace_id)
            .filter(|t| {
                filter
                    .project_id
                    .map(|id| t.project_id == id)
                    .unwrap_or(true)
            })
            .filter(|t| {
                filter
                    .cycle_id
                    .map(|cid| t.cycle_id == Some(cid))
                    .unwrap_or(true)
            })
            .filter(|t| {
                filter
                    .issue_type
                    .map(|it| t.issue_type == it)
                    .unwrap_or(true)
            })
            .filter(|t| filter.status.map(|s| t.status == s).unwrap_or(true))
            .filter(|t| filter.priority.map(|p| t.priority == p).unwrap_or(true))
            .filter(|t| {
                filter
                    .assignee_id
                    .map(|a| t.assignee_id == Some(a))
                    .unwrap_or(true)
            })
            .filter(|t| {
                filter
                    .label_id
                    .map(|l| t.label_ids.contains(&l))
                    .unwrap_or(true)
            })
            .filter(|t| {
                if let Some(ref q) = query_lower {
                    if q.is_empty() {
                        return true;
                    }
                    t.title.to_ascii_lowercase().contains(q)
                        || t.identifier.to_ascii_lowercase().contains(q)
                        || t.description_md.to_ascii_lowercase().contains(q)
                } else {
                    true
                }
            })
            .cloned()
            .collect();
        list.sort_by_key(|t| (t.position, t.created_at));
        Ok(list)
    }

    async fn update_task(&self, task: Task) -> Result<Task, DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        if !g.tasks.contains_key(&task.id) {
            return Err(DomainError::NotFound("Task not found".into()));
        }
        g.tasks.insert(task.id, task.clone());
        Ok(task)
    }

    async fn delete_task(&self, workspace_id: Uuid, task_id: Uuid) -> Result<(), DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let exists = g
            .tasks
            .get(&task_id)
            .map(|t| t.workspace_id == workspace_id)
            .unwrap_or(false);
        if !exists {
            return Err(DomainError::NotFound("Task not found".into()));
        }
        g.tasks.remove(&task_id);
        g.subtasks.retain(|_, s| s.task_id != task_id);
        g.comments.retain(|c| c.task_id != task_id);
        Ok(())
    }

    async fn create_subtask(&self, subtask: Subtask) -> Result<Subtask, DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        g.subtasks.insert(subtask.id, subtask.clone());
        Ok(subtask)
    }

    async fn list_subtasks(&self, task_id: Uuid) -> Result<Vec<Subtask>, DomainError> {
        let g = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let mut list: Vec<Subtask> = g
            .subtasks
            .values()
            .filter(|s| s.task_id == task_id)
            .cloned()
            .collect();
        list.sort_by_key(|s| (s.position, s.created_at));
        Ok(list)
    }

    async fn toggle_subtask(
        &self,
        task_id: Uuid,
        subtask_id: Uuid,
        is_completed: bool,
    ) -> Result<Subtask, DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let sub = g
            .subtasks
            .get_mut(&subtask_id)
            .filter(|s| s.task_id == task_id)
            .ok_or_else(|| DomainError::NotFound("Subtask not found".into()))?;
        sub.is_completed = is_completed;
        Ok(sub.clone())
    }

    async fn delete_subtask(&self, task_id: Uuid, subtask_id: Uuid) -> Result<(), DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let matches = g
            .subtasks
            .get(&subtask_id)
            .map(|s| s.task_id == task_id)
            .unwrap_or(false);
        if !matches {
            return Err(DomainError::NotFound("Subtask not found".into()));
        }
        g.subtasks.remove(&subtask_id);
        Ok(())
    }

    async fn create_comment(&self, comment: Comment) -> Result<Comment, DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        g.comments.push(comment.clone());
        Ok(comment)
    }

    async fn list_comments(&self, task_id: Uuid) -> Result<Vec<Comment>, DomainError> {
        let g = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let mut list: Vec<Comment> = g
            .comments
            .iter()
            .filter(|c| c.task_id == task_id)
            .cloned()
            .collect();
        list.sort_by_key(|c| c.created_at);
        Ok(list)
    }

    async fn record_activity(&self, item: ActivityItem) -> Result<(), DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        g.activities.push(item);
        Ok(())
    }

    async fn list_recent_activity(
        &self,
        workspace_id: Uuid,
        limit: usize,
    ) -> Result<Vec<ActivityItem>, DomainError> {
        let g = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let mut list: Vec<ActivityItem> = g
            .activities
            .iter()
            .filter(|a| a.workspace_id == workspace_id)
            .cloned()
            .collect();
        list.sort_by_key(|a| std::cmp::Reverse(a.created_at));
        list.truncate(limit);
        Ok(list)
    }

    async fn record_notification(&self, record: SentEmailRecord) -> Result<(), DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        g.notifications.push(record);
        Ok(())
    }

    async fn list_notifications(
        &self,
        workspace_id: Uuid,
        limit: usize,
    ) -> Result<Vec<SentEmailRecord>, DomainError> {
        let g = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let mut list: Vec<SentEmailRecord> = g
            .notifications
            .iter()
            .filter(|n| n.workspace_id == workspace_id)
            .cloned()
            .collect();
        list.sort_by_key(|n| std::cmp::Reverse(n.sent_at));
        list.truncate(limit);
        Ok(list)
    }

    async fn create_shortcut(&self, shortcut: Shortcut) -> Result<Shortcut, DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        g.shortcuts.insert(shortcut.id, shortcut.clone());
        Ok(shortcut)
    }

    async fn find_shortcut(
        &self,
        workspace_id: Uuid,
        shortcut_id: Uuid,
    ) -> Result<Option<Shortcut>, DomainError> {
        let g = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        Ok(g.shortcuts
            .get(&shortcut_id)
            .filter(|s| s.workspace_id == workspace_id)
            .cloned())
    }

    async fn list_shortcuts(
        &self,
        workspace_id: Uuid,
        project_id: Option<Uuid>,
        workspace_only: bool,
    ) -> Result<Vec<Shortcut>, DomainError> {
        let g = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let mut list: Vec<Shortcut> = g
            .shortcuts
            .values()
            .filter(|s| {
                if s.workspace_id != workspace_id {
                    return false;
                }
                if let Some(pid) = project_id {
                    s.project_id == Some(pid)
                } else if workspace_only {
                    s.project_id.is_none()
                } else {
                    true
                }
            })
            .cloned()
            .collect();
        list.sort_by(|a, b| {
            b.is_pinned
                .cmp(&a.is_pinned)
                .then_with(|| a.created_at.cmp(&b.created_at))
        });
        Ok(list)
    }

    async fn update_shortcut(&self, shortcut: Shortcut) -> Result<Shortcut, DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        if !g.shortcuts.contains_key(&shortcut.id) {
            return Err(DomainError::NotFound("Shortcut not found".into()));
        }
        g.shortcuts.insert(shortcut.id, shortcut.clone());
        Ok(shortcut)
    }

    async fn delete_shortcut(
        &self,
        workspace_id: Uuid,
        shortcut_id: Uuid,
    ) -> Result<(), DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let matches = g
            .shortcuts
            .get(&shortcut_id)
            .map(|s| s.workspace_id == workspace_id)
            .unwrap_or(false);
        if !matches {
            return Err(DomainError::NotFound("Shortcut not found".into()));
        }
        g.shortcuts.remove(&shortcut_id);
        Ok(())
    }

    async fn create_storage_asset(&self, asset: StorageAsset) -> Result<StorageAsset, DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        g.storage_assets.insert(asset.id, asset.clone());
        Ok(asset)
    }

    async fn find_storage_asset(
        &self,
        workspace_id: Uuid,
        asset_id: Uuid,
    ) -> Result<Option<StorageAsset>, DomainError> {
        let g = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        Ok(g.storage_assets
            .get(&asset_id)
            .filter(|a| a.workspace_id == workspace_id)
            .cloned())
    }

    async fn list_storage_assets(
        &self,
        workspace_id: Uuid,
        folder: Option<&str>,
        include_private: bool,
    ) -> Result<Vec<StorageAsset>, DomainError> {
        let g = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let mut list: Vec<StorageAsset> = g
            .storage_assets
            .values()
            .filter(|a| {
                a.workspace_id == workspace_id
                    && (include_private || a.visibility != "private")
                    && folder.map(|f| a.folder == f).unwrap_or(true)
            })
            .cloned()
            .collect();
        list.sort_by_key(|a| std::cmp::Reverse(a.created_at));
        Ok(list)
    }

    async fn delete_storage_asset(
        &self,
        workspace_id: Uuid,
        asset_id: Uuid,
    ) -> Result<(), DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let matches = g
            .storage_assets
            .get(&asset_id)
            .map(|a| a.workspace_id == workspace_id)
            .unwrap_or(false);
        if !matches {
            return Err(DomainError::NotFound("Storage asset not found".into()));
        }
        g.storage_assets.remove(&asset_id);
        Ok(())
    }

    async fn create_vault_secret(&self, secret: VaultSecret) -> Result<VaultSecret, DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        g.vault_secrets.insert(secret.id, secret.clone());
        Ok(secret)
    }

    async fn find_vault_secret(
        &self,
        workspace_id: Uuid,
        secret_id: Uuid,
    ) -> Result<Option<VaultSecret>, DomainError> {
        let g = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        Ok(g.vault_secrets
            .get(&secret_id)
            .filter(|s| s.workspace_id == workspace_id)
            .cloned())
    }

    async fn list_vault_secrets(
        &self,
        workspace_id: Uuid,
    ) -> Result<Vec<VaultSecret>, DomainError> {
        let g = self
            .store
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let mut list: Vec<VaultSecret> = g
            .vault_secrets
            .values()
            .filter(|s| s.workspace_id == workspace_id)
            .cloned()
            .collect();
        list.sort_by_key(|s| std::cmp::Reverse(s.created_at));
        Ok(list)
    }

    async fn delete_vault_secret(
        &self,
        workspace_id: Uuid,
        secret_id: Uuid,
    ) -> Result<(), DomainError> {
        let mut g = self
            .store
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let matches = g
            .vault_secrets
            .get(&secret_id)
            .map(|s| s.workspace_id == workspace_id)
            .unwrap_or(false);
        if !matches {
            return Err(DomainError::NotFound("Vault secret not found".into()));
        }
        g.vault_secrets.remove(&secret_id);
        Ok(())
    }
}

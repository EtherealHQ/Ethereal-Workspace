use crate::domain::{
    ActivityItem, Comment, Cycle, CycleStatus, IssueType, Label, Project, ProjectRepository,
    ProjectStatus, Shortcut, ShortcutCategory, StorageAsset, Subtask, Task, TaskFilter,
    TaskPriority, TaskStatus, VaultSecret,
};
use async_trait::async_trait;
use shared_kernel::{DomainError, SentEmailRecord};
use sqlx::{PgPool, Row};
use std::str::FromStr;
use uuid::Uuid;

#[derive(Clone)]
pub struct PostgresProjectRepository {
    pool: PgPool,
}

impl PostgresProjectRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    async fn sync_label_ids(&self, task_id: Uuid, label_ids: &[Uuid]) -> Result<(), DomainError> {
        sqlx::query("DELETE FROM projects.task_labels WHERE task_id = $1")
            .bind(task_id)
            .persistent(false)
            .execute(&self.pool)
            .await
            .map_err(map_sqlx_err)?;

        for label_id in label_ids {
            sqlx::query(
                "INSERT INTO projects.task_labels (task_id, label_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
            )
            .bind(task_id)
            .bind(label_id)
            .persistent(false).execute(&self.pool)
            .await
            .map_err(map_sqlx_err)?;
        }
        Ok(())
    }
}

fn map_sqlx_err(err: sqlx::Error) -> DomainError {
    if let sqlx::Error::Database(ref db_err) = err {
        if db_err.code().as_deref() == Some("23505") {
            return DomainError::Conflict(db_err.message().to_string());
        }
    }
    DomainError::Internal(format!("Database error: {err}"))
}

fn row_to_project(row: &sqlx::postgres::PgRow) -> Result<Project, DomainError> {
    let status_str: String = row.try_get("status").map_err(map_sqlx_err)?;
    Ok(Project {
        id: row.try_get("id").map_err(map_sqlx_err)?,
        workspace_id: row.try_get("workspace_id").map_err(map_sqlx_err)?,
        key: row.try_get("key").map_err(map_sqlx_err)?,
        name: row.try_get("name").map_err(map_sqlx_err)?,
        description: row.try_get("description").map_err(map_sqlx_err)?,
        status: ProjectStatus::from_str(&status_str)?,
        icon: row.try_get("icon").map_err(map_sqlx_err)?,
        color: row.try_get("color").map_err(map_sqlx_err)?,
        lead_id: row.try_get("lead_id").map_err(map_sqlx_err)?,
        created_by: row.try_get("created_by").map_err(map_sqlx_err)?,
        created_at: row.try_get("created_at").map_err(map_sqlx_err)?,
        updated_at: row.try_get("updated_at").map_err(map_sqlx_err)?,
    })
}

fn row_to_task(row: &sqlx::postgres::PgRow, label_ids: Vec<Uuid>) -> Result<Task, DomainError> {
    let status_str: String = row.try_get("status").map_err(map_sqlx_err)?;
    let priority_str: String = row.try_get("priority").map_err(map_sqlx_err)?;
    let issue_type_str: String = row.try_get("issue_type").map_err(map_sqlx_err)?;
    Ok(Task {
        id: row.try_get("id").map_err(map_sqlx_err)?,
        workspace_id: row.try_get("workspace_id").map_err(map_sqlx_err)?,
        project_id: row.try_get("project_id").map_err(map_sqlx_err)?,
        cycle_id: row.try_get("cycle_id").map_err(map_sqlx_err)?,
        identifier: row.try_get("identifier").map_err(map_sqlx_err)?,
        title: row.try_get("title").map_err(map_sqlx_err)?,
        description_md: row.try_get("description_md").map_err(map_sqlx_err)?,
        issue_type: IssueType::from_str(&issue_type_str)?,
        story_points: row.try_get("story_points").map_err(map_sqlx_err)?,
        status: TaskStatus::from_str(&status_str)?,
        priority: TaskPriority::from_str(&priority_str)?,
        position: row.try_get("position").map_err(map_sqlx_err)?,
        assignee_id: row.try_get("assignee_id").map_err(map_sqlx_err)?,
        assignee_name: row.try_get("assignee_name").map_err(map_sqlx_err)?,
        reporter_id: row.try_get("reporter_id").map_err(map_sqlx_err)?,
        label_ids,
        due_date: row.try_get("due_date").map_err(map_sqlx_err)?,
        completed_at: row.try_get("completed_at").map_err(map_sqlx_err)?,
        created_at: row.try_get("created_at").map_err(map_sqlx_err)?,
        updated_at: row.try_get("updated_at").map_err(map_sqlx_err)?,
    })
}

#[async_trait]
impl ProjectRepository for PostgresProjectRepository {
    async fn create_project(&self, project: Project) -> Result<Project, DomainError> {
        let row = sqlx::query(
            r#"
            INSERT INTO projects.projects (id, workspace_id, key, name, description, status, icon, color, lead_id, created_by, created_at, updated_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
            RETURNING id, workspace_id, key, name, description, status, icon, color, lead_id, created_by, created_at, updated_at
            "#,
        )
        .bind(project.id)
        .bind(project.workspace_id)
        .bind(&project.key)
        .bind(&project.name)
        .bind(&project.description)
        .bind(project.status.to_string())
        .bind(&project.icon)
        .bind(&project.color)
        .bind(project.lead_id)
        .bind(project.created_by)
        .bind(project.created_at)
        .bind(project.updated_at)
        .persistent(false).fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        row_to_project(&row)
    }

    async fn find_project(
        &self,
        workspace_id: Uuid,
        project_id: Uuid,
    ) -> Result<Option<Project>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, workspace_id, key, name, description, status, icon, color, lead_id, created_by, created_at, updated_at
            FROM projects.projects
            WHERE workspace_id = $1 AND id = $2
            "#,
        )
        .bind(workspace_id)
        .bind(project_id)
        .persistent(false).fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        row.as_ref().map(row_to_project).transpose()
    }

    async fn list_projects(&self, workspace_id: Uuid) -> Result<Vec<Project>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT id, workspace_id, key, name, description, status, icon, color, lead_id, created_by, created_at, updated_at
            FROM projects.projects
            WHERE workspace_id = $1
            ORDER BY created_at ASC
            "#,
        )
        .bind(workspace_id)
        .persistent(false).fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        rows.iter().map(row_to_project).collect()
    }

    async fn update_project(&self, project: Project) -> Result<Project, DomainError> {
        let row = sqlx::query(
            r#"
            UPDATE projects.projects
            SET name = $3, description = $4, status = $5, icon = $6, color = $7, lead_id = $8, updated_at = $9
            WHERE workspace_id = $1 AND id = $2
            RETURNING id, workspace_id, key, name, description, status, icon, color, lead_id, created_by, created_at, updated_at
            "#,
        )
        .bind(project.workspace_id)
        .bind(project.id)
        .bind(&project.name)
        .bind(&project.description)
        .bind(project.status.to_string())
        .bind(&project.icon)
        .bind(&project.color)
        .bind(project.lead_id)
        .bind(project.updated_at)
        .persistent(false).fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?
        .ok_or_else(|| DomainError::NotFound("Project not found".into()))?;
        row_to_project(&row)
    }

    async fn delete_project(
        &self,
        workspace_id: Uuid,
        project_id: Uuid,
    ) -> Result<(), DomainError> {
        let res = sqlx::query("DELETE FROM projects.projects WHERE workspace_id = $1 AND id = $2")
            .bind(workspace_id)
            .bind(project_id)
            .persistent(false)
            .execute(&self.pool)
            .await
            .map_err(map_sqlx_err)?;
        if res.rows_affected() == 0 {
            return Err(DomainError::NotFound("Project not found".into()));
        }
        Ok(())
    }

    async fn create_cycle(&self, cycle: Cycle) -> Result<Cycle, DomainError> {
        sqlx::query(
            r#"
            INSERT INTO projects.cycles (id, workspace_id, project_id, name, start_date, end_date, status, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            "#,
        )
        .bind(cycle.id)
        .bind(cycle.workspace_id)
        .bind(cycle.project_id)
        .bind(&cycle.name)
        .bind(cycle.start_date)
        .bind(cycle.end_date)
        .bind(cycle.status.to_string())
        .bind(cycle.created_at)
        .persistent(false).execute(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        Ok(cycle)
    }

    async fn find_cycle(
        &self,
        workspace_id: Uuid,
        cycle_id: Uuid,
    ) -> Result<Option<Cycle>, DomainError> {
        let row = sqlx::query(
            "SELECT id, workspace_id, project_id, name, start_date, end_date, status, created_at FROM projects.cycles WHERE workspace_id = $1 AND id = $2",
        )
        .bind(workspace_id)
        .bind(cycle_id)
        .persistent(false).fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        match row {
            Some(r) => {
                let status_str: String = r.try_get("status").map_err(map_sqlx_err)?;
                Ok(Some(Cycle {
                    id: r.try_get("id").map_err(map_sqlx_err)?,
                    workspace_id: r.try_get("workspace_id").map_err(map_sqlx_err)?,
                    project_id: r.try_get("project_id").map_err(map_sqlx_err)?,
                    name: r.try_get("name").map_err(map_sqlx_err)?,
                    start_date: r.try_get("start_date").map_err(map_sqlx_err)?,
                    end_date: r.try_get("end_date").map_err(map_sqlx_err)?,
                    status: CycleStatus::from_str(&status_str)?,
                    created_at: r.try_get("created_at").map_err(map_sqlx_err)?,
                }))
            }
            None => Ok(None),
        }
    }

    async fn update_cycle(&self, cycle: Cycle) -> Result<Cycle, DomainError> {
        let res = sqlx::query(
            r#"
            UPDATE projects.cycles
            SET name = $3, start_date = $4, end_date = $5, status = $6
            WHERE workspace_id = $1 AND id = $2
            "#,
        )
        .bind(cycle.workspace_id)
        .bind(cycle.id)
        .bind(&cycle.name)
        .bind(cycle.start_date)
        .bind(cycle.end_date)
        .bind(cycle.status.to_string())
        .persistent(false)
        .execute(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        if res.rows_affected() == 0 {
            return Err(DomainError::NotFound("Cycle not found".into()));
        }
        Ok(cycle)
    }

    async fn list_cycles(
        &self,
        workspace_id: Uuid,
        project_id: Uuid,
    ) -> Result<Vec<Cycle>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT id, workspace_id, project_id, name, start_date, end_date, status, created_at
            FROM projects.cycles
            WHERE workspace_id = $1 AND project_id = $2
            ORDER BY start_date ASC
            "#,
        )
        .bind(workspace_id)
        .bind(project_id)
        .persistent(false)
        .fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        let mut out = Vec::with_capacity(rows.len());
        for row in rows {
            let status_str: String = row.try_get("status").map_err(map_sqlx_err)?;
            out.push(Cycle {
                id: row.try_get("id").map_err(map_sqlx_err)?,
                workspace_id: row.try_get("workspace_id").map_err(map_sqlx_err)?,
                project_id: row.try_get("project_id").map_err(map_sqlx_err)?,
                name: row.try_get("name").map_err(map_sqlx_err)?,
                start_date: row.try_get("start_date").map_err(map_sqlx_err)?,
                end_date: row.try_get("end_date").map_err(map_sqlx_err)?,
                status: CycleStatus::from_str(&status_str)?,
                created_at: row.try_get("created_at").map_err(map_sqlx_err)?,
            });
        }
        Ok(out)
    }

    async fn create_label(&self, label: Label) -> Result<Label, DomainError> {
        sqlx::query(
            "INSERT INTO projects.labels (id, workspace_id, name, color, created_at) VALUES ($1, $2, $3, $4, $5)",
        )
        .bind(label.id)
        .bind(label.workspace_id)
        .bind(&label.name)
        .bind(&label.color)
        .bind(label.created_at)
        .persistent(false).execute(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        Ok(label)
    }

    async fn list_labels(&self, workspace_id: Uuid) -> Result<Vec<Label>, DomainError> {
        let rows = sqlx::query(
            "SELECT id, workspace_id, name, color, created_at FROM projects.labels WHERE workspace_id = $1 ORDER BY name ASC",
        )
        .bind(workspace_id)
        .persistent(false).fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        let mut out = Vec::with_capacity(rows.len());
        for row in rows {
            out.push(Label {
                id: row.try_get("id").map_err(map_sqlx_err)?,
                workspace_id: row.try_get("workspace_id").map_err(map_sqlx_err)?,
                name: row.try_get("name").map_err(map_sqlx_err)?,
                color: row.try_get("color").map_err(map_sqlx_err)?,
                created_at: row.try_get("created_at").map_err(map_sqlx_err)?,
            });
        }
        Ok(out)
    }

    async fn next_task_number(
        &self,
        workspace_id: Uuid,
        project_id: Uuid,
    ) -> Result<usize, DomainError> {
        let row = sqlx::query(
            "SELECT COUNT(*)::bigint AS cnt FROM projects.tasks WHERE workspace_id = $1 AND project_id = $2",
        )
        .bind(workspace_id)
        .bind(project_id)
        .persistent(false).fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        let cnt: i64 = row.try_get("cnt").map_err(map_sqlx_err)?;
        Ok((cnt as usize) + 1)
    }

    async fn create_task(&self, task: Task) -> Result<Task, DomainError> {
        sqlx::query(
            r#"
            INSERT INTO projects.tasks (
                id, workspace_id, project_id, cycle_id, identifier, title, description_md,
                issue_type, story_points, status, priority, position, assignee_id, assignee_name,
                reporter_id, due_date, completed_at, created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
            "#,
        )
        .bind(task.id)
        .bind(task.workspace_id)
        .bind(task.project_id)
        .bind(task.cycle_id)
        .bind(&task.identifier)
        .bind(&task.title)
        .bind(&task.description_md)
        .bind(task.issue_type.to_string())
        .bind(task.story_points)
        .bind(task.status.to_string())
        .bind(task.priority.to_string())
        .bind(task.position)
        .bind(task.assignee_id)
        .bind(&task.assignee_name)
        .bind(task.reporter_id)
        .bind(task.due_date)
        .bind(task.completed_at)
        .bind(task.created_at)
        .bind(task.updated_at)
        .persistent(false).execute(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        self.sync_label_ids(task.id, &task.label_ids).await?;
        Ok(task)
    }

    async fn find_task(
        &self,
        workspace_id: Uuid,
        task_id: Uuid,
    ) -> Result<Option<Task>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT t.id, t.workspace_id, t.project_id, t.cycle_id, t.identifier, t.title, t.description_md,
                   t.issue_type, t.story_points, t.status, t.priority, t.position, t.assignee_id, t.assignee_name,
                   t.reporter_id, t.due_date, t.completed_at, t.created_at, t.updated_at,
                   COALESCE(
                       ARRAY(SELECT tl.label_id FROM projects.task_labels tl WHERE tl.task_id = t.id),
                       '{}'::uuid[]
                   ) AS label_ids
            FROM projects.tasks t
            WHERE t.workspace_id = $1 AND t.id = $2
            "#,
        )
        .bind(workspace_id)
        .bind(task_id)
        .persistent(false)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        match row {
            Some(r) => {
                let labels: Vec<Uuid> = r.try_get("label_ids").map_err(map_sqlx_err)?;
                Ok(Some(row_to_task(&r, labels)?))
            }
            None => Ok(None),
        }
    }

    async fn list_tasks(
        &self,
        workspace_id: Uuid,
        filter: &TaskFilter,
    ) -> Result<Vec<Task>, DomainError> {
        let status_str = filter.status.map(|s| s.to_string());
        let priority_str = filter.priority.map(|p| p.to_string());
        let issue_type_str = filter.issue_type.map(|it| it.to_string());
        let search_pattern = filter
            .q
            .as_ref()
            .map(|q| q.trim())
            .filter(|q| !q.is_empty())
            .map(|q| format!("%{q}%"));

        let rows = sqlx::query(
            r#"
            SELECT t.id, t.workspace_id, t.project_id, t.cycle_id, t.identifier, t.title, t.description_md,
                   t.issue_type, t.story_points, t.status, t.priority, t.position, t.assignee_id, t.assignee_name,
                   t.reporter_id, t.due_date, t.completed_at, t.created_at, t.updated_at,
                   COALESCE(
                       ARRAY(SELECT tl.label_id FROM projects.task_labels tl WHERE tl.task_id = t.id),
                       '{}'::uuid[]
                   ) AS label_ids
            FROM projects.tasks t
            WHERE t.workspace_id = $1
              AND ($2::uuid IS NULL OR t.project_id = $2)
              AND ($3::uuid IS NULL OR t.cycle_id = $3)
              AND ($4::text IS NULL OR t.issue_type = $4)
              AND ($5::text IS NULL OR t.status = $5)
              AND ($6::text IS NULL OR t.priority = $6)
              AND ($7::uuid IS NULL OR t.assignee_id = $7)
              AND ($8::text IS NULL OR t.title ILIKE $8 OR t.identifier ILIKE $8 OR t.description_md ILIKE $8)
            ORDER BY t.position ASC, t.created_at ASC
            "#,
        )
        .bind(workspace_id)
        .bind(filter.project_id)
        .bind(filter.cycle_id)
        .bind(issue_type_str)
        .bind(status_str)
        .bind(priority_str)
        .bind(filter.assignee_id)
        .bind(search_pattern)
        .persistent(false)
        .fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        let mut tasks = Vec::with_capacity(rows.len());
        for row in &rows {
            let labels: Vec<Uuid> = row.try_get("label_ids").map_err(map_sqlx_err)?;
            if let Some(req_label) = filter.label_id {
                if !labels.contains(&req_label) {
                    continue;
                }
            }
            tasks.push(row_to_task(row, labels)?);
        }
        Ok(tasks)
    }

    async fn update_task(&self, task: Task) -> Result<Task, DomainError> {
        let res = sqlx::query(
            r#"
            UPDATE projects.tasks
            SET cycle_id = $3, title = $4, description_md = $5, issue_type = $6, story_points = $7,
                status = $8, priority = $9, position = $10, assignee_id = $11, assignee_name = $12,
                due_date = $13, completed_at = $14, updated_at = $15
            WHERE workspace_id = $1 AND id = $2
            "#,
        )
        .bind(task.workspace_id)
        .bind(task.id)
        .bind(task.cycle_id)
        .bind(&task.title)
        .bind(&task.description_md)
        .bind(task.issue_type.to_string())
        .bind(task.story_points)
        .bind(task.status.to_string())
        .bind(task.priority.to_string())
        .bind(task.position)
        .bind(task.assignee_id)
        .bind(&task.assignee_name)
        .bind(task.due_date)
        .bind(task.completed_at)
        .bind(task.updated_at)
        .persistent(false)
        .execute(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        if res.rows_affected() == 0 {
            return Err(DomainError::NotFound("Task not found".into()));
        }
        self.sync_label_ids(task.id, &task.label_ids).await?;
        Ok(task)
    }

    async fn delete_task(&self, workspace_id: Uuid, task_id: Uuid) -> Result<(), DomainError> {
        let res = sqlx::query("DELETE FROM projects.tasks WHERE workspace_id = $1 AND id = $2")
            .bind(workspace_id)
            .bind(task_id)
            .persistent(false)
            .execute(&self.pool)
            .await
            .map_err(map_sqlx_err)?;
        if res.rows_affected() == 0 {
            return Err(DomainError::NotFound("Task not found".into()));
        }
        Ok(())
    }

    async fn create_subtask(&self, subtask: Subtask) -> Result<Subtask, DomainError> {
        sqlx::query(
            "INSERT INTO projects.subtasks (id, task_id, title, is_completed, position, created_at) VALUES ($1, $2, $3, $4, $5, $6)",
        )
        .bind(subtask.id)
        .bind(subtask.task_id)
        .bind(&subtask.title)
        .bind(subtask.is_completed)
        .bind(subtask.position)
        .bind(subtask.created_at)
        .persistent(false).execute(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        Ok(subtask)
    }

    async fn list_subtasks(&self, task_id: Uuid) -> Result<Vec<Subtask>, DomainError> {
        let rows = sqlx::query(
            "SELECT id, task_id, title, is_completed, position, created_at FROM projects.subtasks WHERE task_id = $1 ORDER BY position ASC, created_at ASC",
        )
        .bind(task_id)
        .persistent(false).fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        let mut out = Vec::with_capacity(rows.len());
        for row in rows {
            out.push(Subtask {
                id: row.try_get("id").map_err(map_sqlx_err)?,
                task_id: row.try_get("task_id").map_err(map_sqlx_err)?,
                title: row.try_get("title").map_err(map_sqlx_err)?,
                is_completed: row.try_get("is_completed").map_err(map_sqlx_err)?,
                position: row.try_get("position").map_err(map_sqlx_err)?,
                created_at: row.try_get("created_at").map_err(map_sqlx_err)?,
            });
        }
        Ok(out)
    }

    async fn toggle_subtask(
        &self,
        task_id: Uuid,
        subtask_id: Uuid,
        is_completed: bool,
    ) -> Result<Subtask, DomainError> {
        let row = sqlx::query(
            r#"
            UPDATE projects.subtasks
            SET is_completed = $3
            WHERE task_id = $1 AND id = $2
            RETURNING id, task_id, title, is_completed, position, created_at
            "#,
        )
        .bind(task_id)
        .bind(subtask_id)
        .bind(is_completed)
        .persistent(false)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?
        .ok_or_else(|| DomainError::NotFound("Subtask not found".into()))?;

        Ok(Subtask {
            id: row.try_get("id").map_err(map_sqlx_err)?,
            task_id: row.try_get("task_id").map_err(map_sqlx_err)?,
            title: row.try_get("title").map_err(map_sqlx_err)?,
            is_completed: row.try_get("is_completed").map_err(map_sqlx_err)?,
            position: row.try_get("position").map_err(map_sqlx_err)?,
            created_at: row.try_get("created_at").map_err(map_sqlx_err)?,
        })
    }

    async fn delete_subtask(&self, task_id: Uuid, subtask_id: Uuid) -> Result<(), DomainError> {
        let res = sqlx::query("DELETE FROM projects.subtasks WHERE task_id = $1 AND id = $2")
            .bind(task_id)
            .bind(subtask_id)
            .persistent(false)
            .execute(&self.pool)
            .await
            .map_err(map_sqlx_err)?;
        if res.rows_affected() == 0 {
            return Err(DomainError::NotFound("Subtask not found".into()));
        }
        Ok(())
    }

    async fn create_comment(&self, comment: Comment) -> Result<Comment, DomainError> {
        sqlx::query(
            "INSERT INTO projects.comments (id, task_id, author_id, author_name, body_md, created_at) VALUES ($1, $2, $3, $4, $5, $6)",
        )
        .bind(comment.id)
        .bind(comment.task_id)
        .bind(comment.author_id)
        .bind(&comment.author_name)
        .bind(&comment.body_md)
        .bind(comment.created_at)
        .persistent(false).execute(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        Ok(comment)
    }

    async fn list_comments(&self, task_id: Uuid) -> Result<Vec<Comment>, DomainError> {
        let rows = sqlx::query(
            "SELECT id, task_id, author_id, author_name, body_md, created_at FROM projects.comments WHERE task_id = $1 ORDER BY created_at ASC",
        )
        .bind(task_id)
        .persistent(false).fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        let mut out = Vec::with_capacity(rows.len());
        for row in rows {
            out.push(Comment {
                id: row.try_get("id").map_err(map_sqlx_err)?,
                task_id: row.try_get("task_id").map_err(map_sqlx_err)?,
                author_id: row.try_get("author_id").map_err(map_sqlx_err)?,
                author_name: row.try_get("author_name").map_err(map_sqlx_err)?,
                body_md: row.try_get("body_md").map_err(map_sqlx_err)?,
                created_at: row.try_get("created_at").map_err(map_sqlx_err)?,
            });
        }
        Ok(out)
    }

    async fn record_activity(&self, item: ActivityItem) -> Result<(), DomainError> {
        sqlx::query(
            r#"
            INSERT INTO projects.activity_log (id, workspace_id, actor_id, actor_name, action, target_type, target_id, target_title, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            "#,
        )
        .bind(item.id)
        .bind(item.workspace_id)
        .bind(item.actor_id)
        .bind(&item.actor_name)
        .bind(&item.action)
        .bind(&item.target_type)
        .bind(item.target_id)
        .bind(&item.target_title)
        .bind(item.created_at)
        .persistent(false).execute(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        Ok(())
    }

    async fn list_recent_activity(
        &self,
        workspace_id: Uuid,
        limit: usize,
    ) -> Result<Vec<ActivityItem>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT id, workspace_id, actor_id, actor_name, action, target_type, target_id, target_title, created_at
            FROM projects.activity_log
            WHERE workspace_id = $1
            ORDER BY created_at DESC
            LIMIT $2
            "#,
        )
        .bind(workspace_id)
        .bind(limit as i64)
        .persistent(false).fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        let mut out = Vec::with_capacity(rows.len());
        for row in rows {
            out.push(ActivityItem {
                id: row.try_get("id").map_err(map_sqlx_err)?,
                workspace_id: row.try_get("workspace_id").map_err(map_sqlx_err)?,
                actor_id: row.try_get("actor_id").map_err(map_sqlx_err)?,
                actor_name: row.try_get("actor_name").map_err(map_sqlx_err)?,
                action: row.try_get("action").map_err(map_sqlx_err)?,
                target_type: row.try_get("target_type").map_err(map_sqlx_err)?,
                target_id: row.try_get("target_id").map_err(map_sqlx_err)?,
                target_title: row.try_get("target_title").map_err(map_sqlx_err)?,
                created_at: row.try_get("created_at").map_err(map_sqlx_err)?,
            });
        }
        Ok(out)
    }

    async fn record_notification(&self, record: SentEmailRecord) -> Result<(), DomainError> {
        sqlx::query(
            r#"
            INSERT INTO projects.notifications
                (id, workspace_id, to_email, subject, body, event_type, delivery_status, provider_id, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            "#,
        )
        .bind(record.id)
        .bind(record.workspace_id)
        .bind(&record.to)
        .bind(&record.subject)
        .bind(&record.body_text)
        .bind(&record.event_type)
        .bind(&record.status)
        .bind(&record.provider)
        .bind(record.sent_at)
        .persistent(false).execute(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        Ok(())
    }

    async fn list_notifications(
        &self,
        workspace_id: Uuid,
        limit: usize,
    ) -> Result<Vec<SentEmailRecord>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT id, workspace_id, to_email, subject, body, event_type, delivery_status, provider_id, created_at
            FROM projects.notifications
            WHERE workspace_id = $1
            ORDER BY created_at DESC
            LIMIT $2
            "#,
        )
        .bind(workspace_id)
        .bind(limit as i64)
        .persistent(false).fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        let mut out = Vec::with_capacity(rows.len());
        for row in rows {
            out.push(SentEmailRecord {
                id: row.try_get("id").map_err(map_sqlx_err)?,
                workspace_id: row.try_get("workspace_id").map_err(map_sqlx_err)?,
                to: row.try_get("to_email").map_err(map_sqlx_err)?,
                subject: row.try_get("subject").map_err(map_sqlx_err)?,
                body_text: row.try_get("body").map_err(map_sqlx_err)?,
                event_type: row.try_get("event_type").map_err(map_sqlx_err)?,
                status: row.try_get("delivery_status").map_err(map_sqlx_err)?,
                provider: row
                    .try_get::<Option<String>, _>("provider_id")
                    .map_err(map_sqlx_err)?
                    .unwrap_or_else(|| "sandbox-outbox".to_string()),
                sent_at: row.try_get("created_at").map_err(map_sqlx_err)?,
            });
        }
        Ok(out)
    }

    async fn create_shortcut(&self, shortcut: Shortcut) -> Result<Shortcut, DomainError> {
        sqlx::query(
            r#"
            INSERT INTO projects.shortcuts
                (id, workspace_id, project_id, title, url, category, description, is_pinned, created_by, created_at, updated_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            "#,
        )
        .bind(shortcut.id)
        .bind(shortcut.workspace_id)
        .bind(shortcut.project_id)
        .bind(&shortcut.title)
        .bind(&shortcut.url)
        .bind(shortcut.category.to_string())
        .bind(&shortcut.description)
        .bind(shortcut.is_pinned)
        .bind(shortcut.created_by)
        .bind(shortcut.created_at)
        .bind(shortcut.updated_at)
        .persistent(false)
        .execute(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        Ok(shortcut)
    }

    async fn find_shortcut(
        &self,
        workspace_id: Uuid,
        shortcut_id: Uuid,
    ) -> Result<Option<Shortcut>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, workspace_id, project_id, title, url, category, description, is_pinned, created_by, created_at, updated_at
            FROM projects.shortcuts
            WHERE workspace_id = $1 AND id = $2
            "#,
        )
        .bind(workspace_id)
        .bind(shortcut_id)
        .persistent(false)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        row.map(row_to_shortcut).transpose()
    }

    async fn list_shortcuts(
        &self,
        workspace_id: Uuid,
        project_id: Option<Uuid>,
        workspace_only: bool,
    ) -> Result<Vec<Shortcut>, DomainError> {
        let rows = if let Some(pid) = project_id {
            sqlx::query(
                r#"
                SELECT id, workspace_id, project_id, title, url, category, description, is_pinned, created_by, created_at, updated_at
                FROM projects.shortcuts
                WHERE workspace_id = $1 AND project_id = $2
                ORDER BY is_pinned DESC, created_at ASC
                "#,
            )
            .bind(workspace_id)
            .bind(pid)
            .persistent(false)
            .fetch_all(&self.pool)
            .await
            .map_err(map_sqlx_err)?
        } else if workspace_only {
            sqlx::query(
                r#"
                SELECT id, workspace_id, project_id, title, url, category, description, is_pinned, created_by, created_at, updated_at
                FROM projects.shortcuts
                WHERE workspace_id = $1 AND project_id IS NULL
                ORDER BY is_pinned DESC, created_at ASC
                "#,
            )
            .bind(workspace_id)
            .persistent(false)
            .fetch_all(&self.pool)
            .await
            .map_err(map_sqlx_err)?
        } else {
            sqlx::query(
                r#"
                SELECT id, workspace_id, project_id, title, url, category, description, is_pinned, created_by, created_at, updated_at
                FROM projects.shortcuts
                WHERE workspace_id = $1
                ORDER BY is_pinned DESC, created_at ASC
                "#,
            )
            .bind(workspace_id)
            .persistent(false)
            .fetch_all(&self.pool)
            .await
            .map_err(map_sqlx_err)?
        };

        rows.into_iter().map(row_to_shortcut).collect()
    }

    async fn update_shortcut(&self, shortcut: Shortcut) -> Result<Shortcut, DomainError> {
        let res = sqlx::query(
            r#"
            UPDATE projects.shortcuts
            SET title = $3, url = $4, category = $5, description = $6, is_pinned = $7, updated_at = $8
            WHERE workspace_id = $1 AND id = $2
            "#,
        )
        .bind(shortcut.workspace_id)
        .bind(shortcut.id)
        .bind(&shortcut.title)
        .bind(&shortcut.url)
        .bind(shortcut.category.to_string())
        .bind(&shortcut.description)
        .bind(shortcut.is_pinned)
        .bind(shortcut.updated_at)
        .persistent(false)
        .execute(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        if res.rows_affected() == 0 {
            return Err(DomainError::NotFound("Shortcut not found".into()));
        }
        Ok(shortcut)
    }

    async fn delete_shortcut(
        &self,
        workspace_id: Uuid,
        shortcut_id: Uuid,
    ) -> Result<(), DomainError> {
        let res = sqlx::query("DELETE FROM projects.shortcuts WHERE workspace_id = $1 AND id = $2")
            .bind(workspace_id)
            .bind(shortcut_id)
            .persistent(false)
            .execute(&self.pool)
            .await
            .map_err(map_sqlx_err)?;
        if res.rows_affected() == 0 {
            return Err(DomainError::NotFound("Shortcut not found".into()));
        }
        Ok(())
    }

    async fn create_storage_asset(&self, asset: StorageAsset) -> Result<StorageAsset, DomainError> {
        sqlx::query(
            r#"
            INSERT INTO projects.storage_assets
                (id, workspace_id, folder, visibility, file_name, storage_path, public_url, mime_type, size_bytes, uploaded_by, uploaded_by_name, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
            "#,
        )
        .bind(asset.id)
        .bind(asset.workspace_id)
        .bind(&asset.folder)
        .bind(&asset.visibility)
        .bind(&asset.file_name)
        .bind(&asset.storage_path)
        .bind(&asset.public_url)
        .bind(&asset.mime_type)
        .bind(asset.size_bytes)
        .bind(asset.uploaded_by)
        .bind(&asset.uploaded_by_name)
        .bind(asset.created_at)
        .persistent(false)
        .execute(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        Ok(asset)
    }

    async fn find_storage_asset(
        &self,
        workspace_id: Uuid,
        asset_id: Uuid,
    ) -> Result<Option<StorageAsset>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, workspace_id, folder, visibility, file_name, storage_path, public_url, mime_type, size_bytes, uploaded_by, uploaded_by_name, created_at
            FROM projects.storage_assets
            WHERE workspace_id = $1 AND id = $2
            "#,
        )
        .bind(workspace_id)
        .bind(asset_id)
        .persistent(false)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        row.map(row_to_storage_asset).transpose()
    }

    async fn list_storage_assets(
        &self,
        workspace_id: Uuid,
        folder: Option<&str>,
        include_private: bool,
    ) -> Result<Vec<StorageAsset>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT id, workspace_id, folder, visibility, file_name, storage_path, public_url, mime_type, size_bytes, uploaded_by, uploaded_by_name, created_at
            FROM projects.storage_assets
            WHERE workspace_id = $1
              AND ($2::text IS NULL OR folder = $2)
              AND ($3::bool OR visibility <> 'private')
            ORDER BY created_at DESC
            "#,
        )
        .bind(workspace_id)
        .bind(folder)
        .bind(include_private)
        .persistent(false)
        .fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        rows.into_iter().map(row_to_storage_asset).collect()
    }

    async fn delete_storage_asset(
        &self,
        workspace_id: Uuid,
        asset_id: Uuid,
    ) -> Result<(), DomainError> {
        let res =
            sqlx::query("DELETE FROM projects.storage_assets WHERE workspace_id = $1 AND id = $2")
                .bind(workspace_id)
                .bind(asset_id)
                .persistent(false)
                .execute(&self.pool)
                .await
                .map_err(map_sqlx_err)?;
        if res.rows_affected() == 0 {
            return Err(DomainError::NotFound("Storage asset not found".into()));
        }
        Ok(())
    }

    async fn create_vault_secret(&self, secret: VaultSecret) -> Result<VaultSecret, DomainError> {
        sqlx::query(
            r#"
            INSERT INTO projects.vault_secrets
                (id, workspace_id, title, category, ciphertext_b64, nonce_b64, notes, created_by, created_by_name, created_at, updated_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            "#,
        )
        .bind(secret.id)
        .bind(secret.workspace_id)
        .bind(&secret.title)
        .bind(&secret.category)
        .bind(&secret.ciphertext_b64)
        .bind(&secret.nonce_b64)
        .bind(&secret.notes)
        .bind(secret.created_by)
        .bind(&secret.created_by_name)
        .bind(secret.created_at)
        .bind(secret.updated_at)
        .persistent(false)
        .execute(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        Ok(secret)
    }

    async fn find_vault_secret(
        &self,
        workspace_id: Uuid,
        secret_id: Uuid,
    ) -> Result<Option<VaultSecret>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, workspace_id, title, category, ciphertext_b64, nonce_b64, notes, created_by, created_by_name, created_at, updated_at
            FROM projects.vault_secrets
            WHERE workspace_id = $1 AND id = $2
            "#,
        )
        .bind(workspace_id)
        .bind(secret_id)
        .persistent(false)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        row.map(row_to_vault_secret).transpose()
    }

    async fn list_vault_secrets(
        &self,
        workspace_id: Uuid,
    ) -> Result<Vec<VaultSecret>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT id, workspace_id, title, category, ciphertext_b64, nonce_b64, notes, created_by, created_by_name, created_at, updated_at
            FROM projects.vault_secrets
            WHERE workspace_id = $1
            ORDER BY created_at DESC
            "#,
        )
        .bind(workspace_id)
        .persistent(false)
        .fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        rows.into_iter().map(row_to_vault_secret).collect()
    }

    async fn delete_vault_secret(
        &self,
        workspace_id: Uuid,
        secret_id: Uuid,
    ) -> Result<(), DomainError> {
        let res =
            sqlx::query("DELETE FROM projects.vault_secrets WHERE workspace_id = $1 AND id = $2")
                .bind(workspace_id)
                .bind(secret_id)
                .persistent(false)
                .execute(&self.pool)
                .await
                .map_err(map_sqlx_err)?;
        if res.rows_affected() == 0 {
            return Err(DomainError::NotFound("Vault secret not found".into()));
        }
        Ok(())
    }
}

fn row_to_storage_asset(row: sqlx::postgres::PgRow) -> Result<StorageAsset, DomainError> {
    Ok(StorageAsset {
        id: row.try_get("id").map_err(map_sqlx_err)?,
        workspace_id: row.try_get("workspace_id").map_err(map_sqlx_err)?,
        folder: row.try_get("folder").map_err(map_sqlx_err)?,
        visibility: row.try_get("visibility").map_err(map_sqlx_err)?,
        file_name: row.try_get("file_name").map_err(map_sqlx_err)?,
        storage_path: row.try_get("storage_path").map_err(map_sqlx_err)?,
        public_url: row.try_get("public_url").map_err(map_sqlx_err)?,
        mime_type: row.try_get("mime_type").map_err(map_sqlx_err)?,
        size_bytes: row.try_get("size_bytes").map_err(map_sqlx_err)?,
        uploaded_by: row.try_get("uploaded_by").map_err(map_sqlx_err)?,
        uploaded_by_name: row.try_get("uploaded_by_name").map_err(map_sqlx_err)?,
        created_at: row.try_get("created_at").map_err(map_sqlx_err)?,
    })
}

fn row_to_vault_secret(row: sqlx::postgres::PgRow) -> Result<VaultSecret, DomainError> {
    Ok(VaultSecret {
        id: row.try_get("id").map_err(map_sqlx_err)?,
        workspace_id: row.try_get("workspace_id").map_err(map_sqlx_err)?,
        title: row.try_get("title").map_err(map_sqlx_err)?,
        category: row.try_get("category").map_err(map_sqlx_err)?,
        ciphertext_b64: row.try_get("ciphertext_b64").map_err(map_sqlx_err)?,
        nonce_b64: row.try_get("nonce_b64").map_err(map_sqlx_err)?,
        notes: row.try_get("notes").map_err(map_sqlx_err)?,
        created_by: row.try_get("created_by").map_err(map_sqlx_err)?,
        created_by_name: row.try_get("created_by_name").map_err(map_sqlx_err)?,
        created_at: row.try_get("created_at").map_err(map_sqlx_err)?,
        updated_at: row.try_get("updated_at").map_err(map_sqlx_err)?,
    })
}

fn row_to_shortcut(row: sqlx::postgres::PgRow) -> Result<Shortcut, DomainError> {
    let cat_str: String = row.try_get("category").map_err(map_sqlx_err)?;
    Ok(Shortcut {
        id: row.try_get("id").map_err(map_sqlx_err)?,
        workspace_id: row.try_get("workspace_id").map_err(map_sqlx_err)?,
        project_id: row.try_get("project_id").map_err(map_sqlx_err)?,
        title: row.try_get("title").map_err(map_sqlx_err)?,
        url: row.try_get("url").map_err(map_sqlx_err)?,
        category: ShortcutCategory::from_str(&cat_str).unwrap_or(ShortcutCategory::Custom),
        description: row.try_get("description").map_err(map_sqlx_err)?,
        is_pinned: row.try_get("is_pinned").map_err(map_sqlx_err)?,
        created_by: row.try_get("created_by").map_err(map_sqlx_err)?,
        created_at: row.try_get("created_at").map_err(map_sqlx_err)?,
        updated_at: row.try_get("updated_at").map_err(map_sqlx_err)?,
    })
}

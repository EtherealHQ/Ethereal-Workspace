use crate::domain::{
    entities::{MemberView, Membership, User, Workspace},
    repositories::IdentityRepository,
};
use async_trait::async_trait;
use shared_kernel::{DomainError, WorkspaceRole};
use sqlx::{PgPool, Row};
use std::str::FromStr;
use uuid::Uuid;

#[derive(Clone)]
pub struct PostgresIdentityRepository {
    pool: PgPool,
}

impl PostgresIdentityRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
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

fn row_to_user(row: &sqlx::postgres::PgRow) -> Result<User, DomainError> {
    Ok(User {
        id: row.try_get("id").map_err(map_sqlx_err)?,
        email: row.try_get("email").map_err(map_sqlx_err)?,
        full_name: row.try_get("full_name").map_err(map_sqlx_err)?,
        password_hash: row.try_get("password_hash").map_err(map_sqlx_err)?,
        avatar_url: row.try_get("avatar_url").map_err(map_sqlx_err)?,
        is_sandbox: row.try_get("is_sandbox").map_err(map_sqlx_err)?,
        created_at: row.try_get("created_at").map_err(map_sqlx_err)?,
        updated_at: row.try_get("updated_at").map_err(map_sqlx_err)?,
    })
}

fn row_to_workspace(row: &sqlx::postgres::PgRow) -> Result<Workspace, DomainError> {
    Ok(Workspace {
        id: row.try_get("id").map_err(map_sqlx_err)?,
        name: row.try_get("name").map_err(map_sqlx_err)?,
        slug: row.try_get("slug").map_err(map_sqlx_err)?,
        icon: row.try_get("icon").map_err(map_sqlx_err)?,
        is_sandbox: row.try_get("is_sandbox").map_err(map_sqlx_err)?,
        created_by: row.try_get("created_by").map_err(map_sqlx_err)?,
        created_at: row.try_get("created_at").map_err(map_sqlx_err)?,
        updated_at: row.try_get("updated_at").map_err(map_sqlx_err)?,
    })
}

fn row_to_membership(row: &sqlx::postgres::PgRow) -> Result<Membership, DomainError> {
    let role_str: String = row.try_get("role").map_err(map_sqlx_err)?;
    Ok(Membership {
        id: row.try_get("id").map_err(map_sqlx_err)?,
        workspace_id: row.try_get("workspace_id").map_err(map_sqlx_err)?,
        user_id: row.try_get("user_id").map_err(map_sqlx_err)?,
        role: WorkspaceRole::from_str(&role_str)?,
        created_at: row.try_get("created_at").map_err(map_sqlx_err)?,
    })
}

#[async_trait]
impl IdentityRepository for PostgresIdentityRepository {
    async fn create_user(&self, user: User) -> Result<User, DomainError> {
        let row = sqlx::query(
            r#"
            INSERT INTO identity.users (id, email, full_name, password_hash, avatar_url, is_sandbox, created_at, updated_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING id, email, full_name, password_hash, avatar_url, is_sandbox, created_at, updated_at
            "#,
        )
        .bind(user.id)
        .bind(&user.email)
        .bind(&user.full_name)
        .bind(&user.password_hash)
        .bind(&user.avatar_url)
        .bind(user.is_sandbox)
        .bind(user.created_at)
        .bind(user.updated_at)
        .fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        row_to_user(&row)
    }

    async fn find_user_by_email(&self, email: &str) -> Result<Option<User>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, email, full_name, password_hash, avatar_url, is_sandbox, created_at, updated_at
            FROM identity.users
            WHERE email = $1
            "#,
        )
        .bind(email)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        row.as_ref().map(row_to_user).transpose()
    }

    async fn find_user_by_id(&self, id: Uuid) -> Result<Option<User>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, email, full_name, password_hash, avatar_url, is_sandbox, created_at, updated_at
            FROM identity.users
            WHERE id = $1
            "#,
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        row.as_ref().map(row_to_user).transpose()
    }

    async fn create_workspace(&self, workspace: Workspace) -> Result<Workspace, DomainError> {
        let row = sqlx::query(
            r#"
            INSERT INTO identity.workspaces (id, name, slug, icon, is_sandbox, created_by, created_at, updated_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING id, name, slug, icon, is_sandbox, created_by, created_at, updated_at
            "#,
        )
        .bind(workspace.id)
        .bind(&workspace.name)
        .bind(&workspace.slug)
        .bind(&workspace.icon)
        .bind(workspace.is_sandbox)
        .bind(workspace.created_by)
        .bind(workspace.created_at)
        .bind(workspace.updated_at)
        .fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        row_to_workspace(&row)
    }

    async fn find_workspace_by_id(&self, id: Uuid) -> Result<Option<Workspace>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, name, slug, icon, is_sandbox, created_by, created_at, updated_at
            FROM identity.workspaces
            WHERE id = $1
            "#,
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        row.as_ref().map(row_to_workspace).transpose()
    }

    async fn find_workspace_by_slug(&self, slug: &str) -> Result<Option<Workspace>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, name, slug, icon, is_sandbox, created_by, created_at, updated_at
            FROM identity.workspaces
            WHERE slug = $1
            "#,
        )
        .bind(slug)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        row.as_ref().map(row_to_workspace).transpose()
    }

    async fn list_workspaces_for_user(
        &self,
        user_id: Uuid,
    ) -> Result<Vec<(Workspace, WorkspaceRole)>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT w.id, w.name, w.slug, w.icon, w.is_sandbox, w.created_by, w.created_at, w.updated_at, m.role
            FROM identity.workspaces w
            INNER JOIN identity.memberships m ON m.workspace_id = w.id
            WHERE m.user_id = $1
            ORDER BY w.created_at ASC
            "#,
        )
        .bind(user_id)
        .fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        let mut out = Vec::with_capacity(rows.len());
        for row in &rows {
            let ws = row_to_workspace(row)?;
            let role_str: String = row.try_get("role").map_err(map_sqlx_err)?;
            out.push((ws, WorkspaceRole::from_str(&role_str)?));
        }
        Ok(out)
    }

    async fn create_membership(&self, membership: Membership) -> Result<Membership, DomainError> {
        let row = sqlx::query(
            r#"
            INSERT INTO identity.memberships (id, workspace_id, user_id, role, created_at)
            VALUES ($1, $2, $3, $4, $5)
            RETURNING id, workspace_id, user_id, role, created_at
            "#,
        )
        .bind(membership.id)
        .bind(membership.workspace_id)
        .bind(membership.user_id)
        .bind(membership.role.to_string())
        .bind(membership.created_at)
        .fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        row_to_membership(&row)
    }

    async fn find_membership(
        &self,
        workspace_id: Uuid,
        user_id: Uuid,
    ) -> Result<Option<Membership>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, workspace_id, user_id, role, created_at
            FROM identity.memberships
            WHERE workspace_id = $1 AND user_id = $2
            "#,
        )
        .bind(workspace_id)
        .bind(user_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        row.as_ref().map(row_to_membership).transpose()
    }

    async fn list_members(&self, workspace_id: Uuid) -> Result<Vec<MemberView>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT m.id AS membership_id, m.workspace_id, u.id AS user_id, u.email, u.full_name, u.avatar_url, m.role, m.created_at AS joined_at
            FROM identity.memberships m
            INNER JOIN identity.users u ON u.id = m.user_id
            WHERE m.workspace_id = $1
            ORDER BY m.created_at ASC
            "#,
        )
        .bind(workspace_id)
        .fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        let mut out = Vec::with_capacity(rows.len());
        for row in &rows {
            let role_str: String = row.try_get("role").map_err(map_sqlx_err)?;
            out.push(MemberView {
                membership_id: row.try_get("membership_id").map_err(map_sqlx_err)?,
                workspace_id: row.try_get("workspace_id").map_err(map_sqlx_err)?,
                user_id: row.try_get("user_id").map_err(map_sqlx_err)?,
                email: row.try_get("email").map_err(map_sqlx_err)?,
                full_name: row.try_get("full_name").map_err(map_sqlx_err)?,
                avatar_url: row.try_get("avatar_url").map_err(map_sqlx_err)?,
                role: WorkspaceRole::from_str(&role_str)?,
                joined_at: row.try_get("joined_at").map_err(map_sqlx_err)?,
            });
        }
        Ok(out)
    }

    async fn update_member_role(
        &self,
        workspace_id: Uuid,
        user_id: Uuid,
        role: WorkspaceRole,
    ) -> Result<Membership, DomainError> {
        let row = sqlx::query(
            r#"
            UPDATE identity.memberships
            SET role = $3
            WHERE workspace_id = $1 AND user_id = $2
            RETURNING id, workspace_id, user_id, role, created_at
            "#,
        )
        .bind(workspace_id)
        .bind(user_id)
        .bind(role.to_string())
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?
        .ok_or_else(|| DomainError::NotFound("Membership not found".into()))?;

        row_to_membership(&row)
    }

    async fn delete_membership(
        &self,
        workspace_id: Uuid,
        user_id: Uuid,
    ) -> Result<(), DomainError> {
        let res = sqlx::query(
            r#"
            DELETE FROM identity.memberships
            WHERE workspace_id = $1 AND user_id = $2
            "#,
        )
        .bind(workspace_id)
        .bind(user_id)
        .execute(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        if res.rows_affected() == 0 {
            return Err(DomainError::NotFound("Membership not found".into()));
        }
        Ok(())
    }
}

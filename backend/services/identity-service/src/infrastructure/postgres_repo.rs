use crate::domain::{
    entities::{CustomRole, EmailOtp, InstanceBranding, MemberView, Membership, User, Workspace},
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
        must_change_password: row.try_get("must_change_password").unwrap_or(false),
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
        custom_role_id: row.try_get("custom_role_id").ok().flatten(),
        created_at: row.try_get("created_at").map_err(map_sqlx_err)?,
    })
}

fn row_to_custom_role(row: &sqlx::postgres::PgRow) -> Result<CustomRole, DomainError> {
    let perms_val: serde_json::Value = row.try_get("permissions").map_err(map_sqlx_err)?;
    let permissions: Vec<String> = serde_json::from_value(perms_val).unwrap_or_default();
    Ok(CustomRole {
        id: row.try_get("id").map_err(map_sqlx_err)?,
        workspace_id: row.try_get("workspace_id").map_err(map_sqlx_err)?,
        slug: row.try_get("slug").map_err(map_sqlx_err)?,
        name: row.try_get("name").map_err(map_sqlx_err)?,
        description: row.try_get("description").map_err(map_sqlx_err)?,
        permissions,
        is_system: row.try_get("is_system").map_err(map_sqlx_err)?,
        created_at: row.try_get("created_at").map_err(map_sqlx_err)?,
    })
}

#[async_trait]
impl IdentityRepository for PostgresIdentityRepository {
    async fn create_user(&self, user: User) -> Result<User, DomainError> {
        let row = sqlx::query(
            r#"
            INSERT INTO identity.users (id, email, full_name, password_hash, avatar_url, is_sandbox, must_change_password, created_at, updated_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING id, email, full_name, password_hash, avatar_url, is_sandbox, must_change_password, created_at, updated_at
            "#,
        )
        .bind(user.id)
        .bind(&user.email)
        .bind(&user.full_name)
        .bind(&user.password_hash)
        .bind(&user.avatar_url)
        .bind(user.is_sandbox)
        .bind(user.must_change_password)
        .bind(user.created_at)
        .bind(user.updated_at)
        .persistent(false).fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        row_to_user(&row)
    }

    async fn find_user_by_email(&self, email: &str) -> Result<Option<User>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, email, full_name, password_hash, avatar_url, is_sandbox, must_change_password, created_at, updated_at
            FROM identity.users
            WHERE email = $1
            "#,
        )
        .bind(email)
        .persistent(false).fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        row.as_ref().map(row_to_user).transpose()
    }

    async fn find_user_by_id(&self, id: Uuid) -> Result<Option<User>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, email, full_name, password_hash, avatar_url, is_sandbox, must_change_password, created_at, updated_at
            FROM identity.users
            WHERE id = $1
            "#,
        )
        .bind(id)
        .persistent(false).fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        row.as_ref().map(row_to_user).transpose()
    }

    async fn update_user_password(
        &self,
        user_id: Uuid,
        password_hash: String,
        must_change_password: bool,
    ) -> Result<User, DomainError> {
        let row = sqlx::query(
            r#"
            UPDATE identity.users
            SET password_hash = $2, must_change_password = $3, updated_at = NOW()
            WHERE id = $1
            RETURNING id, email, full_name, password_hash, avatar_url, is_sandbox, must_change_password, created_at, updated_at
            "#,
        )
        .bind(user_id)
        .bind(&password_hash)
        .bind(must_change_password)
        .persistent(false).fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?
        .ok_or_else(|| DomainError::NotFound("User not found".into()))?;

        row_to_user(&row)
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
        .persistent(false).fetch_one(&self.pool)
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
        .persistent(false)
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
        .persistent(false)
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
        .persistent(false).fetch_all(&self.pool)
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
            INSERT INTO identity.memberships (id, workspace_id, user_id, role, custom_role_id, created_at)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING id, workspace_id, user_id, role, custom_role_id, created_at
            "#,
        )
        .bind(membership.id)
        .bind(membership.workspace_id)
        .bind(membership.user_id)
        .bind(membership.role.to_string())
        .bind(membership.custom_role_id)
        .bind(membership.created_at)
        .persistent(false).fetch_one(&self.pool)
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
            SELECT id, workspace_id, user_id, role, custom_role_id, created_at
            FROM identity.memberships
            WHERE workspace_id = $1 AND user_id = $2
            "#,
        )
        .bind(workspace_id)
        .bind(user_id)
        .persistent(false)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        row.as_ref().map(row_to_membership).transpose()
    }

    async fn list_members(&self, workspace_id: Uuid) -> Result<Vec<MemberView>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT m.id AS membership_id, m.workspace_id, u.id AS user_id, u.email, u.full_name,
                   u.avatar_url, m.role, m.custom_role_id, r.name AS custom_role_name,
                   r.permissions AS custom_permissions, m.created_at AS joined_at
            FROM identity.memberships m
            INNER JOIN identity.users u ON u.id = m.user_id
            LEFT JOIN identity.workspace_roles r ON r.id = m.custom_role_id
            WHERE m.workspace_id = $1
            ORDER BY m.created_at ASC
            "#,
        )
        .bind(workspace_id)
        .persistent(false)
        .fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        let mut out = Vec::with_capacity(rows.len());
        for row in &rows {
            let role_str: String = row.try_get("role").map_err(map_sqlx_err)?;
            let perms_val: Option<serde_json::Value> = row.try_get("custom_permissions").ok();
            let permissions: Vec<String> = perms_val
                .and_then(|v| serde_json::from_value(v).ok())
                .unwrap_or_default();
            out.push(MemberView {
                membership_id: row.try_get("membership_id").map_err(map_sqlx_err)?,
                workspace_id: row.try_get("workspace_id").map_err(map_sqlx_err)?,
                user_id: row.try_get("user_id").map_err(map_sqlx_err)?,
                email: row.try_get("email").map_err(map_sqlx_err)?,
                full_name: row.try_get("full_name").map_err(map_sqlx_err)?,
                avatar_url: row.try_get("avatar_url").map_err(map_sqlx_err)?,
                role: WorkspaceRole::from_str(&role_str)?,
                custom_role_id: row.try_get("custom_role_id").ok().flatten(),
                custom_role_name: row.try_get("custom_role_name").ok().flatten(),
                permissions,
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
        custom_role_id: Option<Uuid>,
    ) -> Result<Membership, DomainError> {
        let row = sqlx::query(
            r#"
            UPDATE identity.memberships
            SET role = $3, custom_role_id = $4
            WHERE workspace_id = $1 AND user_id = $2
            RETURNING id, workspace_id, user_id, role, custom_role_id, created_at
            "#,
        )
        .bind(workspace_id)
        .bind(user_id)
        .bind(role.to_string())
        .bind(custom_role_id)
        .persistent(false)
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
        .persistent(false)
        .execute(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        if res.rows_affected() == 0 {
            return Err(DomainError::NotFound("Membership not found".into()));
        }
        Ok(())
    }

    async fn list_custom_roles(&self, workspace_id: Uuid) -> Result<Vec<CustomRole>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT id, workspace_id, slug, name, description, permissions, is_system, created_at
            FROM identity.workspace_roles
            WHERE workspace_id = $1
            ORDER BY created_at ASC
            "#,
        )
        .bind(workspace_id)
        .persistent(false)
        .fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        rows.iter().map(row_to_custom_role).collect()
    }

    async fn create_custom_role(&self, role: CustomRole) -> Result<CustomRole, DomainError> {
        let perms = serde_json::to_value(&role.permissions)
            .map_err(|e| DomainError::Internal(format!("Invalid permissions JSON: {e}")))?;
        let row = sqlx::query(
            r#"
            INSERT INTO identity.workspace_roles (id, workspace_id, slug, name, description, permissions, is_system, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING id, workspace_id, slug, name, description, permissions, is_system, created_at
            "#,
        )
        .bind(role.id)
        .bind(role.workspace_id)
        .bind(&role.slug)
        .bind(&role.name)
        .bind(&role.description)
        .bind(perms)
        .bind(role.is_system)
        .bind(role.created_at)
        .persistent(false).fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        row_to_custom_role(&row)
    }

    async fn update_custom_role(
        &self,
        workspace_id: Uuid,
        role_id: Uuid,
        name: String,
        description: String,
        permissions: Vec<String>,
    ) -> Result<CustomRole, DomainError> {
        let perms = serde_json::to_value(&permissions)
            .map_err(|e| DomainError::Internal(format!("Invalid permissions JSON: {e}")))?;
        let row = sqlx::query(
            r#"
            UPDATE identity.workspace_roles
            SET name = $3, description = $4, permissions = $5
            WHERE workspace_id = $1 AND id = $2
            RETURNING id, workspace_id, slug, name, description, permissions, is_system, created_at
            "#,
        )
        .bind(workspace_id)
        .bind(role_id)
        .bind(&name)
        .bind(&description)
        .bind(perms)
        .persistent(false)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?
        .ok_or_else(|| DomainError::NotFound("Custom role not found".into()))?;

        row_to_custom_role(&row)
    }

    async fn delete_custom_role(
        &self,
        workspace_id: Uuid,
        role_id: Uuid,
    ) -> Result<(), DomainError> {
        let res = sqlx::query(
            r#"
            DELETE FROM identity.workspace_roles
            WHERE workspace_id = $1 AND id = $2
            "#,
        )
        .bind(workspace_id)
        .bind(role_id)
        .persistent(false)
        .execute(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        if res.rows_affected() == 0 {
            return Err(DomainError::NotFound("Custom role not found".into()));
        }
        Ok(())
    }

    async fn get_branding(&self) -> Result<Option<InstanceBranding>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT app_name, tagline, login_logo_url, console_logo_url, default_theme,
                   sandbox_enabled, mcp_enabled, setup_completed, updated_at
            FROM identity.instance_settings
            WHERE id = 1
            "#,
        )
        .persistent(false)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        match row {
            Some(r) => Ok(Some(InstanceBranding {
                app_name: r.try_get("app_name").map_err(map_sqlx_err)?,
                tagline: r.try_get("tagline").map_err(map_sqlx_err)?,
                login_logo_url: r.try_get("login_logo_url").map_err(map_sqlx_err)?,
                console_logo_url: r.try_get("console_logo_url").map_err(map_sqlx_err)?,
                default_theme: r.try_get("default_theme").map_err(map_sqlx_err)?,
                sandbox_enabled: r.try_get("sandbox_enabled").map_err(map_sqlx_err)?,
                mcp_enabled: r.try_get("mcp_enabled").unwrap_or(false),
                setup_completed: r.try_get("setup_completed").map_err(map_sqlx_err)?,
                updated_at: r.try_get("updated_at").map_err(map_sqlx_err)?,
            })),
            None => Ok(None),
        }
    }

    async fn save_branding(
        &self,
        branding: InstanceBranding,
    ) -> Result<InstanceBranding, DomainError> {
        let row = sqlx::query(
            r#"
            INSERT INTO identity.instance_settings
                (id, app_name, tagline, login_logo_url, console_logo_url, default_theme, sandbox_enabled, mcp_enabled, setup_completed, updated_at)
            VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9)
            ON CONFLICT (id) DO UPDATE SET
                app_name = EXCLUDED.app_name,
                tagline = EXCLUDED.tagline,
                login_logo_url = EXCLUDED.login_logo_url,
                console_logo_url = EXCLUDED.console_logo_url,
                default_theme = EXCLUDED.default_theme,
                sandbox_enabled = EXCLUDED.sandbox_enabled,
                mcp_enabled = EXCLUDED.mcp_enabled,
                setup_completed = EXCLUDED.setup_completed,
                updated_at = EXCLUDED.updated_at
            RETURNING app_name, tagline, login_logo_url, console_logo_url, default_theme,
                      sandbox_enabled, mcp_enabled, setup_completed, updated_at
            "#,
        )
        .bind(&branding.app_name)
        .bind(&branding.tagline)
        .bind(&branding.login_logo_url)
        .bind(&branding.console_logo_url)
        .bind(&branding.default_theme)
        .bind(branding.sandbox_enabled)
        .bind(branding.mcp_enabled)
        .bind(branding.setup_completed)
        .bind(branding.updated_at)
        .persistent(false).fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        Ok(InstanceBranding {
            app_name: row.try_get("app_name").map_err(map_sqlx_err)?,
            tagline: row.try_get("tagline").map_err(map_sqlx_err)?,
            login_logo_url: row.try_get("login_logo_url").map_err(map_sqlx_err)?,
            console_logo_url: row.try_get("console_logo_url").map_err(map_sqlx_err)?,
            default_theme: row.try_get("default_theme").map_err(map_sqlx_err)?,
            sandbox_enabled: row.try_get("sandbox_enabled").map_err(map_sqlx_err)?,
            mcp_enabled: row.try_get("mcp_enabled").unwrap_or(false),
            setup_completed: row.try_get("setup_completed").map_err(map_sqlx_err)?,
            updated_at: row.try_get("updated_at").map_err(map_sqlx_err)?,
        })
    }

    async fn has_real_users(&self) -> Result<bool, DomainError> {
        let count: i64 = sqlx::query_scalar(
            r#"
            SELECT COUNT(*)::BIGINT
            FROM identity.users
            WHERE is_sandbox = FALSE
            "#,
        )
        .persistent(false)
        .fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        Ok(count > 0)
    }

    async fn create_email_otp(&self, otp: EmailOtp) -> Result<EmailOtp, DomainError> {
        sqlx::query(
            r#"
            INSERT INTO identity.email_otps
                (id, user_id, email, purpose, code_hash, attempts, expires_at, consumed_at, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            "#,
        )
        .bind(otp.id)
        .bind(otp.user_id)
        .bind(&otp.email)
        .bind(&otp.purpose)
        .bind(&otp.code_hash)
        .bind(otp.attempts)
        .bind(otp.expires_at)
        .bind(otp.consumed_at)
        .bind(otp.created_at)
        .persistent(false).execute(&self.pool)
        .await
        .map_err(map_sqlx_err)?;
        Ok(otp)
    }

    async fn find_latest_active_otp(
        &self,
        email: &str,
        purpose: &str,
    ) -> Result<Option<EmailOtp>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, user_id, email, purpose, code_hash, attempts, expires_at, consumed_at, created_at
            FROM identity.email_otps
            WHERE email = $1 AND purpose = $2 AND consumed_at IS NULL AND expires_at > NOW()
            ORDER BY created_at DESC
            LIMIT 1
            "#,
        )
        .bind(email)
        .bind(purpose)
        .persistent(false).fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        match row {
            Some(r) => Ok(Some(EmailOtp {
                id: r.try_get("id").map_err(map_sqlx_err)?,
                user_id: r.try_get("user_id").map_err(map_sqlx_err)?,
                email: r.try_get("email").map_err(map_sqlx_err)?,
                purpose: r.try_get("purpose").map_err(map_sqlx_err)?,
                code_hash: r.try_get("code_hash").map_err(map_sqlx_err)?,
                attempts: r.try_get("attempts").map_err(map_sqlx_err)?,
                expires_at: r.try_get("expires_at").map_err(map_sqlx_err)?,
                consumed_at: r.try_get("consumed_at").map_err(map_sqlx_err)?,
                created_at: r.try_get("created_at").map_err(map_sqlx_err)?,
            })),
            None => Ok(None),
        }
    }

    async fn increment_otp_attempts(&self, otp_id: Uuid) -> Result<(), DomainError> {
        sqlx::query("UPDATE identity.email_otps SET attempts = attempts + 1 WHERE id = $1")
            .bind(otp_id)
            .persistent(false)
            .execute(&self.pool)
            .await
            .map_err(map_sqlx_err)?;
        Ok(())
    }

    async fn consume_otp(&self, otp_id: Uuid) -> Result<(), DomainError> {
        sqlx::query("UPDATE identity.email_otps SET consumed_at = NOW() WHERE id = $1")
            .bind(otp_id)
            .persistent(false)
            .execute(&self.pool)
            .await
            .map_err(map_sqlx_err)?;
        Ok(())
    }
}

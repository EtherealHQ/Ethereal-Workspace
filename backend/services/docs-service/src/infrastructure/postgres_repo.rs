use crate::domain::{DocFilter, DocSearchHit, DocStatus, DocsRepository, Document};
use async_trait::async_trait;
use shared_kernel::DomainError;
use sqlx::{PgPool, Row};
use std::str::FromStr;
use uuid::Uuid;

#[derive(Clone)]
pub struct PostgresDocsRepository {
    pool: PgPool,
}

impl PostgresDocsRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

fn map_sqlx_err(err: sqlx::Error) -> DomainError {
    DomainError::Internal(format!("Database error: {err}"))
}

fn row_to_doc(row: &sqlx::postgres::PgRow) -> Result<Document, DomainError> {
    let status_str: String = row.try_get("status").map_err(map_sqlx_err)?;
    Ok(Document {
        id: row.try_get("id").map_err(map_sqlx_err)?,
        workspace_id: row.try_get("workspace_id").map_err(map_sqlx_err)?,
        parent_id: row.try_get("parent_id").map_err(map_sqlx_err)?,
        project_id: row.try_get("project_id").map_err(map_sqlx_err)?,
        title: row.try_get("title").map_err(map_sqlx_err)?,
        icon: row.try_get("icon").map_err(map_sqlx_err)?,
        cover_url: row.try_get("cover_url").map_err(map_sqlx_err)?,
        content_md: row.try_get("content_md").map_err(map_sqlx_err)?,
        status: DocStatus::from_str(&status_str)?,
        tags: row.try_get("tags").map_err(map_sqlx_err)?,
        is_favorite: row.try_get("is_favorite").map_err(map_sqlx_err)?,
        position: row.try_get("position").map_err(map_sqlx_err)?,
        version: row.try_get("version").map_err(map_sqlx_err)?,
        created_by: row.try_get("created_by").map_err(map_sqlx_err)?,
        updated_by: row.try_get("updated_by").map_err(map_sqlx_err)?,
        created_at: row.try_get("created_at").map_err(map_sqlx_err)?,
        updated_at: row.try_get("updated_at").map_err(map_sqlx_err)?,
    })
}

#[async_trait]
impl DocsRepository for PostgresDocsRepository {
    async fn create_doc(&self, doc: Document) -> Result<Document, DomainError> {
        let row = sqlx::query(
            r#"
            INSERT INTO docs.documents (
                id, workspace_id, parent_id, project_id, title, icon, cover_url,
                content_md, status, tags, is_favorite, position, version,
                created_by, updated_by, created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
            RETURNING id, workspace_id, parent_id, project_id, title, icon, cover_url,
                      content_md, status, tags, is_favorite, position, version,
                      created_by, updated_by, created_at, updated_at
            "#,
        )
        .bind(doc.id)
        .bind(doc.workspace_id)
        .bind(doc.parent_id)
        .bind(doc.project_id)
        .bind(&doc.title)
        .bind(&doc.icon)
        .bind(&doc.cover_url)
        .bind(&doc.content_md)
        .bind(doc.status.to_string())
        .bind(&doc.tags)
        .bind(doc.is_favorite)
        .bind(doc.position)
        .bind(doc.version)
        .bind(doc.created_by)
        .bind(doc.updated_by)
        .bind(doc.created_at)
        .bind(doc.updated_at)
        .persistent(false)
        .fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        row_to_doc(&row)
    }

    async fn find_doc(
        &self,
        workspace_id: Uuid,
        doc_id: Uuid,
    ) -> Result<Option<Document>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, workspace_id, parent_id, project_id, title, icon, cover_url,
                   content_md, status, tags, is_favorite, position, version,
                   created_by, updated_by, created_at, updated_at
            FROM docs.documents
            WHERE workspace_id = $1 AND id = $2
            "#,
        )
        .bind(workspace_id)
        .bind(doc_id)
        .persistent(false)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        row.as_ref().map(row_to_doc).transpose()
    }

    async fn list_docs(
        &self,
        workspace_id: Uuid,
        filter: &DocFilter,
    ) -> Result<Vec<Document>, DomainError> {
        let status_str = filter.status.map(|s| s.to_string());
        let rows = sqlx::query(
            r#"
            SELECT id, workspace_id, parent_id, project_id, title, icon, cover_url,
                   content_md, status, tags, is_favorite, position, version,
                   created_by, updated_by, created_at, updated_at
            FROM docs.documents
            WHERE workspace_id = $1
              AND ($2::uuid IS NULL OR project_id = $2)
              AND ($3::boolean IS NULL OR $3 = FALSE OR is_favorite = TRUE)
              AND ($4::text IS NULL OR status = $4)
            ORDER BY position ASC, created_at ASC
            "#,
        )
        .bind(workspace_id)
        .bind(filter.project_id)
        .bind(filter.favorites_only)
        .bind(status_str)
        .persistent(false)
        .fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        rows.iter().map(row_to_doc).collect()
    }

    async fn update_doc(&self, doc: Document) -> Result<Document, DomainError> {
        let row = sqlx::query(
            r#"
            UPDATE docs.documents
            SET parent_id = $3, project_id = $4, title = $5, icon = $6, cover_url = $7,
                content_md = $8, status = $9, tags = $10, is_favorite = $11,
                position = $12, version = $13, updated_by = $14, updated_at = $15
            WHERE workspace_id = $1 AND id = $2
            RETURNING id, workspace_id, parent_id, project_id, title, icon, cover_url,
                      content_md, status, tags, is_favorite, position, version,
                      created_by, updated_by, created_at, updated_at
            "#,
        )
        .bind(doc.workspace_id)
        .bind(doc.id)
        .bind(doc.parent_id)
        .bind(doc.project_id)
        .bind(&doc.title)
        .bind(&doc.icon)
        .bind(&doc.cover_url)
        .bind(&doc.content_md)
        .bind(doc.status.to_string())
        .bind(&doc.tags)
        .bind(doc.is_favorite)
        .bind(doc.position)
        .bind(doc.version)
        .bind(doc.updated_by)
        .bind(doc.updated_at)
        .persistent(false)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_err)?
        .ok_or_else(|| DomainError::NotFound("Document not found".into()))?;

        row_to_doc(&row)
    }

    async fn delete_doc(&self, workspace_id: Uuid, doc_id: Uuid) -> Result<(), DomainError> {
        let res = sqlx::query("DELETE FROM docs.documents WHERE workspace_id = $1 AND id = $2")
            .bind(workspace_id)
            .bind(doc_id)
            .persistent(false)
            .execute(&self.pool)
            .await
            .map_err(map_sqlx_err)?;
        if res.rows_affected() == 0 {
            return Err(DomainError::NotFound("Document not found".into()));
        }
        Ok(())
    }

    async fn search_docs(
        &self,
        workspace_id: Uuid,
        query: &str,
        limit: usize,
    ) -> Result<Vec<DocSearchHit>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT
                id,
                title,
                icon,
                project_id,
                ts_headline('english', content_md, plainto_tsquery('english', $2), 'MaxWords=24, MinWords=8') AS snippet,
                ts_rank(search_tsv, plainto_tsquery('english', $2)) AS rank,
                updated_at
            FROM docs.documents
            WHERE workspace_id = $1
              AND search_tsv @@ plainto_tsquery('english', $2)
            ORDER BY rank DESC, updated_at DESC
            LIMIT $3
            "#,
        )
        .bind(workspace_id)
        .bind(query)
        .bind(limit as i64)
        .persistent(false).fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_err)?;

        let mut hits = Vec::with_capacity(rows.len());
        for row in rows {
            hits.push(DocSearchHit {
                id: row.try_get("id").map_err(map_sqlx_err)?,
                title: row.try_get("title").map_err(map_sqlx_err)?,
                icon: row.try_get("icon").map_err(map_sqlx_err)?,
                project_id: row.try_get("project_id").map_err(map_sqlx_err)?,
                snippet: row.try_get("snippet").map_err(map_sqlx_err)?,
                rank: row.try_get("rank").map_err(map_sqlx_err)?,
                updated_at: row.try_get("updated_at").map_err(map_sqlx_err)?,
            });
        }
        Ok(hits)
    }
}

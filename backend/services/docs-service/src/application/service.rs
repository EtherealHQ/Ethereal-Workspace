use crate::application::dto::{CreateDocInput, MoveDocInput, ToggleFavoriteInput, UpdateDocInput};
use crate::domain::{
    built_in_templates, BreadcrumbItem, DocDetailView, DocFilter, DocSearchHit, DocStatus,
    DocTemplate, DocTreeNode, DocsRepository, Document,
};
use chrono::Utc;
use shared_kernel::{DomainError, JwtService, RequestContext};
use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use uuid::Uuid;

#[derive(Clone)]
pub struct DocsUseCases {
    repo: Arc<dyn DocsRepository>,
    jwt: JwtService,
}

impl DocsUseCases {
    pub fn new(repo: Arc<dyn DocsRepository>, jwt: JwtService) -> Self {
        Self { repo, jwt }
    }

    pub fn jwt_service(&self) -> &JwtService {
        &self.jwt
    }

    fn require_write(ctx: &RequestContext) -> Result<(), DomainError> {
        if !ctx.role.can_write_content() {
            return Err(DomainError::Forbidden(
                "Guest members have read-only access to docs".into(),
            ));
        }
        Ok(())
    }

    pub fn list_templates(&self) -> Vec<DocTemplate> {
        built_in_templates()
    }

    pub async fn list_docs(
        &self,
        ctx: &RequestContext,
        filter: DocFilter,
    ) -> Result<Vec<Document>, DomainError> {
        self.repo.list_docs(ctx.workspace_id, &filter).await
    }

    pub async fn get_tree(&self, ctx: &RequestContext) -> Result<Vec<DocTreeNode>, DomainError> {
        let all = self
            .repo
            .list_docs(ctx.workspace_id, &DocFilter::default())
            .await?;
        Ok(build_tree(&all, None))
    }

    pub async fn get_doc_detail(
        &self,
        ctx: &RequestContext,
        doc_id: Uuid,
    ) -> Result<DocDetailView, DomainError> {
        let all = self
            .repo
            .list_docs(ctx.workspace_id, &DocFilter::default())
            .await?;
        let by_id: HashMap<Uuid, &Document> = all.iter().map(|d| (d.id, d)).collect();

        let doc = by_id
            .get(&doc_id)
            .copied()
            .cloned()
            .ok_or_else(|| DomainError::NotFound("Document not found".into()))?;

        // Build ancestor breadcrumbs safely (guarded against unexpected cycles)
        let mut breadcrumbs = Vec::new();
        let mut visited = HashSet::new();
        let mut cursor = doc.parent_id;
        while let Some(pid) = cursor {
            if !visited.insert(pid) {
                break;
            }
            if let Some(parent) = by_id.get(&pid) {
                breadcrumbs.push(BreadcrumbItem {
                    id: parent.id,
                    title: parent.title.clone(),
                    icon: parent.icon.clone(),
                });
                cursor = parent.parent_id;
            } else {
                break;
            }
        }
        breadcrumbs.reverse();

        let mut children: Vec<BreadcrumbItem> = all
            .iter()
            .filter(|d| d.parent_id == Some(doc.id))
            .map(|d| BreadcrumbItem {
                id: d.id,
                title: d.title.clone(),
                icon: d.icon.clone(),
            })
            .collect();
        children.sort_by(|a, b| a.title.cmp(&b.title));

        Ok(DocDetailView {
            document: doc,
            breadcrumbs,
            children,
        })
    }

    pub async fn create_doc(
        &self,
        ctx: &RequestContext,
        input: CreateDocInput,
    ) -> Result<Document, DomainError> {
        Self::require_write(ctx)?;
        let title = input.title.trim().to_string();
        if title.is_empty() {
            return Err(DomainError::Validation("Document title is required".into()));
        }

        if let Some(parent_id) = input.parent_id {
            self.repo
                .find_doc(ctx.workspace_id, parent_id)
                .await?
                .ok_or_else(|| DomainError::NotFound("Parent document not found".into()))?;
        }

        let template = input.template_id.as_deref().and_then(|tid| {
            built_in_templates()
                .into_iter()
                .find(|t| t.id.eq_ignore_ascii_case(tid))
        });

        let content_md = input
            .content_md
            .or_else(|| template.as_ref().map(|t| t.content_md.to_string()))
            .unwrap_or_default();
        let icon = input
            .icon
            .or_else(|| template.as_ref().map(|t| t.icon.to_string()))
            .unwrap_or_else(|| "file-text".to_string());

        let existing = self
            .repo
            .list_docs(ctx.workspace_id, &DocFilter::default())
            .await?;
        let sibling_count = existing
            .iter()
            .filter(|d| d.parent_id == input.parent_id)
            .count();

        let now = Utc::now();
        self.repo
            .create_doc(Document {
                id: Uuid::new_v4(),
                workspace_id: ctx.workspace_id,
                parent_id: input.parent_id,
                project_id: input.project_id,
                title,
                icon,
                cover_url: input.cover_url,
                content_md,
                status: input.status.unwrap_or(DocStatus::Published),
                tags: input.tags.unwrap_or_default(),
                is_favorite: false,
                position: ((sibling_count + 1) as i32) * 100,
                version: 1,
                created_by: ctx.user_id,
                updated_by: ctx.user_id,
                created_at: now,
                updated_at: now,
            })
            .await
    }

    pub async fn update_doc(
        &self,
        ctx: &RequestContext,
        doc_id: Uuid,
        input: UpdateDocInput,
    ) -> Result<Document, DomainError> {
        Self::require_write(ctx)?;
        let mut doc = self
            .repo
            .find_doc(ctx.workspace_id, doc_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Document not found".into()))?;

        if let Some(expected) = input.expected_version {
            if expected != doc.version {
                return Err(DomainError::Conflict(format!(
                    "Document version conflict: expected v{expected}, current is v{}",
                    doc.version
                )));
            }
        }

        if let Some(title) = input.title {
            let trimmed = title.trim();
            if trimmed.is_empty() {
                return Err(DomainError::Validation(
                    "Document title cannot be empty".into(),
                ));
            }
            doc.title = trimmed.to_string();
        }
        if let Some(icon) = input.icon {
            doc.icon = icon;
        }
        if let Some(cover_url) = input.cover_url {
            doc.cover_url = cover_url;
        }
        if let Some(content_md) = input.content_md {
            doc.content_md = content_md;
        }
        if let Some(project_id) = input.project_id {
            doc.project_id = project_id;
        }
        if let Some(status) = input.status {
            doc.status = status;
        }
        if let Some(tags) = input.tags {
            doc.tags = tags;
        }

        doc.version += 1;
        doc.updated_by = ctx.user_id;
        doc.updated_at = Utc::now();

        self.repo.update_doc(doc).await
    }

    pub async fn move_doc(
        &self,
        ctx: &RequestContext,
        doc_id: Uuid,
        input: MoveDocInput,
    ) -> Result<Document, DomainError> {
        Self::require_write(ctx)?;
        let all = self
            .repo
            .list_docs(ctx.workspace_id, &DocFilter::default())
            .await?;
        let by_id: HashMap<Uuid, &Document> = all.iter().map(|d| (d.id, d)).collect();

        let mut doc = by_id
            .get(&doc_id)
            .copied()
            .cloned()
            .ok_or_else(|| DomainError::NotFound("Document not found".into()))?;

        if let Some(new_parent_id) = input.parent_id {
            if new_parent_id == doc_id {
                return Err(DomainError::Validation(
                    "A document cannot be its own parent".into(),
                ));
            }
            if !by_id.contains_key(&new_parent_id) {
                return Err(DomainError::NotFound(
                    "Target parent document not found".into(),
                ));
            }
            // Cycle prevention: walk up from new_parent_id; if we hit doc_id, reject!
            let mut cursor = Some(new_parent_id);
            let mut seen = HashSet::new();
            while let Some(pid) = cursor {
                if pid == doc_id {
                    return Err(DomainError::Validation(
                        "Cannot move a document inside one of its own descendants".into(),
                    ));
                }
                if !seen.insert(pid) {
                    break;
                }
                cursor = by_id.get(&pid).and_then(|d| d.parent_id);
            }
        }

        doc.parent_id = input.parent_id;
        doc.position = input.position;
        doc.version += 1;
        doc.updated_by = ctx.user_id;
        doc.updated_at = Utc::now();

        self.repo.update_doc(doc).await
    }

    pub async fn toggle_favorite(
        &self,
        ctx: &RequestContext,
        doc_id: Uuid,
        input: ToggleFavoriteInput,
    ) -> Result<Document, DomainError> {
        Self::require_write(ctx)?;
        let mut doc = self
            .repo
            .find_doc(ctx.workspace_id, doc_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Document not found".into()))?;
        doc.is_favorite = input.is_favorite;
        doc.updated_by = ctx.user_id;
        doc.updated_at = Utc::now();
        self.repo.update_doc(doc).await
    }

    pub async fn delete_doc(&self, ctx: &RequestContext, doc_id: Uuid) -> Result<(), DomainError> {
        Self::require_write(ctx)?;
        self.repo.delete_doc(ctx.workspace_id, doc_id).await
    }

    pub async fn search_docs(
        &self,
        ctx: &RequestContext,
        query: &str,
        limit: usize,
    ) -> Result<Vec<DocSearchHit>, DomainError> {
        let trimmed = query.trim();
        if trimmed.is_empty() {
            return Ok(Vec::new());
        }
        let capped = limit.clamp(1, 50);
        self.repo
            .search_docs(ctx.workspace_id, trimmed, capped)
            .await
    }
}

fn build_tree(docs: &[Document], parent_id: Option<Uuid>) -> Vec<DocTreeNode> {
    let mut nodes: Vec<&Document> = docs.iter().filter(|d| d.parent_id == parent_id).collect();
    nodes.sort_by_key(|d| (d.position, d.created_at));

    nodes
        .into_iter()
        .map(|d| DocTreeNode {
            id: d.id,
            parent_id: d.parent_id,
            project_id: d.project_id,
            title: d.title.clone(),
            icon: d.icon.clone(),
            status: d.status,
            is_favorite: d.is_favorite,
            position: d.position,
            updated_at: d.updated_at,
            children: build_tree(docs, Some(d.id)),
        })
        .collect()
}

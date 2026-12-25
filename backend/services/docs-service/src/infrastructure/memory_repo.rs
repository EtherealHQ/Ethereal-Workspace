use crate::domain::{DocFilter, DocSearchHit, DocsRepository, Document};
use async_trait::async_trait;
use shared_kernel::DomainError;
use std::{collections::HashMap, sync::RwLock};
use uuid::Uuid;

#[derive(Default)]
pub struct InMemoryDocsRepository {
    docs: RwLock<HashMap<Uuid, Document>>,
}

impl InMemoryDocsRepository {
    pub fn new() -> Self {
        Self::default()
    }
}

#[async_trait]
impl DocsRepository for InMemoryDocsRepository {
    async fn create_doc(&self, doc: Document) -> Result<Document, DomainError> {
        let mut g = self
            .docs
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        g.insert(doc.id, doc.clone());
        Ok(doc)
    }

    async fn find_doc(
        &self,
        workspace_id: Uuid,
        doc_id: Uuid,
    ) -> Result<Option<Document>, DomainError> {
        let g = self
            .docs
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        Ok(g.get(&doc_id)
            .filter(|d| d.workspace_id == workspace_id)
            .cloned())
    }

    async fn list_docs(
        &self,
        workspace_id: Uuid,
        filter: &DocFilter,
    ) -> Result<Vec<Document>, DomainError> {
        let g = self
            .docs
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let mut list: Vec<Document> = g
            .values()
            .filter(|d| d.workspace_id == workspace_id)
            .filter(|d| {
                filter
                    .project_id
                    .map(|pid| d.project_id == Some(pid))
                    .unwrap_or(true)
            })
            .filter(|d| {
                filter
                    .favorites_only
                    .map(|fav| !fav || d.is_favorite)
                    .unwrap_or(true)
            })
            .filter(|d| filter.status.map(|s| d.status == s).unwrap_or(true))
            .cloned()
            .collect();
        list.sort_by_key(|d| (d.position, d.created_at));
        Ok(list)
    }

    async fn update_doc(&self, doc: Document) -> Result<Document, DomainError> {
        let mut g = self
            .docs
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        if !g.contains_key(&doc.id) {
            return Err(DomainError::NotFound("Document not found".into()));
        }
        g.insert(doc.id, doc.clone());
        Ok(doc)
    }

    async fn delete_doc(&self, workspace_id: Uuid, doc_id: Uuid) -> Result<(), DomainError> {
        let mut g = self
            .docs
            .write()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let exists = g
            .get(&doc_id)
            .map(|d| d.workspace_id == workspace_id)
            .unwrap_or(false);
        if !exists {
            return Err(DomainError::NotFound("Document not found".into()));
        }
        g.remove(&doc_id);
        // Detach direct children to root (matches ON DELETE SET NULL in SQL)
        for doc in g.values_mut() {
            if doc.workspace_id == workspace_id && doc.parent_id == Some(doc_id) {
                doc.parent_id = None;
            }
        }
        Ok(())
    }

    async fn search_docs(
        &self,
        workspace_id: Uuid,
        query: &str,
        limit: usize,
    ) -> Result<Vec<DocSearchHit>, DomainError> {
        let g = self
            .docs
            .read()
            .map_err(|_| DomainError::Internal("Lock poisoned".into()))?;
        let terms: Vec<String> = query
            .to_ascii_lowercase()
            .split_whitespace()
            .map(ToString::to_string)
            .collect();

        let mut hits = Vec::new();
        for doc in g.values().filter(|d| d.workspace_id == workspace_id) {
            let title_lower = doc.title.to_ascii_lowercase();
            let body_lower = doc.content_md.to_ascii_lowercase();
            let mut score = 0.0f32;
            for term in &terms {
                if title_lower.contains(term) {
                    score += 2.0;
                }
                if body_lower.contains(term) {
                    score += 1.0;
                }
                if doc
                    .tags
                    .iter()
                    .any(|t| t.to_ascii_lowercase().contains(term))
                {
                    score += 1.5;
                }
            }
            if score > 0.0 {
                let snippet = build_snippet(&doc.content_md, 140);
                hits.push(DocSearchHit {
                    id: doc.id,
                    title: doc.title.clone(),
                    icon: doc.icon.clone(),
                    project_id: doc.project_id,
                    snippet,
                    rank: score,
                    updated_at: doc.updated_at,
                });
            }
        }

        hits.sort_by(|a, b| {
            b.rank
                .partial_cmp(&a.rank)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then_with(|| b.updated_at.cmp(&a.updated_at))
        });
        hits.truncate(limit);
        Ok(hits)
    }
}

fn build_snippet(content: &str, max_chars: usize) -> String {
    let compact: String = content.split_whitespace().collect::<Vec<_>>().join(" ");
    if compact.chars().count() <= max_chars {
        compact
    } else {
        let truncated: String = compact.chars().take(max_chars).collect();
        format!("{truncated}...")
    }
}

use crate::domain::entities::{DocFilter, DocSearchHit, Document};
use async_trait::async_trait;
use shared_kernel::DomainError;
use uuid::Uuid;

#[async_trait]
pub trait DocsRepository: Send + Sync {
    async fn create_doc(&self, doc: Document) -> Result<Document, DomainError>;
    async fn find_doc(
        &self,
        workspace_id: Uuid,
        doc_id: Uuid,
    ) -> Result<Option<Document>, DomainError>;
    async fn list_docs(
        &self,
        workspace_id: Uuid,
        filter: &DocFilter,
    ) -> Result<Vec<Document>, DomainError>;
    async fn update_doc(&self, doc: Document) -> Result<Document, DomainError>;
    async fn delete_doc(&self, workspace_id: Uuid, doc_id: Uuid) -> Result<(), DomainError>;
    async fn search_docs(
        &self,
        workspace_id: Uuid,
        query: &str,
        limit: usize,
    ) -> Result<Vec<DocSearchHit>, DomainError>;
}

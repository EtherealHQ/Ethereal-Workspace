pub mod memory_repo;
pub mod postgres_repo;

pub use memory_repo::InMemoryDocsRepository;
pub use postgres_repo::PostgresDocsRepository;

-- docs-service schema & tables
CREATE SCHEMA IF NOT EXISTS docs;

CREATE TABLE IF NOT EXISTS docs.documents (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL,
    parent_id UUID REFERENCES docs.documents(id) ON DELETE SET NULL,
    project_id UUID,
    title TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'file-text',
    content_md TEXT NOT NULL DEFAULT '',
    is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
    position INTEGER NOT NULL DEFAULT 0,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    search_tsv TSVECTOR GENERATED ALWAYS AS (
        setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
        setweight(to_tsvector('english', coalesce(content_md, '')), 'B')
    ) STORED
);

CREATE INDEX IF NOT EXISTS idx_docs_workspace ON docs.documents (workspace_id);
CREATE INDEX IF NOT EXISTS idx_docs_parent ON docs.documents (workspace_id, parent_id);
CREATE INDEX IF NOT EXISTS idx_docs_project ON docs.documents (workspace_id, project_id);
CREATE INDEX IF NOT EXISTS idx_docs_search_tsv ON docs.documents USING GIN (search_tsv);

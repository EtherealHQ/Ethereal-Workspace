-- Jira-style Project Shortcuts & Workspace Quick Links
CREATE TABLE IF NOT EXISTS projects.shortcuts (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL,
    project_id UUID REFERENCES projects.projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'custom',
    description TEXT,
    is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shortcuts_workspace_project
    ON projects.shortcuts (workspace_id, project_id, is_pinned DESC, created_at ASC);

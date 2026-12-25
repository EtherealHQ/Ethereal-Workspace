-- project-service schema & tables
CREATE SCHEMA IF NOT EXISTS projects;

CREATE TABLE IF NOT EXISTS projects.projects (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL,
    key TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed', 'archived')),
    icon TEXT NOT NULL DEFAULT 'folder-kanban',
    color TEXT NOT NULL DEFAULT '#6366f1',
    lead_id UUID,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (workspace_id, key)
);

CREATE TABLE IF NOT EXISTS projects.cycles (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL,
    project_id UUID NOT NULL REFERENCES projects.projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('planned', 'active', 'completed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects.labels (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL,
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#71717a',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (workspace_id, name)
);

CREATE TABLE IF NOT EXISTS projects.tasks (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL,
    project_id UUID NOT NULL REFERENCES projects.projects(id) ON DELETE CASCADE,
    cycle_id UUID REFERENCES projects.cycles(id) ON DELETE SET NULL,
    identifier TEXT NOT NULL,
    title TEXT NOT NULL,
    description_md TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('backlog', 'todo', 'in_progress', 'in_review', 'done')),
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('urgent', 'high', 'medium', 'low')),
    position INTEGER NOT NULL DEFAULT 0,
    assignee_id UUID,
    assignee_name TEXT,
    reporter_id UUID NOT NULL,
    due_date TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (workspace_id, identifier)
);

CREATE TABLE IF NOT EXISTS projects.task_labels (
    task_id UUID NOT NULL REFERENCES projects.tasks(id) ON DELETE CASCADE,
    label_id UUID NOT NULL REFERENCES projects.labels(id) ON DELETE CASCADE,
    PRIMARY KEY (task_id, label_id)
);

CREATE TABLE IF NOT EXISTS projects.subtasks (
    id UUID PRIMARY KEY,
    task_id UUID NOT NULL REFERENCES projects.tasks(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    position INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects.comments (
    id UUID PRIMARY KEY,
    task_id UUID NOT NULL REFERENCES projects.tasks(id) ON DELETE CASCADE,
    author_id UUID NOT NULL,
    author_name TEXT NOT NULL,
    body_md TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects.activity_log (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL,
    actor_id UUID NOT NULL,
    actor_name TEXT NOT NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id UUID NOT NULL,
    target_title TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_projects_workspace ON projects.projects (workspace_id);
CREATE INDEX IF NOT EXISTS idx_tasks_workspace_project ON projects.tasks (workspace_id, project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status_position ON projects.tasks (project_id, status, position);
CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON projects.tasks (workspace_id, assignee_id);
CREATE INDEX IF NOT EXISTS idx_activity_workspace_created ON projects.activity_log (workspace_id, created_at DESC);

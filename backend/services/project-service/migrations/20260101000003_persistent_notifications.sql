-- Append-only migration: Persistent Workspace Notifications & @mentions
CREATE TABLE IF NOT EXISTS projects.notifications (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL,
    to_email TEXT NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    event_type TEXT NOT NULL,
    delivery_status TEXT NOT NULL DEFAULT 'outbox',
    provider_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_projects_notifications_ws
    ON projects.notifications (workspace_id, created_at DESC);

-- Append-only migration: Custom Workspace Roles (SoD RBAC) & First-Login Password Policy
ALTER TABLE identity.users
    ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS identity.workspace_roles (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES identity.workspaces(id) ON DELETE CASCADE,
    slug TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_system BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (workspace_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_identity_workspace_roles_ws
    ON identity.workspace_roles (workspace_id);

ALTER TABLE identity.memberships
    ADD COLUMN IF NOT EXISTS custom_role_id UUID REFERENCES identity.workspace_roles(id) ON DELETE SET NULL;

ALTER TABLE identity.instance_settings
    ALTER COLUMN default_theme SET DEFAULT 'claude-plus.css';

UPDATE identity.instance_settings
    SET default_theme = 'claude-plus.css'
    WHERE default_theme = 'claude';

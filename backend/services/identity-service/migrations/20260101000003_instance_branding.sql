-- Append-only migration: White-label instance branding & first-run setup state
CREATE TABLE IF NOT EXISTS identity.instance_settings (
    id SMALLINT PRIMARY KEY CHECK (id = 1),
    app_name TEXT NOT NULL DEFAULT 'Ethereal Workspace',
    tagline TEXT NOT NULL DEFAULT 'Projects, Kanban boards, and nested team documentation in one place.',
    login_logo_url TEXT,
    console_logo_url TEXT,
    default_theme TEXT NOT NULL DEFAULT 'claude',
    sandbox_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    setup_completed BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

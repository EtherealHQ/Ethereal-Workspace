-- Workspace Storage Assets (Public CDN Media/Covers & Private Confidential Files)
CREATE TABLE IF NOT EXISTS projects.storage_assets (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL,
    folder TEXT NOT NULL DEFAULT 'media',
    visibility TEXT NOT NULL DEFAULT 'public',
    file_name TEXT NOT NULL,
    storage_path TEXT NOT NULL,
    public_url TEXT,
    mime_type TEXT NOT NULL,
    size_bytes BIGINT NOT NULL DEFAULT 0,
    uploaded_by UUID NOT NULL,
    uploaded_by_name TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_storage_assets_workspace_folder
    ON projects.storage_assets (workspace_id, folder, created_at DESC);

-- Internal Encrypted Vault Secrets (AES-256-GCM, Owner/Admin RBAC restricted)
CREATE TABLE IF NOT EXISTS projects.vault_secrets (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'api_key',
    ciphertext_b64 TEXT NOT NULL,
    nonce_b64 TEXT NOT NULL,
    notes TEXT,
    created_by UUID NOT NULL,
    created_by_name TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vault_secrets_workspace
    ON projects.vault_secrets (workspace_id, created_at DESC);

-- Append-only migration: Owner-controlled MCP Server toggle
ALTER TABLE identity.instance_settings
    ADD COLUMN IF NOT EXISTS mcp_enabled BOOLEAN NOT NULL DEFAULT FALSE;

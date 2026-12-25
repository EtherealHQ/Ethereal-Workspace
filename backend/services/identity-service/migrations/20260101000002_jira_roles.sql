-- Append-only migration: Expand RBAC roles for Jira-grade workflows
ALTER TABLE identity.memberships
    DROP CONSTRAINT IF EXISTS memberships_role_check;

ALTER TABLE identity.memberships
    ADD CONSTRAINT memberships_role_check
    CHECK (role IN ('owner', 'admin', 'project_manager', 'developer', 'qa', 'viewer', 'member', 'guest'));

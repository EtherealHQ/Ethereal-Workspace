-- Ethereal Workspace: Schema-per-service bootstrap
-- Compatible with local PostgreSQL 16 and Supabase Postgres Pooler

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE SCHEMA IF NOT EXISTS identity;
CREATE SCHEMA IF NOT EXISTS projects;
CREATE SCHEMA IF NOT EXISTS docs;

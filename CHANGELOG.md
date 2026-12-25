# Changelog

All notable changes to **Ethereal Workspace** are documented in this file.
This project adheres to [Semantic Versioning](https://semver.org/) and [Conventional Commits](https://www.conventionalcommits.org/).

## [Unreleased]

## [0.2.0] - 2026-12-25

### Added
- `identity-service` complete Clean Architecture implementation (`domain`, `application`, `infrastructure`, `presentation`).
- Argon2id password hashing, JWT Bearer auth + gateway header extraction (`/auth/register`, `/auth/login`, `/auth/me`).
- Multi-Workspace management (`/workspaces`, `/workspaces/switch`), member invitations, and RBAC guards (`owner`, `admin`, `member`, `guest`) with last-owner protection.
- One-Click Demo / Sandbox Mode (`POST /auth/sandbox`) provisioning isolated sandbox users & workspaces.
- Both `PostgresIdentityRepository` (`sqlx` against `identity.*` Supabase schema) and `InMemoryIdentityRepository` with full HTTP integration tests.

## [0.1.0] - 2026-12-25

### Added
- Engineering governance (`docs/RULES.md`), 10-Phase Production Roadmap (`docs/ROADMAP.md`) with Notion-style Wiki MVP & Dual-Target Vercel + VM architecture, and GitHub PR template.
- Rust Cargo workspace, `shared-kernel` crate (JWT, RBAC, `DomainError`, `ApiResponse`, `DomainEvent`, Tracing, and Supabase Transaction Pooler `DbConfig`/`create_pg_pool`).
- Schema-per-service PostgreSQL/Supabase migrations (`identity.*`, `projects.*`, `docs.*`).
- Clean Architecture skeletons with Dual-Target `lib.rs` router factories for `api-gateway`, `identity-service`, `project-service`, and `docs-service`.
- Unified `vercel-adapter` crate + root `vercel.json` proving zero-duplication Full Vercel Serverless + VM/Docker portability.
- Local development `docker-compose.dev.yml`, `Makefile`, and `.env.example`.

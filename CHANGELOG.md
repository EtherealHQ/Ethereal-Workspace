# Changelog

All notable changes to **Ethereal Workspace** are documented in this file.
This project adheres to [Semantic Versioning](https://semver.org/) and [Conventional Commits](https://www.conventionalcommits.org/).

## [Unreleased]

### Added
- Engineering governance (`docs/RULES.md`) and 10-Phase Production Roadmap (`docs/ROADMAP.md`) including Notion-style Wiki MVP and Dual-Target Vercel + VM architecture.
- Rust Cargo workspace, `shared-kernel` crate (JWT, RBAC, DomainError, ApiResponse, DomainEvent, Tracing).
- Schema-per-service PostgreSQL/Supabase migrations (`identity.*`, `projects.*`, `docs.*`).
- Clean Architecture skeletons for `api-gateway`, `identity-service`, `project-service`, and `docs-service`.
- Local development `docker-compose.dev.yml`, `Makefile`, and `.env.example`.

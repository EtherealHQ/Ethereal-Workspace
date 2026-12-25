# Ethereal Workspace

An open-source, production-grade **All-in-One Team Workspace & Project Management Platform** combining Linear-style Project/Task Boards, Notion-style Team Docs, and a Workspace Telemetry Dashboard — built with **Ethereal UI**, **Rust**, **Clean Architecture**, and **Microservices**.

## Architecture

```mermaid
flowchart LR
    FE["Frontend (React 19 + Ethereal UI + Tailwind v4)"] -->|HTTPS / REST + JWT| GW["api-gateway (:8080)"]
    GW -->|/api/v1/auth, /workspaces| ID["identity-service (:8081)"]
    GW -->|/api/v1/projects, /tasks| PR["project-service (:8082)"]
    GW -->|/api/v1/docs| DC["docs-service (:8083)"]
    ID --> PG1[("PostgreSQL: identity.*")]
    PR --> PG2[("PostgreSQL: projects.*")]
    DC --> PG3[("PostgreSQL: docs.*")]
```

Every microservice enforces strict **Clean Architecture**:
`domain` (pure entities, value objects, traits) -> `application` (use cases, DTOs) -> `infrastructure` (PostgreSQL `sqlx` & in-memory sandbox repos) -> `presentation` (Axum HTTP handlers & routers).

## Quickstart

```bash
# 1. Copy environment variables
make setup

# 2. Check & test Rust workspace
make check
make test

# 3. Run full stack with Docker Compose
make dev-up
```

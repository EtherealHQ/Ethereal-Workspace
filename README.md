# Ethereal Workspace (`v1.0.0`)

An open-source, production-grade **All-in-One Team Workspace & Project Management Platform** combining **Linear-style Project/Kanban Boards**, **Notion-style Team Docs/Wiki**, and a **Workspace Telemetry Dashboard** — built with **Ethereal UI (872+ OKLCH themes)**, **Rust**, **Clean Architecture**, **Supabase PostgreSQL**, and **Dual-Target (Vercel + VM/Docker)** deployment portability.

---

## Architecture

```mermaid
flowchart LR
    FE["Frontend PWA (React 19 + Ethereal UI + Tailwind v4)"] -->|HTTPS / REST + JWT| GW["api-gateway (:8080) / vercel-adapter"]
    GW -->|/api/v1/auth, /workspaces| ID["identity-service (:8081)"]
    GW -->|/api/v1/projects, /tasks, /dashboard| PR["project-service (:8082)"]
    GW -->|/api/v1/docs, /templates| DC["docs-service (:8083)"]
    ID --> PG1[("Supabase PG: identity.*")]
    PR --> PG2[("Supabase PG: projects.*")]
    DC --> PG3[("Supabase PG: docs.*")]
```

Every microservice strictly enforces **Clean Architecture**:
`domain/` (zero framework/DB imports) -> `application/` (use cases & DTOs) -> `infrastructure/` (Supabase/Postgres `sqlx` & in-memory repos) -> `presentation/` (Axum HTTP routers) -> `lib.rs` (Dual-Target router factory) + `main.rs` (VM binary).

---

## Core Features

- **Workspace Overview Dashboard (`/`)**: Live KPI stat cards, My Assigned Tasks, Upcoming Deadlines, Recent Activity Feed, and Quick Action modals (`+ New Task`, `+ New Doc`, `+ New Project`).
- **Linear-Style Projects & Kanban Board (`/projects`, `/projects/:id`)**: HTML5 Drag-and-Drop Kanban columns (`Backlog`, `To Do`, `In Progress`, `In Review`, `Done`) with optimistic UI rollback, switchable Table/List view, multi-facet filters, and Slide-Over Task Detail Drawer (subtasks, labels, Markdown description + preview, comments).
- **Notion-Style Team Docs / Wiki (`/docs`, `/docs/:id`)**: Collapsible nested page tree, favorites, breadcrumbs, page cover banners, linked project properties, **Slash-Command (`/`) Block Editor** (`/h1`, `/h2`, `/todo`, `/code`, `/callout`, `/table`, `/quote`, `/divider`), Edit/Split/Preview modes, debounced auto-save with optimistic locking, starter templates (`PRD`, `Meeting Notes`, `RFC`, `Sprint Retro`), PostgreSQL GIN Full-Text Search, and `.md` export.
- **Global Command Palette (`Ctrl/Cmd + K`) & Power-User Shortcuts**: Cross-service search across Projects, Tasks, and Docs + `G+D`, `G+P`, `G+W`, `G+S`, `?` cheat-sheet.
- **872+ Official Ethereal UI OKLCH Themes**: Real-time Light/Dark + searchable theme switcher (`Claude +`, `Claude Blu`, `Light Green`, `Cyberpunk`, etc.) with automatic contrast safeguards.
- **Auth, Multi-Workspace RBAC & One-Click Sandbox Mode**: Argon2id + JWT auth, `owner/admin/member/guest` RBAC, and isolated one-click sandbox sessions.

---

## Quickstart (Local Development)

```bash
# 1. Setup environment
make setup

# 2. Verify Rust workspace (fmt, clippy, tests)
make fmt && make clippy && make test

# 3. Run full stack via Docker Compose
make dev-up
```

For **Supabase + Vercel** or **Self-Hosted VM/VPS** production deployment, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
For engineering, Clean Architecture, and GitFlow release rules, see [docs/RULES.md](docs/RULES.md) and [docs/ROADMAP.md](docs/ROADMAP.md).

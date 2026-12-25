You are a Staff Full-Stack Systems Architect & Principal Rust Engineer.
Build **Ethereal Workspace** — an open-source, production-grade **All-in-One Team Workspace & Project Management Platform** (combining Linear-style Project/Task Boards, Notion-style Team Docs, and Workspace Dashboard) built with **Ethereal UI**, **Rust**, **Clean Architecture**, and **Microservices**.

---

## 1. Tech Stack & Constraints

### Frontend (`/frontend`)
- **Framework:** Astro 5 + React 19 Islands (or Vite + React 19 SPA — keep it fast and clean) with TypeScript strict mode.
- **Design System:** **Ethereal UI** (`@etherealui/react`, `lucide-react`, `@radix-ui/*`, `clsx`, `tailwind-merge`, `class-variance-authority`).
- **Styling:** Tailwind CSS v4 native (`@import "tailwindcss";` + `@import "@etherealui/react/styles.css";`). **NO `tailwind.config.js`**.
- **Strict Ethereal UI Rules:**
  - Follow `ETHEREAL_AGENT_GUIDE.md` as the single source of truth.
  - **Dark-first telemetry aesthetic** (`#09090b` canvas, `#121215` elevated panels, crisp subtle borders).
  - **Golden Token Pairing Rule:** NEVER hardcode `text-white` on semantic backgrounds. Always pair `bg-primary text-primary-foreground`, `bg-card text-card-foreground`, `bg-muted text-muted-foreground`, `bg-sidebar text-sidebar-foreground`.
  - Use Ethereal UI primitives & blocks (`stat-card`, `kanban-board`, `data-table`, dialogs, command palette, tabs, badges).
  - Include light/dark + Ethereal OKLCH theme preset support.

### Backend (`/services` — Rust Cargo Workspace)
- **Language & Runtime:** Rust (Edition 2021+), `tokio`, `axum`, `tower-http`, `sqlx` (PostgreSQL / Supabase compatible), `serde`, `tracing`, `uuid`, `chrono`, `jsonwebtoken`, `argon2` (or `bcrypt`).
- **Architecture:** **Microservices + Strict Clean Architecture** inside a single **Cargo Workspace**:
  ```text
  backend/
  ├── Cargo.toml                  # Workspace manifest
  ├── crates/
  │   └── shared-kernel/          # Shared DomainError, ApiResponse, JWT Claims, Tracing, Event contracts
  └── services/
      ├── api-gateway/            # Single entry point (:8080) — routing, JWT verification, CORS, rate limit, request ID
      ├── identity-service/       # (:8081) Auth, Users, Workspaces, Memberships, RBAC (owner/admin/member/guest)
      ├── project-service/        # (:8082) Projects, Cycles/Sprints, Tasks, Kanban Columns, Subtasks, Comments, Labels
      └── docs-service/           # (:8083) Nested Team Wiki/Docs, Markdown content, Favorites, Full-text Search
  ```
- **Clean Architecture Layering (MANDATORY inside every microservice):**
  ```text
  src/
  ├── domain/          # Pure entities, value objects, domain errors, repository traits (ZERO framework/DB imports)
  ├── application/     # Use cases / command & query handlers, DTOs, port traits
  ├── infrastructure/  # Postgres (sqlx) repository implementations, in-memory/sandbox store, event publisher
  ├── presentation/    # Axum HTTP routers, handlers, request/response mappers, middleware
  └── main.rs          # Composition root (DI wiring, config loading, graceful shutdown)
  ```
- **Database Strategy:** PostgreSQL (works locally via Docker Compose AND on Supabase Pooler in production) using **schema-per-service** (`identity.*`, `projects.*`, `docs.*`) so each microservice owns its data with isolated migrations, while still being affordable on a single Postgres/Supabase instance.

---

## 2. Core MVP Features (All-in-One Workspace Dashboard)

1. **Workspace Overview Dashboard (`/`)**
   - KPI Stat Cards: Active Projects, Tasks In Progress, Completed This Week, Team Docs count.
   - "My Assigned Tasks" quick widget + Upcoming Deadlines.
   - Recent Activity Feed & Quick Actions (`+ New Task`, `+ New Doc`, `+ New Project`).
2. **Projects & Task Board (`/projects`, `/projects/:id`)**
   - Switchable **Kanban Board** (drag-and-drop across `Backlog`, `To Do`, `In Progress`, `In Review`, `Done`) and **Table / List View**.
   - Slide-over **Task Detail Drawer**: title, status, priority (`urgent/high/medium/low`), assignee, due date, labels, checklist/subtasks, markdown description, and comments.
   - Filters by assignee, priority, label, and search query.
3. **Team Docs / Wiki (`/docs`, `/docs/:id`)**
   - Nested page tree in sidebar (parent/child pages with icons).
   - Clean Markdown / rich-text editor with live preview, auto-save indicator, and link-to-project relation.
4. **Global Command Palette (`Cmd/Ctrl + K`)**
   - Instant jump to any project, task, doc, or quick action.
5. **Auth & Sandbox Showcase Mode (`/login`, `/settings`)**
   - Real JWT email/password auth + Workspace member management (invite & role assignment).
   - Built-in **One-Click Demo / Sandbox Mode** with isolated session state so OSS visitors can try the live app without polluting production data.

---

## 3. Infrastructure & Developer Experience

- `docker-compose.dev.yml` spinning up Postgres + all 4 Rust microservices + Frontend with healthchecks.
- Unified `.env.example` and clean `Makefile` or root `package.json` scripts (`dev`, `build`, `lint`, `test`).
- Unit tests for `domain` & `application` use cases (mocking repository traits) + integration healthcheck endpoints (`GET /health`) on every service.
- Clean `README.md` with architecture diagram (Mermaid), quickstart, and screenshots/demo instructions for open-source contributors.

---

## 4. Execution Plan (Build Step-by-Step)

Execute in clean, verifiable phases — do NOT skip compilation/verification between phases:
1. **Phase 1 — Workspace Scaffolding:** Initialize monorepo, Cargo workspace, `shared-kernel`, `docker-compose.dev.yml`, and SQL migrations for `identity`, `projects`, and `docs` schemas.
2. **Phase 2 — Core Microservices (Clean Architecture):** Implement `identity-service`, `project-service`, `docs-service`, and `api-gateway` with full `domain -> application -> infrastructure -> presentation` separation and `cargo check` / `cargo test` passing.
3. **Phase 3 — Frontend Dashboard (Ethereal UI):** Scaffold `/frontend` with Ethereal UI + Tailwind v4, build the App Shell (collapsible sidebar, workspace switcher, `Cmd+K` command palette), Dashboard Overview, Projects Kanban/List, Docs Wiki, and Login/Sandbox flow.
4. **Phase 4 — End-to-End Verification:** Verify `cargo clippy --workspace -- -D warnings`, frontend production build, and live API flows across the gateway.

Start with **Phase 1** now and show me the exact folder structure and workspace setup before moving to Phase 2.

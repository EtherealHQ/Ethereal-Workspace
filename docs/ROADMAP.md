# Ethereal Workspace — Full 10-Phase Production Roadmap

This roadmap tracks every **Phase**, **Microphase**, **Git Branch**, **Release Tag**, and **Definition of Done (DoD)** from initial governance to a startup-ready, dual-target (Full Vercel + VM/Docker), multi-device **v1.0.0** platform combining **Linear-style Project/Task Boards** and **Notion-style Team Docs/Wiki**.

---

## Phase 0 — Governance, Rules & Git Foundation
- [x] **0.1** (`chore/repo-governance`): Create `docs/RULES.md` covering Clean Architecture, Dual-Target Vercel+VM, Supabase Pooler, Ethereal UI, and GitFlow/Release rules.
- [x] **0.2** (`chore/repo-governance`): Create `docs/ROADMAP.md` (10 Phases + Microphases including Notion-like Wiki MVP) & `.github/PULL_REQUEST_TEMPLATE.md`.
- [x] **0.3** (`chore/repo-governance`): Initialize Git repository (`main` + `develop`), commit governance & Phase 1 baseline cleanly.
- **DoD:** Clean Git history on `main` & `develop`, rules locked.

---

## Phase 1 — Workspace, Supabase & Dual-Target Skeleton *(Release: `release/v0.1.0` -> Tag `v0.1.0`)*
- [x] **1.1** (`feat/workspace-foundation`): Monorepo scaffold, Rust Cargo workspace, `shared-kernel`, SQL migrations (`identity.*`, `projects.*`, `docs.*`), Docker Compose.
- [ ] **1.2** (`feat/dual-target-lib-refactor`): Refactor all 4 microservices to expose `lib.rs` (`build_router`) + thin `main.rs`, plus shared Supabase `PgPool` builder with `statement_cache_capacity(0)` (Transaction Pooler `6543`) & `DIRECT_URL` (`5432`) migration support.
- [ ] **1.3** (`feat/vercel-serverless-adapter`): Add Vercel Dual-Target adapter (`vercel.json` + Rust serverless entrypoint wrapping the exact same Axum routers) alongside VM Dockerfiles.
- **DoD:** `cargo clippy -- -D warnings` & `cargo test` green; both VM binary build and Vercel adapter structure verified.

---

## Phase 2 — Identity, Auth, RBAC & Multi-Workspace *(Release: `release/v0.2.0` -> Tag `v0.2.0`)*
- [ ] **2.1** (`feat/identity-auth`): `identity-service` Domain & Application — Register, Login, Argon2id password hashing, JWT Access + Refresh tokens, `/auth/me`.
- [ ] **2.2** (`feat/identity-workspaces-rbac`): Multi-Workspace CRUD, Workspace switching, Member invitations, RBAC enforcement (`owner`, `admin`, `member`, `guest`).
- [ ] **2.3** (`feat/identity-sandbox-mode`): One-Click Demo / Sandbox Mode — isolated ephemeral sandbox workspace & pre-seeded demo credentials so prospects/investors can test safely without polluting production data.
- [ ] **2.4** (`feat/identity-postgres-repo`): Supabase PostgreSQL `sqlx` repository + In-Memory repository + full unit & handler tests.
- **DoD:** Auth + RBAC + Sandbox working end-to-end with unit tests passing.

---

## Phase 3 — Projects, Cycles & Linear-Style Kanban Engine *(Release: `release/v0.3.0` -> Tag `v0.3.0`)*
- [ ] **3.1** (`feat/projects-core`): `project-service` Projects, Cycles/Sprints, and Workspace Labels CRUD.
- [ ] **3.2** (`feat/projects-kanban-tasks`): Tasks CRUD, Kanban Columns (`backlog`, `todo`, `in_progress`, `in_review`, `done`), drag-and-drop position reordering, priority (`urgent/high/medium/low`), due dates, assignee.
- [ ] **3.3** (`feat/projects-subtasks-comments`): Subtasks/Checklists, Markdown Comments, multi-facet filtering (assignee, priority, label, status, search), and Activity Feed logging.
- [ ] **3.4** (`feat/projects-dashboard-kpi`): Workspace Overview KPI aggregation endpoint (Active Projects, Tasks In Progress, Completed This Week, My Assigned Tasks, Upcoming Deadlines, Recent Activity).
- **DoD:** Full `project-service` Postgres + In-Memory repos and unit tests green.

---

## Phase 4 — Notion-Style Team Docs / Wiki & Full-Text Search *(Release: `release/v0.4.0` -> Tag `v0.4.0`)*
- [ ] **4.1** (`feat/docs-nested-tree`): `docs-service` Nested Page Hierarchy (`parent_id` unlimited depth, tree builder, cycle-prevention validation, sidebar position reordering, page icon & cover image metadata).
- [ ] **4.2** (`feat/docs-notion-mvp-features`): Notion-style MVP backend capabilities:
  - Block-friendly Markdown content + auto-save optimistic locking (`version` / `updated_at`).
  - **Page Properties & Relations:** Link doc to a Project (`project_id`), tags, status (`draft`, `published`, `archived`), and Favorites/Pinned pages.
  - **Page Templates:** Built-in starter templates (Meeting Notes, PRD, RFC, Sprint Retro, Onboarding Guide).
  - **Backlinks & Breadcrumbs:** Compute ancestor breadcrumb trail and linked project context.
- [ ] **4.3** (`feat/docs-fulltext-search`): PostgreSQL Full-Text Search (`search_tsv` GIN index with title/body ranking) + snippet highlighting + unified search DTO for `Cmd+K`.
- **DoD:** Nested Wiki tree, templates, favorites, project links, and FTS working with Postgres + In-Memory repos & tests.

---

## Phase 5 — API Gateway, Security & Resilience *(Release: `release/v0.5.0` -> Tag `v0.5.0`)*
- [ ] **5.1** (`feat/gateway-routing-auth`): `api-gateway` reverse proxy routing (`/api/v1/auth`, `/workspaces`, `/projects`, `/tasks`, `/docs`, `/dashboard`, `/search`), JWT verification middleware, trusted header injection (`x-user-id`, `x-workspace-id`, `x-workspace-role`, `x-sandbox-mode`, `x-request-id`).
- [ ] **5.2** (`feat/gateway-resilience`): Per-IP/per-user rate limiting, strict CORS, request size limits, upstream timeouts, circuit-breaker style error mapping.
- [ ] **5.3** (`feat/gateway-unified-search`): Cross-service Global Search aggregator (`GET /api/v1/search?q=...` combining Projects, Tasks, and Docs for `Cmd+K`).
- **DoD:** All backend APIs accessible cleanly via single `:8080` gateway AND Vercel serverless router.

---

## Phase 6 — Frontend Core Shell & Ethereal UI Design System *(Release: `release/v0.6.0` -> Tag `v0.6.0`)*
- [ ] **6.1** (`feat/frontend-scaffold`): Scaffold `/frontend` (Vite + React 19 + TS strict + Tailwind v4 + `@etherealui/react` + `lucide-react` + TanStack Query + React Router).
- [ ] **6.2** (`feat/frontend-theme-engine`): Dark-first telemetry theme (`#09090b` / `#121215`), Light/Dark toggle, and Ethereal OKLCH theme preset switcher following Golden Token Pairing Rule.
- [ ] **6.3** (`feat/frontend-app-shell`): Multi-device responsive App Shell (Desktop collapsible sidebar, Tablet/Mobile drawer & bottom nav), Workspace Switcher, Global `Cmd/Ctrl + K` Command Palette.
- [ ] **6.4** (`feat/frontend-auth-sandbox`): `/login`, `/register`, One-Click Sandbox Showcase Mode entry + persistent sandbox banner, and `/settings` (Workspace profile, Member invites, RBAC role management).
- **DoD:** Responsive App Shell + Auth + Sandbox verified on Desktop & Mobile viewports; `pnpm build` green.

---

## Phase 7 — Frontend Feature Modules: Dashboard, Linear Board & Notion Wiki *(Release: `release/v0.7.0` -> Tag `v0.7.0`)*
- [ ] **7.1** (`feat/frontend-dashboard`): Workspace Overview (`/`) — KPI Stat Cards, "My Assigned Tasks", Upcoming Deadlines, Recent Activity Feed, Quick Actions (`+ New Task`, `+ New Doc`, `+ New Project`).
- [ ] **7.2** (`feat/frontend-projects-kanban`): Projects & Task Board (`/projects`, `/projects/:id`) — Switchable Drag-and-Drop **Kanban Board** + **Data Table / List View**, Filters (assignee, priority, label, search), and Slide-over **Task Detail Drawer** (subtasks, markdown description, comments).
- [ ] **7.3** (`feat/frontend-docs-notion-wiki`): **Notion-Style Team Docs Workspace (`/docs`, `/docs/:id`)**:
  - Collapsible nested page tree in sidebar (create subpage, favorite/pin, delete, breadcrumbs).
  - Page Header with selectable Icon, Cover banner, Properties bar (Linked Project, Status, Tags, Last Updated).
  - **Slash-Command (`/`) Block/Markdown Editor** (`/h1`, `/h2`, `/todo`, `/code`, `/callout`, `/table`, `/quote`, `/divider`) with split/toggle Live Preview, auto-save status indicator, Page Template picker, and Export Markdown.
- **DoD:** Complete MVP feature parity across Dashboard, Linear-style Kanban, and Notion-style Wiki.

---

## Phase 8 — Real-Time Sync, Multi-Device PWA & Power-User UX *(Release: `release/v0.8.0` -> Tag `v0.8.0`)*
- [ ] **8.1** (`feat/optimistic-ui-cache`): Optimistic UI mutations for Kanban drag-and-drop, subtask toggles, and Notion doc auto-save with automatic rollback on failure.
- [ ] **8.2** (`feat/realtime-sync`): Live workspace sync (Supabase Realtime / SSE polling fallback — compatible with both Vercel Serverless & VM) for multi-device collaboration.
- [ ] **8.3** (`feat/pwa-shortcuts`): Progressive Web App (`manifest.webmanifest`, icons, offline-aware shell) + Linear/Notion keyboard shortcuts (`C` new task, `N` new doc, `G+D` dashboard, `G+P` projects, `Cmd+K` palette).
- **DoD:** Opening the same workspace on Laptop + Mobile syncs changes cleanly and installs as a PWA.

---

## Phase 9 — Production Hardening, Observability & CI/CD *(Release: `release/v0.9.0` -> Tag `v0.9.0`)*
- [ ] **9.1** (`feat/security-audit-log`): Security hardening (OWASP API checklist, input sanitization, rate-limit tuning, workspace audit trail endpoint & UI log).
- [ ] **9.2** (`feat/observability-readiness`): `/health` (liveness) + `/ready` (Supabase DB ping readiness), structured JSON logs with `x-request-id` correlation across all 4 services.
- [ ] **9.3** (`chore/github-actions-ci`): GitHub Actions workflows — CI on PR (`cargo fmt`, `cargo clippy -- -D warnings`, `cargo test`, `pnpm typecheck && pnpm build`) + automated GitHub Release notes on `v*` tags.
- **DoD:** Green CI pipeline, zero clippy warnings, full audit & readiness probes verified.

---

## Phase 10 — Multi-Target Deployment, Load Testing & v1.0.0 Launch *(Release: `release/v1.0.0` -> Tag `v1.0.0`)*
- [ ] **10.1** (`test/e2e-suite`): End-to-End API & UI verification suite covering Auth -> Workspace -> Project -> Kanban -> Notion Docs -> Global Search -> Sandbox isolation.
- [ ] **10.2** (`docs/deployment-playbooks`): Production deployment playbooks & scripts for:
  - **Target 1:** 100% Full Vercel + Supabase (zero-cost startup launch).
  - **Target 2:** Self-hosted VM / VPS (`docker-compose.prod.yml` + Caddy/Nginx automatic HTTPS + Supabase).
- [ ] **10.3** (`release/v1.0.0`): Final `CHANGELOG.md`, open-source `README.md` with architecture diagrams & screenshots, merge to `main`, create annotated tag **`v1.0.0`**.
- **DoD:** Production-hardened **Ethereal Workspace v1.0.0** live and battle-tested on both Vercel and VM!

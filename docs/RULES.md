# Ethereal Workspace — Engineering Rules & Architecture Governance

This document is the **Single Source of Truth** for all engineering, architecture, database, UI, and Git/GitHub standards in **Ethereal Workspace**. Every contributor and AI coding agent MUST follow these rules without exception.

---

## 1. System Architecture & Clean Architecture Boundaries

Ethereal Workspace is a **Microservices + Strict Clean Architecture** platform designed with **Dual-Target Runtime Portability** (deployable 100% on **Vercel + Supabase** for early-stage startup velocity, AND deployable on **VM / VPS / Docker / Kubernetes** for dedicated scale — using the exact same Rust codebase).

### 1.1 Mandatory Clean Architecture Layering (Inside Every Microservice)
Every service (`identity-service`, `project-service`, `docs-service`, `api-gateway`) MUST maintain strict dependency direction (`presentation` & `infrastructure` -> `application` -> `domain`):

```text
src/
├── domain/          # Pure entities, value objects, domain errors, repository traits
│                    # RULE: ZERO imports from axum, sqlx, reqwest, tokio::net, or vercel_runtime!
├── application/     # Use cases (commands & queries), DTOs, service ports, unit tests with mocks
│                    # RULE: Depends ONLY on domain/ and shared-kernel.
├── infrastructure/  # Postgres (sqlx) repos, in-memory/sandbox repos, Argon2 hasher, event publishers
│                    # RULE: Implements domain repository traits.
├── presentation/    # Axum routers, HTTP handlers, request/response mappers, extractors
│                    # RULE: Thin handlers; delegate all business logic to application/ use cases.
├── lib.rs           # Exposes `pub fn build_router(state) -> axum::Router` + module wiring
└── main.rs          # Thin VM/Docker composition root (env loading, DI, TcpListener, graceful shutdown)
```

### 1.2 Dual-Target Runtime Adapter Rule (Full Vercel + VM/Docker)
- **NEVER lock business logic or Axum route registration inside `main.rs`.**
- Every microservice exports a transport-agnostic `axum::Router` from `lib.rs`.
- **Target 1 — Full Vercel (Serverless):** `deploy/vercel` (or root `api/` Rust serverless functions using `vercel_runtime`) wraps the exact same `axum::Router` from each microservice crate. Zero business logic duplication.
- **Target 2 — VM / Docker / VPS / Local:** Each microservice runs as its own standalone binary (`api-gateway:8080`, `identity-service:8081`, `project-service:8082`, `docs-service:8083`) orchestrated via `docker-compose.dev.yml` / `docker-compose.prod.yml`.
- **Stateless Mandate:** Production code MUST NOT rely on process-local memory for persistent state (so Vercel Serverless invocations and multi-replica VMs behave identically). In-memory stores are ONLY for unit tests and local zero-DB sandbox dev.

---

## 2. Database & Supabase Rules (Schema-per-Service)

We use **Supabase PostgreSQL** as the primary database (compatible with local Docker Postgres 16) with strict **schema-per-service** isolation:

| Microservice | Owned Schema | Core Tables |
| :--- | :--- | :--- |
| `identity-service` | `identity.*` | `users`, `workspaces`, `memberships`, `invitations` |
| `project-service` | `projects.*` | `projects`, `cycles`, `labels`, `tasks`, `task_labels`, `subtasks`, `comments`, `activity_log` |
| `docs-service` | `docs.*` | `documents`, `doc_templates`, `doc_revisions` |

### Mandatory Supabase & `sqlx` Rules
1. **Strict Schema Ownership:** A service MUST NEVER query or `JOIN` tables belonging to another service's schema. Cross-service relations use UUID references + API/event contracts.
2. **Supabase Transaction Pooler (`DATABASE_URL`, port `6543`):**
   - Runtime queries MUST connect via Supabase Transaction Pooler with `PgConnectOptions::statement_cache_capacity(0)` to prevent PgBouncer prepared-statement collisions.
3. **Direct Connection (`DIRECT_URL`, port `5432`):**
   - SQL migrations MUST run against `DIRECT_URL` (Session/Direct mode).
4. **Migrations are Append-Only:** Never edit an already-applied migration file; create a new timestamped migration instead.
5. **Parameterized Queries Only:** Zero string-concatenated SQL. Always bind parameters via `sqlx`.

---

## 3. Frontend & Ethereal UI Rules

1. **Single Source of Truth:** Follow `ETHEREAL_AGENT_GUIDE.md` strictly.
2. **Stack:** Vite + React 19 + TypeScript (`strict: true`), Tailwind CSS v4 native (`@import "tailwindcss";` + `@import "@etherealui/react/styles.css";`), **NO `tailwind.config.js`**.
3. **Dark-First Telemetry Aesthetic:** `#09090b` canvas, `#121215` elevated panels, crisp subtle borders, Light/Dark + Ethereal OKLCH theme presets.
4. **Golden Token Pairing Rule:** NEVER hardcode `text-white` or raw hex colors on semantic surfaces. Always pair:
   - `bg-primary text-primary-foreground`
   - `bg-card text-card-foreground`
   - `bg-muted text-muted-foreground`
   - `bg-sidebar text-sidebar-foreground`
5. **Multi-Device First:** Every screen MUST work seamlessly across Desktop (1280px+), Tablet (768px+), and Mobile (375px+) with collapsible sidebar / mobile drawer and PWA installability.

---

## 4. Git, GitHub, Branching & Release Rules

### 4.1 Branching Strategy
- `main` — Production-ready branch. **ONLY** accepts merges from `release/vX.Y.Z` or `hotfix/vX.Y.Z`. Direct feature commits to `main` are forbidden.
- `develop` — Primary integration branch where completed features are merged and verified before cutting a release.
- `feat/<scope>-<short-name>` — **Every new feature MUST be created in a new branch from `develop`** (e.g., `feat/identity-auth`, `feat/docs-notion-blocks`, `feat/projects-kanban`).
- `fix/<scope>-<short-name>` — Bug fixes branched from `develop`.
- `chore/<short-name>` / `docs/<short-name>` — Tooling, CI/CD, governance, or documentation updates.
- `release/vX.Y.Z` — **Every release MUST be prepared in a dedicated branch prefixed with `release/`** (e.g., `release/v0.1.0`, `release/v1.0.0`):
  1. Branch `release/vX.Y.Z` from `develop`.
  2. Bump version numbers (`backend/Cargo.toml`, `frontend/package.json`) and update `CHANGELOG.md`.
  3. Run full verification suite (`cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo test`, `pnpm build`).
  4. Merge `release/vX.Y.Z` into `main` (with `--no-ff`) AND back-merge into `develop`.
  5. Create an **annotated Git tag** on `main`: `git tag -a vX.Y.Z -m "Release vX.Y.Z"`.

### 4.2 Commit Convention (Conventional Commits — Atomic per Feature)
Every commit MUST follow `<type>(<scope>): <imperative summary>`:
- `feat(identity): implement argon2 registration and jwt login`
- `feat(docs): add nested page tree and slash-command markdown blocks`
- `fix(gateway): propagate x-request-id on upstream timeout`
- `refactor(projects): extract router factory into lib.rs for dual-target`
- `chore(release): prepare release v0.1.0`
- `docs(rules): define supabase pooler and vercel adapter guidelines`

Keep commits **atomic per feature or microphase task** — never mix unrelated features in a single commit.

---

## 5. Quality Gates (Non-Negotiable Before Merge or Release)

Before merging any branch into `develop` or tagging a `release/vX.Y.Z`:
1. `cd backend && cargo fmt --all -- --check` passes.
2. `cd backend && cargo clippy --workspace --all-targets -- -D warnings` passes with **0 warnings/errors**.
3. `cd backend && cargo test --workspace` passes (all domain & application unit tests green).
4. `cd frontend && pnpm typecheck && pnpm build` passes (once `/frontend` is initialized in Phase 6).
5. Every microservice exposes `GET /health` returning `{ success: true, data: { service, status: "ok", ... } }`.

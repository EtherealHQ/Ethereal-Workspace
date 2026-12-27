# Changelog

All notable changes to **Ethereal Workspace** are documented in this file.
This project adheres to [Semantic Versioning](https://semver.org/) and [Conventional Commits](https://www.conventionalcommits.org/).

## [Unreleased]

## [1.12.2] - 2026-12-28

### Added
- **Daily Supabase Keep-Alive Cron (`vercel-adapter/src/lib.rs`, `vercel.json`)**: Added `GET /api/v1/cron/keepalive` running `SELECT 1` via `check_pg_health`, scheduled daily at `08:00 UTC` via Vercel Cron so Supabase Free Tier never pauses from inactivity.

### Fixed
- **Browser-Close Logout & Clean Cache Invalidation (`AuthContext.tsx`, `api.ts`, `App.tsx`)**: Switched auth tokens, session metadata, and React Query SWR cache to `sessionStorage` so refreshing the page stays signed in while closing Chrome or clicking Logout completely wipes session & cached data (and excluded `storage-status` and `vault-secrets` from persistence).
- **Zero-Stale HTML Caching (`vercel.json`)**: Added `Cache-Control: no-cache, no-store, must-revalidate` for SPA HTML routes and `Cache-Control: no-store` for `/api/*` so new deployments appear immediately on refresh.

## [1.12.1] - 2026-12-28

### Fixed
- **Clean Production UI Copy (`NotificationBellPopover.tsx`, `StoragePage.tsx`, `ProfilePage.tsx`, `LoginPage.tsx`, `storage.rs`)**: Replaced raw developer environment variable and infrastructure hints (`RESEND_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `.env`, `Vercel Environment Variables`, `API gateway`) with clean user-facing product copy.

## [1.12.0] - 2026-12-28

### Added
- **Workspace Storage & Internal Vault (`/storage`, `StoragePage.tsx`)**:
  - **Wiki Covers & Docs Media (Supabase Storage CDN)**: Multi-file image uploader storing assets in the `workspace-media` public CDN bucket with 1-click **Copy URL** and **Copy Markdown `![...](...)`**.
  - **Workspace Files**: Upload and share team PDFs, decks, and attachments.
  - **Internal Vault (Owner/Admin RBAC)**: Confidential files stored in the `workspace-private` bucket with zero public URL and 60-second **Signed URL** access, plus **AES-256-GCM Encrypted Secrets** (`projects.vault_secrets`) with masked-by-default display, explicit Reveal + Copy, and activity audit logging.
- **Notion 3-Tab Cover Picker & Markdown Image Rendering (`DocsPage.tsx`, `MarkdownRenderer.tsx`)**:
  - Upgraded Team Wiki Cover Picker with **Covers** (live from `/storage`), **Gradients**, and **Link** tabs, plus full image banner rendering.
  - Added `![alt](url)` image rendering with rounded figures and captions inside Team Wiki `Preview`.
- **SoD Vault Permissions (`types.ts`, `shared-kernel/src/auth.rs`)**: Added `vault.read` / `vault.manage` SoD permissions and `WorkspaceRole::can_manage_workspace()`.

## [1.11.0] - 2026-12-27

### Added
- **Rich Notion Markdown Reader (`MarkdownRenderer.tsx`, `DocsPage.tsx`)**: Added a dedicated `Preview` reader mode (default when opening Wiki pages) rendering headings, **bold**, *italic*, inline `code` pills, clickable links, nested bullets, numbered lists, checklists, callouts, quotes, Markdown tables, and copyable fenced code blocks.
- **Click-to-Edit Auto-Wrapping Rich Blocks (`NotionBlockEditor.tsx`)**: Unfocused blocks now render formatted inline Markdown with full line wrapping instead of clipping inside single-line inputs; clicking any block transitions directly into an auto-wrapping textarea.

### Performance & Fixed
- **Eliminated N+1 SQL Queries (`project-service/src/infrastructure/postgres_repo.rs`)**: Replaced per-task `load_label_ids()` loops in `list_tasks` and `find_task` with a single SQL `ARRAY(...)` subquery, reducing `/dashboard` and `/tasks` from 27+ sequential round-trips to 1 query.
- **Parallelized Dashboard Telemetry (`project-service/src/application/service.rs`)**: Executed `list_projects`, `list_tasks`, and `list_recent_activity` concurrently via `tokio::try_join!`.
- **Co-Located Vercel Serverless Region (`vercel.json`)**: Pinned Vercel function region to `dub1` (Dublin, `eu-west-1`) to match Supabase `aws-1-eu-west-1`, slashing per-query DB RTT from ~100ms to ~2ms and preventing telemetry pool timeouts.
- **Resilient Overview Retry (`DashboardPage.tsx`)**: Added `retry: 2` and a clean Retry UI instead of raw dev-mode gateway errors.

## [1.10.1] - 2026-12-27

### Added
- **MCP Team & Assignment Suite (`vercel-adapter/src/mcp.rs`)**:
  - Added `list_team_members`, `invite_team_member`, and `update_member_role` MCP tools for managing workspace teammates directly from AI agents.
  - Added `update_task` (assign/reassign by `assignee_id`, `assignee_email`, or `assignee_name` with automatic member lookup; set/change `due_date` accepting both `YYYY-MM-DD` and ISO-8601; update `priority`, `status`, `story_points`, `cycle_id`, `title`, and `description_md`).
  - Added `add_task_comment`, `list_sprints`, and `update_sprint` (update sprint dates, name, or `planned`/`active`/`completed` status).
  - Upgraded `create_task` to support `assignee_id`/`assignee_email`/`assignee_name`, `due_date`, and both `description_md` and `description`.

## [1.10.0] - 2026-12-27

### Added
- **Jira-Style Project Shortcuts (`ProjectBoardPage.tsx`, `ShortcutsBar.tsx`)**: Added a dedicated Project Shortcuts strip right below every project's header for 1-click links to Production/Live sites, GitHub repositories, Cloud Consoles (Vercel, Supabase, Cloudflare), Figma designs, external docs, and monitoring/analytics dashboards, with inline Manage (edit/delete) and confirmation dialogs.
- **Workspace Quick Links Launchpad & Sidebar Pinned Shortcuts (`DashboardPage.tsx`, `AppShell.tsx`)**: Added a global **Workspace Quick Links** grid on Overview plus a Jira-style **Shortcuts** section in the left sidebar for pinned workspace links accessible from any page.
- **Shortcuts Microservice API & MCP Tools (`project-service`, `api-gateway`, `vercel-adapter/src/mcp.rs`)**: Added `projects.shortcuts` PostgreSQL schema (`20260101000004_project_shortcuts.sql`), full CRUD endpoints (`GET/POST /api/v1/shortcuts`, `PATCH/DELETE /api/v1/shortcuts/{id}`) with `.persistent(false)` pooler safety, plus `list_shortcuts` and `create_shortcut` MCP tools.

## [1.9.3] - 2026-12-27

### Added
- **Admin Reset Password (`POST /api/v1/workspaces/{workspace_id}/members/{user_id}/reset-password`)**: Workspace Owners and Admins can reset any teammate's password directly from `/team` with a confirmation dialog, generating a fresh temporary password and setting `must_change_password = true`.
- **Exact Issued Credentials Copy Panel (`TeamPage.tsx`)**: Immediately after creating a teammate account or resetting a password, displays a dedicated **Credentials Ready** card containing the exact saved email, temporary password, and login URL with 1-click **Copy Login + Email + Password** and **Copy Password Only** actions.

### Fixed
- **Auto-Generated Password Mismatch on Provisioning (`TeamPage.tsx`)**: Stopped regenerating a brand-new random password inside the input right after clicking Create Account, which previously caused admins to copy a different password than the one actually hashed and saved in PostgreSQL.
- **Re-Provisioning Removed Accounts (`identity-service`)**: When re-inviting an existing user who has zero active workspace memberships, updates their password hash with the newly supplied temporary password and enforces first-login password change.

## [1.9.2] - 2026-12-27

### Fixed
- **Mobile Responsive Layout (`AppShell.tsx`, `globals.css`)**: Collapsed the Top Bar Search button to a compact `36px` icon on mobile (`< sm`) and enforced `overflow-x-hidden max-w-full` across `html`, `body`, and `AppShell` so nothing clips or overflows on narrow mobile screens.
- **Session Persistence on Refresh (`AuthContext.tsx`)**: Enabled optimistic instant boot from `localStorage` session and restricted auto-logout strictly to genuine `401 Unauthorized` responses so transient mobile network blips or cold starts never kick users back to `/login`.
- **Instant Stale-While-Revalidate Caching (`App.tsx`, `BrandingContext.tsx`)**: Added 15-minute `localStorage` React Query cache hydration (`staleTime: 60s`, `gcTime: 30m`, `refetchOnWindowFocus: false`) plus cached instance branding so page refreshes and tab switches render in `0ms` while refreshing silently in the background.

## [1.9.1] - 2026-12-27

### Fixed
- **Supabase Transaction Pooler (`:6543`) Prepared Statement Collisions**: Marked all 61 SQLx queries across `shared-kernel`, `identity-service`, `project-service`, and `docs-service` with `.persistent(false)` so `sqlx 0.8` uses unnamed PostgreSQL statements and never throws `prepared statement "sqlx_s_*" already exists`.
- **Production Error Sanitization (`shared-kernel/src/error.rs`)**: Logged raw internal/database errors exclusively server-side via `tracing::error!` while returning clean, user-safe messages to API clients.
- **Native Ethereal UI ConfirmationDialog**: Switched `ConfirmDialog.tsx` to wrap `@etherealui/react`'s native `<ConfirmationDialog>` component directly.

## [1.9.0] - 2026-12-27

### Added
- **Safety & Micro-Interaction Layer (`ConfirmDialog.tsx`, `ToastContext.tsx`)**:
  - Reusable Confirmation Dialogs (with zero solid-backdrop bug and `Escape` key support) guarding all destructive actions: removing Team members, deleting Custom Roles, deleting Kanban Issues, deleting Team Wiki Docs, completing Sprints, and Bulk Issue Delete.
  - Global bottom-right Toast notification system (`success`, `error`, `info`) with auto-dismiss.
- **Jira Power-User Upgrades (`ProjectBoardPage.tsx`)**:
  - **Kanban Swimlanes**: Group active Kanban boards horizontally by **Assignee**, **Priority**, or **Issue Type** with per-lane issue count and story point totals.
  - **Bulk Multi-Select Actions**: Select multiple issues in the Issues Navigator List to bulk-move Status, set Priority, or Delete with confirmation.
- **Enterprise Team & Notion Polish (`TeamPage.tsx`, `DocsPage.tsx`)**:
  - **Edit Custom Role** inline in `/team` (update role name, description, and SoD permissions without recreating).
  - **Page Lock / Unlock** in Team Wiki Docs (`DocsPage.tsx`) to protect finalized PRDs from accidental edits.

## [1.8.0] - 2026-12-27

### Added
- **Owner MCP Token Generator (`POST /api/v1/auth/mcp-token`, `SettingsPage.tsx`)**:
  - Generate dedicated Owner-only MCP JWT tokens with selectable expiration: **Daily (24h)**, **Weekly (7d)**, **Monthly (30d)**, or **Non-Expired (never)**, automatically updating the copyable `mcp_config.json` snippet.
- **2-Mode Password Verification (`ProfilePage.tsx`)**:
  - Choose between **Verify via Email OTP** (no current password needed) or **Verify via Current Password** on `/profile#security`.

### Fixed
- **MCP `create_sprint` & `setup_project_blueprint`**: Added optional `start_date` and `end_date` fields to the MCP tool schema & handler with automatic defaults (today and today + 14 days) so AI agents never hit `missing field 'start_date'`.
- **Supabase Serverless Pooler Stability (`shared-kernel/src/db.rs`)**: Added `min_connections(0)`, `idle_timeout(30s)`, and `max_lifetime(300s)` to `PgPoolOptions` to pair cleanly with Supabase Transaction Pooler (port `6543`) and eliminate `EMAXCONNSESSION` pool exhaustion on Vercel Serverless.

## [1.7.0] - 2026-12-27

### Added
- **6-Digit Email OTP Verification (`identity.email_otps`, `20260101000006_email_otps.sql`)**:
  - `POST /api/v1/auth/otp/request` (rate-limited with 60s UI resend cooldown, Argon2id-hashed 6-digit OTP, 10-minute expiration, max 5 attempts, anti-enumeration generic response, delivered via Resend API when `RESEND_API_KEY` is configured).
  - **Forgot Password via Email OTP** (`POST /api/v1/auth/otp/reset-password` + `LoginPage.tsx` "Forgot password?" 2-step flow) allowing locked-out users to reset their password safely via email OTP.
  - **OTP-Verified Change Password** (`POST /api/v1/auth/change-password` + `ProfilePage.tsx`) requiring both current password and a fresh 6-digit email OTP before saving a new password.
- **Dedicated Profile & Security Page (`/profile`, `ProfilePage.tsx`)**:
  - Clickable Profile navigation in Top Bar avatar pill, Desktop Sidebar footer, Mobile Drawer, and `Ctrl+K` (`G + U`), plus dismissible Ethereal UI `<Alert>` components across Login, Profile, and Team pages.

## [1.6.0] - 2026-12-27

### Added
- **Native Owner-Only MCP Server (`POST /api/v1/mcp`, `vercel-adapter/src/mcp.rs`)**:
  - Full JSON-RPC 2.0 Streamable HTTP MCP server (`initialize`, `tools/list`, `tools/call`) with 9 workspace tools: `list_projects`, `create_project`, `list_tasks`, `create_task`, `move_task`, `create_sprint`, `list_docs`, `create_doc`, and one-shot `setup_project_blueprint` (creates a complete Project + Sprint + starter Epics/Stories/Tasks + linked PRD Doc in a single call).
  - Strictly restricted to `WorkspaceRole::Owner` and gated behind an Owner-controlled `mcp_enabled` toggle (`20260101000005_mcp_toggle.sql`, disabled by default).
  - Dedicated **MCP Server (AI Agent Control)** card in `SettingsPage.tsx` with Enable/Disable toggle, Endpoint URL, masked Owner Bearer Token, copyable `mcp_config.json`, and live **Test MCP** button.

### Fixed
- Separated mobile Bottom Tab Bar (`Overview`, `Projects`, `Wiki`, `Team`, `Settings`) from the mobile Drawer (Workspace Switcher, Projects list, nested Team Wiki tree, Account/Sign Out) to eliminate duplicate navigation.
- Moved `role="dialog"` from full-screen `fixed inset-0` positioning wrappers onto inner floating cards in `DashboardPage.tsx`, `GlobalCommandPalette.tsx`, and `AppShell.tsx` so Ethereal UI theme CSS no longer paints a solid full-screen backdrop.

## [1.5.0] - 2026-12-27

### Added
- **Dedicated Team & Access Control Page (`/team`, `TeamPage.tsx`)**:
  - Admin/Owner **Account Provisioning** with Email, Full Name, auto-generated or custom **Default Password** (with Show/Hide password toggle), Base Access Tier, and optional **Custom Role**.
  - **Custom Roles & Segregation of Duties (SoD) RBAC Builder** (`GET/POST/PATCH/DELETE /api/v1/workspaces/{id}/roles` + migration `20260101000004_custom_roles_and_password_policy.sql`) with 10 granular SoD permissions (`team.manage`, `roles.manage`, `branding.manage`, `projects.manage`, `sprints.manage`, `issues.write`, `issues.assign`, `issues.approve`, `docs.write`, `notifications.send`).
  - **First-Time Login Password Change Prompt** (`must_change_password` + `POST /api/v1/auth/change-password`) alerting newly provisioned teammates to update their temporary password immediately upon signing in.
- **Persistent Notifications & `@mention` Tagging**:
  - Persistent `projects.notifications` table (`20260101000003_persistent_notifications.sql`) so workspace notifications and `@mentions` survive serverless cold starts on Vercel.
  - `@mention` teammate tagging in **Issue Comments** (`TaskDetailDrawer.tsx`) and **Team Wiki Docs** (`DocsPage.tsx`) with instant notification dispatch.
- **Login & Branding UX**:
  - Removed public self-registration (`Create account`) in favor of Owner/Admin account provisioning.
  - Added Show/Hide Password (Eye icon) toggle to `LoginPage.tsx` and password forms.
  - Dynamic browser tab **Favicon** sync (`BrandingContext.tsx`) and **Mobile Drawer Logo** sync (`AppShell.tsx`).
  - Hard `ENABLE_SANDBOX_MODE=false` environment kill-switch to hide Sandbox Mode completely in production deployments.

### Fixed
- Fixed initial theme load bug where `claude` (missing `.css` suffix) failed to load until manually clicked; normalized theme names in `theme.ts` and updated default theme to `claude-plus.css`.
- Removed `Synced` top-bar pill and eliminated remaining `backdrop-blur-xs` / `bg-black/25` overlays in `AppShell.tsx`.

## [1.4.0] - 2026-12-27

### Added
- **White-Label Instance Branding & First-Run Setup Wizard (`identity-service`, `BrandingContext.tsx`)**:
  - Append-only SQL migration `20260101000003_instance_branding.sql` (`identity.instance_settings`) storing customizable `app_name`, `tagline`, `login_logo_url`, `console_logo_url`, `default_theme`, `sandbox_enabled`, and `setup_completed`, with ENV variable fallbacks (`APP_NAME`, `APP_LOGO_URL`, `APP_LOGIN_LOGO_URL`, `APP_CONSOLE_LOGO_URL`, `DEFAULT_THEME`, `ENABLE_SANDBOX_MODE`).
  - Public `GET /api/v1/branding` & one-time `POST /api/v1/branding/setup` endpoints plus Owner/Admin `PATCH /api/v1/branding/settings`.
  - **Login Page Logo Placeholder** & **Customizable Console Sidebar Logo** (`BrandLogo.tsx`) supporting direct URLs or local image uploads (PNG/SVG/JPG/WebP) in both the First-Run Setup Wizard (`LoginPage.tsx`) and **Settings -> White-Label Branding & Logos** (`SettingsPage.tsx`).
- **Native Vercel Rust Serverless Runtime (`Cargo.toml`, `api/index.rs`, `vercel.json`)**:
  - Added native `vercel_runtime` (`axum` feature + `VercelLayer`) serverless entrypoint composing `vercel-adapter` with Supabase PostgreSQL pool support and zero-config `/api/(.*)` routing.

## [1.3.0] - 2026-12-26

### Added
- **Email Notification Engine (`shared-kernel/src/email.rs`, `project-service`, `identity-service`)**:
  - `EmailService` with real **Resend API** delivery when `RESEND_API_KEY` is configured and automatic Sandbox Outbox recording for instant in-app inspection.
  - Automatic email notifications triggered on member invitations, issue assignment, issue comments, and sprint status transitions (`Start Sprint` / `Complete Sprint`).
  - `GET /api/v1/notifications` and `POST /api/v1/notifications/send` endpoints routed through `api-gateway` and `vercel-adapter`.
  - Top-bar **Notification Bell Popover** (`NotificationBellPopover.tsx`) with unread indicator, live Outbox feed, and an inline "Send Email" composer (zero backdrop/blur).
- **Jira-Grade Granular RBAC & Team Member Assignee Picker**:
  - Upgraded `WorkspaceRole` to 6 Jira-style roles: `owner`, `admin`, `project_manager`, `developer`, `qa`, and `viewer` (preserving `member` and `guest` aliases for backward compatibility), plus append-only migration `20260101000002_jira_roles.sql`.
  - Enforced sprint management permissions (`can_manage_sprints()`) in `project-service`.
  - Upgraded `SettingsPage.tsx` with a 6-role Invite & Role Assigner dropdown plus visual RBAC Permission Matrix cards.
  - Upgraded `TaskDetailDrawer.tsx` Assignee control to a real Workspace Member dropdown (`GET /workspaces/:id/members`) showing teammate names and roles, and pre-seeded Sandbox Mode with 3 demo teammates (`Alya Pratama` PM, `Raka Wijaya` Dev, `Nadia Kusuma` QA).

## [1.2.0] - 2026-12-26

### Added
- **Jira Backend Hardening (`project-service`)**:
  - Append-only SQL migration `20260101000002_jira_issue_types_points.sql` adding Jira `issue_type` (`epic`, `story`, `task`, `bug`) and `story_points` (`0..100`).
  - Sprint lifecycle endpoint `PATCH /projects/{project_id}/cycles/{cycle_id}` supporting `planned` -> `active` (Start Sprint) -> `completed` (Complete Sprint, automatically rolling unfinished issues back to Backlog).
  - Support moving issues freely between Backlog (`cycle_id: null`) and any Sprint (`cycle_id: uuid`), plus `issue_type` and `cycle_id` filters.
- **Full Jira Project Workspace (`ProjectBoardPage.tsx` + `TaskDetailDrawer.tsx`)**:
  - 5 native Jira project views: **Summary** (status & issue-type charts, open bugs, completed points), **Active Board** (5-column drag-and-drop with Issue Type icons, Story Points pills, Assignee Avatar quick-filter strip, Sprint Only / All Issues scope), **Backlog & Sprints** (Create Sprint, Start Sprint, Complete Sprint, Move to Sprint / Move to Backlog), **Timeline** (visual sprint progress bars & scheduled roadmap), and **Issues List** (dense Jira Issue Navigator).
  - Updated Sandbox seeder with Epics, Stories, Tasks, Bugs, Story Points, Active Sprint (`Sprint 1`), Planned Sprint (`Sprint 2`), and Backlog items.

## [1.1.3] - 2026-12-26

### Fixed
- Removed `max-w-[1440px]` wrapper in `AppShell.tsx` so Kanban boards, Overview, and Docs stretch cleanly edge-to-edge on wide monitors (`flex-1 min-w-[260px]` Kanban columns).
- Replaced dimmed/blurred modal backdrop on Dashboard Quick Actions (`+ New Task`, `+ New Doc`, `+ New Project`) with an inline non-blocking Quick-Create composer bar, and removed heavy blur scrims across all overlays.
- Upgraded `DocsPage.tsx` to full-width Notion canvas by default with a real `Full width / Standard width` toggle in the document header.
- Added thin theme-aware scrollbars in `globals.css` eliminating the harsh white horizontal scrollbar under Kanban boards.

## [1.1.2] - 2026-12-26

### Fixed
- Synchronously capture `viewTransitionName = "active-issue-panel"` on the clicked Kanban card before `document.startViewTransition()` so the native GPU shared-element morph triggers cleanly on both open and close.
- Visually verified non-blocking docked Side-Peek layout (`0` dimmed backdrops, `0` console errors, instant card-to-card switching) in live browser.

## [1.1.1] - 2026-12-26

### Changed
- Replaced blocking dimmed modal overlay on Kanban issue click with a **Non-Blocking Docked Side-Peek Inspector** (`TaskDetailDrawer.tsx`) with Expand/Compact toggle and active card ring highlight (`ProjectBoardPage.tsx`).
- Added zero-JS-overhead **Native GPU Shared Element Transitions** (`document.startViewTransition` + `view-transition-name: active-issue-panel`) with `prefers-reduced-motion` support.

## [1.1.0] - 2026-12-26

### Added
- **True Notion Interactive Block Editor (`NotionBlockEditor.tsx`)**: Block-by-block WYSIWYG canvas (H1/H2/H3, interactive To-Do checkboxes, Bullet list, Callout, Quote, Code block, Divider) with hover `+` / `⋮⋮` drag-to-reorder handles, floating `/` slash-command picker right under the active block, and Blocks/Markdown mode toggle.
- **Unified Linear + Notion Sidebar (`AppShell.tsx`)**: Live Projects list (color dots + keys) and collapsible Nested Team Wiki tree with inline `+` subpage creation directly in the main workspace sidebar.
- **Jira / Linear Board Density (`ProjectBoardPage.tsx`)**: Active Sprint velocity progress bar, status icons per column, color-coded priority indicators, Quick Filter pills (`All Issues`, `My Issues`, `Urgent & High`), colored label pills, and assignee initials avatars.
- **Rich Auto-Seeded Sandbox (`sandboxSeed.ts`)**: One-click Sandbox now auto-provisions 2 projects, active sprint, 8 realistic Kanban issues (with subtasks, labels, comments), and 4 nested Notion Wiki pages so first-time users never land on an empty screen.

## [1.0.0] - 2026-12-26

### Added
- Full cross-service E2E integration test (`full_e2e_startup_workspace_lifecycle_and_sandbox_isolation`) validating Register -> Project -> Kanban Task -> Move Done -> Linked Notion PRD Doc -> Search -> Dashboard KPIs -> Sandbox Multi-Tenant Isolation.
- Production VM/VPS deployment stack (`docker-compose.prod.yml`, `deploy/Caddyfile` automatic HTTPS, `deploy/nginx.conf`).
- Multi-Target Deployment Playbook (`docs/DEPLOYMENT.md`) covering Supabase migrations + Target 1 (Vercel) + Target 2 (Self-Hosted VM/VPS).
- Production open-source `README.md` with architecture diagram, feature overview, and quickstart.

## [0.9.0] - 2026-12-26

### Added
- Readiness probes (`GET /ready`) across all 4 microservices (`api-gateway`, `identity-service`, `project-service`, `docs-service`) verifying Supabase/PostgreSQL connectivity (`SELECT 1`) with `503 Service Unavailable` degradation reporting.
- OWASP security headers middleware on `api-gateway` (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).
- GitHub Actions CI/CD workflows (`.github/workflows/ci.yml` for Rust fmt/clippy/test + Frontend typecheck/build; `.github/workflows/release.yml` for automated GitHub Releases on `v*` tags).

## [0.8.0] - 2026-12-26

### Added
- Optimistic UI mutations with automatic rollback for Kanban drag-and-drop (`ProjectBoardPage`) and subtask toggles (`TaskDetailDrawer`).
- Multi-device live sync via TanStack Query focus/reconnect revalidation + Online/Offline sync indicator in `AppShell`.
- Progressive Web App support (`manifest.webmanifest`, vector app icon, `theme-color`) for mobile/tablet installation.
- Power-user keyboard shortcuts (`G+D`, `G+P`, `G+W`, `G+S`, `Ctrl/Cmd+K`, `?` shortcuts guide modal).

## [0.7.0] - 2026-12-26

### Added
- Full 872+ official Ethereal UI OKLCH themes (`themes-manifest.json` + searchable `ThemePickerPopover` + contrast safeguards & Google Fonts sync).
- Workspace Overview Dashboard (`/`) with KPI Stat Cards, My Assigned Tasks, Upcoming Deadlines, Recent Activity Feed, and Quick Action modals (`+ New Task`, `+ New Doc`, `+ New Project`).
- Projects & Linear-style Task Board (`/projects/:projectId`) with HTML5 Drag-and-Drop Kanban columns (`Backlog`, `To Do`, `In Progress`, `In Review`, `Done`), switchable Table/List view, multi-facet filters, and Slide-Over `TaskDetailDrawer` (subtasks checklist, labels, markdown description + preview, comments).
- Full Notion-style Team Docs / Wiki (`/docs`, `/docs/:docId`) with collapsible nested page tree, favorites, breadcrumbs, page cover presets, linked project properties, Slash-Command (`/`) block menu (`/h1`, `/h2`, `/todo`, `/code`, `/callout`, `/table`, `/quote`, `/divider`), Edit/Split/Preview modes, debounced auto-save with optimistic locking conflict detection, starter templates, and `.md` export.

## [0.6.0] - 2026-12-25

### Added
- `/frontend` Vite + React 19 + TypeScript strict + Tailwind CSS v4 + `@etherealui/react` application shell.
- Native CSS variable Light/Dark + OKLCH accent theme engine (`default`, `indigo`, `emerald`, `amber`, `rose`) strictly following Ethereal UI Golden Token Pairing rules.
- Multi-device responsive App Shell (collapsible desktop sidebar, mobile navigation drawer + bottom quick bar, Workspace Switcher, Sandbox Mode banner, and `Cmd/Ctrl + K` Global Command Palette).
- Login / Register + One-Click Sandbox Mode (`/login`) and Workspace Settings + Team RBAC Management (`/settings`).

## [0.5.0] - 2026-12-25

### Added
- `api-gateway` complete Clean Architecture reverse proxy with route resolution, JWT verification guard, trusted header forwarding (`x-user-id`, `x-workspace-id`, `x-workspace-role`, `x-sandbox-mode`, `x-request-id`), sliding-window rate limiter (`429 Too Many Requests`), strict CORS, 2MB body limit, and upstream timeouts.
- Unified Cross-Service Global Search (`GET /api/v1/search?q=...`) concurrently aggregating Projects, Tasks, and Notion Docs for `Cmd+K`.
- Aligned `vercel-adapter` to mount all 3 microservices under identical `/api/v1/*` paths via `build_api_router()` / `build_api_router_with_pool(pool)`.

## [0.4.0] - 2026-12-25

### Added
- `docs-service` full Clean Architecture implementation (`domain`, `application`, `infrastructure`, `presentation`).
- Notion-style nested page tree (`GET /docs/tree`), ancestor breadcrumbs & child pages (`GET /docs/{id}`), cycle-prevention on re-parenting (`PATCH /docs/{id}/move`), and optimistic locking (`expected_version`) for safe auto-save.
- Built-in Notion starter templates (`GET /templates`: PRD, Meeting Notes, Technical RFC, Sprint Retro), Favorites (`PATCH /docs/{id}/favorite`), Page Properties (`cover_url`, `status`, `tags`, `project_id`).
- PostgreSQL GIN Full-Text Search (`search_tsv` + `ts_rank` + `ts_headline`) and ranked in-memory search fallback (`GET /docs/search`).
- Append-only SQL migration `20260101000002_notion_mvp_fields.sql`.

## [0.3.0] - 2026-12-25

### Added
- `project-service` full Clean Architecture implementation (`domain`, `application`, `infrastructure`, `presentation`).
- Projects, Cycles/Sprints, and Workspace Labels CRUD with auto-generated Linear-style task identifiers (`ETH-1`, `ETH-2`, ...).
- Kanban Board tasks (`backlog`, `todo`, `in_progress`, `in_review`, `done`), drag-and-drop column/position reordering (`PATCH /tasks/{id}/move`), multi-facet filters, Subtasks, Markdown Comments, and Activity Feed.
- Workspace Overview Dashboard KPI aggregation endpoint (`GET /dashboard`).
- Dual `PostgresProjectRepository` (`projects.*` Supabase schema) & `InMemoryProjectRepository` with full HTTP integration tests.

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

import { apiRequest } from "@/lib/api"
import type { Cycle, DocumentItem, Label, Project, Task } from "@/lib/types"

/**
 * Seeds a freshly provisioned Sandbox workspace with realistic projects,
 * active sprint, Kanban issues (with subtasks, labels, comments), and
 * nested Notion-style documentation so first-time users can explore immediately.
 */
export async function seedSandboxWorkspace(
  workspaceId: string,
  userId: string,
  userName: string,
): Promise<void> {
  try {
    // 0. Seed Startup Team Members with Jira Roles (for Role Assigner & Assignee Picker)
    const demoTeam = [
      { email: "alya@ethereal.local", full_name: "Alya Pratama", role: "project_manager" },
      { email: "raka@ethereal.local", full_name: "Raka Wijaya", role: "developer" },
      { email: "nadia@ethereal.local", full_name: "Nadia Kusuma", role: "qa" },
    ]
    for (const member of demoTeam) {
      await apiRequest(`/workspaces/${workspaceId}/members`, {
        method: "POST",
        body: JSON.stringify(member),
      })
    }
    // 1. Workspace Labels
    const labelSpecs = [
      { name: "backend", color: "#6366f1" },
      { name: "frontend", color: "#10b981" },
      { name: "infra", color: "#f59e0b" },
      { name: "design", color: "#ec4899" },
      { name: "bug", color: "#ef4444" },
    ]
    const labels: Record<string, string> = {}
    for (const spec of labelSpecs) {
      const created = await apiRequest<Label>("/labels", {
        method: "POST",
        body: JSON.stringify(spec),
      })
      labels[spec.name] = created.id
    }

    // 2. Two Active Projects
    const coreProj = await apiRequest<Project>("/projects", {
      method: "POST",
      body: JSON.stringify({
        key: "CORE",
        name: "Ethereal Core Platform",
        description: "Rust microservices, Supabase Pooler, and Dual-Target Vercel + VM runtime.",
        color: "#6366f1",
      }),
    })

    const growthProj = await apiRequest<Project>("/projects", {
      method: "POST",
      body: JSON.stringify({
        key: "WIKI",
        name: "Docs & Product Launch",
        description: "Notion-style block editor, team onboarding docs, and v1.0 launch checklist.",
        color: "#10b981",
      }),
    })

    // 3. Active Sprint & Planned Sprint (Jira Scrum/Kanban Sprints)
    const sprint1 = await apiRequest<Cycle>(`/projects/${coreProj.id}/cycles`, {
      method: "POST",
      body: JSON.stringify({
        name: "CORE Sprint 1: Production Launch",
        start_date: "2026-12-22",
        end_date: "2027-01-05",
        status: "active",
      }),
    })

    await apiRequest<Cycle>(`/projects/${coreProj.id}/cycles`, {
      method: "POST",
      body: JSON.stringify({
        name: "CORE Sprint 2: Enterprise Scale",
        start_date: "2027-01-06",
        end_date: "2027-01-20",
        status: "planned",
      }),
    })

    // 4. Realistic Jira Issues (Epics, Stories, Tasks, Bugs + Story Points + Sprints/Backlog)
    const taskSpecs = [
      {
        project_id: coreProj.id,
        cycle_id: sprint1.id,
        issue_type: "epic",
        story_points: 13,
        title: "Dual-Target Runtime (Vercel Serverless + VM Docker)",
        description_md:
          "## Epic Scope\nDeliver zero-duplication Rust microservice deployment targeting both Vercel Serverless and self-hosted VM/VPS.",
        status: "in_progress",
        priority: "urgent",
        assignee_id: userId,
        assignee_name: userName,
        label_ids: [labels.backend, labels.infra].filter(Boolean),
        due_date: "2027-01-04T17:00:00Z",
      },
      {
        project_id: coreProj.id,
        cycle_id: sprint1.id,
        issue_type: "task",
        story_points: 5,
        title: "Configure Supabase PgBouncer transaction pooler",
        description_md:
          "## Goal\nEnsure `sqlx` disables prepared statement caching (`statement_cache_capacity(0)`) for Supabase port 6543.\n\n- [x] Verify `DATABASE_URL` runtime connection\n- [x] Verify `DIRECT_URL` migration path",
        status: "done",
        priority: "high",
        assignee_id: userId,
        assignee_name: userName,
        label_ids: [labels.backend, labels.infra].filter(Boolean),
        due_date: "2026-12-24T17:00:00Z",
      },
      {
        project_id: coreProj.id,
        cycle_id: sprint1.id,
        issue_type: "story",
        story_points: 5,
        title: "Harden API Gateway sliding-window rate limiter",
        description_md:
          "Add per-user and per-IP rate limiting with `429 Too Many Requests` JSON envelope and OWASP headers.",
        status: "in_review",
        priority: "urgent",
        assignee_id: userId,
        assignee_name: userName,
        label_ids: [labels.backend].filter(Boolean),
        due_date: "2026-12-28T17:00:00Z",
      },
      {
        project_id: coreProj.id,
        cycle_id: sprint1.id,
        issue_type: "story",
        story_points: 8,
        title: "Build Notion-style interactive block editor",
        description_md:
          "Support block-by-block editing, drag reordering, interactive checkboxes, and `/` slash commands.",
        status: "in_progress",
        priority: "urgent",
        assignee_id: userId,
        assignee_name: userName,
        label_ids: [labels.frontend, labels.design].filter(Boolean),
        due_date: "2026-12-29T17:00:00Z",
      },
      {
        project_id: coreProj.id,
        cycle_id: sprint1.id,
        issue_type: "bug",
        story_points: 3,
        title: "Fix mobile touch targets on filter bar",
        description_md: "Verify all mobile buttons meet minimum 44px tap area across 375px viewports.",
        status: "todo",
        priority: "high",
        assignee_name: "Nadia Kusuma",
        label_ids: [labels.frontend, labels.bug].filter(Boolean),
        due_date: "2026-12-30T17:00:00Z",
      },
      {
        project_id: coreProj.id,
        issue_type: "task",
        story_points: 5,
        title: "Set up Caddy automatic HTTPS on production VPS",
        description_md:
          "Deploy `docker-compose.prod.yml` with Caddy TLS termination fronting `api-gateway` and static frontend.",
        status: "backlog",
        priority: "medium",
        assignee_name: "Raka Wijaya",
        label_ids: [labels.infra].filter(Boolean),
        due_date: "2027-01-08T17:00:00Z",
      },
      {
        project_id: coreProj.id,
        issue_type: "story",
        story_points: 3,
        title: "Add optimistic Kanban drag-and-drop rollback",
        description_md:
          "Ensure moving cards between columns updates UI instantly and rolls back if network fails.",
        status: "backlog",
        priority: "medium",
        assignee_name: "Alya Pratama",
        label_ids: [labels.frontend].filter(Boolean),
        due_date: "2027-01-12T17:00:00Z",
      },
      {
        project_id: growthProj.id,
        issue_type: "story",
        story_points: 3,
        title: "Write v1.0 Engineering Handbook & Architecture RFC",
        description_md: "Document Clean Architecture boundaries and Dual-Target deployment flow.",
        status: "done",
        priority: "medium",
        assignee_id: userId,
        assignee_name: userName,
        label_ids: [labels.design].filter(Boolean),
      },
      {
        project_id: growthProj.id,
        issue_type: "task",
        story_points: 5,
        title: "Prepare live startup demo script for investors",
        description_md: "Highlight 872 Ethereal UI themes, Jira Sprint velocity, and nested team docs.",
        status: "todo",
        priority: "high",
        assignee_id: userId,
        assignee_name: userName,
        label_ids: [labels.design].filter(Boolean),
        due_date: "2026-12-31T17:00:00Z",
      },
    ]

    const createdTasks: Task[] = []
    for (const spec of taskSpecs) {
      const t = await apiRequest<Task>("/tasks", {
        method: "POST",
        body: JSON.stringify(spec),
      })
      createdTasks.push(t)
    }

    // Add subtasks & comment to the active flagship task
    const flagship = createdTasks[2]
    if (flagship) {
      await apiRequest(`/tasks/${flagship.id}/subtasks`, {
        method: "POST",
        body: JSON.stringify({ title: "Interactive To-Do checkbox toggling" }),
      })
      await apiRequest(`/tasks/${flagship.id}/subtasks`, {
        method: "POST",
        body: JSON.stringify({ title: "Floating / slash command block picker" }),
      })
      await apiRequest(`/tasks/${flagship.id}/subtasks`, {
        method: "POST",
        body: JSON.stringify({ title: "Drag handle block reordering" }),
      })
      await apiRequest(`/tasks/${flagship.id}/comments`, {
        method: "POST",
        body: JSON.stringify({
          body_md: "Block serialization stays 100% compatible with Postgres full-text search (`search_tsv`).",
        }),
      })
    }

    // 5. Nested Notion-Style Wiki Pages
    const handbook = await apiRequest<DocumentItem>("/docs", {
      method: "POST",
      body: JSON.stringify({
        title: "Engineering Handbook",
        project_id: coreProj.id,
        cover_url: "linear-gradient(120deg, #1e1b4b 0%, #312e81 55%, #4338ca 100%)",
        tags: ["engineering", "onboarding"],
        content_md: [
          "# Engineering Handbook",
          "",
          "> [!NOTE]",
          "> Welcome to Ethereal Workspace. Click any block below to edit, toggle checkboxes directly, or type `/` on a new line to insert blocks.",
          "",
          "## Core Architecture Principles",
          "- Strict Clean Architecture inside every Rust microservice (`domain -> application -> infrastructure -> presentation`)",
          "- Dual-Target Runtime: deploy 100% on Vercel Serverless or self-hosted VM/Docker using the same codebase",
          "- Schema-per-service isolation on Supabase PostgreSQL (`identity.*`, `projects.*`, `docs.*`)",
          "",
          "## Launch Readiness Checklist",
          "- [x] Rust Cargo workspace + zero clippy warnings",
          "- [x] 872+ official Ethereal UI OKLCH themes integrated",
          "- [ ] Connect production Supabase `DATABASE_URL` (port 6543)",
          "- [ ] Invite founding team members in Workspace Settings",
        ].join("\n"),
      }),
    })

    await apiRequest(`/docs/${handbook.id}/favorite`, {
      method: "PATCH",
      body: JSON.stringify({ is_favorite: true }),
    })

    await apiRequest<DocumentItem>("/docs", {
      method: "POST",
      body: JSON.stringify({
        title: "Supabase Pooler & Migrations Runbook",
        parent_id: handbook.id,
        project_id: coreProj.id,
        tags: ["supabase", "database", "ops"],
        content_md: [
          "# Supabase Pooler Runbook",
          "",
          "> [!TIP]",
          "> Always use port 6543 (Transaction Pooler) for runtime queries and port 5432 (`DIRECT_URL`) for SQL migrations.",
          "",
          "## Migration Command",
          "```bash",
          "psql \"$DIRECT_URL\" -f backend/migrations/0000_init_schemas.sql",
          "```",
          "",
          "## Verification Steps",
          "- [x] Confirm `DB_DISABLE_STATEMENT_CACHE=true` in `.env`",
          "- [ ] Check `GET /ready` returns `200 OK` with `storage: postgres`",
        ].join("\n"),
      }),
    })

    await apiRequest<DocumentItem>("/docs", {
      method: "POST",
      body: JSON.stringify({
        title: "Dual-Target Deployment (Vercel & VM)",
        parent_id: handbook.id,
        project_id: coreProj.id,
        tags: ["vercel", "docker", "deployment"],
        content_md: [
          "# Dual-Target Deployment Guide",
          "",
          "Every microservice exports a transport-agnostic `axum::Router` from `lib.rs`.",
          "",
          "## Deployment Modes",
          "- **Target 1 (Vercel):** Frontend on Vercel Edge CDN + `vercel-adapter` serverless router",
          "- **Target 2 (VM/VPS):** `docker-compose.prod.yml` with Caddy automatic HTTPS",
        ].join("\n"),
      }),
    })

    const prd = await apiRequest<DocumentItem>("/docs", {
      method: "POST",
      body: JSON.stringify({
        title: "Q1 Product Launch PRD",
        project_id: growthProj.id,
        cover_url: "linear-gradient(120deg, #022c22 0%, #065f46 60%, #059669 100%)",
        tags: ["product", "prd", "q1"],
        template_id: "prd",
      }),
    })

    await apiRequest(`/docs/${prd.id}/favorite`, {
      method: "PATCH",
      body: JSON.stringify({ is_favorite: true }),
    })
  } catch (err) {
    // Non-fatal: sandbox user can still use workspace even if partial seed fails
    console.warn("Sandbox workspace seeding skipped or partial:", err)
  }
}

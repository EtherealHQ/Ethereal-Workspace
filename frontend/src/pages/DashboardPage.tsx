import { useEffect, useRef, useState, type FormEvent } from "react"
import { flushSync } from "react-dom"
import { Link, useNavigate } from "react-router-dom"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  Plus,
  X,
} from "lucide-react"
import { Badge, Button, Input, Skeleton } from "@etherealui/react"
import { apiRequest } from "@/lib/api"
import { ShortcutsBar } from "@/components/shortcuts/ShortcutsBar"
import type { DashboardSummary, DocumentItem, Project, TaskPriority } from "@/lib/types"

type QuickModalType = "project" | "task" | "doc"

export function DashboardPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const [quickModal, setQuickModal] = useState<QuickModalType | null>(null)
  const [projName, setProjName] = useState("")
  const [projKey, setProjKey] = useState("")
  const [taskTitle, setTaskTitle] = useState("")
  const [taskProjectId, setTaskProjectId] = useState("")
  const [taskPriority, setTaskPriority] = useState<TaskPriority>("medium")
  const [docTitle, setDocTitle] = useState("")
  const [docTemplate, setDocTemplate] = useState("prd")

  const triggerRefs = useRef<Record<QuickModalType, HTMLDivElement | null>>({
    task: null,
    doc: null,
    project: null,
  })

  const toggleQuickModal = (next: QuickModalType | null) => {
    const prev = quickModal
    if (next === prev) return
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> }
    }

    if (typeof doc.startViewTransition !== "function") {
      setQuickModal(next)
      return
    }

    const sourceEl = !prev && next ? triggerRefs.current[next] : null
    if (sourceEl) {
      sourceEl.style.viewTransitionName = "quick-action-modal"
    }

    const transition = doc.startViewTransition(() => {
      if (sourceEl) {
        sourceEl.style.viewTransitionName = ""
      }
      flushSync(() => {
        setQuickModal(next)
      })
      if (prev && !next) {
        const destEl = triggerRefs.current[prev]
        if (destEl) {
          destEl.style.viewTransitionName = "quick-action-modal"
        }
      }
    })

    transition.finished.finally(() => {
      if (prev) {
        const destEl = triggerRefs.current[prev]
        if (destEl) destEl.style.viewTransitionName = ""
      }
      if (next) {
        const el = triggerRefs.current[next]
        if (el) el.style.viewTransitionName = ""
      }
    })
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && quickModal) {
        toggleQuickModal(null)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [quickModal])

  const { data: summary, isLoading, error, refetch } = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: () => apiRequest<DashboardSummary>("/dashboard"),
    retry: 2,
    retryDelay: 800,
  })

  const { data: docs } = useQuery({
    queryKey: ["docs-count"],
    queryFn: () => apiRequest<DocumentItem[]>("/docs"),
  })

  const { data: projects } = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiRequest<Project[]>("/projects"),
  })

  const createProject = useMutation({
    mutationFn: () =>
      apiRequest<Project>("/projects", {
        method: "POST",
        body: JSON.stringify({ name: projName, key: projKey.toUpperCase() }),
      }),
    onSuccess: (created) => {
      setProjName("")
      setProjKey("")
      setQuickModal(null)
      queryClient.invalidateQueries({ queryKey: ["projects"] })
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] })
      navigate(`/projects/${created.id}`)
    },
  })

  const createTask = useMutation({
    mutationFn: () =>
      apiRequest("/tasks", {
        method: "POST",
        body: JSON.stringify({
          project_id: taskProjectId || projects?.[0]?.id,
          title: taskTitle,
          priority: taskPriority,
          status: "todo",
        }),
      }),
    onSuccess: () => {
      const targetProj = taskProjectId || projects?.[0]?.id
      setTaskTitle("")
      setQuickModal(null)
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] })
      if (targetProj) {
        queryClient.invalidateQueries({ queryKey: ["project-tasks", targetProj] })
        navigate(`/projects/${targetProj}`)
      }
    },
  })

  const createDoc = useMutation({
    mutationFn: () =>
      apiRequest<DocumentItem>("/docs", {
        method: "POST",
        body: JSON.stringify({
          title: docTitle,
          template_id: docTemplate || undefined,
        }),
      }),
    onSuccess: (created) => {
      setDocTitle("")
      setQuickModal(null)
      queryClient.invalidateQueries({ queryKey: ["docs-tree"] })
      queryClient.invalidateQueries({ queryKey: ["docs-count"] })
      navigate(`/docs/${created.id}`)
    },
  })

  const handleModalSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (quickModal === "project" && projName.trim() && projKey.trim()) {
      createProject.mutate()
    } else if (quickModal === "task" && taskTitle.trim() && (taskProjectId || projects?.[0]?.id)) {
      createTask.mutate()
    } else if (quickModal === "doc" && docTitle.trim()) {
      createDoc.mutate()
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Workspace Overview
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track active projects, assigned tasks, upcoming deadlines, and team docs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            ref={(el) => {
              triggerRefs.current.task = el
            }}
          >
            <Button
              type="button"
              variant="primary"
              size="sm"
              className="min-h-10 gap-1.5"
              onClick={() => toggleQuickModal("task")}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Task</span>
            </Button>
          </div>
          <div
            ref={(el) => {
              triggerRefs.current.doc = el
            }}
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 gap-1.5"
              onClick={() => toggleQuickModal("doc")}
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>New Doc</span>
            </Button>
          </div>
          <div
            ref={(el) => {
              triggerRefs.current.project = el
            }}
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 gap-1.5"
              onClick={() => toggleQuickModal("project")}
            >
              <FolderKanban className="h-4 w-4" aria-hidden="true" />
              <span>New Project</span>
            </Button>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : error && !summary ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-5 text-sm text-foreground">
            <div>
              <p className="font-medium text-destructive">Unable to load workspace overview right now.</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                The server may be waking up or experiencing a brief network hiccup.
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
          <ShortcutsBar mode="grid" />
        </div>
      ) : (
        <>
          {/* KPI Stat Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Active Projects</span>
                <FolderKanban className="h-4 w-4 text-primary" aria-hidden="true" />
              </div>
              <p className="mt-3 text-3xl font-semibold tabular-nums">
                {summary?.kpis.active_projects ?? 0}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Tasks In Progress</span>
                <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
              </div>
              <p className="mt-3 text-3xl font-semibold tabular-nums">
                {summary?.kpis.tasks_in_progress ?? 0}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Completed This Week</span>
                <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden="true" />
              </div>
              <p className="mt-3 text-3xl font-semibold tabular-nums">
                {summary?.kpis.completed_this_week ?? 0}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Team Docs</span>
                <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
              </div>
              <p className="mt-3 text-3xl font-semibold tabular-nums">{docs?.length ?? 0}</p>
            </div>
          </div>

          {/* Jira / Notion-Style Workspace Quick Links */}
          <ShortcutsBar mode="grid" />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* My Assigned Tasks & Upcoming Deadlines */}
            <div className="space-y-6 lg:col-span-2">
              <section className="rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-sm">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold">My Assigned Tasks</h2>
                  <Link to="/projects" className="text-xs font-medium text-primary hover:underline">
                    View all projects
                  </Link>
                </div>
                {summary && summary.my_tasks.length > 0 ? (
                  <ul className="mt-4 divide-y divide-border">
                    {summary.my_tasks.map((task) => (
                      <li
                        key={task.id}
                        className="flex items-center justify-between gap-3 py-3 text-sm"
                      >
                        <Link
                          to={`/projects/${task.project_id}`}
                          className="flex min-w-0 items-center gap-2.5 hover:text-primary"
                        >
                          <span className="font-mono text-xs text-muted-foreground">
                            {task.identifier}
                          </span>
                          <span className="truncate font-medium">{task.title}</span>
                        </Link>
                        <Badge variant="outline">{task.priority}</Badge>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 text-sm text-muted-foreground">
                    No open tasks assigned to you yet. Use + New Task above to get started.
                  </p>
                )}
              </section>

              <section className="rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-sm">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-primary" aria-hidden="true" />
                  <h2 className="text-base font-semibold">Upcoming Deadlines</h2>
                </div>
                {summary && summary.upcoming_deadlines.length > 0 ? (
                  <ul className="mt-4 divide-y divide-border">
                    {summary.upcoming_deadlines.map((task) => (
                      <li
                        key={task.id}
                        className="flex items-center justify-between gap-3 py-3 text-sm"
                      >
                        <Link
                          to={`/projects/${task.project_id}`}
                          className="flex min-w-0 items-center gap-2.5 hover:text-primary"
                        >
                          <span className="font-mono text-xs text-muted-foreground">
                            {task.identifier}
                          </span>
                          <span className="truncate">{task.title}</span>
                        </Link>
                        <span className="shrink-0 font-mono text-xs text-muted-foreground">
                          {task.due_date ? task.due_date.slice(0, 10) : "-"}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 text-sm text-muted-foreground">
                    No upcoming task due dates scheduled yet.
                  </p>
                )}
              </section>
            </div>

            {/* Recent Activity Feed */}
            <section className="rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-sm">
              <h2 className="text-base font-semibold">Recent Activity</h2>
              {summary && summary.recent_activity.length > 0 ? (
                <ul className="mt-4 space-y-3 text-xs">
                  {summary.recent_activity.map((item) => (
                    <li key={item.id} className="border-b border-border pb-2.5 last:border-b-0">
                      <p className="text-foreground">
                        <span className="font-medium">{item.actor_name}</span> {item.action}
                      </p>
                      <p className="mt-0.5 text-muted-foreground">{item.target_title}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-sm text-muted-foreground">
                  Workspace activity will appear here as your team creates projects and moves tasks.
                </p>
              )}
            </section>
          </div>
        </>
      )}

      {/* Centered Floating Quick-Action Card — ZERO Dimmed/Blurred Backdrop + Native GPU Shared Element Morph */}
      {quickModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-transparent px-4"
          onClick={() => toggleQuickModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={
              quickModal === "project"
                ? "Create New Project"
                : quickModal === "task"
                  ? "Create New Task"
                  : "Create New Team Doc"
            }
            style={{ viewTransitionName: "quick-action-modal" }}
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl ring-1 ring-border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">
                {quickModal === "project"
                  ? "Create New Project"
                  : quickModal === "task"
                    ? "Create New Task"
                    : "Create New Team Doc"}
              </h2>
              <button
                type="button"
                onClick={() => toggleQuickModal(null)}
                aria-label="Close dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleModalSubmit} className="mt-4 space-y-4">
              {quickModal === "project" && (
                <>
                  <Input
                    autoFocus
                    required
                    value={projName}
                    onChange={(e) => setProjName(e.target.value)}
                    placeholder="Project name (e.g. Mobile App)"
                    aria-label="Project name"
                  />
                  <Input
                    required
                    minLength={2}
                    maxLength={8}
                    value={projKey}
                    onChange={(e) => setProjKey(e.target.value.toUpperCase())}
                    placeholder="Key (e.g. MOB)"
                    aria-label="Project key"
                  />
                </>
              )}

              {quickModal === "task" && (
                <>
                  {!projects || projects.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Create a project first before adding tasks.
                    </p>
                  ) : (
                    <>
                      <select
                        value={taskProjectId || projects[0]?.id || ""}
                        onChange={(e) => setTaskProjectId(e.target.value)}
                        aria-label="Target project"
                        className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                      >
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.key}: {p.name}
                          </option>
                        ))}
                      </select>
                      <Input
                        autoFocus
                        required
                        value={taskTitle}
                        onChange={(e) => setTaskTitle(e.target.value)}
                        placeholder="Task title..."
                        aria-label="Task title"
                      />
                      <select
                        value={taskPriority}
                        onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                        aria-label="Task priority"
                        className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                      >
                        <option value="urgent">Urgent</option>
                        <option value="high">High</option>
                        <option value="medium">Medium</option>
                        <option value="low">Low</option>
                      </select>
                    </>
                  )}
                </>
              )}

              {quickModal === "doc" && (
                <>
                  <Input
                    autoFocus
                    required
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="Document title (e.g. Q1 Product Spec)"
                    aria-label="Document title"
                  />
                  <select
                    value={docTemplate}
                    onChange={(e) => setDocTemplate(e.target.value)}
                    aria-label="Document template"
                    className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                  >
                    <option value="">Blank page</option>
                    <option value="prd">Product Requirements Doc (PRD)</option>
                    <option value="meeting-notes">Weekly Sync / Meeting Notes</option>
                    <option value="rfc">Technical RFC</option>
                    <option value="sprint-retro">Sprint Retrospective</option>
                  </select>
                </>
              )}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => toggleQuickModal(null)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={
                    (quickModal === "task" && (!projects || projects.length === 0)) ||
                    createProject.isPending ||
                    createTask.isPending ||
                    createDoc.isPending
                  }
                >
                  Create
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

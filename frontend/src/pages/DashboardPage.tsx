import { Link } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { BookOpen, CheckCircle2, Clock, FolderKanban, Plus } from "lucide-react"
import { Badge, Button, Skeleton } from "@etherealui/react"
import { apiRequest } from "@/lib/api"
import type { DashboardSummary, DocumentItem } from "@/lib/types"

export function DashboardPage() {
  const { data: summary, isLoading, error } = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: () => apiRequest<DashboardSummary>("/dashboard"),
  })

  const { data: docs } = useQuery({
    queryKey: ["docs-count"],
    queryFn: () => apiRequest<DocumentItem[]>("/docs"),
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Workspace Overview
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track active projects, assigned tasks, and team documentation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/projects">
            <Button variant="primary" size="sm" className="min-h-10 gap-1.5">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Open Projects</span>
            </Button>
          </Link>
          <Link to="/docs">
            <Button variant="outline" size="sm" className="min-h-10 gap-1.5">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>Team Docs</span>
            </Button>
          </Link>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-destructive">
          Could not load workspace telemetry. Check that the API gateway and project-service are running.
        </div>
      ) : (
        <>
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

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section className="rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-sm lg:col-span-2">
              <h2 className="text-base font-semibold">My Assigned Tasks</h2>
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
                  No open tasks assigned to you yet. Create a project and assign tasks to track them here.
                </p>
              )}
            </section>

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
    </div>
  )
}

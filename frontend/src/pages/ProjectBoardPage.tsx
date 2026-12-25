import { useMemo, useRef, useState, type FormEvent } from "react"
import { flushSync } from "react-dom"
import { Link, useParams } from "react-router-dom"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  AlertOctagon,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Circle,
  CircleDashed,
  Clock,
  Columns3,
  Eye,
  GripVertical,
  Plus,
  Search,
  SignalHigh,
  SignalLow,
  SignalMedium,
  Table2,
} from "lucide-react"
import { Badge, Button, Input, Skeleton } from "@etherealui/react"
import { useAuth } from "@/context/AuthContext"
import { apiRequest } from "@/lib/api"
import type { Label, Project, Task, TaskPriority, TaskStatus } from "@/lib/types"
import { TaskDetailDrawer } from "@/components/projects/TaskDetailDrawer"

const COLUMNS: Array<{
  id: TaskStatus
  label: string
  icon: typeof Circle
  accentClass: string
}> = [
  { id: "backlog", label: "Backlog", icon: CircleDashed, accentClass: "text-muted-foreground" },
  { id: "todo", label: "To Do", icon: Circle, accentClass: "text-foreground" },
  { id: "in_progress", label: "In Progress", icon: Clock, accentClass: "text-amber-500" },
  { id: "in_review", label: "In Review", icon: Eye, accentClass: "text-primary" },
  { id: "done", label: "Done", icon: CheckCircle2, accentClass: "text-emerald-500" },
]

function PriorityIcon({ priority }: { priority: TaskPriority }) {
  switch (priority) {
    case "urgent":
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-destructive">
          <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Urgent</span>
        </span>
      )
    case "high":
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-500">
          <SignalHigh className="h-3.5 w-3.5" aria-hidden="true" />
          <span>High</span>
        </span>
      )
    case "medium":
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
          <SignalMedium className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Med</span>
        </span>
      )
    default:
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground/75">
          <SignalLow className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Low</span>
        </span>
      )
  }
}

function getInitials(name?: string | null): string {
  if (!name) return "?"
  return name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()
}

export function ProjectBoardPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const [viewMode, setViewMode] = useState<"kanban" | "table">("kanban")
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const cardRefs = useRef<Record<string, HTMLElement | null>>({})

  const selectTaskWithTransition = (nextTaskId: string | null) => {
    if (nextTaskId === selectedTaskId) return
    const prevTaskId = selectedTaskId
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> }
    }

    if (typeof doc.startViewTransition !== "function") {
      setSelectedTaskId(nextTaskId)
      return
    }

    // Opening from a Kanban card: tag the clicked card BEFORE old snapshot
    const sourceCard = !prevTaskId && nextTaskId ? cardRefs.current[nextTaskId] : null
    if (sourceCard) {
      sourceCard.style.viewTransitionName = "active-issue-panel"
    }

    const transition = doc.startViewTransition(() => {
      if (sourceCard) {
        sourceCard.style.viewTransitionName = ""
      }
      flushSync(() => {
        setSelectedTaskId(nextTaskId)
      })
      // Closing back to a Kanban card: tag the destination card in the NEW snapshot
      if (prevTaskId && !nextTaskId) {
        const destCard = cardRefs.current[prevTaskId]
        if (destCard) {
          destCard.style.viewTransitionName = "active-issue-panel"
        }
      }
    })

    transition.finished.finally(() => {
      if (prevTaskId) {
        const destCard = cardRefs.current[prevTaskId]
        if (destCard) destCard.style.viewTransitionName = ""
      }
      if (nextTaskId) {
        const card = cardRefs.current[nextTaskId]
        if (card) card.style.viewTransitionName = ""
      }
    })
  }
  const [search, setSearch] = useState("")
  const [quickFilter, setQuickFilter] = useState<"all" | "mine" | "high">("all")
  const [labelFilter, setLabelFilter] = useState<string>("all")
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null)
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null)

  const [addingColumn, setAddingColumn] = useState<TaskStatus | null>(null)
  const [newTaskTitle, setNewTaskTitle] = useState("")
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>("medium")

  const { data: project, isLoading: projectLoading } = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => apiRequest<Project>(`/projects/${projectId}`),
    enabled: Boolean(projectId),
  })

  const { data: tasks, isLoading: tasksLoading } = useQuery({
    queryKey: ["project-tasks", projectId],
    queryFn: () => apiRequest<Task[]>(`/tasks?project_id=${projectId}`),
    enabled: Boolean(projectId),
  })

  const { data: labels } = useQuery({
    queryKey: ["labels"],
    queryFn: () => apiRequest<Label[]>("/labels"),
  })

  const createTaskMutation = useMutation({
    mutationFn: (payload: { title: string; status: TaskStatus; priority: TaskPriority }) =>
      apiRequest<Task>("/tasks", {
        method: "POST",
        body: JSON.stringify({
          project_id: projectId,
          title: payload.title,
          status: payload.status,
          priority: payload.priority,
          assignee_id: user?.id,
          assignee_name: user?.full_name,
        }),
      }),
    onSuccess: () => {
      setNewTaskTitle("")
      setAddingColumn(null)
      queryClient.invalidateQueries({ queryKey: ["project-tasks", projectId] })
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] })
    },
  })

  const moveTaskMutation = useMutation({
    mutationFn: ({
      taskId,
      status,
      position,
    }: {
      taskId: string
      status: TaskStatus
      position: number
    }) =>
      apiRequest<Task>(`/tasks/${taskId}/move`, {
        method: "PATCH",
        body: JSON.stringify({ status, position }),
      }),
    onMutate: async ({ taskId, status, position }) => {
      await queryClient.cancelQueries({ queryKey: ["project-tasks", projectId] })
      const previous = queryClient.getQueryData<Task[]>(["project-tasks", projectId])
      if (previous) {
        queryClient.setQueryData<Task[]>(
          ["project-tasks", projectId],
          previous.map((t) => (t.id === taskId ? { ...t, status, position } : t)),
        )
      }
      return { previous }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(["project-tasks", projectId], ctx.previous)
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["project-tasks", projectId] })
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] })
    },
  })

  const filteredTasks = useMemo(() => {
    const list = tasks || []
    const q = search.trim().toLowerCase()
    return list.filter((t) => {
      if (quickFilter === "mine" && t.assignee_id !== user?.id) return false
      if (quickFilter === "high" && t.priority !== "urgent" && t.priority !== "high") return false
      if (labelFilter !== "all" && !t.label_ids.includes(labelFilter)) return false
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !t.identifier.toLowerCase().includes(q) &&
        !(t.assignee_name || "").toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [tasks, search, quickFilter, labelFilter, user?.id])

  const labelById = useMemo(() => {
    const map = new Map<string, Label>()
    for (const l of labels || []) map.set(l.id, l)
    return map
  }, [labels])

  const doneCount = (tasks || []).filter((t) => t.status === "done").length
  const totalCount = (tasks || []).length
  const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0

  const handleQuickCreate = (e: FormEvent, status: TaskStatus) => {
    e.preventDefault()
    if (!newTaskTitle.trim()) return
    createTaskMutation.mutate({
      title: newTaskTitle.trim(),
      status,
      priority: newTaskPriority,
    })
  }

  const handleDropOnColumn = (targetStatus: TaskStatus) => {
    setDragOverColumn(null)
    if (!draggedTaskId) return
    const colTasks = filteredTasks.filter((t) => t.status === targetStatus)
    const nextPos = (colTasks.length + 1) * 1000
    moveTaskMutation.mutate({ taskId: draggedTaskId, status: targetStatus, position: nextPos })
    setDraggedTaskId(null)
  }

  if (!projectId) return null

  return (
    <div className="space-y-4">
      {/* Jira / Linear Header + Sprint Velocity Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/projects"
            aria-label="Back to projects"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-card-foreground hover:bg-muted"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                {projectLoading ? "Loading project..." : project?.name || "Project Board"}
              </h1>
              {project && <Badge variant="outline">{project.key}</Badge>}
              <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                Active Sprint · {doneCount}/{totalCount} Done ({progressPct}%)
              </span>
            </div>
            {totalCount > 0 && (
              <div className="mt-1.5 h-1.5 w-48 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Board view switcher"
            className="inline-flex rounded-xl border border-border bg-muted p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "kanban"}
              onClick={() => setViewMode("kanban")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                viewMode === "kanban"
                  ? "bg-card text-card-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Board</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "table"}
              onClick={() => setViewMode("table")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                viewMode === "table"
                  ? "bg-card text-card-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>List</span>
            </button>
          </div>

          <Button
            type="button"
            variant="primary"
            size="sm"
            className="h-9 gap-1.5"
            onClick={() => setAddingColumn("todo")}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create Issue</span>
          </Button>
        </div>
      </div>

      {/* Jira Quick Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card px-3 py-2.5 text-card-foreground">
        <div className="flex min-w-48 flex-1 items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5">
          <Search className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter issues by title, key, or assignee..."
            aria-label="Filter issues"
            className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1">
          {(
            [
              { id: "all", label: "All Issues" },
              { id: "mine", label: "My Issues" },
              { id: "high", label: "Urgent & High" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setQuickFilter(f.id)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                quickFilter === f.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-muted-foreground hover:text-foreground"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <select
          value={labelFilter}
          onChange={(e) => setLabelFilter(e.target.value)}
          aria-label="Filter by label"
          className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground"
        >
          <option value="all">All Labels</option>
          {labels?.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </div>

      {/* Split Board + Non-Blocking Side-Peek Inspector */}
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
      {tasksLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-80 rounded-2xl" />
          ))}
        </div>
      ) : viewMode === "kanban" ? (
        <div className="flex gap-3.5 overflow-x-auto pb-4">
          {COLUMNS.map((col) => {
            const StatusIcon = col.icon
            const colTasks = filteredTasks.filter((t) => t.status === col.id)
            const isOver = dragOverColumn === col.id
            return (
              <section
                key={col.id}
                aria-label={`${col.label} column`}
                onDragOver={(e) => {
                  e.preventDefault()
                  if (dragOverColumn !== col.id) setDragOverColumn(col.id)
                }}
                onDragLeave={() => {
                  if (dragOverColumn === col.id) setDragOverColumn(null)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  handleDropOnColumn(col.id)
                }}
                className={`flex min-h-[28rem] min-w-[260px] flex-1 flex-col rounded-2xl border p-2.5 transition-colors ${
                  isOver
                    ? "border-primary bg-muted/70"
                    : "border-border bg-muted/25 text-card-foreground"
                }`}
              >
                <div className="mb-2.5 flex items-center justify-between px-1.5 py-0.5">
                  <div className="flex items-center gap-2">
                    <StatusIcon className={`h-4 w-4 ${col.accentClass}`} aria-hidden="true" />
                    <h2 className="text-xs font-semibold text-foreground">{col.label}</h2>
                    <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                      {colTasks.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAddingColumn(col.id)}
                    aria-label={`Add issue to ${col.label}`}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                {addingColumn === col.id && (
                  <form
                    onSubmit={(e) => handleQuickCreate(e, col.id)}
                    className="mb-2.5 space-y-2 rounded-xl border border-border bg-card p-2.5 shadow-sm"
                  >
                    <Input
                      autoFocus
                      required
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="Issue summary..."
                      aria-label="New issue summary"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={newTaskPriority}
                        onChange={(e) => setNewTaskPriority(e.target.value as TaskPriority)}
                        aria-label="Issue priority"
                        className="h-7 rounded-lg border border-border bg-background px-2 text-xs text-foreground"
                      >
                        <option value="urgent">Urgent</option>
                        <option value="high">High</option>
                        <option value="medium">Medium</option>
                        <option value="low">Low</option>
                      </select>
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setAddingColumn(null)}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="submit"
                          variant="primary"
                          size="sm"
                          disabled={createTaskMutation.isPending}
                        >
                          Add
                        </Button>
                      </div>
                    </div>
                  </form>
                )}

                <div className="flex flex-1 flex-col gap-2">
                  {colTasks.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border/80 px-3 py-8 text-center text-xs text-muted-foreground">
                      Drag issue here
                    </div>
                  ) : (
                    colTasks.map((task) => {
                      const isSelected = selectedTaskId === task.id
                      return (
                      <article
                        key={task.id}
                        ref={(el) => {
                          cardRefs.current[task.id] = el
                        }}
                        draggable
                        onDragStart={() => setDraggedTaskId(task.id)}
                        onDragEnd={() => {
                          setDraggedTaskId(null)
                          setDragOverColumn(null)
                        }}
                        className={`group rounded-xl border bg-card p-3 text-card-foreground shadow-xs transition-all ${
                          isSelected
                            ? "border-primary ring-2 ring-primary/30"
                            : "border-border hover:border-ring"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => selectTaskWithTransition(task.id)}
                          className="w-full text-left focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                              <GripVertical
                                className="h-3.5 w-3.5 opacity-30 group-hover:opacity-100"
                                aria-hidden="true"
                              />
                              <span>{task.identifier}</span>
                            </span>
                            <PriorityIcon priority={task.priority} />
                          </div>

                          <p className="mt-1.5 text-[13px] font-medium leading-snug text-card-foreground">
                            {task.title}
                          </p>

                          {task.label_ids.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {task.label_ids.map((lid) => {
                                const lbl = labelById.get(lid)
                                return lbl ? (
                                  <span
                                    key={lid}
                                    className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
                                  >
                                    <span
                                      className="h-1.5 w-1.5 rounded-full"
                                      style={{ backgroundColor: lbl.color }}
                                      aria-hidden="true"
                                    />
                                    <span>{lbl.name}</span>
                                  </span>
                                ) : null
                              })}
                            </div>
                          )}

                          <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                            {task.due_date ? (
                              <span className="flex items-center gap-1 font-mono text-[10px]">
                                <Calendar className="h-3 w-3" aria-hidden="true" />
                                <span>{task.due_date.slice(0, 10)}</span>
                              </span>
                            ) : (
                              <span className="text-[10px] opacity-60">No due date</span>
                            )}
                            <span
                              title={task.assignee_name || "Unassigned"}
                              className="flex h-6 w-6 items-center justify-center rounded-full border border-border bg-muted text-[10px] font-semibold text-foreground"
                            >
                              {getInitials(task.assignee_name)}
                            </span>
                          </div>
                        </button>
                      </article>
                      )
                    })
                  )}
                </div>
              </section>
            )
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card text-card-foreground shadow-sm">
          {filteredTasks.length === 0 ? (
            <p className="p-10 text-center text-sm text-muted-foreground">
              No issues match your current filters.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Key</th>
                  <th className="px-4 py-2.5 font-medium">Summary</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Priority</th>
                  <th className="px-4 py-2.5 font-medium">Assignee</th>
                  <th className="px-4 py-2.5 font-medium">Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredTasks.map((task) => (
                  <tr key={task.id} className="transition-colors hover:bg-muted/40">
                    <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                      {task.identifier}
                    </td>
                    <td className="px-4 py-2.5 font-medium">
                      <button
                        type="button"
                        onClick={() => selectTaskWithTransition(task.id)}
                        className="text-left hover:text-primary"
                      >
                        {task.title}
                      </button>
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant="outline">{task.status.replace("_", " ")}</Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      <PriorityIcon priority={task.priority} />
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      {task.assignee_name || "Unassigned"}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                      {task.due_date ? task.due_date.slice(0, 10) : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

        </div>

        <TaskDetailDrawer
          taskId={selectedTaskId}
          projectId={projectId}
          onClose={() => selectTaskWithTransition(null)}
        />
      </div>
    </div>
  )
}

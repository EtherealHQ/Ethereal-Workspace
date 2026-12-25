import { useMemo, useState, type FormEvent } from "react"
import { Link, useParams } from "react-router-dom"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  ArrowLeft,
  Calendar,
  Columns3,
  GripVertical,
  Plus,
  Search,
  Table2,
  User,
} from "lucide-react"
import { Badge, Button, Input, Skeleton } from "@etherealui/react"
import { apiRequest } from "@/lib/api"
import type { Label, Project, Task, TaskPriority, TaskStatus } from "@/lib/types"
import { TaskDetailDrawer } from "@/components/projects/TaskDetailDrawer"

const COLUMNS: Array<{ id: TaskStatus; label: string }> = [
  { id: "backlog", label: "Backlog" },
  { id: "todo", label: "To Do" },
  { id: "in_progress", label: "In Progress" },
  { id: "in_review", label: "In Review" },
  { id: "done", label: "Done" },
]

export function ProjectBoardPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const queryClient = useQueryClient()

  const [viewMode, setViewMode] = useState<"kanban" | "table">("kanban")
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [priorityFilter, setPriorityFilter] = useState<string>("all")
  const [labelFilter, setLabelFilter] = useState<string>("all")
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null)
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null)

  // Quick Task Creator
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
      if (priorityFilter !== "all" && t.priority !== priorityFilter) return false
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
  }, [tasks, search, priorityFilter, labelFilter])

  const labelById = useMemo(() => {
    const map = new Map<string, Label>()
    for (const l of labels || []) map.set(l.id, l)
    return map
  }, [labels])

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
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/projects"
            aria-label="Back to projects"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-card text-card-foreground hover:bg-muted"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                {projectLoading ? "Loading project..." : project?.name || "Project Board"}
              </h1>
              {project && <Badge variant="outline">{project.key}</Badge>}
            </div>
            {project?.description && (
              <p className="mt-0.5 text-xs text-muted-foreground">{project.description}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Board view switcher"
            className="inline-flex rounded-xl border border-border bg-muted p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "kanban"}
              onClick={() => setViewMode("kanban")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                viewMode === "kanban"
                  ? "bg-card text-card-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kanban</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "table"}
              onClick={() => setViewMode("table")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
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
            className="min-h-10 gap-1.5"
            onClick={() => setAddingColumn("todo")}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Task</span>
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-border bg-card p-3 text-card-foreground">
        <div className="flex min-w-52 flex-1 items-center gap-2 rounded-xl border border-border bg-background px-3 py-1.5">
          <Search className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by title, identifier, or assignee..."
            aria-label="Filter tasks"
            className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
        </div>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          aria-label="Filter by priority"
          className="h-9 rounded-xl border border-border bg-background px-3 text-xs text-foreground"
        >
          <option value="all">All Priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          value={labelFilter}
          onChange={(e) => setLabelFilter(e.target.value)}
          aria-label="Filter by label"
          className="h-9 rounded-xl border border-border bg-background px-3 text-xs text-foreground"
        >
          <option value="all">All Labels</option>
          {labels?.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>

        {(search || priorityFilter !== "all" || labelFilter !== "all") && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setSearch("")
              setPriorityFilter("all")
              setLabelFilter("all")
            }}
          >
            Clear
          </Button>
        )}
      </div>

      {/* Board or Table */}
      {tasksLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-72 rounded-2xl" />
          ))}
        </div>
      ) : viewMode === "kanban" ? (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {COLUMNS.map((col) => {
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
                className={`flex w-72 shrink-0 flex-col rounded-2xl border p-3 transition-colors ${
                  isOver
                    ? "border-primary bg-muted/70"
                    : "border-border bg-card/70 text-card-foreground"
                }`}
              >
                <div className="mb-3 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-foreground">
                      {col.label}
                    </h2>
                    <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                      {colTasks.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAddingColumn(col.id)}
                    aria-label={`Add task to ${col.label}`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                {addingColumn === col.id && (
                  <form
                    onSubmit={(e) => handleQuickCreate(e, col.id)}
                    className="mb-3 space-y-2 rounded-xl border border-border bg-background p-2.5"
                  >
                    <Input
                      autoFocus
                      required
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="Task title..."
                      aria-label="New task title"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={newTaskPriority}
                        onChange={(e) => setNewTaskPriority(e.target.value as TaskPriority)}
                        aria-label="New task priority"
                        className="h-8 rounded-lg border border-border bg-card px-2 text-xs text-card-foreground"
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

                <div className="flex flex-1 flex-col gap-2.5">
                  {colTasks.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
                      Drop tasks here
                    </div>
                  ) : (
                    colTasks.map((task) => (
                      <article
                        key={task.id}
                        draggable
                        onDragStart={() => setDraggedTaskId(task.id)}
                        onDragEnd={() => {
                          setDraggedTaskId(null)
                          setDragOverColumn(null)
                        }}
                        className="group rounded-xl border border-border bg-card p-3 text-card-foreground shadow-xs transition-colors hover:border-ring"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedTaskId(task.id)}
                          className="w-full text-left focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                              <GripVertical
                                className="h-3.5 w-3.5 opacity-40 group-hover:opacity-100"
                                aria-hidden="true"
                              />
                              <span>{task.identifier}</span>
                            </span>
                            <Badge variant="outline">{task.priority}</Badge>
                          </div>

                          <p className="mt-2 text-sm font-medium leading-snug text-card-foreground">
                            {task.title}
                          </p>

                          {task.label_ids.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {task.label_ids.map((lid) => {
                                const lbl = labelById.get(lid)
                                return lbl ? (
                                  <span
                                    key={lid}
                                    className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
                                  >
                                    {lbl.name}
                                  </span>
                                ) : null
                              })}
                            </div>
                          )}

                          <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
                            <span className="flex items-center gap-1 truncate">
                              <User className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span className="truncate">{task.assignee_name || "Unassigned"}</span>
                            </span>
                            {task.due_date && (
                              <span className="flex shrink-0 items-center gap-1">
                                <Calendar className="h-3 w-3" aria-hidden="true" />
                                <span>{task.due_date.slice(0, 10)}</span>
                              </span>
                            )}
                          </div>
                        </button>
                      </article>
                    ))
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
              No tasks match your current filters.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">ID</th>
                  <th className="px-4 py-3 font-medium">Title</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Priority</th>
                  <th className="px-4 py-3 font-medium">Assignee</th>
                  <th className="px-4 py-3 font-medium">Due Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredTasks.map((task) => (
                  <tr
                    key={task.id}
                    className="transition-colors hover:bg-muted/40"
                  >
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {task.identifier}
                    </td>
                    <td className="px-4 py-3 font-medium">
                      <button
                        type="button"
                        onClick={() => setSelectedTaskId(task.id)}
                        className="text-left hover:text-primary"
                      >
                        {task.title}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="outline">{task.status.replace("_", " ")}</Badge>
                    </td>
                    <td className="px-4 py-3 capitalize text-muted-foreground">{task.priority}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {task.assignee_name || "Unassigned"}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {task.due_date ? task.due_date.slice(0, 10) : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <TaskDetailDrawer
        taskId={selectedTaskId}
        projectId={projectId}
        onClose={() => setSelectedTaskId(null)}
      />
    </div>
  )
}

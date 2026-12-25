import { useState, type FormEvent } from "react"
import { Link } from "react-router-dom"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { FolderKanban, Plus } from "lucide-react"
import { Badge, Button, Input, Skeleton } from "@etherealui/react"
import { apiRequest } from "@/lib/api"
import type { Project } from "@/lib/types"

export function ProjectsPage() {
  const queryClient = useQueryClient()
  const [name, setName] = useState("")
  const [key, setKey] = useState("")
  const [description, setDescription] = useState("")

  const { data: projects, isLoading, error } = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiRequest<Project[]>("/projects"),
  })

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest<Project>("/projects", {
        method: "POST",
        body: JSON.stringify({ name, key: key.toUpperCase(), description }),
      }),
    onSuccess: () => {
      setName("")
      setKey("")
      setDescription("")
      queryClient.invalidateQueries({ queryKey: ["projects"] })
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] })
    },
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !key.trim()) return
    createMutation.mutate()
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Projects</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Organize sprints, Kanban task boards, and deliverables per team initiative.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm md:grid-cols-4"
      >
        <Input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Project name (e.g. Core Platform)"
          aria-label="Project name"
        />
        <Input
          required
          minLength={2}
          maxLength={8}
          value={key}
          onChange={(e) => setKey(e.target.value.toUpperCase())}
          placeholder="Key (e.g. CORE)"
          aria-label="Project key"
        />
        <Input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Short description"
          aria-label="Project description"
        />
        <Button
          type="submit"
          variant="primary"
          className="min-h-10 gap-1.5"
          disabled={createMutation.isPending}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{createMutation.isPending ? "Creating..." : "New Project"}</span>
        </Button>
      </form>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-destructive">
          Failed to load projects.
        </div>
      ) : !projects || projects.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
          No projects yet. Create your first project above to open its Kanban board.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <Link
              key={project.id}
              to={`/projects/${project.id}`}
              className="group flex flex-col justify-between rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm transition-colors hover:border-ring"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-semibold group-hover:text-primary">
                    <FolderKanban className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span>{project.name}</span>
                  </span>
                  <Badge variant="outline">{project.key}</Badge>
                </div>
                <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
                  {project.description || "No description provided."}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                <span className="capitalize">{project.status}</span>
                <span>Open board</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

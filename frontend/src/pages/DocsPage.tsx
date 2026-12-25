import { useState, type FormEvent } from "react"
import { Link } from "react-router-dom"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { BookOpen, Plus, Star } from "lucide-react"
import { Badge, Button, Input, Skeleton } from "@etherealui/react"
import { apiRequest } from "@/lib/api"
import type { DocTemplate, DocTreeNode, DocumentItem } from "@/lib/types"

export function DocsPage() {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState("")
  const [templateId, setTemplateId] = useState("")

  const { data: tree, isLoading, error } = useQuery({
    queryKey: ["docs-tree"],
    queryFn: () => apiRequest<DocTreeNode[]>("/docs/tree"),
  })

  const { data: templates } = useQuery({
    queryKey: ["doc-templates"],
    queryFn: () => apiRequest<DocTemplate[]>("/templates"),
  })

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest<DocumentItem>("/docs", {
        method: "POST",
        body: JSON.stringify({
          title,
          template_id: templateId || undefined,
        }),
      }),
    onSuccess: () => {
      setTitle("")
      setTemplateId("")
      queryClient.invalidateQueries({ queryKey: ["docs-tree"] })
      queryClient.invalidateQueries({ queryKey: ["docs-count"] })
    },
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    createMutation.mutate()
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Team Docs & Wiki</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Nested documentation, product specs, and runbooks linked to your projects.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm md:grid-cols-4"
      >
        <Input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="New page title (e.g. Engineering Handbook)"
          aria-label="New page title"
          className="md:col-span-2"
        />
        <select
          value={templateId}
          onChange={(e) => setTemplateId(e.target.value)}
          aria-label="Starter template"
          className="h-10 rounded-xl border border-border bg-card px-3 text-sm text-card-foreground"
        >
          <option value="">Blank page</option>
          {templates?.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <Button
          type="submit"
          variant="primary"
          className="min-h-10 gap-1.5"
          disabled={createMutation.isPending}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{createMutation.isPending ? "Creating..." : "New Page"}</span>
        </Button>
      </form>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 rounded-2xl" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-destructive">
          Failed to load team docs.
        </div>
      ) : !tree || tree.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
          No docs yet. Create your first page above or start from a built-in PRD or RFC template.
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm">
          <ul className="divide-y divide-border">
            {tree.map((node) => (
              <li key={node.id} className="py-3">
                <Link
                  to={`/docs/${node.id}`}
                  className="flex items-center justify-between gap-3 hover:text-primary"
                >
                  <span className="flex items-center gap-2.5 text-sm font-medium">
                    <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span>{node.title}</span>
                    {node.is_favorite && (
                      <Star className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    )}
                  </span>
                  <Badge variant="outline">{node.status}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

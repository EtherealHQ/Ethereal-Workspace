import { useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import {
  BookOpen,
  FolderKanban,
  LayoutDashboard,
  Search,
  Settings,
  SquareCheck,
  UserCircle,
  Users,
  X,
} from "lucide-react"
import { apiRequest } from "@/lib/api"
import type { UnifiedSearchResult } from "@/lib/types"

interface GlobalCommandPaletteProps {
  open: boolean
  onClose: () => void
}

const QUICK_ROUTES = [
  { label: "Workspace Overview", path: "/", icon: LayoutDashboard, hint: "Dashboard" },
  { label: "Projects & Kanban Board", path: "/projects", icon: FolderKanban, hint: "Tasks" },
  { label: "Team Docs & Wiki", path: "/docs", icon: BookOpen, hint: "Knowledge" },
  { label: "Team, Accounts & Custom Roles", path: "/team", icon: Users, hint: "SoD RBAC" },
  { label: "My Profile & Password Security", path: "/profile", icon: UserCircle, hint: "Account" },
  { label: "Workspace Settings & Branding", path: "/settings", icon: Settings, hint: "Admin" },
]

export function GlobalCommandPalette({ open, onClose }: GlobalCommandPaletteProps) {
  const [query, setQuery] = useState("")
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (open) {
      setQuery("")
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [open])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open, onClose])

  const trimmed = query.trim()
  const { data: searchData, isFetching } = useQuery({
    queryKey: ["global-search", trimmed],
    queryFn: () =>
      apiRequest<UnifiedSearchResult>(`/search?q=${encodeURIComponent(trimmed)}`),
    enabled: open && trimmed.length >= 2,
    staleTime: 10_000,
  })

  if (!open) return null

  const go = (path: string) => {
    onClose()
    navigate(path)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-transparent px-4 pt-16 sm:pt-24"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global Command Palette"
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl ring-1 ring-border"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a project, task, doc, or workspace page..."
            aria-label="Search workspace"
            className="w-full bg-transparent text-sm text-popover-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {trimmed.length < 2 ? (
            <div>
              <p className="px-3 py-1.5 text-xs font-medium text-muted-foreground">
                Navigation
              </p>
              <ul className="space-y-0.5">
                {QUICK_ROUTES.map((item) => {
                  const Icon = item.icon
                  return (
                    <li key={item.path}>
                      <button
                        type="button"
                        onClick={() => go(item.path)}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm text-popover-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                          <span>{item.label}</span>
                        </span>
                        <span className="text-xs text-muted-foreground">{item.hint}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : isFetching ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              Searching projects, tasks, and docs...
            </p>
          ) : searchData &&
            (searchData.projects.length > 0 ||
              searchData.tasks.length > 0 ||
              searchData.docs.length > 0) ? (
            <div className="space-y-3">
              {searchData.projects.length > 0 && (
                <div>
                  <p className="px-3 py-1 text-xs font-medium text-muted-foreground">Projects</p>
                  {searchData.projects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => go(`/projects/${p.id}`)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-muted"
                    >
                      <span className="flex items-center gap-2.5">
                        <FolderKanban className="h-4 w-4 text-primary" aria-hidden="true" />
                        <span>{p.name}</span>
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">{p.key}</span>
                    </button>
                  ))}
                </div>
              )}

              {searchData.tasks.length > 0 && (
                <div>
                  <p className="px-3 py-1 text-xs font-medium text-muted-foreground">Tasks</p>
                  {searchData.tasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => go(`/projects/${t.project_id}`)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-muted"
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <SquareCheck className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="truncate">{t.title}</span>
                      </span>
                      <span className="ml-2 shrink-0 font-mono text-xs text-muted-foreground">
                        {t.identifier}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {searchData.docs.length > 0 && (
                <div>
                  <p className="px-3 py-1 text-xs font-medium text-muted-foreground">Team Docs</p>
                  {searchData.docs.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => go(`/docs/${d.id}`)}
                      className="flex w-full flex-col rounded-xl px-3 py-2 text-left hover:bg-muted"
                    >
                      <span className="flex items-center gap-2 text-sm font-medium">
                        <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
                        <span>{d.title}</span>
                      </span>
                      {d.snippet && (
                        <span className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                          {d.snippet}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              No matches for "{trimmed}".
            </p>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
          <span>Type at least 2 characters to search across services</span>
          <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] text-foreground">
            ESC
          </kbd>
        </div>
      </div>
    </div>
  )
}

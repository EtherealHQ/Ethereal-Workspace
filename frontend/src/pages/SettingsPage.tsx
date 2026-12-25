import { useEffect, useMemo, useState, type FormEvent } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Check, Plus, Search, Trash2, UserPlus } from "lucide-react"
import { Alert, AlertDescription, AlertTitle, Badge, Button, Input } from "@etherealui/react"
import { useAuth } from "@/context/AuthContext"
import { apiRequest, ApiError } from "@/lib/api"
import type { MemberView, WorkspaceRole } from "@/lib/types"
import {
  applyColorTheme,
  getSavedColorTheme,
  getSavedDarkMode,
  loadThemesManifest,
  setDarkModePreference,
  type ThemeManifestItem,
} from "@/lib/theme"

export function SettingsPage() {
  const { activeWorkspace, user, createWorkspace, switchWorkspace } = useAuth()
  const queryClient = useQueryClient()

  const [newWsName, setNewWsName] = useState("")
  const [inviteEmail, setInviteEmail] = useState("")
  const [inviteName, setInviteName] = useState("")
  const [inviteRole, setInviteRole] = useState<WorkspaceRole>("developer")
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null)
  const [isDark, setIsDark] = useState<boolean>(() => getSavedDarkMode())
  const [activeTheme, setActiveTheme] = useState<string>(() => getSavedColorTheme())
  const [themes, setThemes] = useState<ThemeManifestItem[]>([])
  const [themeSearch, setThemeSearch] = useState("")

  useEffect(() => {
    loadThemesManifest().then(setThemes)
    const onThemeChange = (e: Event) => {
      const detail = (e as CustomEvent<{ colorTheme: string; dark: boolean }>).detail
      if (detail) {
        setActiveTheme(detail.colorTheme)
        setIsDark(detail.dark)
      }
    }
    window.addEventListener("ethereal-theme-change", onThemeChange)
    return () => window.removeEventListener("ethereal-theme-change", onThemeChange)
  }, [])

  const visibleThemes = useMemo(() => {
    const q = themeSearch.trim().toLowerCase()
    if (!q) return themes.slice(0, 12)
    return themes
      .filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.fileName.toLowerCase().includes(q) ||
          t.author.toLowerCase().includes(q) ||
          t.tags.some((tag) => tag.toLowerCase().includes(q)),
      )
      .slice(0, 24)
  }, [themes, themeSearch])

  const wsId = activeWorkspace?.id
  const canManage = activeWorkspace?.role === "owner" || activeWorkspace?.role === "admin"

  const {
    data: members,
    isLoading,
    error: membersError,
  } = useQuery({
    queryKey: ["workspace-members", wsId],
    queryFn: () => apiRequest<MemberView[]>(`/workspaces/${wsId}/members`),
    enabled: Boolean(wsId),
  })

  const inviteMutation = useMutation({
    mutationFn: () =>
      apiRequest<MemberView>(`/workspaces/${wsId}/members`, {
        method: "POST",
        body: JSON.stringify({
          email: inviteEmail,
          full_name: inviteName || undefined,
          role: inviteRole,
        }),
      }),
    onSuccess: () => {
      setInviteEmail("")
      setInviteName("")
      setFeedback({ type: "ok", text: "Member invited to workspace." })
      queryClient.invalidateQueries({ queryKey: ["workspace-members", wsId] })
    },
    onError: (err) => {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "Failed to invite member.",
      })
    },
  })

  const roleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: WorkspaceRole }) =>
      apiRequest(`/workspaces/${wsId}/members/${userId}`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["workspace-members", wsId] })
    },
    onError: (err) => {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "Failed to update role.",
      })
    },
  })

  const removeMutation = useMutation({
    mutationFn: (userId: string) =>
      apiRequest(`/workspaces/${wsId}/members/${userId}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["workspace-members", wsId] })
    },
    onError: (err) => {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "Failed to remove member.",
      })
    },
  })

  const handleCreateWorkspace = async (e: FormEvent) => {
    e.preventDefault()
    if (!newWsName.trim()) return
    setFeedback(null)
    try {
      const ws = await createWorkspace(newWsName.trim())
      await switchWorkspace(ws.id)
      setNewWsName("")
      setFeedback({ type: "ok", text: `Switched to new workspace "${ws.name}".` })
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "Failed to create workspace.",
      })
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Workspace Settings
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your active workspace, team RBAC permissions, and appearance preferences.
        </p>
      </div>

      {feedback && (
        <Alert variant={feedback.type === "err" ? "destructive" : "default"}>
          <AlertTitle>{feedback.type === "err" ? "Action failed" : "Updated"}</AlertTitle>
          <AlertDescription>{feedback.text}</AlertDescription>
        </Alert>
      )}

      {/* Workspace & Appearance Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-sm">
          <h2 className="text-base font-semibold">Create a New Workspace</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Separate projects, tasks, and documentation per startup team or client.
          </p>
          <form onSubmit={handleCreateWorkspace} className="mt-4 flex flex-col gap-3 sm:flex-row">
            <Input
              value={newWsName}
              onChange={(e) => setNewWsName(e.target.value)}
              placeholder="e.g. Product Launch HQ"
              aria-label="New workspace name"
              className="flex-1"
            />
            <Button type="submit" variant="primary" className="min-h-10 gap-1.5">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create</span>
            </Button>
          </form>
        </section>

        <section className="rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">Ethereal UI Themes ({themes.length || 872})</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Search official OKLCH community themes (Claude +, Claude Blu, Light Green, and more).
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={isDark ? "primary" : "outline"}
                onClick={() => {
                  setIsDark(true)
                  setDarkModePreference(true)
                }}
              >
                Dark
              </Button>
              <Button
                type="button"
                size="sm"
                variant={!isDark ? "primary" : "outline"}
                onClick={() => {
                  setIsDark(false)
                  setDarkModePreference(false)
                }}
              >
                Light
              </Button>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2">
            <Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <input
              type="text"
              value={themeSearch}
              onChange={(e) => setThemeSearch(e.target.value)}
              placeholder="Search themes (e.g. Claude, Blue, Minimal, Cyberpunk)..."
              aria-label="Filter Ethereal UI themes"
              className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
          </div>

          <div className="mt-3 grid max-h-60 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
            {visibleThemes.map((theme) => {
              const pal = isDark ? theme.previewColors.dark : theme.previewColors.light
              const selected = activeTheme === theme.fileName
              return (
                <button
                  key={theme.fileName}
                  type="button"
                  onClick={() => {
                    applyColorTheme(theme.fileName)
                    setActiveTheme(theme.fileName)
                  }}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition-colors ${
                    selected
                      ? "border-primary bg-muted font-medium"
                      : "border-border bg-background hover:bg-muted/60"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs text-foreground">{theme.name}</p>
                    <p className="truncate text-[10px] text-muted-foreground">by {theme.author}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="flex items-center gap-0.5 rounded border border-border p-0.5">
                      <span
                        className="h-3 w-3 rounded-xs"
                        style={{ backgroundColor: pal.background }}
                        aria-hidden="true"
                      />
                      <span
                        className="h-3 w-3 rounded-xs"
                        style={{ backgroundColor: pal.primary }}
                        aria-hidden="true"
                      />
                      <span
                        className="h-3 w-3 rounded-xs"
                        style={{ backgroundColor: pal.accent }}
                        aria-hidden="true"
                      />
                    </span>
                    {selected && <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />}
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      </div>

      {/* Team Members & RBAC */}
      <section className="rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Team Members & RBAC</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Active workspace: <span className="font-medium text-foreground">{activeWorkspace?.name}</span>{" "}
              (Your role: <span className="uppercase">{activeWorkspace?.role}</span>)
            </p>
          </div>
        </div>

        {canManage && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              inviteMutation.mutate()
            }}
            className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-border bg-muted/40 p-4 md:grid-cols-4"
          >
            <Input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="teammate@company.com"
              aria-label="Teammate email"
            />
            <Input
              type="text"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="Full name (optional)"
              aria-label="Teammate full name"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as WorkspaceRole)}
              aria-label="Member role"
              className="h-10 rounded-xl border border-border bg-card px-3 text-sm text-card-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <option value="admin">Admin (Full Manage)</option>
              <option value="project_manager">Project Manager / Scrum Master</option>
              <option value="developer">Developer / Engineer</option>
              <option value="qa">QA / Tester</option>
              <option value="viewer">Viewer (Read-only)</option>
            </select>
            <Button
              type="submit"
              variant="primary"
              className="min-h-10 gap-1.5"
              disabled={inviteMutation.isPending}
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>{inviteMutation.isPending ? "Inviting..." : "Invite Member"}</span>
            </Button>
          </form>
        )}

        <div className="mt-5 overflow-x-auto">
          {isLoading ? (
            <p className="py-6 text-sm text-muted-foreground">Loading workspace members...</p>
          ) : membersError ? (
            <p className="py-6 text-sm text-destructive">Failed to load members.</p>
          ) : !members || members.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">No members in this workspace yet.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="pb-2.5 pr-4 font-medium">Member</th>
                  <th className="pb-2.5 pr-4 font-medium">Role</th>
                  <th className="pb-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {members.map((m) => (
                  <tr key={m.membership_id}>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-foreground">{m.full_name}</p>
                      <p className="text-xs text-muted-foreground">{m.email}</p>
                    </td>
                    <td className="py-3 pr-4">
                      {canManage && m.user_id !== user?.id ? (
                        <select
                          value={m.role}
                          onChange={(e) =>
                            roleMutation.mutate({
                              userId: m.user_id,
                              role: e.target.value as WorkspaceRole,
                            })
                          }
                          aria-label={`Change role for ${m.full_name}`}
                          className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs text-card-foreground"
                        >
                          <option value="owner">Owner</option>
                          <option value="admin">Admin</option>
                          <option value="project_manager">Project Manager</option>
                          <option value="developer">Developer</option>
                          <option value="qa">QA / Tester</option>
                          <option value="viewer">Viewer</option>
                        </select>
                      ) : (
                        <Badge variant="outline">{m.role}</Badge>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      {canManage && m.user_id !== user?.id && (
                        <button
                          type="button"
                          onClick={() => removeMutation.mutate(m.user_id)}
                          aria-label={`Remove ${m.full_name}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Jira Role Permission Matrix */}
        <div className="mt-6 grid grid-cols-1 gap-2.5 border-t border-border pt-5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { role: "Owner", desc: "Full workspace, billing, and role ownership control." },
            { role: "Admin", desc: "Invite/remove members, assign roles, manage all projects & sprints." },
            { role: "Project Manager", desc: "Start & complete Sprints, manage roadmaps, assign issues." },
            { role: "Developer", desc: "Create/edit issues, drag Kanban cards, write & edit Team Docs." },
            { role: "QA / Tester", desc: "File bugs, verify In Review issues, toggle checklists & comment." },
            { role: "Viewer", desc: "Read-only access across boards, roadmaps, and documentation." },
          ].map((r) => (
            <div key={r.role} className="rounded-xl border border-border bg-background p-3">
              <p className="text-xs font-semibold text-foreground">{r.role}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{r.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

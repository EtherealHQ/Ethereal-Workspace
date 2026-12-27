import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Check, Palette, Plus, Search, Trash2, Upload, UserPlus } from "lucide-react"
import { Alert, AlertDescription, AlertTitle, Badge, Button, Input } from "@etherealui/react"
import { useAuth } from "@/context/AuthContext"
import { useBranding } from "@/context/BrandingContext"
import { BrandLogo } from "@/components/branding/BrandLogo"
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
  const { branding, updateBranding } = useBranding()
  const queryClient = useQueryClient()

  const [brandName, setBrandName] = useState(branding.app_name)
  const [brandTagline, setBrandTagline] = useState(branding.tagline)
  const [loginLogoUrl, setLoginLogoUrl] = useState(branding.login_logo_url || "")
  const [consoleLogoUrl, setConsoleLogoUrl] = useState(branding.console_logo_url || "")
  const [sandboxEnabled, setSandboxEnabled] = useState(branding.sandbox_enabled)
  const [savingBrand, setSavingBrand] = useState(false)

  useEffect(() => {
    setBrandName(branding.app_name)
    setBrandTagline(branding.tagline)
    setLoginLogoUrl(branding.login_logo_url || "")
    setConsoleLogoUrl(branding.console_logo_url || "")
    setSandboxEnabled(branding.sandbox_enabled)
  }, [branding])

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

  const handleLogoFileUpload =
    (target: "login" | "console") => (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file) return
      if (!file.type.startsWith("image/")) {
        setFeedback({ type: "err", text: "Please select an image file (PNG, SVG, JPG, WebP)." })
        return
      }
      if (file.size > 180_000) {
        setFeedback({ type: "err", text: "Logo image must be smaller than 180 KB." })
        return
      }
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === "string") {
          if (target === "login") setLoginLogoUrl(reader.result)
          else setConsoleLogoUrl(reader.result)
        }
      }
      reader.readAsDataURL(file)
    }

  const handleSaveBranding = async (e: FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    setSavingBrand(true)
    try {
      await updateBranding({
        app_name: brandName.trim(),
        tagline: brandTagline.trim(),
        login_logo_url: loginLogoUrl.trim(),
        console_logo_url: consoleLogoUrl.trim(),
        sandbox_enabled: sandboxEnabled,
      })
      setFeedback({ type: "ok", text: "White-label branding & console logo updated." })
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "Failed to save branding settings.",
      })
    } finally {
      setSavingBrand(false)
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

      {/* White-Label Branding & Custom Logos */}
      <section className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-card-foreground">
              <Palette className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>White-Label Branding & Logos</span>
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Customize your instance name, Login logo, and Console sidebar logo without editing source code.
            </p>
          </div>
          {!canManage && <Badge variant="outline">Owner / Admin only</Badge>}
        </div>

        <form onSubmit={handleSaveBranding} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="brand-name-input" className="block text-xs font-medium text-foreground">
                Brand / Instance Name
              </label>
              <Input
                id="brand-name-input"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                disabled={!canManage}
                placeholder="Serahin Workspace"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="brand-tagline-input" className="block text-xs font-medium text-foreground">
                Login Tagline
              </label>
              <Input
                id="brand-tagline-input"
                value={brandTagline}
                onChange={(e) => setBrandTagline(e.target.value)}
                disabled={!canManage}
                placeholder="All-in-one team workspace"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2 rounded-xl border border-border bg-background/60 p-3.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-logo-input" className="text-xs font-medium text-foreground">
                  Login Page Logo
                </label>
                {canManage && loginLogoUrl && (
                  <button
                    type="button"
                    onClick={() => setLoginLogoUrl("")}
                    className="text-[11px] text-muted-foreground hover:text-destructive"
                  >
                    Reset placeholder
                  </button>
                )}
              </div>
              <div className="flex items-center justify-center py-2">
                <BrandLogo
                  variant="login"
                  overrideUrl={loginLogoUrl || null}
                  overrideName={brandName}
                />
              </div>
              <div className="flex gap-1.5">
                <Input
                  id="login-logo-input"
                  value={loginLogoUrl}
                  onChange={(e) => setLoginLogoUrl(e.target.value)}
                  disabled={!canManage}
                  placeholder="https://.../login-logo.svg or upload"
                  className="text-xs"
                />
                {canManage && (
                  <label
                    title="Upload login logo"
                    className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoFileUpload("login")}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-border bg-background/60 p-3.5">
              <div className="flex items-center justify-between">
                <label htmlFor="console-logo-input" className="text-xs font-medium text-foreground">
                  Console / Sidebar Logo
                </label>
                {canManage && consoleLogoUrl && (
                  <button
                    type="button"
                    onClick={() => setConsoleLogoUrl("")}
                    className="text-[11px] text-muted-foreground hover:text-destructive"
                  >
                    Use default
                  </button>
                )}
              </div>
              <div className="flex items-center justify-center gap-2.5 py-4">
                <BrandLogo
                  variant="console"
                  size="lg"
                  overrideUrl={consoleLogoUrl || loginLogoUrl || null}
                  overrideName={brandName}
                />
                <span className="text-sm font-semibold text-foreground">{brandName || "Workspace"}</span>
              </div>
              <div className="flex gap-1.5">
                <Input
                  id="console-logo-input"
                  value={consoleLogoUrl}
                  onChange={(e) => setConsoleLogoUrl(e.target.value)}
                  disabled={!canManage}
                  placeholder="https://.../console-icon.svg or upload"
                  className="text-xs"
                />
                {canManage && (
                  <label
                    title="Upload console logo"
                    className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoFileUpload("console")}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={sandboxEnabled}
                onChange={(e) => setSandboxEnabled(e.target.checked)}
                disabled={!canManage}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              <span>Allow public one-click Sandbox Mode on Login page</span>
            </label>

            {canManage && (
              <Button type="submit" variant="primary" size="sm" disabled={savingBrand}>
                {savingBrand ? "Saving..." : "Save Branding"}
              </Button>
            )}
          </div>
        </form>
      </section>
    </div>
  )
}

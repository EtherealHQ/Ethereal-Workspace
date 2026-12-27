import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react"
import { Link } from "react-router-dom"
import { Check, Copy, Cpu, Eye, EyeOff, Palette, Plus, Search, Upload, Users } from "lucide-react"
import { Alert, AlertDescription, AlertTitle, Badge, Button, Input } from "@etherealui/react"
import { useAuth } from "@/context/AuthContext"
import { useBranding } from "@/context/BrandingContext"
import { BrandLogo } from "@/components/branding/BrandLogo"
import { ApiError, apiRequest, getAuthToken } from "@/lib/api"
import {
  applyColorTheme,
  getSavedColorTheme,
  getSavedDarkMode,
  loadThemesManifest,
  setDarkModePreference,
  type ThemeManifestItem,
} from "@/lib/theme"

export function SettingsPage() {
  const { activeWorkspace, createWorkspace, switchWorkspace } = useAuth()
  const { branding, updateBranding } = useBranding()

  const [brandName, setBrandName] = useState(branding.app_name)
  const [brandTagline, setBrandTagline] = useState(branding.tagline)
  const [loginLogoUrl, setLoginLogoUrl] = useState(branding.login_logo_url || "")
  const [consoleLogoUrl, setConsoleLogoUrl] = useState(branding.console_logo_url || "")
  const [sandboxEnabled, setSandboxEnabled] = useState(branding.sandbox_enabled)
  const [mcpEnabled, setMcpEnabled] = useState(Boolean(branding.mcp_enabled))
  const [savingMcp, setSavingMcp] = useState(false)
  const [showMcpToken, setShowMcpToken] = useState(false)
  const [mcpExpiry, setMcpExpiry] = useState<"daily" | "weekly" | "monthly" | "never">("monthly")
  const [generatedMcpToken, setGeneratedMcpToken] = useState<string | null>(null)
  const [generatedMcpMeta, setGeneratedMcpMeta] = useState<string | null>(null)
  const [generatingToken, setGeneratingToken] = useState(false)
  const [mcpTestMsg, setMcpTestMsg] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [savingBrand, setSavingBrand] = useState(false)

  useEffect(() => {
    setBrandName(branding.app_name)
    setBrandTagline(branding.tagline)
    setLoginLogoUrl(branding.login_logo_url || "")
    setConsoleLogoUrl(branding.console_logo_url || "")
    setSandboxEnabled(branding.sandbox_enabled)
    setMcpEnabled(Boolean(branding.mcp_enabled))
  }, [branding])

  const [newWsName, setNewWsName] = useState("")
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

  const isOwner = activeWorkspace?.role === "owner"
  const canManage = isOwner || activeWorkspace?.role === "admin"
  const mcpEndpoint =
    typeof window !== "undefined" ? `${window.location.origin}/api/v1/mcp` : "/api/v1/mcp"
  const ownerToken = generatedMcpToken || getAuthToken() || ""
  const mcpConfigSnippet = JSON.stringify(
    {
      mcpServers: {
        "serahin-workspace": {
          url: mcpEndpoint,
          headers: {
            Authorization: `Bearer ${ownerToken || "<YOUR_OWNER_JWT>"}`,
          },
        },
      },
    },
    null,
    2,
  )

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 1800)
  }

  const handleToggleMcp = async () => {
    setSavingMcp(true)
    setFeedback(null)
    setMcpTestMsg(null)
    try {
      const next = !mcpEnabled
      await updateBranding({ mcp_enabled: next })
      setMcpEnabled(next)
      setFeedback({
        type: "ok",
        text: next
          ? "MCP Server enabled for Owner. AI agents can now connect via /api/v1/mcp."
          : "MCP Server disabled. All external MCP agent requests are now blocked.",
      })
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "Failed to toggle MCP server.",
      })
    } finally {
      setSavingMcp(false)
    }
  }

  const handleGenerateMcpToken = async () => {
    setGeneratingToken(true)
    setFeedback(null)
    try {
      const res = await apiRequest<{
        token: string
        expiry: string
        expires_at: string | null
      }>("/auth/mcp-token", {
        method: "POST",
        body: JSON.stringify({ expiry: mcpExpiry }),
      })
      setGeneratedMcpToken(res.token)
      setGeneratedMcpMeta(
        res.expires_at
          ? `${res.expiry.toUpperCase()} (expires ${new Date(res.expires_at).toLocaleDateString()})`
          : "NON-EXPIRED (never expires)",
      )
      setFeedback({
        type: "ok",
        text: `Generated ${res.expiry === "never" ? "non-expired" : res.expiry} Owner MCP token.`,
      })
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "Failed to generate MCP token.",
      })
    } finally {
      setGeneratingToken(false)
    }
  }

  const handleTestMcp = async () => {
    setMcpTestMsg("Testing MCP connection...")
    try {
      const res = await fetch(mcpEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
      })
      const json = (await res.json()) as {
        result?: { tools?: Array<{ name: string }> }
        error?: { message: string }
      }
      if (json.result?.tools) {
        setMcpTestMsg(`Connected! ${json.result.tools.length} MCP tools active (${json.result.tools.map((t) => t.name).join(", ")}).`)
      } else {
        setMcpTestMsg(`MCP blocked: ${json.error?.message || res.statusText}`)
      }
    } catch {
      setMcpTestMsg("Failed to reach /api/v1/mcp endpoint.")
    }
  }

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

      {/* Team & Access Control Link Card */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-xs">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-card-foreground">
              Team Accounts, Custom Roles & SoD RBAC
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Provision teammate accounts with temporary passwords, define custom roles, and configure Segregation of Duties permissions in the dedicated Team console.
            </p>
          </div>
        </div>
        <Link
          to="/team"
          className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-xs font-medium text-primary-foreground hover:opacity-90"
        >
          Open Team Management
        </Link>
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

      {/* Owner-Only Native MCP Server Control */}
      <section className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-card-foreground">
              <Cpu className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>MCP Server (AI Agent Control)</span>
              <Badge variant={mcpEnabled ? "default" : "outline"}>
                {mcpEnabled ? "Enabled" : "Disabled"}
              </Badge>
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Let your AI coding agent (Antigravity, Cursor, Claude) bootstrap full Projects, Sprints, Kanban tasks, and PRD Docs via JSON-RPC 2.0. Strictly Owner-only.
            </p>
          </div>

          {isOwner ? (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant={mcpEnabled ? "outline" : "primary"}
                size="sm"
                onClick={handleToggleMcp}
                disabled={savingMcp}
              >
                {savingMcp ? "Updating..." : mcpEnabled ? "Disable MCP" : "Enable MCP"}
              </Button>
              {mcpEnabled && (
                <Button type="button" variant="outline" size="sm" onClick={handleTestMcp}>
                  Test MCP
                </Button>
              )}
            </div>
          ) : (
            <Badge variant="outline">Owner only</Badge>
          )}
        </div>

        {isOwner && (
          <div className="mt-4 space-y-3">
            {mcpTestMsg && (
              <div className="rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground">
                {mcpTestMsg}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-foreground">
                  MCP HTTP Endpoint
                </label>
                <div className="flex gap-1.5">
                  <Input readOnly value={mcpEndpoint} className="font-mono text-xs" />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => copyText("url", mcpEndpoint)}
                    className="shrink-0 gap-1"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{copiedKey === "url" ? "Copied" : "Copy"}</span>
                  </Button>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-foreground">
                    Owner Bearer Token{" "}
                    {generatedMcpMeta && (
                      <span className="ml-1 font-normal text-primary">({generatedMcpMeta})</span>
                    )}
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <select
                    value={mcpExpiry}
                    onChange={(e) =>
                      setMcpExpiry(e.target.value as "daily" | "weekly" | "monthly" | "never")
                    }
                    aria-label="MCP Token expiration"
                    className="h-10 rounded-xl border border-border bg-background px-2.5 text-xs text-foreground"
                  >
                    <option value="daily">Daily (24h)</option>
                    <option value="weekly">Weekly (7d)</option>
                    <option value="monthly">Monthly (30d)</option>
                    <option value="never">Non-Expired</option>
                  </select>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleGenerateMcpToken}
                    disabled={generatingToken}
                    className="h-10 shrink-0"
                  >
                    {generatingToken ? "Generating..." : "Generate Token"}
                  </Button>
                </div>
                <div className="mt-1.5 flex gap-1.5">
                  <div className="relative flex-1">
                    <Input
                      readOnly
                      type={showMcpToken ? "text" : "password"}
                      value={ownerToken}
                      className="pr-9 font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowMcpToken((v) => !v)}
                      aria-label={showMcpToken ? "Hide token" : "Show token"}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showMcpToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => copyText("token", ownerToken)}
                    className="shrink-0 gap-1"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{copiedKey === "token" ? "Copied" : "Copy"}</span>
                  </Button>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-foreground">
                  Client Config (`mcp_config.json`)
                </span>
                <button
                  type="button"
                  onClick={() => copyText("json", mcpConfigSnippet)}
                  className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  <span>{copiedKey === "json" ? "Copied config!" : "Copy JSON"}</span>
                </button>
              </div>
              <pre className="overflow-x-auto rounded-xl border border-border bg-background p-3 font-mono text-[11px] text-muted-foreground">
                {mcpConfigSnippet}
              </pre>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}

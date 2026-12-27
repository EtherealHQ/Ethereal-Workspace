import { useEffect, useState, type ChangeEvent, type FormEvent } from "react"
import { useNavigate } from "react-router-dom"
import { FlaskConical, Moon, Sparkles, Sun, Upload } from "lucide-react"
import { Alert, AlertDescription, AlertTitle, Button, Input } from "@etherealui/react"
import { useAuth } from "@/context/AuthContext"
import { useBranding } from "@/context/BrandingContext"
import { ApiError } from "@/lib/api"
import { getSavedDarkMode, setDarkModePreference } from "@/lib/theme"
import { ThemePickerPopover } from "@/components/theme/ThemePickerPopover"
import { BrandLogo } from "@/components/branding/BrandLogo"

function readLogoFile(file: File, onDone: (dataUrl: string) => void, onError: (msg: string) => void) {
  if (!file.type.startsWith("image/")) {
    onError("Please select an image file (PNG, SVG, JPG, or WebP).")
    return
  }
  if (file.size > 180_000) {
    onError("Logo image must be smaller than 180 KB.")
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    if (typeof reader.result === "string") {
      onDone(reader.result)
    }
  }
  reader.readAsDataURL(file)
}

export function LoginPage() {
  const { login, register, completeSetup, startSandbox } = useAuth()
  const { branding, refreshBranding } = useBranding()
  const navigate = useNavigate()

  const needsSetup = !branding.setup_completed
  const [mode, setMode] = useState<"login" | "register" | "setup">(needsSetup ? "setup" : "login")
  const [email, setEmail] = useState("")
  const [fullName, setFullName] = useState("")
  const [workspaceName, setWorkspaceName] = useState("")
  const [password, setPassword] = useState("")

  // White-label first-run setup fields
  const [brandName, setBrandName] = useState(branding.app_name || "")
  const [brandTagline, setBrandTagline] = useState(branding.tagline || "")
  const [loginLogoUrl, setLoginLogoUrl] = useState(branding.login_logo_url || "")
  const [consoleLogoUrl, setConsoleLogoUrl] = useState(branding.console_logo_url || "")

  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [sandboxLoading, setSandboxLoading] = useState(false)
  const [isDark, setIsDark] = useState<boolean>(() => getSavedDarkMode())

  useEffect(() => {
    setBrandName((prev) => (prev ? prev : branding.app_name))
    setBrandTagline((prev) => (prev ? prev : branding.tagline))
    if (!branding.setup_completed) {
      setMode("setup")
    }
  }, [branding.app_name, branding.tagline, branding.setup_completed])

  const toggleTheme = () => {
    const next = !isDark
    setIsDark(next)
    setDarkModePreference(next)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      if (mode === "setup") {
        await completeSetup({
          app_name: brandName.trim() || branding.app_name,
          tagline: brandTagline.trim() || undefined,
          login_logo_url: loginLogoUrl.trim() || undefined,
          console_logo_url: consoleLogoUrl.trim() || loginLogoUrl.trim() || undefined,
          admin_email: email,
          admin_full_name: fullName,
          admin_password: password,
          workspace_name: workspaceName.trim() || brandName.trim() || undefined,
        })
        await refreshBranding()
      } else if (mode === "login") {
        await login(email, password)
      } else {
        await register({
          email,
          full_name: fullName,
          password,
          workspace_name: workspaceName || undefined,
        })
      }
      navigate("/", { replace: true })
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message)
      } else {
        setError("Unable to reach the workspace API. Verify the backend server is running.")
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleSandbox = async () => {
    setError(null)
    setSandboxLoading(true)
    try {
      await startSandbox()
      navigate("/", { replace: true })
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message)
      } else {
        setError("Unable to provision sandbox session. Verify the API gateway is running.")
      }
    } finally {
      setSandboxLoading(false)
    }
  }

  const handleLogoUpload =
    (target: "login" | "console") => (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file) return
      setError(null)
      readLogoFile(
        file,
        (dataUrl) => {
          if (target === "login") {
            setLoginLogoUrl(dataUrl)
          } else {
            setConsoleLogoUrl(dataUrl)
          }
        },
        (msg) => setError(msg),
      )
    }

  const activeDisplayName = mode === "setup" ? brandName || branding.app_name : branding.app_name

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex h-16 items-center justify-between border-b border-border px-4 sm:px-8">
        <div className="flex items-center gap-2.5">
          <BrandLogo
            variant="console"
            size="md"
            overrideUrl={mode === "setup" ? consoleLogoUrl || loginLogoUrl || null : undefined}
            overrideName={activeDisplayName}
          />
          <span className="text-sm font-semibold tracking-tight">{activeDisplayName}</span>
        </div>

        <div className="flex items-center gap-2">
          <ThemePickerPopover />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-card-foreground hover:bg-muted"
          >
            {isDark ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-6 rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-sm sm:p-8">
          {/* Login Logo Placeholder / Custom Brand Logo */}
          <div className="flex flex-col items-center text-center">
            <BrandLogo
              variant="login"
              overrideUrl={mode === "setup" ? loginLogoUrl || null : undefined}
              overrideName={activeDisplayName}
            />
            <h1 className="mt-4 text-xl font-semibold tracking-tight">
              {mode === "setup"
                ? `Set up ${activeDisplayName}`
                : mode === "login"
                  ? `Sign in to ${branding.app_name}`
                  : `Create a ${branding.app_name} account`}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {mode === "setup"
                ? "Configure your brand identity, logos, and initial workspace owner."
                : branding.tagline}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Authentication mode"
            className={`grid rounded-xl border border-border bg-muted p-1 ${
              needsSetup ? "grid-cols-3" : "grid-cols-2"
            }`}
          >
            {needsSetup && (
              <button
                type="button"
                role="tab"
                aria-selected={mode === "setup"}
                onClick={() => {
                  setMode("setup")
                  setError(null)
                }}
                className={`min-h-9 rounded-lg text-xs font-medium transition-colors ${
                  mode === "setup"
                    ? "bg-card text-card-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                First setup
              </button>
            )}
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              onClick={() => {
                setMode("login")
                setError(null)
              }}
              className={`min-h-9 rounded-lg text-xs font-medium transition-colors ${
                mode === "login"
                  ? "bg-card text-card-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              onClick={() => {
                setMode("register")
                setError(null)
              }}
              className={`min-h-9 rounded-lg text-xs font-medium transition-colors ${
                mode === "register"
                  ? "bg-card text-card-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Create account
            </button>
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertTitle>Authentication error</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "setup" && (
              <div className="space-y-3 rounded-xl border border-border bg-background/60 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>White-Label Branding</span>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="setup-brand-name" className="block text-xs font-medium text-foreground">
                    Brand / App Name
                  </label>
                  <Input
                    id="setup-brand-name"
                    type="text"
                    required
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    placeholder="Serahin Workspace"
                  />
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label htmlFor="setup-login-logo" className="block text-[11px] font-medium text-foreground">
                      Login Logo URL
                    </label>
                    <div className="flex gap-1.5">
                      <Input
                        id="setup-login-logo"
                        type="text"
                        value={loginLogoUrl}
                        onChange={(e) => setLoginLogoUrl(e.target.value)}
                        placeholder="https://.../logo.svg"
                        className="text-xs"
                      />
                      <label
                        title="Upload login logo"
                        className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleLogoUpload("login")}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="setup-console-logo" className="block text-[11px] font-medium text-foreground">
                      Console Logo URL
                    </label>
                    <div className="flex gap-1.5">
                      <Input
                        id="setup-console-logo"
                        type="text"
                        value={consoleLogoUrl}
                        onChange={(e) => setConsoleLogoUrl(e.target.value)}
                        placeholder="Same as login logo"
                        className="text-xs"
                      />
                      <label
                        title="Upload console logo"
                        className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleLogoUpload("console")}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {(mode === "register" || mode === "setup") && (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="full-name" className="block text-xs font-medium text-foreground">
                    {mode === "setup" ? "Owner full name" : "Full name"}
                  </label>
                  <Input
                    id="full-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Rivera"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="workspace-name"
                    className="block text-xs font-medium text-foreground"
                  >
                    Initial workspace name
                  </label>
                  <Input
                    id="workspace-name"
                    type="text"
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    placeholder={mode === "setup" ? brandName || "Serahin HQ" : "Acme Engineering"}
                  />
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <label htmlFor="email" className="block text-xs font-medium text-foreground">
                Work email
              </label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="password" className="block text-xs font-medium text-foreground">
                Password
              </label>
              <Input
                id="password"
                type="password"
                required
                minLength={8}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
              />
            </div>

            <Button type="submit" variant="primary" className="w-full min-h-11" disabled={submitting}>
              {submitting
                ? "Please wait..."
                : mode === "setup"
                  ? "Complete setup & launch"
                  : mode === "login"
                    ? "Sign in"
                    : "Create workspace account"}
            </Button>
          </form>

          {branding.sandbox_enabled && (
            <>
              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-border" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-card px-2 text-muted-foreground">or try without signing up</span>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                className="w-full min-h-11 gap-2"
                onClick={handleSandbox}
                disabled={sandboxLoading}
              >
                <FlaskConical className="h-4 w-4" aria-hidden="true" />
                <span>
                  {sandboxLoading ? "Provisioning sandbox..." : "Launch isolated sandbox session"}
                </span>
              </Button>
            </>
          )}
        </div>
      </main>
    </div>
  )
}

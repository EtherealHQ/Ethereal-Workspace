import { useState, type FormEvent } from "react"
import { useNavigate } from "react-router-dom"
import { FlaskConical, Layers, Moon, Sun } from "lucide-react"
import { Alert, AlertDescription, AlertTitle, Button, Input } from "@etherealui/react"
import { useAuth } from "@/context/AuthContext"
import { ApiError } from "@/lib/api"
import { getSavedDarkMode, setDarkModePreference } from "@/lib/theme"
import { ThemePickerPopover } from "@/components/theme/ThemePickerPopover"

export function LoginPage() {
  const { login, register, startSandbox } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState<"login" | "register">("login")
  const [email, setEmail] = useState("")
  const [fullName, setFullName] = useState("")
  const [workspaceName, setWorkspaceName] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [sandboxLoading, setSandboxLoading] = useState(false)
  const [isDark, setIsDark] = useState<boolean>(() => getSavedDarkMode())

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
      if (mode === "login") {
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

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex h-16 items-center justify-between border-b border-border px-4 sm:px-8">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Layers className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold tracking-tight">Ethereal Workspace</span>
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
          <div className="space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight">
              {mode === "login" ? "Sign in to your workspace" : "Create a team workspace"}
            </h1>
            <p className="text-sm text-muted-foreground">
              Projects, Kanban boards, and nested team documentation in one place.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 rounded-xl border border-border bg-muted p-1"
          >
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
            {mode === "register" && (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="full-name" className="block text-xs font-medium text-foreground">
                    Full name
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
                    Workspace name
                  </label>
                  <Input
                    id="workspace-name"
                    type="text"
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    placeholder="Acme Engineering"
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
                : mode === "login"
                  ? "Sign in"
                  : "Create workspace account"}
            </Button>
          </form>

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
        </div>
      </main>
    </div>
  )
}

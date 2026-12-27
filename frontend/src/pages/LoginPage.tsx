import { useEffect, useState, type ChangeEvent, type FormEvent } from "react"
import { useNavigate } from "react-router-dom"
import { ArrowLeft, Eye, EyeOff, FlaskConical, KeyRound, Moon, Send, Sparkles, Sun, Upload } from "lucide-react"
import { Alert, AlertDescription, AlertTitle, Button, Input } from "@etherealui/react"
import { useAuth } from "@/context/AuthContext"
import { useBranding } from "@/context/BrandingContext"
import { apiRequest, ApiError } from "@/lib/api"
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
  const { login, completeSetup, startSandbox } = useAuth()
  const { branding, refreshBranding } = useBranding()
  const navigate = useNavigate()

  const needsSetup = !branding.setup_completed
  const [mode, setMode] = useState<"login" | "setup" | "forgot">(needsSetup ? "setup" : "login")
  const [email, setEmail] = useState("")
  const [fullName, setFullName] = useState("")
  const [workspaceName, setWorkspaceName] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [otpCode, setOtpCode] = useState("")
  const [otpRequested, setOtpRequested] = useState(false)
  const [sendingOtp, setSendingOtp] = useState(false)
  const [otpCooldown, setOtpCooldown] = useState(0)
  const [showPassword, setShowPassword] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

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
    setMode((prev) => (prev === "forgot" ? prev : branding.setup_completed ? "login" : "setup"))
  }, [branding.app_name, branding.tagline, branding.setup_completed])

  useEffect(() => {
    if (otpCooldown <= 0) return
    const timer = setInterval(() => {
      setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => clearInterval(timer)
  }, [otpCooldown])

  const handleRequestForgotOtp = async () => {
    setError(null)
    setSuccessMsg(null)
    if (!email.trim() || !email.includes("@")) {
      setError("Please enter your work email address first.")
      return
    }
    setSendingOtp(true)
    try {
      const res = await apiRequest<{
        sent: boolean
        delivery_provider: string
        message: string
      }>("/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), purpose: "forgot_password" }),
      })
      setOtpRequested(true)
      setOtpCooldown(60)
      setSuccessMsg(
        res.delivery_provider === "resend"
          ? `A 6-digit verification code has been sent to ${email.trim()}. Check your inbox.`
          : res.message,
      )
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to send OTP verification code.")
    } finally {
      setSendingOtp(false)
    }
  }

  const toggleTheme = () => {
    const next = !isDark
    setIsDark(next)
    setDarkModePreference(next)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccessMsg(null)

    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid work email address.")
      return
    }
    if (mode === "forgot") {
      if (!/^\d{6}$/.test(otpCode.trim())) {
        setError("Please enter the 6-digit verification code sent to your email.")
        return
      }
      if (password.length < 8) {
        setError("New password must be at least 8 characters long.")
        return
      }
      if (password !== confirmPassword) {
        setError("Confirm password does not match your new password.")
        return
      }
      setSubmitting(true)
      try {
        await apiRequest("/auth/otp/reset-password", {
          method: "POST",
          body: JSON.stringify({
            email: email.trim(),
            otp_code: otpCode.trim(),
            new_password: password,
          }),
        })
        setPassword("")
        setConfirmPassword("")
        setOtpCode("")
        setOtpRequested(false)
        setMode("login")
        setSuccessMsg("Password reset successful! You can now sign in with your new password.")
      } catch (err) {
        if (err instanceof ApiError) {
          setError(err.message.replace(/^(Unauthorized|Validation failed|Conflict):\s*/i, ""))
        } else {
          setError("Unable to reset password. Please try again.")
        }
      } finally {
        setSubmitting(false)
      }
      return
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.")
      return
    }
    if (mode === "setup" && !fullName.trim()) {
      setError("Please enter the workspace Owner's full name.")
      return
    }

    setSubmitting(true)
    try {
      if (mode === "setup") {
        await completeSetup({
          app_name: brandName.trim() || branding.app_name,
          tagline: brandTagline.trim() || undefined,
          login_logo_url: loginLogoUrl.trim() || undefined,
          console_logo_url: consoleLogoUrl.trim() || loginLogoUrl.trim() || undefined,
          admin_email: email.trim(),
          admin_full_name: fullName.trim(),
          admin_password: password,
          workspace_name: workspaceName.trim() || brandName.trim() || undefined,
        })
        await refreshBranding()
      } else {
        await login(email.trim(), password)
      }
      navigate("/", { replace: true })
    } catch (err) {
      if (err instanceof ApiError) {
        const cleanMsg = err.message.replace(/^(Unauthorized|Validation failed|Conflict):\s*/i, "")
        setError(cleanMsg || "Invalid email or password.")
      } else {
        setError("Unable to reach the workspace API. Verify the server is online and try again.")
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
          if (target === "login") setLoginLogoUrl(dataUrl)
          else setConsoleLogoUrl(dataUrl)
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
                : mode === "forgot"
                  ? "Reset your password"
                  : `Sign in to ${branding.app_name}`}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {mode === "setup"
                ? "Configure your brand identity, logos, and initial workspace owner."
                : mode === "forgot"
                  ? "Verify your identity with a 6-digit email OTP code to set a new password."
                  : branding.tagline}
            </p>
          </div>

          {needsSetup && mode !== "forgot" && (
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 rounded-xl border border-border bg-muted p-1"
            >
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
            </div>
          )}

          {successMsg && (
            <Alert variant="success" onClose={() => setSuccessMsg(null)}>
              <AlertTitle>Success</AlertTitle>
              <AlertDescription>{successMsg}</AlertDescription>
            </Alert>
          )}

          {error && (
            <Alert variant="destructive" onClose={() => setError(null)}>
              <AlertTitle>
                {mode === "setup"
                  ? "Setup failed"
                  : mode === "forgot"
                    ? "Verification failed"
                    : "Sign in failed"}
              </AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {mode === "setup" && (
              <div className="space-y-3 rounded-xl border border-border bg-background p-3.5">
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

            {mode === "setup" && (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="full-name" className="block text-xs font-medium text-foreground">
                    Owner full name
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
                    placeholder={brandName || "Serahin HQ"}
                  />
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <label htmlFor="email" className="block text-xs font-medium text-foreground">
                Work email
              </label>
              <div className="flex gap-2">
                <Input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="flex-1"
                />
                {mode === "forgot" && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleRequestForgotOtp}
                    disabled={sendingOtp || otpCooldown > 0}
                    className="shrink-0 gap-1.5"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {sendingOtp
                        ? "Sending..."
                        : otpCooldown > 0
                          ? `${otpCooldown}s`
                          : otpRequested
                            ? "Resend"
                            : "Send OTP"}
                    </span>
                  </Button>
                )}
              </div>
            </div>

            {mode === "forgot" && (
              <div className="space-y-1.5">
                <label htmlFor="forgot-otp" className="block text-xs font-medium text-foreground">
                  6-digit email OTP
                </label>
                <Input
                  id="forgot-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000"
                  className="font-mono tracking-[0.25em]"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="block text-xs font-medium text-foreground">
                  {mode === "forgot" ? "New password" : "Password"}
                </label>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode("forgot")
                      setError(null)
                      setSuccessMsg(null)
                    }}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {mode === "forgot" && (
              <div className="space-y-1.5">
                <label htmlFor="confirm-password" className="block text-xs font-medium text-foreground">
                  Confirm new password
                </label>
                <Input
                  id="confirm-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                />
              </div>
            )}

            <Button type="submit" variant="primary" className="w-full min-h-11 gap-2" disabled={submitting}>
              {mode === "forgot" && <KeyRound className="h-4 w-4" aria-hidden="true" />}
              <span>
                {submitting
                  ? "Please wait..."
                  : mode === "setup"
                    ? "Complete setup & launch"
                    : mode === "forgot"
                      ? "Verify OTP & Reset Password"
                      : "Sign in"}
              </span>
            </Button>

            {mode === "forgot" && (
              <button
                type="button"
                onClick={() => {
                  setMode("login")
                  setError(null)
                  setSuccessMsg(null)
                }}
                className="flex w-full items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to Sign in</span>
              </button>
            )}

            {mode === "login" && (
              <p className="text-center text-xs text-muted-foreground">
                Accounts are provisioned by your workspace Owner or Admin.
              </p>
            )}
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

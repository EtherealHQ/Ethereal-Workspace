import { useState, type FormEvent } from "react"
import { useQueryClient } from "@tanstack/react-query"
import {
  Building2,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  ShieldCheck,
  UserCheck,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle, Badge, Button, Input } from "@etherealui/react"
import { useAuth } from "@/context/AuthContext"
import { ApiError } from "@/lib/api"

export function ProfilePage() {
  const { user, activeWorkspace, workspaces, switchWorkspace, changePassword } = useAuth()
  const queryClient = useQueryClient()

  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ type: "success" | "destructive"; title: string; text: string } | null>(null)

  const initials = (user?.full_name || "U")
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault()
    setFeedback(null)

    if (!currentPassword.trim()) {
      setFeedback({
        type: "destructive",
        title: "Current password required",
        text: "Enter your current or temporary password to continue.",
      })
      return
    }
    if (newPassword.length < 8) {
      setFeedback({
        type: "destructive",
        title: "Password too short",
        text: "Your new password must be at least 8 characters long.",
      })
      return
    }
    if (newPassword !== confirmPassword) {
      setFeedback({
        type: "destructive",
        title: "Passwords do not match",
        text: "Confirm password must exactly match your new password.",
      })
      return
    }
    if (newPassword === currentPassword) {
      setFeedback({
        type: "destructive",
        title: "Choose a different password",
        text: "Your new password must be different from your current password.",
      })
      return
    }

    setSaving(true)
    try {
      await changePassword(currentPassword, newPassword)
      setCurrentPassword("")
      setNewPassword("")
      setConfirmPassword("")
      setFeedback({
        type: "success",
        title: "Password updated",
        text: "Your account password has been updated and secured.",
      })
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message.replace(/^(Unauthorized|Validation failed):\s*/i, "")
          : "Unable to update password. Please try again."
      setFeedback({
        type: "destructive",
        title: "Password update failed",
        text: msg,
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          My Profile & Security
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your personal account details, password security, and workspace memberships.
        </p>
      </div>

      {/* Profile Overview Card */}
      <section className="rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xs">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-primary text-xl font-bold text-primary-foreground shadow-xs">
            {initials}
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-foreground">{user?.full_name}</h2>
              {activeWorkspace?.role && (
                <Badge variant="default" className="uppercase">
                  {activeWorkspace.role.replace("_", " ")}
                </Badge>
              )}
              {user?.must_change_password && (
                <Badge variant="outline">Temporary Password</Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{user?.email}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Joined {user?.created_at ? new Date(user.created_at).toLocaleDateString() : "recently"}
                </span>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Password & Security Card */}
      <section
        id="security"
        className="rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xs"
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="text-base font-semibold text-card-foreground">Password & Security</h2>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Update your password regularly to keep your workspace account protected.
        </p>

        {user?.must_change_password && (
          <div className="mt-4">
            <Alert variant="warning">
              <AlertTitle>First-time login: update your temporary password</AlertTitle>
              <AlertDescription>
                Your account was provisioned with a temporary password by an administrator. Set a personal password below to dismiss this notice.
              </AlertDescription>
            </Alert>
          </div>
        )}

        {feedback && (
          <div className="mt-4">
            <Alert variant={feedback.type} onClose={() => setFeedback(null)}>
              <AlertTitle>{feedback.title}</AlertTitle>
              <AlertDescription>{feedback.text}</AlertDescription>
            </Alert>
          </div>
        )}

        <form onSubmit={handleChangePassword} noValidate className="mt-5 max-w-lg space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="profile-curr-pw" className="block text-xs font-medium text-foreground">
              Current password
            </label>
            <div className="relative">
              <Input
                id="profile-curr-pw"
                type={showCurrent ? "text" : "password"}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current or temporary password"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                aria-label={showCurrent ? "Hide current password" : "Show current password"}
                className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-new-pw" className="block text-xs font-medium text-foreground">
              New password
            </label>
            <div className="relative">
              <Input
                id="profile-new-pw"
                type={showNew ? "text" : "password"}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                aria-label={showNew ? "Hide new password" : "Show new password"}
                className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-confirm-pw" className="block text-xs font-medium text-foreground">
              Confirm new password
            </label>
            <div className="relative">
              <Input
                id="profile-confirm-pw"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your new password"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <Button type="submit" variant="primary" className="min-h-10 gap-2" disabled={saving}>
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? "Updating password..." : "Update Password"}</span>
          </Button>
        </form>
      </section>

      {/* Workspace Memberships */}
      <section className="rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xs">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="text-base font-semibold text-card-foreground">My Workspaces</h2>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Switch between workspaces associated with your account.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {workspaces.map((ws) => {
            const isActive = ws.id === activeWorkspace?.id
            return (
              <div
                key={ws.id}
                className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 ${
                  isActive ? "border-primary bg-primary/5" : "border-border bg-background"
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{ws.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Role: <span className="uppercase">{ws.role.replace("_", " ")}</span>
                  </p>
                </div>
                {isActive ? (
                  <Badge variant="default" className="gap-1">
                    <Check className="h-3 w-3" aria-hidden="true" />
                    <span>Active</span>
                  </Badge>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await switchWorkspace(ws.id)
                      queryClient.invalidateQueries()
                    }}
                  >
                    Switch
                  </Button>
                )}
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}

import { useState, type FormEvent } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle, Badge, Button, Input } from "@etherealui/react"
import { useAuth } from "@/context/AuthContext"
import { useToast } from "@/context/ToastContext"
import { ConfirmDialog } from "@/components/ui/ConfirmDialog"
import { apiRequest, ApiError } from "@/lib/api"
import {
  SOD_PERMISSIONS,
  type CustomRole,
  type MemberView,
  type WorkspaceRole,
} from "@/lib/types"

const SYSTEM_ROLES_SOD: Array<{
  role: WorkspaceRole
  label: string
  summary: string
  permissions: string[]
}> = [
  {
    role: "owner",
    label: "Owner",
    summary: "Ultimate workspace & billing authority.",
    permissions: SOD_PERMISSIONS.map((p) => p.key),
  },
  {
    role: "admin",
    label: "Admin",
    summary: "Provisions accounts, custom roles, branding, and workspace projects.",
    permissions: [
      "team.manage",
      "roles.manage",
      "branding.manage",
      "projects.manage",
      "sprints.manage",
      "issues.write",
      "issues.assign",
      "issues.approve",
      "docs.write",
      "notifications.send",
    ],
  },
  {
    role: "project_manager",
    label: "Project Manager",
    summary: "Plans & completes sprints, assigns issues, coordinates delivery (no user/role admin).",
    permissions: [
      "projects.manage",
      "sprints.manage",
      "issues.write",
      "issues.assign",
      "docs.write",
      "notifications.send",
    ],
  },
  {
    role: "developer",
    label: "Developer",
    summary: "Executes tasks & writes technical docs (SoD: cannot self-approve QA or manage roles).",
    permissions: ["issues.write", "docs.write", "notifications.send"],
  },
  {
    role: "qa",
    label: "QA / Auditor",
    summary: "Verifies & approves In Review -> Done issues, files bugs (SoD separation from dev).",
    permissions: ["issues.write", "issues.approve", "docs.write", "notifications.send"],
  },
  {
    role: "viewer",
    label: "Viewer",
    summary: "Read-only access across boards, roadmaps, and documentation.",
    permissions: [],
  },
]

function generateTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%"
  let out = ""
  for (let i = 0; i < 12; i++) {
    out += chars[Math.floor(Math.random() * chars.length)]
  }
  return out
}

export function TeamPage() {
  const { activeWorkspace, user } = useAuth()
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const wsId = activeWorkspace?.id
  const canManage = activeWorkspace?.role === "owner" || activeWorkspace?.role === "admin"

  const [tab, setTab] = useState<"members" | "roles">("members")
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null)
  const [confirmRemoveMember, setConfirmRemoveMember] = useState<MemberView | null>(null)
  const [confirmResetMember, setConfirmResetMember] = useState<MemberView | null>(null)
  const [confirmDeleteRole, setConfirmDeleteRole] = useState<CustomRole | null>(null)
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null)
  const [issuedCreds, setIssuedCreds] = useState<{
    fullName: string
    email: string
    password: string
    mode: "created" | "reset"
  } | null>(null)
  const [copiedCred, setCopiedCred] = useState<"all" | "pw" | null>(null)

  // Account provisioning state
  const [email, setEmail] = useState("")
  const [fullName, setFullName] = useState("")
  const [defaultPassword, setDefaultPassword] = useState(() => generateTempPassword())
  const [showPass, setShowPass] = useState(false)
  const [baseRole, setBaseRole] = useState<WorkspaceRole>("developer")
  const [selectedCustomRoleId, setSelectedCustomRoleId] = useState<string>("")

  // Custom role creator state
  const [roleName, setRoleName] = useState("")
  const [roleDesc, setRoleDesc] = useState("")
  const [rolePerms, setRolePerms] = useState<string[]>(["issues.write", "docs.write"])

  const { data: members, isLoading: loadingMembers } = useQuery({
    queryKey: ["workspace-members", wsId],
    queryFn: () => apiRequest<MemberView[]>(`/workspaces/${wsId}/members`),
    enabled: Boolean(wsId),
  })

  const { data: customRoles, isLoading: loadingRoles } = useQuery({
    queryKey: ["workspace-roles", wsId],
    queryFn: () => apiRequest<CustomRole[]>(`/workspaces/${wsId}/roles`),
    enabled: Boolean(wsId),
  })

  const provisionMember = useMutation({
    mutationFn: async () => {
      const submittedPassword = defaultPassword.trim()
      const created = await apiRequest<MemberView>(`/workspaces/${wsId}/members`, {
        method: "POST",
        body: JSON.stringify({
          email,
          full_name: fullName || undefined,
          role: baseRole,
          password: submittedPassword || undefined,
          custom_role_id: selectedCustomRoleId || undefined,
        }),
      })
      return { created, submittedPassword }
    },
    onSuccess: ({ created, submittedPassword }) => {
      setIssuedCreds({
        fullName: created.full_name,
        email: created.email,
        password: submittedPassword,
        mode: "created",
      })
      toast({
        title: "Account created",
        description: `Copy ${created.full_name}'s temporary credentials from the box above before sharing.`,
        variant: "success",
      })
      setEmail("")
      setFullName("")
      setDefaultPassword(generateTempPassword())
      setSelectedCustomRoleId("")
      queryClient.invalidateQueries({ queryKey: ["workspace-members", wsId] })
    },
    onError: (err) => {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "Failed to create team account.",
      })
    },
  })

  const resetMemberPassword = useMutation({
    mutationFn: async (member: MemberView) => {
      const nextTempPassword = generateTempPassword()
      await apiRequest(`/workspaces/${wsId}/members/${member.user_id}/reset-password`, {
        method: "POST",
        body: JSON.stringify({ new_password: nextTempPassword }),
      })
      return { member, nextTempPassword }
    },
    onSuccess: ({ member, nextTempPassword }) => {
      setConfirmResetMember(null)
      setIssuedCreds({
        fullName: member.full_name,
        email: member.email,
        password: nextTempPassword,
        mode: "reset",
      })
      toast({
        title: "Temporary password reset",
        description: `New password generated for ${member.full_name}. Copy it from the box above.`,
        variant: "success",
      })
    },
    onError: (err) => {
      setConfirmResetMember(null)
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "Failed to reset member password.",
      })
    },
  })

  const updateMemberRole = useMutation({
    mutationFn: ({
      userId,
      role,
      customRoleId,
    }: {
      userId: string
      role: WorkspaceRole
      customRoleId?: string | null
    }) =>
      apiRequest(`/workspaces/${wsId}/members/${userId}`, {
        method: "PATCH",
        body: JSON.stringify({
          role,
          custom_role_id: customRoleId || null,
        }),
      }),
    onSuccess: () => {
      setFeedback({ type: "ok", text: "Member role & SoD permissions updated." })
      queryClient.invalidateQueries({ queryKey: ["workspace-members", wsId] })
    },
    onError: (err) => {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "Failed to update role.",
      })
    },
  })

  const removeMember = useMutation({
    mutationFn: (userId: string) =>
      apiRequest(`/workspaces/${wsId}/members/${userId}`, { method: "DELETE" }),
    onSuccess: () => {
      const removedName = confirmRemoveMember?.full_name || "Member"
      setConfirmRemoveMember(null)
      toast({ title: "Member removed", description: `${removedName} was removed from this workspace.`, variant: "success" })
      queryClient.invalidateQueries({ queryKey: ["workspace-members", wsId] })
    },
    onError: (err) => {
      setConfirmRemoveMember(null)
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "Failed to remove member.",
      })
    },
  })

  const saveCustomRole = useMutation({
    mutationFn: () =>
      editingRoleId
        ? apiRequest<CustomRole>(`/workspaces/${wsId}/roles/${editingRoleId}`, {
            method: "PATCH",
            body: JSON.stringify({
              name: roleName.trim(),
              description: roleDesc.trim(),
              permissions: rolePerms,
            }),
          })
        : apiRequest<CustomRole>(`/workspaces/${wsId}/roles`, {
            method: "POST",
            body: JSON.stringify({
              name: roleName.trim(),
              description: roleDesc.trim(),
              permissions: rolePerms,
            }),
          }),
    onSuccess: (saved) => {
      toast({
        title: editingRoleId ? "Custom role updated" : "Custom role created",
        description: `Role "${saved.name}" (${saved.permissions.length} SoD permissions) saved.`,
        variant: "success",
      })
      setEditingRoleId(null)
      setRoleName("")
      setRoleDesc("")
      setRolePerms(["issues.write", "docs.write"])
      queryClient.invalidateQueries({ queryKey: ["workspace-roles", wsId] })
      queryClient.invalidateQueries({ queryKey: ["workspace-members", wsId] })
    },
    onError: (err) => {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "Failed to save custom role.",
      })
    },
  })

  const deleteCustomRole = useMutation({
    mutationFn: (roleId: string) =>
      apiRequest(`/workspaces/${wsId}/roles/${roleId}`, { method: "DELETE" }),
    onSuccess: () => {
      const name = confirmDeleteRole?.name || "Role"
      setConfirmDeleteRole(null)
      toast({ title: "Custom role deleted", description: `Role "${name}" has been removed.`, variant: "success" })
      queryClient.invalidateQueries({ queryKey: ["workspace-roles", wsId] })
      queryClient.invalidateQueries({ queryKey: ["workspace-members", wsId] })
    },
    onError: (err) => {
      setConfirmDeleteRole(null)
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "Failed to delete custom role.",
      })
    },
  })

  const togglePerm = (key: string) => {
    setRolePerms((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key],
    )
  }

  const handleProvisionSubmit = (e: FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    provisionMember.mutate()
  }

  const handleCreateRoleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    saveCustomRole.mutate()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Team & Access Control
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Provision teammate accounts, assign custom roles, and enforce Segregation of Duties (SoD) RBAC.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Team management tabs"
          className="inline-flex rounded-xl border border-border bg-card p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "members"}
            onClick={() => setTab("members")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
              tab === "members"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Members ({members?.length ?? 0})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "roles"}
            onClick={() => setTab("roles")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
              tab === "roles"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Custom Roles & SoD ({(customRoles?.length ?? 0) + SYSTEM_ROLES_SOD.length})</span>
          </button>
        </div>
      </div>

      {feedback && (
        <Alert
          variant={feedback.type === "err" ? "destructive" : "success"}
          onClose={() => setFeedback(null)}
        >
          <AlertTitle>{feedback.type === "err" ? "Error" : "Saved"}</AlertTitle>
          <AlertDescription>{feedback.text}</AlertDescription>
        </Alert>
      )}

      {/* Issued Credentials Banner — Always shows the EXACT saved password so admins never copy the wrong one */}
      {issuedCreds && (
        <section className="rounded-2xl border border-primary/40 bg-primary/5 p-5 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>
                  {issuedCreds.mode === "created"
                    ? `Credentials Ready for ${issuedCreds.fullName}`
                    : `New Temporary Password for ${issuedCreds.fullName}`}
                </span>
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Copy and share these exact credentials now. The user will be prompted to change their password on first login.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIssuedCreds(null)}
              aria-label="Dismiss credentials box"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl border border-border bg-card p-3.5 font-mono text-xs sm:grid-cols-2">
            <div>
              <span className="block text-[10px] uppercase text-muted-foreground">Email</span>
              <span className="font-semibold text-foreground select-all">{issuedCreds.email}</span>
            </div>
            <div>
              <span className="block text-[10px] uppercase text-muted-foreground">
                Temporary Password (Exact Saved Value)
              </span>
              <span className="font-semibold text-primary select-all">{issuedCreds.password}</span>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="primary"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                const loginUrl =
                  typeof window !== "undefined" ? `${window.location.origin}/login` : "/login"
                navigator.clipboard.writeText(
                  `Login: ${loginUrl}\nEmail: ${issuedCreds.email}\nTemporary Password: ${issuedCreds.password}`,
                )
                setCopiedCred("all")
                toast({ title: "Copied login credentials", variant: "success" })
                setTimeout(() => setCopiedCred(null), 2000)
              }}
            >
              {copiedCred === "all" ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedCred === "all" ? "Copied All!" : "Copy Login + Email + Password"}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                navigator.clipboard.writeText(issuedCreds.password)
                setCopiedCred("pw")
                toast({ title: "Copied password", variant: "success" })
                setTimeout(() => setCopiedCred(null), 2000)
              }}
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copiedCred === "pw" ? "Copied!" : "Copy Password Only"}</span>
            </Button>
          </div>
        </section>
      )}

      {tab === "members" ? (
        <div className="space-y-6">
          {/* Owner/Admin Account Provisioning Card */}
          {canManage && (
            <section className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-xs">
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2 className="text-base font-semibold text-card-foreground">
                  Provision Teammate Account
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Create an account with email and a temporary password. The user will be prompted to change their password upon first login.
              </p>

              <form onSubmit={handleProvisionSubmit} className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div className="space-y-1">
                    <label htmlFor="prov-name" className="block text-xs font-medium text-foreground">
                      Full Name
                    </label>
                    <Input
                      id="prov-name"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alya Pratama"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="prov-email" className="block text-xs font-medium text-foreground">
                      Work Email
                    </label>
                    <Input
                      id="prov-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="alya@serahin.id"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="prov-pass" className="block text-xs font-medium text-foreground">
                      Default Password
                    </label>
                    <div className="flex gap-1.5">
                      <div className="relative flex-1">
                        <Input
                          id="prov-pass"
                          type={showPass ? "text" : "password"}
                          required
                          minLength={8}
                          value={defaultPassword}
                          onChange={(e) => setDefaultPassword(e.target.value)}
                          className="pr-9 font-mono text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPass((v) => !v)}
                          aria-label={showPass ? "Hide default password" : "Show default password"}
                          className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:text-foreground"
                        >
                          {showPass ? (
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDefaultPassword(generateTempPassword())}
                        title="Generate random password"
                        aria-label="Generate random password"
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div className="space-y-1">
                    <label htmlFor="prov-role" className="block text-xs font-medium text-foreground">
                      Base Access Tier
                    </label>
                    <select
                      id="prov-role"
                      value={baseRole}
                      onChange={(e) => setBaseRole(e.target.value as WorkspaceRole)}
                      className="h-10 w-full rounded-xl border border-border bg-background px-3 text-xs text-foreground"
                    >
                      <option value="admin">Admin</option>
                      <option value="project_manager">Project Manager</option>
                      <option value="developer">Developer</option>
                      <option value="qa">QA / Auditor</option>
                      <option value="viewer">Viewer</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="prov-custom-role" className="block text-xs font-medium text-foreground">
                      Custom Role (Optional SoD)
                    </label>
                    <select
                      id="prov-custom-role"
                      value={selectedCustomRoleId}
                      onChange={(e) => setSelectedCustomRoleId(e.target.value)}
                      className="h-10 w-full rounded-xl border border-border bg-background px-3 text-xs text-foreground"
                    >
                      <option value="">None (use Base Tier)</option>
                      {(customRoles ?? []).map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} ({r.permissions.length} perms)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <Button
                      type="submit"
                      variant="primary"
                      className="h-10 w-full gap-1.5"
                      disabled={provisionMember.isPending}
                    >
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {provisionMember.isPending ? "Creating..." : "Create Teammate Account"}
                      </span>
                    </Button>
                  </div>
                </div>
              </form>
            </section>
          )}

          {/* Active Members Table */}
          <section className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-xs">
            <h2 className="text-base font-semibold text-card-foreground">Workspace Directory</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Every member below can be assigned to Kanban issues and tagged with @mentions in Docs and Comments.
            </p>

            <div className="mt-4 overflow-x-auto">
              {loadingMembers ? (
                <p className="text-xs text-muted-foreground">Loading team directory...</p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th className="py-2.5 pr-4 font-medium">Member</th>
                      <th className="py-2.5 pr-4 font-medium">Base Tier</th>
                      <th className="py-2.5 pr-4 font-medium">Custom Role & SoD</th>
                      <th className="py-2.5 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {(members ?? []).map((m) => (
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
                                updateMemberRole.mutate({
                                  userId: m.user_id,
                                  role: e.target.value as WorkspaceRole,
                                  customRoleId: m.custom_role_id,
                                })
                              }
                              aria-label={`Base role for ${m.full_name}`}
                              className="h-9 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground"
                            >
                              <option value="owner">Owner</option>
                              <option value="admin">Admin</option>
                              <option value="project_manager">Project Manager</option>
                              <option value="developer">Developer</option>
                              <option value="qa">QA / Auditor</option>
                              <option value="viewer">Viewer</option>
                            </select>
                          ) : (
                            <Badge variant="outline">{m.role}</Badge>
                          )}
                        </td>
                        <td className="py-3 pr-4">
                          {canManage && m.user_id !== user?.id ? (
                            <select
                              value={m.custom_role_id || ""}
                              onChange={(e) =>
                                updateMemberRole.mutate({
                                  userId: m.user_id,
                                  role: m.role,
                                  customRoleId: e.target.value || null,
                                })
                              }
                              aria-label={`Custom role for ${m.full_name}`}
                              className="h-9 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground"
                            >
                              <option value="">Default Base Tier</option>
                              {(customRoles ?? []).map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.name}
                                </option>
                              ))}
                            </select>
                          ) : m.custom_role_name ? (
                            <Badge variant="secondary">{m.custom_role_name}</Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">Base tier defaults</span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          {canManage && m.user_id !== user?.id && (
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => setConfirmResetMember(m)}
                                aria-label={`Reset password for ${m.full_name}`}
                                title="Reset temporary password"
                                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-primary"
                              >
                                <KeyRound className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveMember(m)}
                                aria-label={`Remove ${m.full_name}`}
                                title="Remove member"
                                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Custom Role & SoD Builder */}
          {canManage && (
            <section className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-xs">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2 className="text-base font-semibold text-card-foreground">
                  Create Custom Role (Segregation of Duties)
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Define tailored roles (e.g., Product Designer, Release Approver, Security Auditor) with exact SoD permissions.
              </p>

              <form onSubmit={handleCreateRoleSubmit} className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="space-y-1">
                    <label htmlFor="role-name" className="block text-xs font-medium text-foreground">
                      Role Name
                    </label>
                    <Input
                      id="role-name"
                      required
                      value={roleName}
                      onChange={(e) => setRoleName(e.target.value)}
                      placeholder="e.g. Release Approver"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="role-desc" className="block text-xs font-medium text-foreground">
                      Description / SoD Boundary
                    </label>
                    <Input
                      id="role-desc"
                      value={roleDesc}
                      onChange={(e) => setRoleDesc(e.target.value)}
                      placeholder="Can approve QA and close sprints, cannot edit user roles"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium text-foreground">
                    Select Permissions ({rolePerms.length} selected)
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {SOD_PERMISSIONS.map((perm) => {
                      const checked = rolePerms.includes(perm.key)
                      return (
                        <label
                          key={perm.key}
                          className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition-colors ${
                            checked
                              ? "border-primary bg-primary/5 text-foreground"
                              : "border-border bg-background text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePerm(perm.key)}
                            className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
                          />
                          <span>
                            <span className="block font-medium text-foreground">{perm.label}</span>
                            <span className="text-[11px] text-muted-foreground">{perm.group}</span>
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    className="gap-1.5"
                    disabled={saveCustomRole.isPending}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {saveCustomRole.isPending
                        ? "Saving..."
                        : editingRoleId
                          ? "Update Custom Role"
                          : "Create Custom Role"}
                    </span>
                  </Button>
                  {editingRoleId && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingRoleId(null)
                        setRoleName("")
                        setRoleDesc("")
                        setRolePerms(["issues.write", "docs.write"])
                      }}
                    >
                      Cancel edit
                    </Button>
                  )}
                </div>
              </form>
            </section>
          )}

          {/* Workspace Custom Roles List */}
          <section className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-xs">
            <h2 className="text-base font-semibold text-card-foreground">Custom Workspace Roles</h2>
            {loadingRoles ? (
              <p className="mt-2 text-xs text-muted-foreground">Loading roles...</p>
            ) : (customRoles ?? []).length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">
                No custom roles created yet. Use the builder above to add custom SoD roles for your organization.
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                {(customRoles ?? []).map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-col justify-between rounded-xl border border-border bg-background p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-foreground">{r.name}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {r.description || "Custom workspace role"}
                        </p>
                      </div>
                      {canManage && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRoleId(r.id)
                              setRoleName(r.name)
                              setRoleDesc(r.description)
                              setRolePerms(r.permissions)
                            }}
                            aria-label={`Edit role ${r.name}`}
                            title="Edit custom role"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteRole(r)}
                            aria-label={`Delete role ${r.name}`}
                            title="Delete custom role"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {r.permissions.map((p) => (
                        <Badge key={p} variant="secondary" className="text-[10px]">
                          {p}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* System Roles SoD Matrix */}
          <section className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-xs">
            <h2 className="text-base font-semibold text-card-foreground">
              Built-in Roles & Segregation of Duties (SoD) Matrix
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Clear separation between administration, sprint coordination, implementation, and QA approval.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {SYSTEM_ROLES_SOD.map((sys) => (
                <div
                  key={sys.role}
                  className="rounded-xl border border-border bg-background p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-foreground">{sys.label}</p>
                    <Badge variant="outline" className="text-[10px]">
                      {sys.permissions.length} perms
                    </Badge>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">{sys.summary}</p>
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {sys.permissions.length === 0 ? (
                      <span className="text-[10px] text-muted-foreground">Read-only</span>
                    ) : (
                      sys.permissions.map((p) => (
                        <span
                          key={p}
                          className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                        >
                          {p}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmResetMember)}
        title={`Reset password for ${confirmResetMember?.full_name || "member"}?`}
        description={`A new temporary password will be generated for ${confirmResetMember?.email || "this member"} and displayed for you to copy. They will be prompted to change it on next login.`}
        confirmLabel="Generate New Password"
        variant="primary"
        loading={resetMemberPassword.isPending}
        onCancel={() => setConfirmResetMember(null)}
        onConfirm={() => {
          if (confirmResetMember) resetMemberPassword.mutate(confirmResetMember)
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmRemoveMember)}
        title={`Remove ${confirmRemoveMember?.full_name || "member"}?`}
        description={`This will revoke ${confirmRemoveMember?.email || "this user"}'s access to ${activeWorkspace?.name || "this workspace"}. Their historical issues and comments will remain intact.`}
        confirmLabel="Remove Member"
        loading={removeMember.isPending}
        onCancel={() => setConfirmRemoveMember(null)}
        onConfirm={() => {
          if (confirmRemoveMember) removeMember.mutate(confirmRemoveMember.user_id)
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteRole)}
        title={`Delete custom role "${confirmDeleteRole?.name || ""}"?`}
        description="Members currently assigned this custom role will revert to their Base Access Tier permissions. This action cannot be undone."
        confirmLabel="Delete Role"
        loading={deleteCustomRole.isPending}
        onCancel={() => setConfirmDeleteRole(null)}
        onConfirm={() => {
          if (confirmDeleteRole) deleteCustomRole.mutate(confirmDeleteRole.id)
        }}
      />
    </div>
  )
}

import { useRef, useState, type ChangeEvent, type FormEvent } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  FolderLock,
  HardDrive,
  Image as ImageIcon,
  KeyRound,
  Lock,
  Plus,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle, Badge, Button, Input } from "@etherealui/react"
import { apiRequest, ApiError } from "@/lib/api"
import { useAuth } from "@/context/AuthContext"
import { useToast } from "@/context/ToastContext"
import { ConfirmDialog } from "@/components/ui/ConfirmDialog"
import type { StorageAsset, StorageFolder, VaultSecretView } from "@/lib/types"

type StorageTab = "covers" | "media" | "files" | "vault"

const SECRET_CATEGORIES = [
  { value: "api_key", label: "API Key" },
  { value: "database", label: "Database URL" },
  { value: "cloud", label: "Cloud Console" },
  { value: "env", label: ".env Config" },
  { value: "credential", label: "Login Credential" },
  { value: "other", label: "Other Secret" },
]

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ""))
    reader.onerror = () => reject(new Error("Failed to read file"))
    reader.readAsDataURL(file)
  })
}

export function StoragePage() {
  const { activeWorkspace } = useAuth()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const canWrite = activeWorkspace?.role !== "viewer"
  const isAdminOrOwner =
    activeWorkspace?.role === "owner" || activeWorkspace?.role === "admin"

  const [activeTab, setActiveTab] = useState<StorageTab>("covers")
  const [uploading, setUploading] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [confirmDeleteAsset, setConfirmDeleteAsset] = useState<StorageAsset | null>(null)
  const [confirmDeleteSecret, setConfirmDeleteSecret] = useState<VaultSecretView | null>(null)

  // Secret modal & reveal state
  const [secretModalOpen, setSecretModalOpen] = useState(false)
  const [secretTitle, setSecretTitle] = useState("")
  const [secretCategory, setSecretCategory] = useState("api_key")
  const [secretValue, setSecretValue] = useState("")
  const [secretNotes, setSecretNotes] = useState("")
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, string>>({})

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const { data: storageStatus } = useQuery({
    queryKey: ["storage-status"],
    queryFn: () =>
      apiRequest<{ configured: boolean; max_upload_mb: number }>("/storage/status"),
  })

  const folderParam: StorageFolder =
    activeTab === "vault" ? "private" : activeTab

  const { data: assets = [], isLoading: assetsLoading } = useQuery({
    queryKey: ["storage-assets", folderParam],
    queryFn: () => apiRequest<StorageAsset[]>(`/storage/assets?folder=${folderParam}`),
    enabled: activeTab !== "vault" || isAdminOrOwner,
  })

  const { data: secrets = [], isLoading: secretsLoading } = useQuery({
    queryKey: ["vault-secrets"],
    queryFn: () => apiRequest<VaultSecretView[]>("/vault/secrets"),
    enabled: activeTab === "vault" && isAdminOrOwner,
  })

  const handleFilesSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ""
    if (files.length === 0) return

    setUploading(true)
    let uploadedCount = 0
    try {
      for (const file of files) {
        if (file.size > 4 * 1024 * 1024) {
          toast({
            title: `${file.name} skipped`,
            description: "Maximum file size is 4 MB.",
            variant: "error",
          })
          continue
        }
        const data_base64 = await readFileAsBase64(file)
        await apiRequest<StorageAsset>("/storage/assets", {
          method: "POST",
          body: JSON.stringify({
            file_name: file.name,
            mime_type: file.type || "application/octet-stream",
            folder: folderParam,
            visibility: activeTab === "vault" ? "private" : "public",
            data_base64,
          }),
        })
        uploadedCount++
      }
      if (uploadedCount > 0) {
        queryClient.invalidateQueries({ queryKey: ["storage-assets"] })
        toast({
          title: `Uploaded ${uploadedCount} file${uploadedCount > 1 ? "s" : ""}`,
          description:
            activeTab === "covers"
              ? "Now available in every Team Wiki Cover Picker."
              : activeTab === "vault"
                ? "Stored privately in the Internal Vault."
                : "Ready to copy or embed in Docs.",
          variant: "success",
        })
      }
    } catch (err) {
      toast({
        title: "Upload failed",
        description: err instanceof ApiError ? err.message : "Could not upload file.",
        variant: "error",
      })
    } finally {
      setUploading(false)
    }
  }

  const deleteAsset = useMutation({
    mutationFn: (id: string) => apiRequest(`/storage/assets/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setConfirmDeleteAsset(null)
      queryClient.invalidateQueries({ queryKey: ["storage-assets"] })
      toast({ title: "File deleted", variant: "success" })
    },
    onError: (err) => {
      toast({
        title: "Delete failed",
        description: err instanceof ApiError ? err.message : "Unable to delete file.",
        variant: "error",
      })
    },
  })

  const openSignedPrivateFile = async (asset: StorageAsset) => {
    try {
      const res = await apiRequest<{ url: string }>(`/storage/assets/${asset.id}/sign`, {
        method: "POST",
      })
      window.open(res.url, "_blank", "noopener,noreferrer")
    } catch (err) {
      toast({
        title: "Could not open file",
        description: err instanceof ApiError ? err.message : "Failed to generate signed link.",
        variant: "error",
      })
    }
  }

  const createSecret = useMutation({
    mutationFn: () =>
      apiRequest<VaultSecretView>("/vault/secrets", {
        method: "POST",
        body: JSON.stringify({
          title: secretTitle.trim(),
          category: secretCategory,
          value: secretValue.trim(),
          notes: secretNotes.trim() || undefined,
        }),
      }),
    onSuccess: () => {
      setSecretModalOpen(false)
      setSecretTitle("")
      setSecretValue("")
      setSecretNotes("")
      queryClient.invalidateQueries({ queryKey: ["vault-secrets"] })
      toast({
        title: "Secret encrypted & saved",
        description: "Protected with AES-256-GCM.",
        variant: "success",
      })
    },
    onError: (err) => {
      toast({
        title: "Save failed",
        description: err instanceof ApiError ? err.message : "Unable to save secret.",
        variant: "error",
      })
    },
  })

  const deleteSecret = useMutation({
    mutationFn: (id: string) => apiRequest(`/vault/secrets/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setConfirmDeleteSecret(null)
      queryClient.invalidateQueries({ queryKey: ["vault-secrets"] })
      toast({ title: "Secret removed", variant: "success" })
    },
  })

  const toggleRevealSecret = async (secret: VaultSecretView) => {
    if (revealedSecrets[secret.id]) {
      setRevealedSecrets((prev) => {
        const next = { ...prev }
        delete next[secret.id]
        return next
      })
      return
    }
    try {
      const res = await apiRequest<{ value: string }>(`/vault/secrets/${secret.id}/reveal`, {
        method: "POST",
      })
      setRevealedSecrets((prev) => ({ ...prev, [secret.id]: res.value }))
    } catch (err) {
      toast({
        title: "Reveal failed",
        description: err instanceof ApiError ? err.message : "Unable to decrypt secret.",
        variant: "error",
      })
    }
  }

  const copyText = async (id: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      toast({ title: label, variant: "success" })
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800)
    } catch {
      toast({ title: "Copy failed", variant: "error" })
    }
  }

  const handleSecretSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!secretTitle.trim() || !secretValue.trim()) return
    createSecret.mutate()
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <HardDrive className="h-5 w-5 text-primary" aria-hidden="true" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Storage &amp; Internal Vault
            </h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Upload Wiki covers, CDN media, workspace files, and AES-256 encrypted internal secrets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === "vault" && isAdminOrOwner && (
            <Button size="sm" variant="outline" onClick={() => setSecretModalOpen(true)}>
              <KeyRound className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Add Encrypted Secret
            </Button>
          )}
          {canWrite && (activeTab !== "vault" || isAdminOrOwner) && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={
                  activeTab === "covers" || activeTab === "media"
                    ? "image/*"
                    : "*/*"
                }
                onChange={handleFilesSelected}
                className="hidden"
              />
              <Button
                size="sm"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {uploading
                  ? "Uploading..."
                  : activeTab === "covers"
                    ? "Upload Covers (Multi)"
                    : activeTab === "media"
                      ? "Upload Images"
                      : activeTab === "vault"
                        ? "Upload Private File"
                        : "Upload Files"}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* CDN Status Notice if SUPABASE_SERVICE_ROLE_KEY not yet set */}
      {storageStatus && !storageStatus.configured && (
        <Alert>
          <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          <AlertTitle>Supabase Storage CDN key required for file uploads</AlertTitle>
          <AlertDescription>
            Add <code className="font-mono text-xs">SUPABASE_SERVICE_ROLE_KEY</code> in Vercel
            Environment Variables to enable live CDN uploads (Encrypted Secrets in Internal Vault
            already work immediately).
          </AlertDescription>
        </Alert>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-border pb-2">
        {(
          [
            { id: "covers", label: "Wiki Covers", icon: ImageIcon },
            { id: "media", label: "Docs Media", icon: ImageIcon },
            { id: "files", label: "Workspace Files", icon: FileText },
            ...(isAdminOrOwner
              ? [{ id: "vault" as const, label: "Internal Vault (Owner/Admin)", icon: FolderLock }]
              : []),
          ] as Array<{ id: StorageTab; label: string; icon: typeof ImageIcon }>
        ).map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors ${
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {/* TAB: COVERS & MEDIA GALLERY */}
      {(activeTab === "covers" || activeTab === "media") && (
        <section className="space-y-4">
          {assetsLoading ? (
            <p className="text-sm text-muted-foreground">Loading gallery...</p>
          ) : assets.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/50 p-10 text-center">
              <ImageIcon className="h-8 w-8 text-muted-foreground/60" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-foreground">
                {activeTab === "covers"
                  ? "No Wiki covers uploaded yet"
                  : "No Docs images uploaded yet"}
              </p>
              <p className="mt-1 max-w-md text-xs text-muted-foreground">
                {activeTab === "covers"
                  ? "Upload your downloaded illustrations or covers here (multi-select supported). They will appear automatically in every Team Wiki Cover Picker."
                  : "Upload screenshots, diagrams, or icons to get instant CDN URLs and Markdown embeds."}
              </p>
              {canWrite && (
                <Button
                  size="sm"
                  className="mt-4"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Select Images
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {assets.map((asset) => (
                <div
                  key={asset.id}
                  className="group overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm"
                >
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-muted">
                    {asset.public_url ? (
                      <img
                        src={asset.public_url}
                        alt={asset.file_name}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                        No preview
                      </div>
                    )}
                  </div>
                  <div className="space-y-2 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {asset.file_name}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatBytes(asset.size_bytes)} · {asset.uploaded_by_name}
                        </p>
                      </div>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAsset(asset)}
                          aria-label={`Delete ${asset.file_name}`}
                          className="rounded-lg p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    {asset.public_url && (
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 flex-1 text-[11px]"
                          onClick={() =>
                            copyText(
                              `url-${asset.id}`,
                              asset.public_url!,
                              "CDN URL copied",
                            )
                          }
                        >
                          {copiedId === `url-${asset.id}` ? (
                            <Check className="mr-1 h-3 w-3 text-primary" aria-hidden="true" />
                          ) : (
                            <Copy className="mr-1 h-3 w-3" aria-hidden="true" />
                          )}
                          Copy URL
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 flex-1 text-[11px]"
                          onClick={() =>
                            copyText(
                              `md-${asset.id}`,
                              `![${asset.file_name}](${asset.public_url})`,
                              "Markdown embed copied",
                            )
                          }
                        >
                          {copiedId === `md-${asset.id}` ? (
                            <Check className="mr-1 h-3 w-3 text-primary" aria-hidden="true" />
                          ) : (
                            <Copy className="mr-1 h-3 w-3" aria-hidden="true" />
                          )}
                          Copy MD
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB: WORKSPACE FILES */}
      {activeTab === "files" && (
        <section className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm">
          {assetsLoading ? (
            <p className="text-sm text-muted-foreground">Loading files...</p>
          ) : assets.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No workspace files uploaded yet. Click Upload Files above to store PDFs, decks, or
              design attachments.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {assets.map((asset) => (
                <li
                  key={asset.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">{asset.file_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatBytes(asset.size_bytes)} · {asset.mime_type} ·{" "}
                        {asset.uploaded_by_name}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {asset.public_url && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            copyText(`f-${asset.id}`, asset.public_url!, "File URL copied")
                          }
                        >
                          <Copy className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                          Copy URL
                        </Button>
                        <a
                          href={asset.public_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-medium text-foreground hover:bg-muted"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          Open
                        </a>
                      </>
                    )}
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAsset(asset)}
                        aria-label={`Delete ${asset.file_name}`}
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* TAB: INTERNAL VAULT (OWNER / ADMIN ONLY) */}
      {activeTab === "vault" && isAdminOrOwner && (
        <div className="space-y-6">
          {/* Encrypted Secrets */}
          <section className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-primary" aria-hidden="true" />
                  <h2 className="text-base font-semibold">Encrypted Secrets (AES-256-GCM)</h2>
                  <Badge variant="outline">Owner &amp; Admin Only</Badge>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Store API keys, database URLs, cloud logins, and `.env` credentials safely outside
                  Wiki pages. Every reveal is recorded in activity audit logs.
                </p>
              </div>
              <Button size="sm" onClick={() => setSecretModalOpen(true)}>
                <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Add Secret
              </Button>
            </div>

            {secretsLoading ? (
              <p className="mt-4 text-xs text-muted-foreground">Loading vault...</p>
            ) : secrets.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                No secrets stored yet. Click Add Secret to encrypt your first API key or cloud
                credential.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-border">
                {secrets.map((sec) => {
                  const revealed = revealedSecrets[sec.id]
                  return (
                    <li
                      key={sec.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-foreground">{sec.title}</span>
                          <Badge variant="secondary" className="text-[10px]">
                            {sec.category}
                          </Badge>
                        </div>
                        <code className="block max-w-full truncate rounded-lg border border-border bg-muted/60 px-2.5 py-1 font-mono text-xs text-foreground">
                          {revealed ?? sec.masked_value}
                        </code>
                        {sec.notes && (
                          <p className="text-xs text-muted-foreground">{sec.notes}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => toggleRevealSecret(sec)}
                        >
                          {revealed ? (
                            <>
                              <EyeOff className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                              Hide
                            </>
                          ) : (
                            <>
                              <Eye className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                              Reveal
                            </>
                          )}
                        </Button>
                        {revealed && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => copyText(`s-${sec.id}`, revealed, "Secret copied")}
                          >
                            <Copy className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                            Copy
                          </Button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSecret(sec)}
                          aria-label={`Delete secret ${sec.title}`}
                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          {/* Confidential Private Files (60s Signed URLs) */}
          <section className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <FolderLock className="h-4 w-4 text-primary" aria-hidden="true" />
                  <h2 className="text-base font-semibold">Confidential Private Files</h2>
                  <Badge variant="outline">60s Signed URL</Badge>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Stored in a private bucket with zero public URL. Access requires Owner/Admin role
                  and generates a temporary 60-second signed link.
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Upload Private File
              </Button>
            </div>

            {assets.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                No confidential files yet. Upload contracts, invoices, certificates, or key files
                here.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-border">
                {assets.map((asset) => (
                  <li
                    key={asset.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FolderLock className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{asset.file_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatBytes(asset.size_bytes)} · {asset.uploaded_by_name}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openSignedPrivateFile(asset)}
                      >
                        <Download className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                        Open (60s Link)
                      </Button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAsset(asset)}
                        aria-label={`Delete ${asset.file_name}`}
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Floating Add Secret Card (Zero Dimmed Backdrop) */}
      {secretModalOpen && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add encrypted secret"
            className="pointer-events-auto w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl ring-1 ring-border/70"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
                <h3 className="text-base font-semibold">Add Encrypted Secret</h3>
              </div>
              <button
                type="button"
                onClick={() => setSecretModalOpen(false)}
                aria-label="Close"
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleSecretSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Title
                </label>
                <Input
                  value={secretTitle}
                  onChange={(e) => setSecretTitle(e.target.value)}
                  placeholder="e.g. Resend Production API Key"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Category
                </label>
                <select
                  value={secretCategory}
                  onChange={(e) => setSecretCategory(e.target.value)}
                  className="h-9 w-full rounded-xl border border-border bg-background px-3 text-xs text-foreground"
                >
                  {SECRET_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Secret Value (encrypted with AES-256-GCM)
                </label>
                <textarea
                  rows={3}
                  value={secretValue}
                  onChange={(e) => setSecretValue(e.target.value)}
                  placeholder="Paste API key, password, or .env snippet..."
                  required
                  className="w-full rounded-xl border border-border bg-background p-2.5 font-mono text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Notes (optional)
                </label>
                <Input
                  value={secretNotes}
                  onChange={(e) => setSecretNotes(e.target.value)}
                  placeholder="e.g. Rotated Dec 2026, used by Vercel Prod"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setSecretModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={createSecret.isPending}>
                  {createSecret.isPending ? "Encrypting..." : "Encrypt & Save"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteAsset)}
        title="Delete file?"
        description={
          confirmDeleteAsset
            ? `Permanently delete "${confirmDeleteAsset.file_name}" from storage?`
            : ""
        }
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteAsset.isPending}
        onCancel={() => setConfirmDeleteAsset(null)}
        onConfirm={() => {
          if (confirmDeleteAsset) deleteAsset.mutate(confirmDeleteAsset.id)
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteSecret)}
        title="Delete encrypted secret?"
        description={
          confirmDeleteSecret
            ? `Permanently remove "${confirmDeleteSecret.title}" from Internal Vault?`
            : ""
        }
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteSecret.isPending}
        onCancel={() => setConfirmDeleteSecret(null)}
        onConfirm={() => {
          if (confirmDeleteSecret) deleteSecret.mutate(confirmDeleteSecret.id)
        }}
      />
    </div>
  )
}

import { useEffect, useState, type FormEvent } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Bell, Mail, Send, X } from "lucide-react"
import { Badge, Button, Input } from "@etherealui/react"
import { apiRequest } from "@/lib/api"
import type { SentEmailRecord } from "@/lib/types"

export function NotificationBellPopover() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [composing, setComposing] = useState(false)
  const [to, setTo] = useState("")
  const [subject, setSubject] = useState("")
  const [bodyText, setBodyText] = useState("")

  const { data: notifications } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => apiRequest<SentEmailRecord[]>("/notifications"),
    refetchInterval: 15_000,
  })

  const sendMutation = useMutation({
    mutationFn: () =>
      apiRequest<SentEmailRecord>("/notifications/send", {
        method: "POST",
        body: JSON.stringify({ to, subject, body_text: bodyText }),
      }),
    onSuccess: () => {
      setTo("")
      setSubject("")
      setBodyText("")
      setComposing(false)
      queryClient.invalidateQueries({ queryKey: ["notifications"] })
    },
  })

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  const count = notifications?.length ?? 0

  const handleSend = (e: FormEvent) => {
    e.preventDefault()
    if (!to.trim() || !subject.trim()) return
    sendMutation.mutate()
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Open email notifications"
        aria-expanded={open}
        title="Email Notifications"
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-card-foreground hover:bg-muted"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {count > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-mono text-[9px] font-bold text-primary-foreground">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-11 z-40 w-96 max-w-[92vw] overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-primary" aria-hidden="true" />
                <span className="text-xs font-semibold">Email Notifications</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1 px-2 text-[11px]"
                  onClick={() => setComposing((c) => !c)}
                >
                  <Send className="h-3 w-3" aria-hidden="true" />
                  <span>{composing ? "Inbox" : "Send Email"}</span>
                </Button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close notifications"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {composing ? (
              <form onSubmit={handleSend} className="space-y-3 p-4">
                <Input
                  type="email"
                  required
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  placeholder="Recipient email (e.g. dev@startup.com)"
                  aria-label="Recipient email"
                />
                <Input
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Email subject"
                  aria-label="Email subject"
                />
                <textarea
                  rows={3}
                  required
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  placeholder="Write notification message..."
                  aria-label="Email message body"
                  className="w-full rounded-xl border border-border bg-background p-2.5 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
                />
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setComposing(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    variant="primary"
                    disabled={sendMutation.isPending}
                  >
                    {sendMutation.isPending ? "Sending..." : "Send Email"}
                  </Button>
                </div>
              </form>
            ) : (
              <div className="max-h-96 overflow-y-auto divide-y divide-border">
                {!notifications || notifications.length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-muted-foreground">
                    No email notifications dispatched yet. Assign an issue, post a comment, or click
                    Send Email above.
                  </p>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className="space-y-1 px-4 py-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-foreground">{n.subject}</span>
                        <Badge variant="outline">
                          {n.provider === "resend" ? "Resend" : "Outbox"}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground">To: {n.to}</p>
                      <p className="line-clamp-2 text-[11px] text-muted-foreground">
                        {n.body_text}
                      </p>
                      <p className="font-mono text-[10px] text-muted-foreground/75">
                        {new Date(n.sent_at).toLocaleTimeString()} · {n.status}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}

            <div className="border-t border-border bg-muted/40 px-4 py-2 text-[10px] text-muted-foreground">
              Set <code className="font-mono">RESEND_API_KEY</code> in .env for live SMTP/Resend
              email delivery.
            </div>
          </div>
        </>
      )}
    </div>
  )
}

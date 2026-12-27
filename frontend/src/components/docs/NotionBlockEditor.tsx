import { useEffect, useRef, useState, type KeyboardEvent } from "react"
import {
  CheckSquare,
  Code2,
  GripVertical,
  Heading1,
  Heading2,
  Heading3,
  Info,
  List,
  Minus,
  Plus,
  Quote,
  Square,
  Trash2,
  Type,
} from "lucide-react"
import { renderInlineMarkdown } from "@/components/docs/MarkdownRenderer"

export type BlockType =
  | "paragraph"
  | "h1"
  | "h2"
  | "h3"
  | "todo"
  | "bullet"
  | "callout"
  | "quote"
  | "code"
  | "divider"

export interface NotionBlock {
  id: string
  type: BlockType
  text: string
  checked?: boolean
  lang?: string
}

const SLASH_OPTIONS: Array<{
  type: BlockType
  label: string
  hint: string
  icon: typeof Type
}> = [
  { type: "paragraph", label: "Text", hint: "Plain paragraph", icon: Type },
  { type: "h1", label: "Heading 1", hint: "Large section title", icon: Heading1 },
  { type: "h2", label: "Heading 2", hint: "Medium section heading", icon: Heading2 },
  { type: "h3", label: "Heading 3", hint: "Small subsection heading", icon: Heading3 },
  { type: "todo", label: "To-do list", hint: "Interactive checkbox", icon: CheckSquare },
  { type: "bullet", label: "Bulleted list", hint: "Simple list item", icon: List },
  { type: "callout", label: "Callout", hint: "Highlighted note box", icon: Info },
  { type: "quote", label: "Quote", hint: "Accent blockquote", icon: Quote },
  { type: "code", label: "Code block", hint: "Monospace snippet", icon: Code2 },
  { type: "divider", label: "Divider", hint: "Horizontal rule", icon: Minus },
]

function uid(): string {
  return Math.random().toString(36).slice(2, 10)
}

export function markdownToBlocks(md: string): NotionBlock[] {
  if (!md.trim()) {
    return [{ id: uid(), type: "paragraph", text: "" }]
  }

  const lines = md.replace(/\r\n/g, "\n").split("\n")
  const blocks: NotionBlock[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim()
      const codeLines: string[] = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i])
        i++
      }
      i++
      blocks.push({ id: uid(), type: "code", text: codeLines.join("\n"), lang })
      continue
    }

    if (/^---+$/.test(line.trim())) {
      blocks.push({ id: uid(), type: "divider", text: "" })
      i++
      continue
    }

    if (line.startsWith("### ")) {
      blocks.push({ id: uid(), type: "h3", text: line.slice(4) })
      i++
      continue
    }
    if (line.startsWith("## ")) {
      blocks.push({ id: uid(), type: "h2", text: line.slice(3) })
      i++
      continue
    }
    if (line.startsWith("# ")) {
      blocks.push({ id: uid(), type: "h1", text: line.slice(2) })
      i++
      continue
    }

    if (line.trim().startsWith("> [!")) {
      const calloutLines: string[] = []
      i++
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        calloutLines.push(lines[i].trim().replace(/^>\s?/, ""))
        i++
      }
      blocks.push({ id: uid(), type: "callout", text: calloutLines.join("\n") })
      continue
    }

    if (line.trim().startsWith("> ")) {
      blocks.push({ id: uid(), type: "quote", text: line.trim().slice(2) })
      i++
      continue
    }

    const todoMatch = line.match(/^\s*[-*]\s+\[([ xX])\]\s*(.*)$/)
    if (todoMatch) {
      blocks.push({
        id: uid(),
        type: "todo",
        checked: todoMatch[1].toLowerCase() === "x",
        text: todoMatch[2],
      })
      i++
      continue
    }

    const bulletMatch = line.match(/^\s*[-*]\s+(.*)$/)
    if (bulletMatch) {
      blocks.push({ id: uid(), type: "bullet", text: bulletMatch[1] })
      i++
      continue
    }

    if (!line.trim()) {
      i++
      continue
    }

    blocks.push({ id: uid(), type: "paragraph", text: line })
    i++
  }

  return blocks.length > 0 ? blocks : [{ id: uid(), type: "paragraph", text: "" }]
}

export function blocksToMarkdown(blocks: NotionBlock[]): string {
  return blocks
    .map((b) => {
      switch (b.type) {
        case "h1":
          return `# ${b.text}`
        case "h2":
          return `## ${b.text}`
        case "h3":
          return `### ${b.text}`
        case "todo":
          return `- [${b.checked ? "x" : " "}] ${b.text}`
        case "bullet":
          return `- ${b.text}`
        case "callout":
          return `> [!NOTE]\n${b.text
            .split("\n")
            .map((l) => `> ${l}`)
            .join("\n")}`
        case "quote":
          return `> ${b.text}`
        case "code":
          return `\`\`\`${b.lang || ""}\n${b.text}\n\`\`\``
        case "divider":
          return "---"
        default:
          return b.text
      }
    })
    .join("\n\n")
}

interface NotionBlockEditorProps {
  docKey: string
  initialMarkdown: string
  onChangeMarkdown: (nextMarkdown: string) => void
}

export function NotionBlockEditor({
  docKey,
  initialMarkdown,
  onChangeMarkdown,
}: NotionBlockEditorProps) {
  const [blocks, setBlocks] = useState<NotionBlock[]>(() => markdownToBlocks(initialMarkdown))
  const [slashBlockId, setSlashBlockId] = useState<string | null>(null)
  const [slashFilter, setSlashFilter] = useState("")
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [focusedBlockId, setFocusedBlockId] = useState<string | null>(null)
  const inputRefs = useRef<Record<string, HTMLInputElement | HTMLTextAreaElement | null>>({})

  const focusBlockInput = (id: string) => {
    setFocusedBlockId(id)
    requestAnimationFrame(() => {
      inputRefs.current[id]?.focus()
    })
  }

  useEffect(() => {
    setBlocks(markdownToBlocks(initialMarkdown))
    setSlashBlockId(null)
  }, [docKey])

  const commitBlocks = (next: NotionBlock[]) => {
    const safe = next.length > 0 ? next : [{ id: uid(), type: "paragraph" as const, text: "" }]
    setBlocks(safe)
    onChangeMarkdown(blocksToMarkdown(safe))
  }

  const updateBlock = (id: string, patch: Partial<NotionBlock>) => {
    const next = blocks.map((b) => (b.id === id ? { ...b, ...patch } : b))
    commitBlocks(next)
  }

  const insertBlockAfter = (afterId: string, type: BlockType = "paragraph") => {
    const idx = blocks.findIndex((b) => b.id === afterId)
    const created: NotionBlock = { id: uid(), type, text: "", checked: false }
    const next = [...blocks.slice(0, idx + 1), created, ...blocks.slice(idx + 1)]
    commitBlocks(next)
    requestAnimationFrame(() => inputRefs.current[created.id]?.focus())
  }

  const deleteBlock = (id: string) => {
    if (blocks.length <= 1) {
      commitBlocks([{ id: uid(), type: "paragraph", text: "" }])
      return
    }
    const idx = blocks.findIndex((b) => b.id === id)
    const prevId = blocks[Math.max(0, idx - 1)]?.id
    const next = blocks.filter((b) => b.id !== id)
    commitBlocks(next)
    if (prevId) requestAnimationFrame(() => inputRefs.current[prevId]?.focus())
  }

  const handleTextChange = (block: NotionBlock, value: string) => {
    updateBlock(block.id, { text: value })
    if (value.startsWith("/")) {
      setSlashBlockId(block.id)
      setSlashFilter(value.slice(1).toLowerCase())
    } else if (slashBlockId === block.id) {
      setSlashBlockId(null)
      setSlashFilter("")
    }
  }

  const applySlashType = (blockId: string, newType: BlockType) => {
    updateBlock(blockId, {
      type: newType,
      text: "",
      checked: newType === "todo" ? false : undefined,
      lang: newType === "code" ? "ts" : undefined,
    })
    setSlashBlockId(null)
    setSlashFilter("")
    if (newType === "divider") {
      insertBlockAfter(blockId, "paragraph")
    } else {
      requestAnimationFrame(() => inputRefs.current[blockId]?.focus())
    }
  }

  const handleKeyDown = (
    e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
    block: NotionBlock,
  ) => {
    if (e.key === "Escape" && slashBlockId === block.id) {
      e.preventDefault()
      setSlashBlockId(null)
      return
    }

    if (e.key === "Enter" && !e.shiftKey && block.type !== "code") {
      e.preventDefault()
      if (slashBlockId === block.id) {
        const match = filteredSlashOptions[0]
        if (match) {
          applySlashType(block.id, match.type)
          return
        }
      }
      const nextType: BlockType =
        block.type === "todo" || block.type === "bullet" ? block.type : "paragraph"
      insertBlockAfter(block.id, nextType)
      return
    }

    if (e.key === "Backspace" && block.text === "" && block.type !== "paragraph") {
      e.preventDefault()
      updateBlock(block.id, { type: "paragraph" })
      return
    }

    if (e.key === "Backspace" && block.text === "" && blocks.length > 1) {
      e.preventDefault()
      deleteBlock(block.id)
    }
  }

  const handleDropOnBlock = (targetId: string) => {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null)
      return
    }
    const fromIdx = blocks.findIndex((b) => b.id === draggedId)
    const toIdx = blocks.findIndex((b) => b.id === targetId)
    if (fromIdx === -1 || toIdx === -1) return
    const next = [...blocks]
    const [moved] = next.splice(fromIdx, 1)
    next.splice(toIdx, 0, moved)
    commitBlocks(next)
    setDraggedId(null)
  }

  const filteredSlashOptions = SLASH_OPTIONS.filter(
    (opt) =>
      opt.label.toLowerCase().includes(slashFilter) ||
      opt.type.toLowerCase().includes(slashFilter),
  )

  return (
    <div className="space-y-1.5">
      {blocks.map((block) => {
        const isSlashTarget = slashBlockId === block.id
        return (
          <div
            key={block.id}
            draggable
            onDragStart={() => setDraggedId(block.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              handleDropOnBlock(block.id)
            }}
            onDragEnd={() => setDraggedId(null)}
            className={`group relative flex items-start gap-1.5 rounded-xl px-1 py-0.5 transition-colors ${
              draggedId === block.id ? "opacity-50" : ""
            }`}
          >
            {/* Notion Left Gutter Controls (+ insert, drag handle, delete) */}
            <div className="mt-1 flex shrink-0 items-center gap-0.5 opacity-30 transition-opacity group-hover:opacity-100">
              <button
                type="button"
                onClick={() => insertBlockAfter(block.id)}
                aria-label="Add block below"
                title="Add block below"
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span
                title="Drag to reorder block"
                className="inline-flex h-6 w-5 cursor-grab items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </div>

            {/* Block Content Surface */}
            <div className="relative min-w-0 flex-1">
              {block.type === "divider" ? (
                <div className="flex items-center gap-2 py-3">
                  <hr className="flex-1 border-border" />
                </div>
              ) : block.type === "h1" ? (
                focusedBlockId === block.id || !block.text ? (
                  <textarea
                    ref={(el) => {
                      inputRefs.current[block.id] = el
                    }}
                    rows={Math.max(1, Math.ceil((block.text.length || 1) / 48))}
                    value={block.text}
                    onFocus={() => setFocusedBlockId(block.id)}
                    onBlur={() => setFocusedBlockId((cur) => (cur === block.id ? null : cur))}
                    onChange={(e) => handleTextChange(block, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, block)}
                    placeholder="Heading 1"
                    className="w-full resize-none bg-transparent py-1 text-2xl font-bold tracking-tight text-foreground placeholder:text-muted-foreground/50 focus:outline-none"
                  />
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => focusBlockInput(block.id)}
                    onKeyDown={(e) => e.key === "Enter" && focusBlockInput(block.id)}
                    className="cursor-text break-words py-1 text-2xl font-bold tracking-tight text-foreground"
                  >
                    {renderInlineMarkdown(block.text)}
                  </div>
                )
              ) : block.type === "h2" ? (
                focusedBlockId === block.id || !block.text ? (
                  <textarea
                    ref={(el) => {
                      inputRefs.current[block.id] = el
                    }}
                    rows={Math.max(1, Math.ceil((block.text.length || 1) / 56))}
                    value={block.text}
                    onFocus={() => setFocusedBlockId(block.id)}
                    onBlur={() => setFocusedBlockId((cur) => (cur === block.id ? null : cur))}
                    onChange={(e) => handleTextChange(block, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, block)}
                    placeholder="Heading 2"
                    className="w-full resize-none bg-transparent py-1 text-xl font-semibold tracking-tight text-foreground placeholder:text-muted-foreground/50 focus:outline-none"
                  />
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => focusBlockInput(block.id)}
                    onKeyDown={(e) => e.key === "Enter" && focusBlockInput(block.id)}
                    className="cursor-text break-words py-1 text-xl font-semibold tracking-tight text-foreground"
                  >
                    {renderInlineMarkdown(block.text)}
                  </div>
                )
              ) : block.type === "h3" ? (
                focusedBlockId === block.id || !block.text ? (
                  <textarea
                    ref={(el) => {
                      inputRefs.current[block.id] = el
                    }}
                    rows={Math.max(1, Math.ceil((block.text.length || 1) / 68))}
                    value={block.text}
                    onFocus={() => setFocusedBlockId(block.id)}
                    onBlur={() => setFocusedBlockId((cur) => (cur === block.id ? null : cur))}
                    onChange={(e) => handleTextChange(block, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, block)}
                    placeholder="Heading 3"
                    className="w-full resize-none bg-transparent py-0.5 text-base font-semibold text-foreground placeholder:text-muted-foreground/50 focus:outline-none"
                  />
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => focusBlockInput(block.id)}
                    onKeyDown={(e) => e.key === "Enter" && focusBlockInput(block.id)}
                    className="cursor-text break-words py-0.5 text-base font-semibold text-foreground"
                  >
                    {renderInlineMarkdown(block.text)}
                  </div>
                )
              ) : block.type === "todo" ? (
                <div className="flex items-start gap-2.5 py-0.5">
                  <button
                    type="button"
                    onClick={() => updateBlock(block.id, { checked: !block.checked })}
                    aria-label={block.checked ? "Mark incomplete" : "Mark complete"}
                    className="mt-1 shrink-0 text-primary"
                  >
                    {block.checked ? (
                      <CheckSquare className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Square className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    )}
                  </button>
                  {focusedBlockId === block.id || !block.text ? (
                    <textarea
                      ref={(el) => {
                        inputRefs.current[block.id] = el
                      }}
                      rows={Math.max(1, Math.ceil((block.text.length || 1) / 76))}
                      value={block.text}
                      onFocus={() => setFocusedBlockId(block.id)}
                      onBlur={() => setFocusedBlockId((cur) => (cur === block.id ? null : cur))}
                      onChange={(e) => handleTextChange(block, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(e, block)}
                      placeholder="To-do item..."
                      className={`w-full resize-none bg-transparent text-sm leading-relaxed focus:outline-none ${
                        block.checked
                          ? "line-through text-muted-foreground"
                          : "text-foreground placeholder:text-muted-foreground/50"
                      }`}
                    />
                  ) : (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => focusBlockInput(block.id)}
                      onKeyDown={(e) => e.key === "Enter" && focusBlockInput(block.id)}
                      className={`min-w-0 flex-1 cursor-text break-words text-sm leading-relaxed ${
                        block.checked ? "line-through text-muted-foreground" : "text-foreground"
                      }`}
                    >
                      {renderInlineMarkdown(block.text)}
                    </div>
                  )}
                </div>
              ) : block.type === "bullet" ? (
                <div className="flex items-start gap-2.5 py-0.5">
                  <span
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/70"
                    aria-hidden="true"
                  />
                  {focusedBlockId === block.id || !block.text ? (
                    <textarea
                      ref={(el) => {
                        inputRefs.current[block.id] = el
                      }}
                      rows={Math.max(1, Math.ceil((block.text.length || 1) / 76))}
                      value={block.text}
                      onFocus={() => setFocusedBlockId(block.id)}
                      onBlur={() => setFocusedBlockId((cur) => (cur === block.id ? null : cur))}
                      onChange={(e) => handleTextChange(block, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(e, block)}
                      placeholder="List item..."
                      className="w-full resize-none bg-transparent text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/50 focus:outline-none"
                    />
                  ) : (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => focusBlockInput(block.id)}
                      onKeyDown={(e) => e.key === "Enter" && focusBlockInput(block.id)}
                      className="min-w-0 flex-1 cursor-text break-words text-sm leading-relaxed text-foreground"
                    >
                      {renderInlineMarkdown(block.text)}
                    </div>
                  )}
                </div>
              ) : block.type === "callout" ? (
                <div className="my-1 flex items-start gap-3 rounded-xl border border-border bg-muted/50 px-4 py-3">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <textarea
                    ref={(el) => {
                      inputRefs.current[block.id] = el
                    }}
                    rows={Math.max(1, block.text.split("\n").length)}
                    value={block.text}
                    onChange={(e) => handleTextChange(block, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, block)}
                    placeholder="Callout note..."
                    className="w-full resize-none bg-transparent text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/50 focus:outline-none"
                  />
                </div>
              ) : block.type === "quote" ? (
                <div className="my-1 border-l-2 border-primary pl-3.5 py-1">
                  <input
                    ref={(el) => {
                      inputRefs.current[block.id] = el
                    }}
                    type="text"
                    value={block.text}
                    onChange={(e) => handleTextChange(block, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, block)}
                    placeholder="Quote..."
                    className="w-full bg-transparent text-sm italic text-muted-foreground placeholder:text-muted-foreground/50 focus:outline-none"
                  />
                </div>
              ) : block.type === "code" ? (
                <div className="my-1.5 rounded-xl border border-border bg-muted/60 p-3">
                  <div className="mb-1.5 flex items-center justify-between">
                    <input
                      type="text"
                      value={block.lang || ""}
                      onChange={(e) => updateBlock(block.id, { lang: e.target.value })}
                      placeholder="language (ts, rust, sql)"
                      aria-label="Code language"
                      className="w-36 bg-transparent font-mono text-[10px] uppercase tracking-wide text-muted-foreground focus:outline-none"
                    />
                  </div>
                  <textarea
                    ref={(el) => {
                      inputRefs.current[block.id] = el
                    }}
                    rows={Math.max(2, block.text.split("\n").length)}
                    value={block.text}
                    onChange={(e) => handleTextChange(block, e.target.value)}
                    placeholder="// Write code..."
                    className="w-full resize-y bg-transparent font-mono text-xs leading-relaxed text-foreground placeholder:text-muted-foreground/50 focus:outline-none"
                  />
                </div>
              ) : focusedBlockId === block.id || !block.text ? (
                <textarea
                  ref={(el) => {
                    inputRefs.current[block.id] = el
                  }}
                  rows={Math.max(1, Math.ceil((block.text.length || 1) / 80))}
                  value={block.text}
                  onFocus={() => setFocusedBlockId(block.id)}
                  onBlur={() => setFocusedBlockId((cur) => (cur === block.id ? null : cur))}
                  onChange={(e) => handleTextChange(block, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(e, block)}
                  placeholder="Type '/' for commands, or start writing..."
                  className="w-full resize-none bg-transparent py-1 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/45 focus:outline-none"
                />
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => focusBlockInput(block.id)}
                  onKeyDown={(e) => e.key === "Enter" && focusBlockInput(block.id)}
                  className="cursor-text break-words py-1 text-sm leading-relaxed text-foreground"
                >
                  {renderInlineMarkdown(block.text)}
                </div>
              )}

              {/* Floating Notion Slash Command Picker */}
              {isSlashTarget && (
                <div
                  role="menu"
                  aria-label="Turn block into"
                  className="absolute left-0 top-9 z-40 w-64 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-xl"
                >
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Basic Blocks
                  </p>
                  {filteredSlashOptions.length === 0 ? (
                    <p className="px-2.5 py-2 text-xs text-muted-foreground">No matching block</p>
                  ) : (
                    filteredSlashOptions.map((opt) => {
                      const Icon = opt.icon
                      return (
                        <button
                          key={opt.type}
                          type="button"
                          role="menuitem"
                          onClick={() => applySlashType(block.id, opt.type)}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left hover:bg-muted"
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-background">
                            <Icon className="h-3.5 w-3.5 text-foreground" aria-hidden="true" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-xs font-medium text-popover-foreground">
                              {opt.label}
                            </span>
                            <span className="block text-[10px] text-muted-foreground">
                              {opt.hint}
                            </span>
                          </span>
                        </button>
                      )
                    })
                  )}
                </div>
              )}
            </div>

            {/* Right Hover Delete */}
            <button
              type="button"
              onClick={() => deleteBlock(block.id)}
              aria-label="Delete block"
              title="Delete block"
              className="mt-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-destructive group-hover:opacity-100"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        )
      })}

      {/* Clickable bottom area to append a new block effortlessly */}
      <button
        type="button"
        onClick={() => insertBlockAfter(blocks[blocks.length - 1].id, "paragraph")}
        className="mt-2 flex w-full items-center gap-2 rounded-xl px-14 py-2 text-left text-xs text-muted-foreground/60 hover:bg-muted/30 hover:text-muted-foreground"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Click to add a block, or type / anywhere for slash commands</span>
      </button>
    </div>
  )
}

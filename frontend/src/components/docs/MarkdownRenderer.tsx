import { Fragment, useState, type ReactNode } from "react"
import { Check, CheckSquare, Copy, Info, Square } from "lucide-react"

/**
 * Renders inline Markdown safely into React nodes:
 * - **bold**
 * - *italic*
 * - `inline code`
 * - [label](https://...)
 * - bare https://... URLs
 */
export function renderInlineMarkdown(text: string): ReactNode {
  if (!text) return null

  const tokenRegex =
    /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s<)]+)/g

  const parts: ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null
  let keyIdx = 0

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        <Fragment key={`t-${keyIdx++}`}>{text.slice(lastIndex, match.index)}</Fragment>,
      )
    }

    const token = match[0]
    if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={`c-${keyIdx++}`}
          className="rounded-md border border-border/70 bg-muted/80 px-1.5 py-0.5 font-mono text-[0.84em] text-foreground"
        >
          {token.slice(1, -1)}
        </code>,
      )
    } else if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-foreground">
          {renderInlineMarkdown(token.slice(2, -2))}
        </strong>,
      )
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(
        <em key={`i-${keyIdx++}`} className="italic text-foreground/90">
          {token.slice(1, -1)}
        </em>,
      )
    } else if (token.startsWith("[")) {
      const m = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/)
      if (m) {
        parts.push(
          <a
            key={`a-${keyIdx++}`}
            href={m[2]}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="font-medium text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
          >
            {m[1]}
          </a>,
        )
      } else {
        parts.push(<Fragment key={`r-${keyIdx++}`}>{token}</Fragment>)
      }
    } else if (token.startsWith("http://") || token.startsWith("https://")) {
      parts.push(
        <a
          key={`u-${keyIdx++}`}
          href={token}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="break-all font-medium text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
        >
          {token}
        </a>,
      )
    }

    lastIndex = match.index + token.length
  }

  if (lastIndex < text.length) {
    parts.push(<Fragment key={`t-${keyIdx++}`}>{text.slice(lastIndex)}</Fragment>)
  }

  return parts
}

function CodeBlockView({ code, lang }: { code: string; lang: string }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-border bg-muted/50">
      <div className="flex items-center justify-between border-b border-border/70 bg-muted/70 px-3.5 py-1.5">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {lang || "code"}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-background hover:text-foreground"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-primary" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-foreground">
        <code>{code}</code>
      </pre>
    </div>
  )
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim())
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim()
  return /^\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/.test(trimmed)
}

/**
 * Full Notion-style Rich Markdown Reader supporting headings, bullets,
 * numbered lists, checklists, callouts, blockquotes, fenced code blocks,
 * dividers, and GitHub-style Markdown tables.
 */
export function MarkdownPreview({ markdown }: { markdown: string }) {
  if (!markdown.trim()) {
    return (
      <p className="py-6 text-sm italic text-muted-foreground">
        This page has no content yet. Switch to Blocks or MD to start writing.
      </p>
    )
  }

  const lines = markdown.replace(/\r\n/g, "\n").split("\n")
  const elements: ReactNode[] = []
  let i = 0
  let key = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) {
      i++
      continue
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim()
      const codeLines: string[] = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i])
        i++
      }
      i++
      elements.push(<CodeBlockView key={`code-${key++}`} code={codeLines.join("\n")} lang={lang} />)
      continue
    }

    // Horizontal rule
    if (/^---+$/.test(trimmed) || /^\*\*\*+$/.test(trimmed)) {
      elements.push(<hr key={`hr-${key++}`} className="my-5 border-t border-border" />)
      i++
      continue
    }

    // Standalone Markdown image: ![alt](url)
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/)
    if (imgMatch) {
      const alt = imgMatch[1] || "Image"
      const src = imgMatch[2]
      elements.push(
        <figure key={`img-${key++}`} className="my-4 space-y-1.5">
          <a href={src} target="_blank" rel="noopener noreferrer" className="block">
            <img
              src={src}
              alt={alt}
              loading="lazy"
              className="max-h-[460px] w-auto max-w-full rounded-xl border border-border object-contain shadow-sm"
            />
          </a>
          {imgMatch[1] && (
            <figcaption className="text-xs text-muted-foreground">{imgMatch[1]}</figcaption>
          )}
        </figure>,
      )
      i++
      continue
    }

    // Headings
    if (line.startsWith("#### ")) {
      elements.push(
        <h4 key={`h4-${key++}`} className="mt-5 mb-1.5 text-sm font-semibold text-foreground">
          {renderInlineMarkdown(line.slice(5))}
        </h4>,
      )
      i++
      continue
    }
    if (line.startsWith("### ")) {
      elements.push(
        <h3
          key={`h3-${key++}`}
          className="mt-6 mb-2 text-base font-semibold tracking-tight text-foreground"
        >
          {renderInlineMarkdown(line.slice(4))}
        </h3>,
      )
      i++
      continue
    }
    if (line.startsWith("## ")) {
      elements.push(
        <h2
          key={`h2-${key++}`}
          className="mt-7 mb-2.5 border-b border-border/60 pb-1.5 text-xl font-semibold tracking-tight text-foreground"
        >
          {renderInlineMarkdown(line.slice(3))}
        </h2>,
      )
      i++
      continue
    }
    if (line.startsWith("# ")) {
      elements.push(
        <h1
          key={`h1-${key++}`}
          className="mt-6 mb-3 text-2xl font-bold tracking-tight text-foreground"
        >
          {renderInlineMarkdown(line.slice(2))}
        </h1>,
      )
      i++
      continue
    }

    // Markdown table
    if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = parseTableRow(line)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().includes("|") && lines[i].trim() !== "") {
        rows.push(parseTableRow(lines[i]))
        i++
      }
      elements.push(
        <div key={`tbl-${key++}`} className="my-4 overflow-x-auto rounded-xl border border-border">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-muted/60 text-foreground">
              <tr>
                {headers.map((h, idx) => (
                  <th
                    key={idx}
                    className="border-b border-border px-3.5 py-2.5 font-semibold"
                  >
                    {renderInlineMarkdown(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {rows.map((r, rIdx) => (
                <tr key={rIdx} className="hover:bg-muted/30">
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-3.5 py-2 text-foreground/90">
                      {renderInlineMarkdown(r[cIdx] || "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      )
      continue
    }

    // Callout (> [!NOTE] ...)
    if (trimmed.startsWith("> [!")) {
      const calloutLines: string[] = []
      i++
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        calloutLines.push(lines[i].trim().replace(/^>\s?/, ""))
        i++
      }
      elements.push(
        <div
          key={`co-${key++}`}
          className="my-3 flex items-start gap-3 rounded-xl border border-border bg-muted/45 px-4 py-3 text-sm leading-relaxed text-foreground"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1">
            {calloutLines.map((cl, idx) => (
              <p key={idx}>{renderInlineMarkdown(cl)}</p>
            ))}
          </div>
        </div>,
      )
      continue
    }

    // Blockquote
    if (trimmed.startsWith("> ")) {
      const quoteLines: string[] = []
      while (i < lines.length && lines[i].trim().startsWith("> ")) {
        quoteLines.push(lines[i].trim().slice(2))
        i++
      }
      elements.push(
        <blockquote
          key={`q-${key++}`}
          className="my-3 border-l-2 border-primary pl-4 py-1 text-sm italic text-muted-foreground space-y-1"
        >
          {quoteLines.map((ql, idx) => (
            <p key={idx}>{renderInlineMarkdown(ql)}</p>
          ))}
        </blockquote>,
      )
      continue
    }

    // Checklist items
    if (/^\s*[-*]\s+\[([ xX])\]\s*/.test(line)) {
      const items: Array<{ checked: boolean; text: string }> = []
      while (i < lines.length) {
        const m = lines[i].match(/^\s*[-*]\s+\[([ xX])\]\s*(.*)$/)
        if (!m) break
        items.push({ checked: m[1].toLowerCase() === "x", text: m[2] })
        i++
      }
      elements.push(
        <ul key={`todo-${key++}`} className="my-2.5 space-y-1.5">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-sm leading-relaxed">
              {item.checked ? (
                <CheckSquare className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              ) : (
                <Square className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              )}
              <span className={item.checked ? "text-muted-foreground line-through" : "text-foreground"}>
                {renderInlineMarkdown(item.text)}
              </span>
            </li>
          ))}
        </ul>,
      )
      continue
    }

    // Bulleted list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: Array<{ indent: number; text: string }> = []
      while (i < lines.length) {
        const m = lines[i].match(/^(\s*)[-*]\s+(.*)$/)
        if (!m || /^\s*[-*]\s+\[([ xX])\]/.test(lines[i])) break
        items.push({ indent: Math.min(2, Math.floor(m[1].length / 2)), text: m[2] })
        i++
      }
      elements.push(
        <ul key={`ul-${key++}`} className="my-2.5 space-y-1.5">
          {items.map((item, idx) => (
            <li
              key={idx}
              style={{ paddingLeft: `${item.indent * 1.25}rem` }}
              className="flex items-start gap-2.5 text-sm leading-relaxed text-foreground/95"
            >
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/70" aria-hidden="true" />
              <span className="min-w-0 flex-1 break-words">{renderInlineMarkdown(item.text)}</span>
            </li>
          ))}
        </ul>,
      )
      continue
    }

    // Numbered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: Array<{ num: string; text: string }> = []
      while (i < lines.length) {
        const m = lines[i].match(/^\s*(\d+)\.\s+(.*)$/)
        if (!m) break
        items.push({ num: m[1], text: m[2] })
        i++
      }
      elements.push(
        <ol key={`ol-${key++}`} className="my-2.5 space-y-1.5">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-sm leading-relaxed text-foreground/95">
              <span className="mt-0.5 w-5 shrink-0 text-right font-mono text-xs font-medium text-muted-foreground">
                {item.num}.
              </span>
              <span className="min-w-0 flex-1 break-words">{renderInlineMarkdown(item.text)}</span>
            </li>
          ))}
        </ol>,
      )
      continue
    }

    // Paragraph (join contiguous plain lines)
    const paraLines: string[] = [line]
    i++
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !lines[i].trim().startsWith("#") &&
      !lines[i].trim().startsWith("```") &&
      !lines[i].trim().startsWith(">") &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^---+$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i])
      i++
    }
    elements.push(
      <p key={`p-${key++}`} className="my-2.5 text-sm leading-7 text-foreground/90 break-words">
        {renderInlineMarkdown(paraLines.join(" "))}
      </p>,
    )
  }

  return <article className="space-y-0.5 pb-6">{elements}</article>
}

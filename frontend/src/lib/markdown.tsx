import React from "react"

function renderInline(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = []
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  let key = 0

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index))
    }
    const token = match[0]
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={key++} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>,
      )
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={key++}
          className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground"
        >
          {token.slice(1, -1)}
        </code>,
      )
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>,
      )
    }
    lastIndex = match.index + token.length
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }
  return parts
}

export function MarkdownPreview({ content }: { content: string }) {
  if (!content.trim()) {
    return <p className="text-sm text-muted-foreground">No content yet.</p>
  }

  const lines = content.replace(/\r\n/g, "\n").split("\n")
  const blocks: React.ReactNode[] = []
  let i = 0
  let key = 0

  while (i < lines.length) {
    const line = lines[i]

    // Fenced code block
    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim()
      const codeLines: string[] = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i])
        i++
      }
      i++ // skip closing fence
      blocks.push(
        <div
          key={key++}
          className="my-3 overflow-x-auto rounded-xl border border-border bg-muted/60 p-3.5"
        >
          {lang && (
            <p className="mb-1.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
              {lang}
            </p>
          )}
          <pre className="font-mono text-xs leading-relaxed text-foreground">
            <code>{codeLines.join("\n")}</code>
          </pre>
        </div>,
      )
      continue
    }

    // Horizontal divider
    if (/^---+$/.test(line.trim())) {
      blocks.push(<hr key={key++} className="my-4 border-border" />)
      i++
      continue
    }

    // Headings
    if (line.startsWith("### ")) {
      blocks.push(
        <h3 key={key++} className="mt-4 mb-1.5 text-base font-semibold text-foreground">
          {renderInline(line.slice(4))}
        </h3>,
      )
      i++
      continue
    }
    if (line.startsWith("## ")) {
      blocks.push(
        <h2 key={key++} className="mt-5 mb-2 text-lg font-semibold text-foreground">
          {renderInline(line.slice(3))}
        </h2>,
      )
      i++
      continue
    }
    if (line.startsWith("# ")) {
      blocks.push(
        <h1 key={key++} className="mt-2 mb-3 text-2xl font-semibold tracking-tight text-foreground">
          {renderInline(line.slice(2))}
        </h1>,
      )
      i++
      continue
    }

    // Callout / Blockquote
    if (line.trim().startsWith(">")) {
      const quoteLines: string[] = []
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""))
        i++
      }
      const isCallout = quoteLines[0]?.startsWith("[!")
      const calloutTitle = isCallout ? quoteLines[0].replace(/^\[!|\]$/g, "") : null
      const bodyLines = isCallout ? quoteLines.slice(1) : quoteLines
      blocks.push(
        <blockquote
          key={key++}
          className="my-3 rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm text-foreground"
        >
          {calloutTitle && (
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-primary">
              {calloutTitle}
            </p>
          )}
          <div className="space-y-1 text-muted-foreground">
            {bodyLines.map((ql, idx) => (
              <p key={idx}>{renderInline(ql)}</p>
            ))}
          </div>
        </blockquote>,
      )
      continue
    }

    // Markdown table
    if (line.includes("|") && i + 1 < lines.length && /^\s*\|?[\s:-]+\|/.test(lines[i + 1])) {
      const headerCells = line
        .split("|")
        .map((c) => c.trim())
        .filter(Boolean)
      i += 2 // skip header and separator
      const rows: string[][] = []
      while (i < lines.length && lines[i].includes("|")) {
        rows.push(
          lines[i]
            .split("|")
            .map((c) => c.trim())
            .filter(Boolean),
        )
        i++
      }
      blocks.push(
        <div key={key++} className="my-3 overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/50 text-muted-foreground">
              <tr>
                {headerCells.map((h, idx) => (
                  <th key={idx} className="px-3 py-2 font-semibold">
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 text-foreground">
                      {renderInline(cell)}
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

    // Checklist & bullet list
    if (/^\s*[-*]\s+/.test(line)) {
      const listItems: React.ReactNode[] = []
      let itemKey = 0
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const raw = lines[i].replace(/^\s*[-*]\s+/, "")
        if (raw.startsWith("[ ] ") || raw.startsWith("[x] ") || raw.startsWith("[X] ")) {
          const checked = raw.startsWith("[x] ") || raw.startsWith("[X] ")
          listItems.push(
            <li key={itemKey++} className="flex items-start gap-2 list-none">
              <span
                aria-hidden="true"
                className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${
                  checked
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background"
                }`}
              >
                {checked ? "✓" : ""}
              </span>
              <span className={checked ? "line-through text-muted-foreground" : "text-foreground"}>
                {renderInline(raw.slice(4))}
              </span>
            </li>,
          )
        } else {
          listItems.push(
            <li key={itemKey++} className="ml-4 list-disc text-foreground">
              {renderInline(raw)}
            </li>,
          )
        }
        i++
      }
      blocks.push(
        <ul key={key++} className="my-2 space-y-1.5 text-sm">
          {listItems}
        </ul>,
      )
      continue
    }

    // Blank line
    if (!line.trim()) {
      i++
      continue
    }

    // Paragraph
    blocks.push(
      <p key={key++} className="my-2 text-sm leading-relaxed text-foreground">
        {renderInline(line)}
      </p>,
    )
    i++
  }

  return <div className="space-y-0.5">{blocks}</div>
}

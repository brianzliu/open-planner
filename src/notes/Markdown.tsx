import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { dateFromDay } from '../model'
import { CHAT_LINK, ESCAPED_PUNCTUATION, readChatLink } from './chat-links'

const linkDate = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
export const DAY_LINK = /@(\d{4}-\d{2}-\d{2})/g

type InlineOptions = { backlinks: boolean; math?: boolean; onOpenDay?: (day: string) => void }

type Katex = typeof import('katex').default
let katexModule: Promise<Katex> | null = null

/** LaTeX typeset with KaTeX, loaded the first time math appears. */
export function TeX({ latex, display }: { latex: string; display?: boolean }) {
  const [katex, setKatex] = useState<Katex | null>(null)
  useEffect(() => {
    katexModule ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([module]) => module.default)
    void katexModule.then(setKatex)
  }, [])
  if (!katex) return <code>{latex}</code>
  const html = katex.renderToString(latex, { displayMode: display, throwOnError: false })
  const Tag = display ? 'div' : 'span'
  return <Tag className={display ? 'math-block' : 'math-inline'} dangerouslySetInnerHTML={{ __html: html }} />
}

const BASE_TOKENS = String.raw`\*\*[^*]+\*\*|~~[^~]+~~|` + '`[^`]+`' + String.raw`|\*[^*\s][^*]*\*|_[^_\s][^_]*_|\[[^\]]+\]\([^)\s]+\)|https?:\/\/[^\s)]+`

function inline(text: string, options: InlineOptions, keyPrefix = ''): ReactNode[] {
  const tokens = [ESCAPED_PUNCTUATION.source, CHAT_LINK, options.math ? String.raw`\$[^$\n]+\$` : '', BASE_TOKENS, options.backlinks ? String.raw`@\d{4}-\d{2}-\d{2}` : ''].filter(Boolean)
  const pattern = new RegExp(tokens.join('|'), 'g')
  const nodes: ReactNode[] = []
  let last = 0
  let index = 0
  for (const match of text.matchAll(pattern)) {
    const token = match[0]
    const start = match.index ?? 0
    if (start > last) nodes.push(text.slice(last, start))
    const key = `${keyPrefix}${index++}`
    if (token.startsWith('\\')) nodes.push(token.slice(1))
    else if (options.math && token.startsWith('$')) nodes.push(<TeX key={key} latex={token.slice(1, -1)} />)
    else if (token.startsWith('**')) nodes.push(<strong key={key}>{inline(token.slice(2, -2), options, key)}</strong>)
    else if (token.startsWith('~~')) nodes.push(<s key={key}>{inline(token.slice(2, -2), options, key)}</s>)
    else if (token.startsWith('`')) nodes.push(<code key={key}>{token.slice(1, -1)}</code>)
    else if (token.startsWith('*') || token.startsWith('_')) nodes.push(<em key={key}>{inline(token.slice(1, -1), options, key)}</em>)
    else if (token.startsWith('[')) {
      const [, label, url] = token.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/) ?? []
      const chat = readChatLink(token)
      if (chat) nodes.push(<a key={key} href={chat.href}>{chat.label}</a>)
      else nodes.push(safeUrl(url) ? <a key={key} href={url} target="_blank" rel="noreferrer">{label}</a> : token)
    } else if (token.startsWith('@')) {
      const day = token.slice(1)
      const valid = !Number.isNaN(dateFromDay(day).getTime())
      nodes.push(valid ? <button type="button" key={key} className="day-link" onClick={(event) => { event.stopPropagation(); options.onOpenDay?.(day) }}>@{linkDate.format(dateFromDay(day))}</button> : token)
    } else nodes.push(<a key={key} href={token} target="_blank" rel="noreferrer">{token}</a>)
    last = start + token.length
  }
  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}

function safeUrl(url?: string) {
  return !!url && /^(https?:|mailto:)/i.test(url)
}

/** Renders a small, safe subset of Markdown without injecting HTML. */
export function MarkdownView({ text, backlinks, math, onOpenDay, onToggleLine }: {
  text: string; backlinks: boolean; math?: boolean; onOpenDay?: (day: string) => void; onToggleLine?: (line: number) => void
}) {
  const lines = text.split('\n')
  const blocks: ReactNode[] = []
  const options = { backlinks, math, onOpenDay }
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    const key = `l${i}`
    if (line.startsWith('```')) {
      const body: string[] = []
      i++
      while (i < lines.length && !lines[i].startsWith('```')) body.push(lines[i++])
      blocks.push(<pre key={key}><code>{body.join('\n')}</code></pre>)
      i++
      continue
    }
    if (math && line.trim().startsWith('$$')) {
      const body: string[] = []
      const first = line.trim().slice(2)
      if (first.endsWith('$$') && first.length > 2) {
        blocks.push(<TeX key={key} latex={first.slice(0, -2)} display />)
        i++
        continue
      }
      if (first) body.push(first)
      i++
      while (i < lines.length && !lines[i].trim().endsWith('$$')) body.push(lines[i++])
      if (i < lines.length) body.push(lines[i].trim().slice(0, -2))
      blocks.push(<TeX key={key} latex={body.join('\n')} display />)
      i++
      continue
    }
    const heading = line.match(/^(#{1,3})\s+(.*)$/)
    if (heading) {
      const Tag = `h${heading[1].length + 1}` as 'h2' | 'h3' | 'h4'
      blocks.push(<Tag key={key} className="md-heading">{inline(heading[2], options)}</Tag>)
    } else if (/^\s*[-*] \[[ xX]\]\s/.test(line)) {
      const checked = /\[[xX]\]/.test(line)
      const lineIndex = i
      blocks.push(
        <div key={key} className="md-todo" data-checked={checked}>
          <button type="button" className="task-check" aria-pressed={checked} aria-label="Toggle checklist item" onClick={(event) => { event.stopPropagation(); onToggleLine?.(lineIndex) }}>
            <span className="checkbox" data-checked={checked}>{checked && <Check size={12} strokeWidth={3} />}</span>
          </button>
          <span>{inline(line.replace(/^\s*[-*] \[[ xX]\]\s/, ''), options)}</span>
        </div>,
      )
    } else if (/^\s*[-*]\s/.test(line) || /^\s*\d+\.\s/.test(line)) {
      const ordered = /^\s*\d+\.\s/.test(line)
      const items: ReactNode[] = []
      while (i < lines.length && (ordered ? /^\s*\d+\.\s/ : /^\s*[-*]\s(?!\[[ xX]\])/).test(lines[i])) {
        items.push(<li key={i}>{inline(lines[i].replace(/^\s*([-*]|\d+\.)\s/, ''), options)}</li>)
        i++
      }
      if (items.length) {
        blocks.push(ordered ? <ol key={key}>{items}</ol> : <ul key={key}>{items}</ul>)
        continue
      }
      blocks.push(<p key={key}>{inline(line, options)}</p>)
    } else if (line.trim().startsWith('|') && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1] ?? '')) {
      // A pipe table: header, divider, then rows.
      const cells = (row: string) => row.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim())
      const head = cells(line)
      const rows: string[][] = []
      i += 2
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]))
      blocks.push(
        <div key={key} className="md-table"><table>
          <thead><tr>{head.map((cell, index) => <th key={index}>{inline(cell, options)}</th>)}</tr></thead>
          <tbody>{rows.map((row, index) => <tr key={index}>{head.map((_, column) => <td key={column}>{inline(row[column] ?? '', options)}</td>)}</tr>)}</tbody>
        </table></div>,
      )
      continue
    } else if (line.startsWith('> ')) {
      blocks.push(<blockquote key={key}>{inline(line.slice(2), options)}</blockquote>)
    } else if (/^-{3,}$/.test(line.trim())) {
      blocks.push(<hr key={key} />)
    } else if (!line.trim()) {
      blocks.push(<div key={key} className="md-gap" />)
    } else {
      blocks.push(<p key={key}>{inline(line, options)}</p>)
    }
    i++
  }
  return <div className="markdown">{blocks.map((block, index) => <Fragment key={index}>{block}</Fragment>)}</div>
}

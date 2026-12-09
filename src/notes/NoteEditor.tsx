import { lazy, Suspense, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { dayKey } from '../model'
import { useEnabledPlugins, useEntries, usePlanner, useTasks } from '../planner'
import type { NoteCommand } from '../plugins/types'
import { Suggestions } from '../Suggestions'
import { MarkdownView } from './Markdown'
import { CHAT_LINK, readChatLink } from './chat-links'

const RichNoteEditor = lazy(() => import('./RichNoteEditor'))

export const CORE_COMMANDS: NoteCommand[] = [
  { id: 'todo', label: 'To-do', hint: 'Checklist item', keywords: 'check task', insert: () => '- [ ] ' },
  { id: 'h1', label: 'Heading 1', hint: 'Large section heading', keywords: 'title', insert: () => '# ' },
  { id: 'h2', label: 'Heading 2', hint: 'Medium section heading', insert: () => '## ' },
  { id: 'h3', label: 'Heading 3', hint: 'Small section heading', insert: () => '### ' },
  { id: 'bullet', label: 'Bulleted list', hint: 'Simple bulleted list', keywords: 'ul', insert: () => '- ' },
  { id: 'numbered', label: 'Numbered list', hint: 'List with numbering', keywords: 'ol', insert: () => '1. ' },
  { id: 'quote', label: 'Quote', hint: 'Capture a quote', insert: () => '> ' },
  { id: 'divider', label: 'Divider', hint: 'Separate sections', keywords: 'hr line', insert: () => '---\n' },
  { id: 'code', label: 'Code', hint: 'Code block', insert: () => '```\n\n```' },
  { id: 'date', label: 'Date', hint: 'Insert today’s date', keywords: 'today now', insert: () => new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(new Date()) },
]

type Slash = { start: number; query: string; top: number; left: number }

/** Day and task notes: rich text, Markdown source, or plain text, depending on the notes plugin that is on. */
export function NoteEditor(props: {
  value: string; onChange: (value: string) => void; placeholder: string; labelledBy?: string; day?: string; suggest?: boolean; compact?: boolean
  footer?: ReactNode
}) {
  const plugins = useEnabledPlugins()
  const on = (id: string) => plugins.some((plugin) => plugin.id === id)
  if (on('rich-text') && !on('markdown')) {
    const commands = [...CORE_COMMANDS, ...plugins.flatMap((plugin) => plugin.noteCommands ?? [])]
    return (
      <Suspense fallback={<div className="note-editor rich-editor"><div className="rich-note markdown">
        {props.compact && !props.value ? <span className="note-placeholder">{props.placeholder}</span> : <MarkdownView text={props.value} backlinks={false} />}
      </div>{props.footer && <div className="note-editor-footer">{props.footer}</div>}</div>}>
        <RichNoteEditor value={props.value} onChange={props.onChange} placeholder={props.placeholder} labelledBy={props.labelledBy} compact={props.compact}
          footer={props.footer} day={props.day} commands={commands} math={on('latex')} />
      </Suspense>
    )
  }
  return <SourceNoteEditor {...props} />
}

function SourceNoteEditor({ value, onChange, placeholder, labelledBy, day, suggest, compact, footer }: {
  value: string; onChange: (value: string) => void; placeholder: string; labelledBy?: string; day?: string; suggest?: boolean; compact?: boolean
  footer?: ReactNode
}) {
  const planner = usePlanner()
  const plugins = useEnabledPlugins()
  const markdown = plugins.some((plugin) => plugin.id === 'markdown')
  const math = plugins.some((plugin) => plugin.id === 'latex')
  const backlinks = plugins.some((plugin) => plugin.id === 'backlinks')
  const tasks = useTasks()
  const entries = useEntries()
  const [editing, setEditing] = useState(false)
  const [preview, setPreview] = useState(false)
  const [caret, setCaret] = useState(0)
  const [slash, setSlash] = useState<Slash | null>(null)
  const [active, setActive] = useState(0)
  const area = useRef<HTMLTextAreaElement>(null)
  const mirror = useRef<HTMLDivElement>(null)
  const pendingCaret = useRef<number | null>(null)
  const commands = markdown ? [...CORE_COMMANDS, ...plugins.flatMap((plugin) => plugin.noteCommands ?? [])] : []
  const matches = slash ? commands.filter((command) => `${command.id} ${command.label} ${command.keywords ?? ''}`.toLowerCase().includes(slash.query.toLowerCase())) : []
  const showRendered = markdown && preview
  const lineIndex = value.slice(0, caret).split('\n').length - 1
  const currentLine = value.split('\n')[lineIndex] ?? ''
  const chatLinks = !markdown
    ? new Map(Array.from(value.matchAll(new RegExp(CHAT_LINK, 'g')), ([match]) => {
      const link = readChatLink(match)!
      return [link.href, link.label]
    }))
    : null

  useLayoutEffect(() => {
    if (pendingCaret.current === null || !area.current) return
    area.current.setSelectionRange(pendingCaret.current, pendingCaret.current)
    pendingCaret.current = null
  })

  function detectSlash(text: string, position: number) {
    if (!markdown) return setSlash(null)
    const before = text.slice(0, position)
    const match = before.match(/(^|\s)\/([\w-]{0,20})$/)
    if (!match) return setSlash(null)
    const start = position - match[2].length - 1
    let top = 0
    let left = 0
    if (mirror.current && area.current) {
      mirror.current.textContent = text.slice(0, start)
      const marker = document.createElement('span')
      marker.textContent = '/'
      mirror.current.appendChild(marker)
      top = marker.offsetTop + marker.offsetHeight + 4
      left = Math.min(marker.offsetLeft, area.current.clientWidth - 260)
    }
    setSlash({ start, query: match[2], top, left: Math.max(0, left) })
    setActive(0)
  }

  function apply(command: NoteCommand) {
    if (!slash) return
    const insert = command.insert({ day })
    const end = slash.start + 1 + slash.query.length
    const next = value.slice(0, slash.start) + insert + value.slice(end)
    const codeCaret = insert.startsWith('```') ? slash.start + 4 : slash.start + insert.length
    pendingCaret.current = codeCaret
    onChange(next)
    setSlash(null)
    area.current?.focus()
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    const { selectionStart, selectionEnd } = event.currentTarget
    const hasSelection = selectionStart !== selectionEnd
    if (!hasSelection && slash && matches.length) {
      if (event.key === 'ArrowDown') { event.preventDefault(); setActive((active + 1) % matches.length); return }
      if (event.key === 'ArrowUp') { event.preventDefault(); setActive((active - 1 + matches.length) % matches.length); return }
      if (event.key === 'Enter' || event.key === 'Tab') { event.preventDefault(); apply(matches[active]); return }
    }
    if (event.key === 'Escape') {
      if (slash) setSlash(null)
      else if (markdown) area.current?.blur()
      return
    }
    if (markdown && !hasSelection && event.key === 'Enter' && !event.shiftKey) {
      const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1
      const line = value.slice(lineStart, selectionStart)
      const list = line.match(/^(\s*)([-*] \[[ xX]\] |[-*] |(\d+)\. |> )(.*)$/)
      if (!list) return
      event.preventDefault()
      if (!list[4].trim()) {
        pendingCaret.current = lineStart
        onChange(value.slice(0, lineStart) + value.slice(selectionStart))
        return
      }
      const marker = list[3] ? `${Number(list[3]) + 1}. ` : list[2].replace(/\[[xX]\]/, '[ ]')
      const insert = `\n${list[1]}${marker}`
      pendingCaret.current = selectionStart + insert.length
      onChange(value.slice(0, selectionStart) + insert + value.slice(selectionStart))
    }
  }

  function toggleLine(line: number) {
    const lines = value.split('\n')
    lines[line] = /\[[xX]\]/.test(lines[line]) ? lines[line].replace(/\[[xX]\]/, '[ ]') : lines[line].replace('[ ]', '[x]')
    onChange(lines.join('\n'))
  }

  function togglePreview() {
    setPreview(!showRendered)
    setSlash(null)
  }

  const mode = markdown && (
    <button type="button" className="note-mode link-button" onClick={togglePreview}>
      {showRendered ? 'Edit Markdown' : 'Preview Markdown'}
    </button>
  )
  return (
    <div className="note-editor" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) { setEditing(false); setSlash(null) }
    }}>
      {!compact && mode}
      {showRendered ? (
        <div className="note-rendered">
          <MarkdownView text={value} backlinks={backlinks} math={math} onOpenDay={planner.openDay} onToggleLine={toggleLine} />
        </div>
      ) : (
        <div className="note-source">
          <textarea ref={area} aria-labelledby={labelledBy} placeholder={markdown && !compact ? `${placeholder} Type “/” for commands.` : placeholder} value={value}
            onFocus={() => setEditing(true)}
            onKeyDown={onKeyDown}
            onSelect={(event) => {
              const { selectionStart, selectionEnd } = event.currentTarget
              setCaret(selectionStart)
              if (selectionStart !== selectionEnd) setSlash(null)
            }}
            onChange={(event) => {
              const { value: next, selectionStart } = event.currentTarget
              setEditing(true)
              setCaret(selectionStart)
              onChange(next)
              detectSlash(next, selectionStart)
            }} />
          {!!chatLinks?.size && <ul aria-label="Referenced chats">
            {[...chatLinks].map(([href, label]) => <li key={href}><a href={href}>{label}</a></li>)}
          </ul>}
          <div ref={mirror} className="note-mirror" aria-hidden="true" />
          {slash && matches.length > 0 && (
            <div className="slash-menu" role="listbox" aria-label="Commands" style={{ top: slash.top, left: slash.left }} onMouseDown={(event) => event.preventDefault()}>
              <p className="slash-heading">Basic blocks</p>
              {matches.map((command, index) => (
                <button type="button" role="option" aria-selected={index === active} key={command.id} className="slash-item" data-active={index === active}
                  onMouseEnter={() => setActive(index)} onClick={() => apply(command)}>
                  <span className="slash-label">{command.label}</span><span className="slash-hint">{command.hint}</span>
                </button>
              ))}
            </div>
          )}
          {suggest && editing && !slash && (
            <Suggestions tasks={tasks} entries={entries} query={currentLine} date={day ?? dayKey(new Date())} onSelect={(text) => {
              const lines = value.split('\n')
              lines[lineIndex] = text
              onChange(lines.join('\n'))
            }} />
          )}
        </div>
      )}
      {compact && (mode || footer) && <div className="note-editor-footer">{mode}{footer}</div>}
    </div>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { MessageSquare, Search, SquarePen, X } from 'lucide-react'
import { usePlanner, usePluginData } from '../planner'
import { comboParts, useCombo, useShortcut, type ShortcutDef } from '../shortcuts'
import type { Chat } from './ai-chat'

export const CHAT_SEARCH: ShortcutDef = { id: 'chat-search', label: 'Search chats', default: 'Mod+K' }
const OPEN_EVENT = 'open-planner:chat-search'
export const openChatSearch = () => window.dispatchEvent(new Event(OPEN_EVENT))
export const useChatSearchHint = () => comboParts(useCombo(CHAT_SEARCH)).join(' ')

type Result = { chat: Chat; snippet?: string }

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function search(chats: Chat[], query: string): Result[] {
  const sorted = [...chats].sort((a, b) => b.updatedAt - a.updatedAt)
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return sorted.slice(0, 8).map((chat) => ({ chat }))
  const results: (Result & { rank: number })[] = []
  for (const chat of sorted) {
    const title = chat.title.toLowerCase()
    const titleHit = words.every((word) => title.includes(word))
    const message = chat.messages.find((turn) => { const text = turn.content.toLowerCase(); return words.every((word) => text.includes(word)) })
    if (!titleHit && !message) continue
    let snippet: string | undefined
    if (message && !titleHit) {
      const at = Math.max(0, message.content.toLowerCase().indexOf(words[0]) - 40)
      snippet = `${at ? '…' : ''}${message.content.slice(at, at + 120).replace(/\s+/g, ' ')}`
    }
    results.push({ chat, snippet, rank: titleHit ? 0 : 1 })
  }
  return results.sort((a, b) => a.rank - b.rank).slice(0, 30)
}

function Highlight({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return <>{text}</>
  const parts = text.split(new RegExp(`(${words.map(escape).join('|')})`, 'ig'))
  return <>{parts.map((part, index) => index % 2 ? <mark key={index}>{part}</mark> : part)}</>
}

/** A command-palette style search over every chat, opened from the sidebar or with a keyboard shortcut. */
export function ChatSearchPalette() {
  const planner = usePlanner()
  const [chats] = usePluginData<Chat[]>('ai-chat', 'chats', [])
  const [open, setOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const returnTo = useRef<Element | null>(null)
  const results = useMemo(() => search(chats, query), [chats, query])
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const rows = [...(words.length ? [] : [null]), ...results]

  function show() {
    if (open) return
    returnTo.current = document.activeElement
    setQuery(''); setIndex(0); setClosing(false); setOpen(true)
  }
  function hide(restore = true) {
    setClosing(true)
    window.setTimeout(() => {
      setOpen(false); setClosing(false)
      if (restore && returnTo.current instanceof HTMLElement) returnTo.current.focus()
    }, 130)
  }
  function choose(row: Result | null | undefined) {
    if (!row && row !== null) return
    hide(false)
    planner.navigate('chat', row?.chat.id)
  }

  useShortcut(CHAT_SEARCH, () => open ? hide() : show())
  useEffect(() => {
    window.addEventListener(OPEN_EVENT, show)
    return () => window.removeEventListener(OPEN_EVENT, show)
  })
  useEffect(() => { if (open) input.current?.focus() }, [open])
  useEffect(() => { setIndex(0) }, [query])
  useEffect(() => { list.current?.querySelector('[data-active=true]')?.scrollIntoView({ block: 'nearest' }) }, [index, open])

  if (!open) return null
  return (
    <div className="palette-backdrop" data-closing={closing} onMouseDown={(event) => { if (event.target === event.currentTarget) hide() }}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Search chats"
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); hide() }
          else if (event.key === 'ArrowDown') { event.preventDefault(); setIndex((current) => Math.min(rows.length - 1, current + 1)) }
          else if (event.key === 'ArrowUp') { event.preventDefault(); setIndex((current) => Math.max(0, current - 1)) }
          else if (event.key === 'Enter') { event.preventDefault(); choose(rows[index]) }
          else if (event.key === 'Tab') event.preventDefault()
        }}>
        <div className="palette-search">
          <Search size={18} aria-hidden="true" />
          <input ref={input} value={query} placeholder="Search chats…" aria-label="Search chats" autoComplete="off" spellCheck={false}
            role="combobox" aria-expanded="true" aria-controls="palette-results" onChange={(event) => setQuery(event.target.value)} />
          <button type="button" className="icon-button" aria-label="Close" onClick={() => hide()}><X size={18} /></button>
        </div>
        <ul id="palette-results" ref={list} role="listbox" className="palette-list">
          {!words.length && <li className="palette-heading" role="presentation">Recent chats</li>}
          {words.length > 0 && results.length > 0 && <li className="palette-heading" role="presentation">Results</li>}
          {rows.map((row, position) => (
            <li key={row?.chat.id ?? 'new'} role="option" aria-selected={position === index}>
              <button type="button" className="palette-item" tabIndex={-1} data-active={position === index}
                onMouseMove={() => setIndex(position)} onClick={() => choose(row)}>
                {row ? <MessageSquare size={18} aria-hidden="true" /> : <SquarePen size={18} aria-hidden="true" />}
                <span className="palette-item-text">
                  <span className="palette-item-title">{row ? <Highlight text={row.chat.title} words={words} /> : 'New chat'}</span>
                  {row?.snippet && <span className="palette-item-snippet"><Highlight text={row.snippet} words={words} /></span>}
                </span>
              </button>
            </li>
          ))}
          {words.length > 0 && !results.length && <li className="palette-empty" role="presentation">No chats match “{query.trim()}”.</li>}
          {!words.length && !chats.length && <li className="palette-empty" role="presentation">Your chats will show up here.</li>}
        </ul>
      </div>
    </div>
  )
}

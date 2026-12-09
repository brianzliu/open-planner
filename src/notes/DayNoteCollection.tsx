import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { noteMarkdown, notesForDay, type DayNote } from '../model'
import { addDayNote, deleteDayNote, setNotes, updateDayNote, useEnabledPlugins, useEntries } from '../planner'
import { askConfirm, Menu, MenuItem } from '../ui'
import { readChatLink } from './chat-links'
import { MarkdownView } from './Markdown'
import { NoteEditor } from './NoteEditor'

const noteTime = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

function NoteCard({ day, note, markdown, math, justSaved }: { day: string; note: DayNote; markdown: boolean; math: boolean; justSaved: boolean }) {
  const text = noteMarkdown(note)
  const raw = text.trim()
  const firstLine = note.text.trim().split('\n', 1)[0]
  const chat = readChatLink(firstLine.trim())
  const preview = chat ? raw.replace(firstLine, () => chat.label) : raw
  const [open, setOpen] = useState(false)
  const [overflowing, setOverflowing] = useState(false)
  const body = useRef<HTMLDivElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const lastClick = useRef<Event | null>(null)
  const lastFocus = useRef<EventTarget | null>(null)
  const exitFrame = useRef(0)
  const previewId = useId()
  const bodyId = useId()

  useLayoutEffect(() => {
    const clip = viewport.current
    const inner = content.current
    if (!clip || !inner) return
    const measure = () => setOverflowing(clip.scrollHeight > clip.clientHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(clip)
    observer.observe(inner)
    return () => observer.disconnect()
  }, [open])

  useLayoutEffect(() => {
    if (open) body.current?.focus({ preventScroll: true })
  }, [open])

  useEffect(() => {
    if (!open) return
    function dismissOnOutsideClick(event: MouseEvent) {
      // Wait until the click is delivered so another card can open before this one shrinks.
      // React reports clicks in formatting popovers even though their DOM is outside the card.
      cancelAnimationFrame(exitFrame.current)
      exitFrame.current = requestAnimationFrame(() => {
        if (lastClick.current !== event) setOpen(false)
      })
    }
    document.addEventListener('click', dismissOnOutsideClick, true)
    return () => {
      document.removeEventListener('click', dismissOnOutsideClick, true)
      cancelAnimationFrame(exitFrame.current)
    }
  }, [open])

  const time = note.createdAt === undefined ? null : (
    <time dateTime={new Date(note.createdAt).toISOString()}>{noteTime.format(note.createdAt)}</time>
  )
  const actions = (
    <div className="day-note-meta">
      {chat && <a className="day-note-chat" href={chat.href}>Open chat</a>}
      {time}
      <Menu label="Note actions" align="end" className="icon-button" trigger={<MoreHorizontal size={16} aria-hidden="true" />}>
        {(close) => <MenuItem onClick={async () => {
          close()
          if (await askConfirm({ title: 'Delete note?', action: 'Delete note', danger: true })) deleteDayNote(day, note.id)
        }}>Delete note</MenuItem>}
      </Menu>
    </div>
  )

  return (
    <li className="day-note" data-just-saved={justSaved}
      onClickCapture={(event) => { lastClick.current = event.nativeEvent }}
      onFocusCapture={(event) => { lastFocus.current = event.target }}
      onKeyDownCapture={(event) => {
        if (!open || event.key !== 'Tab') return
        cancelAnimationFrame(exitFrame.current)
        exitFrame.current = requestAnimationFrame(() => {
          if (lastFocus.current !== document.activeElement) setOpen(false)
        })
      }}>
      {open ? (
        <div ref={body} className="day-note-body" tabIndex={-1} role="group" aria-labelledby={bodyId}>
          <span className="visually-hidden" id={bodyId}>Note body</span>
          <NoteEditor labelledBy={bodyId} day={day} suggest compact footer={actions} value={text} placeholder="Write a note…"
            onChange={(next) => updateDayNote(day, note.id, next)} />
        </div>
      ) : (
        <>
          <button type="button" className="day-note-toggle" onClick={() => setOpen(true)}
            aria-label={overflowing ? 'Show full note' : 'Edit note'} aria-describedby={previewId} />
          <span className="visually-hidden" id={previewId}>{preview.slice(0, 160)}</span>
          <div className="day-note-body">
            <div ref={viewport} className="day-note-clip" data-overflow={overflowing} inert>
              <div ref={content} className="day-note-preview">
                {markdown ? <MarkdownView text={raw} backlinks={false} math={math} /> : preview}
              </div>
            </div>
            <div className="note-editor-footer">{actions}</div>
          </div>
        </>
      )}
    </li>
  )
}

export function DayNoteCollection({ day, tiled = false }: { day: string; tiled?: boolean }) {
  const entry = useEntries()[day]
  const plugins = useEnabledPlugins()
  const markdown = plugins.some((plugin) => plugin.id === 'rich-text' || plugin.id === 'markdown')
  const math = plugins.some((plugin) => plugin.id === 'latex')
  const notes = tiled ? notesForDay(entry) : entry?.cards ?? []
  const [composingId, setComposingId] = useState<string>()
  const [recentlySavedNoteId, setRecentlySavedNoteId] = useState<string>()
  const [draft, setDraft] = useState('')
  const [focused, setFocused] = useState(false)
  const [session, setSession] = useState(0)
  const draftId = useRef<string | undefined>(undefined)
  const lastFocus = useRef<EventTarget | null>(null)
  const blurFrame = useRef(0)
  const cards = notes.filter((note) => note.id !== composingId)
  const headingId = useId()
  const composerId = useId()

  useEffect(() => () => cancelAnimationFrame(blurFrame.current), [])

  function saveDraft(text: string) {
    setDraft(text)
    const id = draftId.current
    if (!text.trim()) {
      if (id) {
        deleteDayNote(day, id)
        draftId.current = undefined
        setComposingId(undefined)
      }
    } else if (id) {
      updateDayNote(day, id, text)
    } else {
      const note = addDayNote(day, text)
      draftId.current = note.id
      setComposingId(note.id)
    }
  }

  function finishDraft() {
    setRecentlySavedNoteId(draftId.current)
    draftId.current = undefined
    lastFocus.current = null
    setComposingId(undefined)
    setDraft('')
    setFocused(false)
    setSession((current) => current + 1)
  }

  return (
    <section className="work-panel notes-panel" aria-labelledby={headingId}>
      <h2 id={headingId} className="section-label day-note-heading">Notes</h2>
      {tiled ? (
        <div className="day-note-composer" data-focused={focused}
          onFocusCapture={(event) => {
            lastFocus.current = event.target
            setFocused(true)
          }}
          onBlurCapture={() => {
            // Formatting popovers live in portals. React still reports their focus to this composer.
            cancelAnimationFrame(blurFrame.current)
            blurFrame.current = requestAnimationFrame(() => {
              if (lastFocus.current !== document.activeElement) finishDraft()
            })
          }}>
          <span className="visually-hidden" id={composerId}>Write a note</span>
          <NoteEditor key={session} labelledBy={composerId} day={day} suggest compact value={draft}
            placeholder="Write a note…" onChange={saveDraft} />
        </div>
      ) : (
        <NoteEditor labelledBy={headingId} day={day} suggest value={noteMarkdown({ title: entry?.notesTitle, text: entry?.notes ?? '' })}
          placeholder="Write anything…" onChange={(text) => setNotes(day, text)} />
      )}
      {cards.length > 0 && <ul className="day-note-collection">
        {cards.map((note) => <NoteCard key={note.id} day={day} note={note} markdown={markdown} math={math}
          justSaved={note.id === recentlySavedNoteId} />)}
      </ul>}
    </section>
  )
}

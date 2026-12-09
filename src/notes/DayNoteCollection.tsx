import { useId, useLayoutEffect, useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { notesForDay, type DayNote } from '../model'
import { addDayNote, deleteDayNote, setNotes, updateDayNote, useEntries } from '../planner'
import { askConfirm } from '../ui'
import { readChatLink } from './chat-links'
import { NoteEditor } from './NoteEditor'

const noteTime = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

function noteSummary(note: DayNote) {
  const text = note.text.trim()
  const [firstLine, ...rest] = text.split('\n')
  const chat = readChatLink(firstLine.trim())
  const heading = firstLine.match(/^#{1,6}\s+(.+)$/)
  const explicitTitle = note.title.trim()
  const title = explicitTitle || heading?.[1] || chat?.label || firstLine || 'Untitled note'
  const preview = (explicitTitle && !chat ? text : rest.join('\n')).trim()
  return { title, preview, chat }
}

function NoteCard({ day, note }: { day: string; note: DayNote }) {
  const { title, preview, chat } = noteSummary(note)
  const [open, setOpen] = useState(false)
  const [overflowing, setOverflowing] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const viewport = useRef<HTMLSpanElement>(null)
  const content = useRef<HTMLSpanElement>(null)
  const titleInput = useRef<HTMLInputElement>(null)
  const restoreFocus = useRef(false)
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
    if (open) titleInput.current?.focus({ preventScroll: true })
    else if (restoreFocus.current) {
      toggle.current?.focus()
      restoreFocus.current = false
    }
  }, [open])

  const time = note.createdAt === undefined ? null : (
    <time dateTime={new Date(note.createdAt).toISOString()}>{noteTime.format(note.createdAt)}</time>
  )

  return (
    <li className="day-note">
      {open ? (
        <div className="day-note-body">
          <div className="day-note-header">
            <input ref={titleInput} className="day-note-title-input" aria-label="Note title" placeholder="Untitled note" value={note.title}
              onChange={(event) => updateDayNote(day, note.id, { title: event.target.value })} />
            {time}
            <button type="button" className="icon-button" aria-label="Delete note" title="Delete note"
              onClick={async () => {
                if (await askConfirm({ title: 'Delete note?', body: title, action: 'Delete note', danger: true })) deleteDayNote(day, note.id)
              }}><Trash2 size={15} /></button>
            <button type="button" className="button" onClick={() => {
              restoreFocus.current = true
              setOpen(false)
            }}>Done</button>
          </div>
          <span className="visually-hidden" id={bodyId}>Note body</span>
          <NoteEditor labelledBy={bodyId} day={day} suggest value={note.text} placeholder="Write a note…"
            onChange={(text) => updateDayNote(day, note.id, { text })} />
        </div>
      ) : (
        <button ref={toggle} type="button" className="day-note-toggle" onClick={() => setOpen(true)}
          aria-label={`${overflowing ? 'Show full note' : 'Edit note'}: ${title}`}
          aria-describedby={preview && !overflowing ? previewId : undefined}>
          <span ref={viewport} className="day-note-clip" data-overflow={overflowing}>
            <span ref={content} className="day-note-content">
              {time}
              <span className="day-note-name">{title}</span>
              {preview && <span id={previewId} className="day-note-preview">{preview}</span>}
            </span>
          </span>
        </button>
      )}
      {chat && <a className="day-note-chat" href={chat.href}>{chat.label}</a>}
    </li>
  )
}

export function DayNoteCollection({ day, tiled = false }: { day: string; tiled?: boolean }) {
  const entry = useEntries()[day]
  const notes = tiled ? notesForDay(entry) : entry?.cards ?? []
  const [composingId, setComposingId] = useState<string>()
  const [draft, setDraft] = useState('')
  const composing = notes.find((note) => note.id === composingId)
  const cards = notes.filter((note) => note.id !== composingId)
  const headingId = useId()

  function saveDraft(text: string) {
    if (!text.trim() && !composing?.title) {
      if (composing) deleteDayNote(day, composing.id)
      setComposingId(undefined)
      setDraft(text)
    } else if (composing) {
      updateDayNote(day, composing.id, { text })
    } else {
      setComposingId(addDayNote(day, { text }).id)
      setDraft('')
    }
  }

  return (
    <section className="work-panel notes-panel" aria-labelledby={headingId}>
      <header className="day-note-header">
        <h2 id={headingId} className="section-label">Notes</h2>
      </header>
      {tiled ? (
        <textarea className="day-note-composer" aria-label="Write a note" placeholder="Write a note…"
          value={composing?.text ?? draft} onChange={(event) => saveDraft(event.target.value)}
          onBlur={() => {
            setComposingId(undefined)
            setDraft('')
          }} />
      ) : <>
        {entry?.notesTitle && <h3>{entry.notesTitle}</h3>}
        <NoteEditor labelledBy={headingId} day={day} suggest value={entry?.notes ?? ''}
          placeholder="Write anything…" onChange={(text) => setNotes(day, text)} />
      </>}
      {cards.length > 0 && <ul className="day-note-collection">
        {cards.map((note) => <NoteCard key={note.id} day={day} note={note} />)}
      </ul>}
    </section>
  )
}

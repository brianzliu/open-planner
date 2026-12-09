import { useEffect, useId, useRef, useState } from 'react'
import { ChevronRight, Plus, Trash2 } from 'lucide-react'
import { notesForDay, type DayNote } from '../model'
import { addDayNote, deleteDayNote, setNotes, updateDayNote, useEntries } from '../planner'
import { askConfirm } from '../ui'
import { readChatLink } from './chat-links'
import { NoteEditor } from './NoteEditor'

const noteTime = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

function noteSummary(note: DayNote) {
  const lines = note.text.split('\n').map((line) => line.trim()).filter(Boolean)
  const chat = readChatLink(lines[0] ?? '')
  const heading = lines[0]?.match(/^#{1,6}\s+(.+)$/)
  const title = note.title.trim() || heading?.[1] || chat?.label || lines[0] || 'Untitled note'
  const preview = (note.title.trim() ? lines : lines.slice(1)).join(' ')
  return { title, preview, chat }
}

function NoteSection({ day, note, open, fresh, onToggle }: { day: string; note: DayNote; open: boolean; fresh: boolean; onToggle: () => void }) {
  const { title, preview, chat } = noteSummary(note)
  const title_ = useRef<HTMLInputElement>(null)
  const bodyId = useId()
  const panelId = useId()
  useEffect(() => { if (open && fresh) title_.current?.focus() }, [open, fresh])
  return (
    <li className="day-note" data-open={open}>
      <div className="day-note-row">
        <button type="button" className="day-note-toggle" onClick={onToggle} aria-expanded={open} aria-controls={open ? panelId : undefined}>
          <ChevronRight size={15} className="day-note-chevron" aria-hidden="true" />
          <span className="day-note-name">{title}</span>
          {!open && !chat && preview && <span className="day-note-preview">{preview}</span>}
          {note.createdAt !== undefined && <time dateTime={new Date(note.createdAt).toISOString()}>{noteTime.format(note.createdAt)}</time>}
        </button>
        {chat && <a className="day-note-chat" href={chat.href}>{chat.label}</a>}
      </div>
      {open && (
        <div id={panelId} className="day-note-body">
          <div className="day-note-header">
            <input ref={title_} className="day-note-title-input" aria-label="Note title" placeholder="Untitled note" value={note.title}
              onChange={(event) => updateDayNote(day, note.id, { title: event.target.value })} />
            <button type="button" className="icon-button" aria-label="Delete note" title="Delete note"
              onClick={async () => {
                if (await askConfirm({ title: 'Delete note?', body: title, action: 'Delete note', danger: true })) deleteDayNote(day, note.id)
              }}><Trash2 size={15} /></button>
          </div>
          <span className="visually-hidden" id={bodyId}>Note body</span>
          <NoteEditor labelledBy={bodyId} day={day} suggest value={note.text} placeholder="Write a note…"
            onChange={(text) => updateDayNote(day, note.id, { text })} />
        </div>
      )}
    </li>
  )
}

export function DayNoteCollection({ day, tiled = false }: { day: string; tiled?: boolean }) {
  const entry = useEntries()[day]
  const notes = tiled ? notesForDay(entry) : entry?.cards ?? []
  const [open, setOpen] = useState<string[]>([])
  const [fresh, setFresh] = useState<string>()
  const headingId = useId()
  const toggle = (id: string) => setOpen((ids) => ids.includes(id) ? ids.filter((current) => current !== id) : [...ids, id])

  return (
    <section className="work-panel notes-panel" aria-labelledby={headingId}>
      <header className="day-note-header">
        <h2 id={headingId} className="section-label">Notes</h2>
        {tiled && <button type="button" className="button button-outline" onClick={() => { const note = addDayNote(day); setFresh(note.id); setOpen((ids) => [...ids, note.id]) }}>
          <Plus size={15} aria-hidden="true" /> New note
        </button>}
      </header>
      {!tiled && <>
        {entry?.notesTitle && <h3>{entry.notesTitle}</h3>}
        <NoteEditor labelledBy={headingId} day={day} suggest value={entry?.notes ?? ''}
          placeholder="Write anything…" onChange={(text) => setNotes(day, text)} />
      </>}
      {notes.length > 0 && <ul className="day-note-collection">
        {notes.map((note) => <NoteSection key={note.id} day={day} note={note} open={open.includes(note.id)} fresh={note.id === fresh} onToggle={() => toggle(note.id)} />)}
      </ul>}
      {tiled && !notes.length && <p className="day-note-empty">No notes yet.</p>}
    </section>
  )
}

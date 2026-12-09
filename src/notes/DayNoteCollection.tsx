import { useEffect, useId, useRef, useState } from 'react'
import { FileText, Plus, Trash2 } from 'lucide-react'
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

function NoteTile({ note, open, onOpen, editorId }: { note: DayNote; open: boolean; onOpen: () => void; editorId: string }) {
  const { title, preview, chat } = noteSummary(note)
  return (
    <li className="day-note-tile" data-open={open}>
      <button type="button" className="day-note-tile-button" onClick={onOpen} aria-expanded={open} aria-controls={open ? editorId : undefined}>
        <span className="day-note-tile-title"><FileText size={15} aria-hidden="true" /><span>{title}</span></span>
        {!chat && preview && <span className="day-note-preview">{preview}</span>}
        {note.createdAt !== undefined && <time dateTime={new Date(note.createdAt).toISOString()}>{noteTime.format(note.createdAt)}</time>}
      </button>
      {chat && <a className="day-note-chat" href={chat.href}>{chat.label}</a>}
    </li>
  )
}

function NoteDetails({ day, note, id, onClose }: { day: string; note: DayNote; id: string; onClose: () => void }) {
  const title = useRef<HTMLInputElement>(null)
  const bodyId = useId()
  useEffect(() => { title.current?.focus() }, [])
  return (
    <div id={id} className="day-note-details">
      <div className="day-note-header">
        <input ref={title} className="day-note-title-input" aria-label="Note title" placeholder="Untitled note" value={note.title}
          onChange={(event) => updateDayNote(day, note.id, { title: event.target.value })} />
        <button type="button" className="icon-button" aria-label="Delete note" title="Delete note"
          onClick={async () => {
            if (await askConfirm({ title: 'Delete note?', body: noteSummary(note).title, action: 'Delete note', danger: true })) {
              deleteDayNote(day, note.id)
              onClose()
            }
          }}><Trash2 size={15} /></button>
        <button type="button" className="button" onClick={onClose}>Done</button>
      </div>
      <span className="visually-hidden" id={bodyId}>Note body</span>
      <NoteEditor labelledBy={bodyId} day={day} suggest value={note.text} placeholder="Write a note…"
        onChange={(text) => updateDayNote(day, note.id, { text })} />
    </div>
  )
}

export function DayNoteCollection({ day, tiled = false }: { day: string; tiled?: boolean }) {
  const entry = useEntries()[day]
  const notes = tiled ? notesForDay(entry) : entry?.cards ?? []
  const [activeId, setActiveId] = useState<string>()
  const active = notes.find((note) => note.id === activeId)
  const headingId = useId()
  const editorId = useId()

  return (
    <section className="work-panel notes-panel" aria-labelledby={headingId}>
      <header className="day-note-header">
        <h2 id={headingId} className="section-label">Notes</h2>
        {tiled && <button type="button" className="button button-outline" onClick={() => setActiveId(addDayNote(day).id)}>
          <Plus size={15} aria-hidden="true" /> New note
        </button>}
      </header>
      {!tiled && <>
        {entry?.notesTitle && <h3>{entry.notesTitle}</h3>}
        <NoteEditor labelledBy={headingId} day={day} suggest value={entry?.notes ?? ''}
          placeholder="Write anything…" onChange={(text) => setNotes(day, text)} />
      </>}
      {active && <NoteDetails key={active.id} day={day} note={active} id={editorId} onClose={() => setActiveId(undefined)} />}
      {notes.length > 0 && <ul className="day-note-collection" data-tiled={tiled}>
        {notes.map((note) => <NoteTile key={note.id} note={note} open={note.id === activeId} editorId={editorId}
          onOpen={() => setActiveId(note.id === activeId ? undefined : note.id)} />)}
      </ul>}
      {tiled && !notes.length && <p className="day-note-empty">No notes yet.</p>}
    </section>
  )
}

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { AlignLeft, Check, ChevronDown, Clock3, Lock, MapPin, Target, Trash2 } from 'lucide-react'
import { dateFromDay, dayKey, shiftDay, type EventDraft, type PlannerEvent } from './model'
import { atMinute, timeOfDay } from './calendar-dates'
import type { CalendarSource, EditorState } from './Calendar'
import { DatePicker, TimePicker } from './pickers'
import { Menu, MenuItem, Toggle } from './ui'

type Fields = {
  title: string; allDay: boolean; day: string; endDay: string; startMinute: number; endMinute: number
  location: string; description: string; calendarId: string; block: boolean
}

const WIDTH = 340

function fieldsOf(draft: EventDraft): Fields {
  const common = { title: draft.title, location: draft.location ?? '', description: draft.description ?? '', calendarId: draft.calendarId ?? 'local', block: !!draft.block }
  if (draft.allDay) return { ...common, allDay: true, day: draft.start, endDay: shiftDay(draft.end, -1), startMinute: 9 * 60, endMinute: 10 * 60 }
  const start = new Date(draft.start)
  const day = dayKey(start)
  const endMinute = Math.round((new Date(draft.end).getTime() - dateFromDay(day).getTime()) / 60000)
  return { ...common, allDay: false, day, endDay: day, startMinute: timeOfDay(start), endMinute }
}

function draftOf(fields: Fields, base: EventDraft): EventDraft {
  const times = fields.allDay
    ? { start: fields.day, end: shiftDay(fields.endDay < fields.day ? fields.day : fields.endDay, 1) }
    : { start: atMinute(dateFromDay(fields.day), fields.startMinute).toISOString(), end: atMinute(dateFromDay(fields.day), fields.endMinute).toISOString() }
  const block = fields.block && !fields.allDay && fields.calendarId === 'local'
  return {
    ...base, ...times, allDay: fields.allDay, title: fields.title.trim() || (block ? 'Focus block' : ''),
    location: fields.location || undefined, description: fields.description || undefined, calendarId: fields.calendarId,
    block: block || undefined, timeZone: fields.allDay ? undefined : base.timeZone, endTimeZone: fields.allDay ? undefined : base.endTimeZone,
  }
}

function same(a: EventDraft, b: EventDraft) {
  const keys: (keyof EventDraft)[] = ['title', 'start', 'end', 'allDay', 'location', 'description', 'calendarId', 'block']
  return keys.every((key) => (a[key] || undefined) === (b[key] || undefined))
}

/** An Apple Calendar–style editor beside the event. Changes save when it closes. */
export function EventPopover({ state, calendars, allowBlocks, done, actions, onToggleTask, onChange, onSave, onDelete, onClose }: {
  state: EditorState; calendars: CalendarSource[]; allowBlocks?: boolean; done: boolean; actions?: ReactNode
  onToggleTask?: (taskId: string) => void; onChange: (draft: EventDraft) => void
  onSave: (draft: EventDraft, existing?: PlannerEvent) => Promise<void>; onDelete: (event: PlannerEvent) => void; onClose: () => void
}) {
  const { draft, existing } = state
  const [fields, setFields] = useState(() => fieldsOf(draft))
  const [error, setError] = useState('')
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' })
  const panel = useRef<HTMLDivElement>(null)
  const committing = useRef(false)
  const readOnly = !!existing?.readOnly
  const next = draftOf(fields, draft)
  const nextRef = useRef(next)
  nextRef.current = next
  const writable = calendars.filter((calendar) => calendar.writable)
  const calendar = calendars.find((current) => current.id === fields.calendarId)
  const set = (patch: Partial<Fields>) => setFields((current) => ({ ...current, ...patch }))

  useEffect(() => { if (!existing) onChange(next) }, [JSON.stringify(next)]) // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    function place() {
      const anchor = document.querySelector(existing ? `[data-event-key="${CSS.escape(state.key)}"]` : '.planner-event[data-ghost=true]')
      const own = panel.current?.getBoundingClientRect()
      if (!own) return
      const box = anchor?.getBoundingClientRect()
      if (!box) { setStyle({ top: Math.max(16, (window.innerHeight - own.height) / 2), left: (window.innerWidth - WIDTH) / 2 }); return }
      const right = box.right + 10 + WIDTH <= window.innerWidth - 8
      const left = right ? box.right + 10 : Math.max(8, box.left - 10 - WIDTH)
      const top = Math.max(8, Math.min(box.top, window.innerHeight - own.height - 8))
      setStyle({ top, left })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true) }
  }, [existing, state.key, fields.allDay])

  async function commit() {
    if (committing.current) return
    const result = nextRef.current
    if (readOnly || (!existing && !result.title.trim()) || (existing && same(result, draft))) { onClose(); return }
    if (!result.allDay && new Date(result.end) <= new Date(result.start)) { setError('The end must follow the start.'); return }
    committing.current = true
    try {
      await onSave(result, existing)
      onClose()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save this event.')
    } finally {
      committing.current = false
    }
  }
  const commitRef = useRef(commit)
  commitRef.current = commit

  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      const target = event.target as HTMLElement
      if (panel.current?.contains(target) || target.closest?.('.popover, .menu-popover')) return
      void commitRef.current()
    }
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented) void commitRef.current() }
    document.addEventListener('pointerdown', onPointer, true)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onPointer, true); document.removeEventListener('keydown', onKey) }
  }, [])

  function setStart(minute: number) {
    const length = fields.endMinute - fields.startMinute
    set({ startMinute: minute, endMinute: minute + length })
  }

  function setAllDay(allDay: boolean) {
    set(allDay ? { allDay, endDay: fields.day } : { allDay, startMinute: 9 * 60, endMinute: 10 * 60 })
  }

  const days = Math.floor(fields.endMinute / 1440)
  return (
    <div className="event-popover" ref={panel} style={{ ...style, width: WIDTH }} role="dialog" aria-label={existing ? 'Event details' : 'New event'}
      onPointerDown={(event) => event.stopPropagation()}>
      <div className="event-popover-title">
        {draft.taskId && (
          <button type="button" className="event-toggle event-toggle-large" aria-pressed={done} aria-label={done ? 'Mark as not done' : 'Mark as done'}
            onClick={() => onToggleTask?.(draft.taskId!)}>{done && <Check size={12} strokeWidth={3} />}</button>
        )}
        <input autoFocus={!existing} value={fields.title} readOnly={readOnly} aria-label="Title"
          placeholder={fields.block ? 'Focus block' : 'New event'} onChange={(event) => set({ title: event.target.value })}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void commit() } }} />
      </div>
      {allowBlocks && !readOnly && !fields.allDay && !draft.taskId && fields.calendarId === 'local' && (
        <div className="event-kind" role="group" aria-label="Kind">
          <button type="button" aria-pressed={!fields.block} onClick={() => set({ block: false })}>Event</button>
          <button type="button" aria-pressed={fields.block} onClick={() => set({ block: true })}><Target size={13} /> Focus block</button>
        </div>
      )}
      <div className="event-row">
        <Clock3 size={15} className="event-row-icon" />
        {readOnly ? <span>{timeText(next)}</span> : (
          <div className="event-when">
            <DatePicker label="Starts" value={fields.day} clearable={false} onChange={(day) => day && set({ day, endDay: fields.endDay < day ? day : fields.endDay })} />
            {fields.allDay ? <>
              <span className="muted">–</span>
              <DatePicker label="Ends" value={fields.endDay} clearable={false} onChange={(day) => day && set({ endDay: day < fields.day ? fields.day : day })} />
            </> : <>
              <TimePicker label="Start time" value={fields.startMinute} onChange={setStart} />
              <span className="muted">–</span>
              <TimePicker label="End time" value={fields.endMinute} from={fields.startMinute} onChange={(endMinute) => set({ endMinute })} />
              {days > 0 && <span className="muted">+{days}d</span>}
            </>}
          </div>
        )}
      </div>
      {!readOnly && (
        <label className="event-row event-allday">
          <span className="event-row-icon" />
          <span>All day</span>
          <Toggle checked={fields.allDay} label="All day" onChange={setAllDay} />
        </label>
      )}
      {(writable.length > 1 || existing) && (
        <div className="event-row">
          <span className="event-row-icon"><span className="calendar-dot" style={calendar?.color ? { background: calendar.color } : undefined} /></span>
          {!existing && writable.length > 1 ? (
            <Menu label="Calendar" className="event-select" trigger={<>{calendar?.name ?? 'Calendar'} <ChevronDown size={13} /></>}>
              {(close) => writable.map((option) => (
                <MenuItem key={option.id} active={option.id === fields.calendarId} onClick={() => { set({ calendarId: option.id }); close() }}>
                  <span className="calendar-dot" style={option.color ? { background: option.color } : undefined} /> {option.name}
                </MenuItem>
              ))}
            </Menu>
          ) : <span className="muted">{existing?.calendarName ?? calendar?.name ?? 'Local calendar'}</span>}
          {readOnly && <Lock size={13} className="muted" aria-label="Read-only" />}
        </div>
      )}
      {(!readOnly || fields.location) && (
        <div className="event-row">
          <MapPin size={15} className="event-row-icon" />
          <input className="event-input" placeholder="Location" value={fields.location} readOnly={readOnly} aria-label="Location" onChange={(event) => set({ location: event.target.value })} />
        </div>
      )}
      {(!readOnly || fields.description) && (
        <div className="event-row event-row-top">
          <AlignLeft size={15} className="event-row-icon" />
          <textarea className="event-input" placeholder="Notes" rows={1} value={fields.description} readOnly={readOnly} aria-label="Notes" onChange={(event) => set({ description: event.target.value })} />
        </div>
      )}
      {actions && <div className="event-actions">{actions}</div>}
      {existing?.recurringEventId && !readOnly && <p className="event-note">Changes apply to this occurrence.</p>}
      {error && <p className="event-error" role="alert">{error}</p>}
      {existing && !readOnly && (
        <div className="event-footer">
          <button type="button" className="icon-button event-delete" aria-label="Delete event" title="Delete (⌫)" onClick={() => onDelete(existing)}><Trash2 size={15} /></button>
        </div>
      )}
    </div>
  )
}

const timeFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

function timeText(draft: EventDraft) {
  if (draft.allDay) {
    const last = shiftDay(draft.end, -1)
    return last === draft.start ? dayFormat.format(dateFromDay(draft.start)) : dayFormat.formatRange(dateFromDay(draft.start), dateFromDay(last))
  }
  return timeFormat.formatRange(new Date(draft.start), new Date(draft.end))
}

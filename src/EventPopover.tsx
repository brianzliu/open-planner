import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import {
  AlignLeft, ArrowRight, Bell, Check, ChevronDown, Clock3, Copy, ExternalLink, Globe, Link2, Lock, MapPin, MoreHorizontal, Repeat,
  Target, Trash2, Undo2, User, Video, X,
} from 'lucide-react'
import { dateFromDay, formatMinutes, shiftDay, type Attendee, type EventDraft, type PlannerEvent } from './model'
import type { CalendarSource, EditorState } from './Calendar'
import { DatePicker, Popover, TimePicker } from './pickers'
import { Menu, MenuItem, Toggle } from './ui'
import { allZones, fromWallClock, LOCAL_ZONE, wallClock, zoneLabel } from './timezones'
import { repeatIndex, repeatLabel, repeatOptions } from './repeat'
import { GOOGLE_EVENT_COLORS } from './google'
import { askForReminders } from './reminders'

type Fields = { title: string; allDay: boolean; day: string; endDay: string; startMinute: number; endMinute: number; zone: string }
type Meta = Pick<EventDraft, 'location' | 'description' | 'calendarId' | 'block' | 'recurrence' | 'attendees' | 'conference' | 'addConference' | 'links' | 'free' | 'visibility' | 'reminders' | 'color'>

const WIDTH = 340
const COMPARED: (keyof EventDraft)[] = ['title', 'start', 'end', 'allDay', 'location', 'description', 'calendarId', 'block', 'recurrence', 'attendees', 'conference', 'addConference', 'links', 'free', 'visibility', 'reminders', 'color', 'timeZone']
const REMINDER_CHOICES = [0, 5, 10, 15, 30, 60, 120, 1440]
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function fieldsOf(draft: EventDraft): Fields {
  const zone = draft.timeZone ?? LOCAL_ZONE
  if (draft.allDay) return { title: draft.title, zone, allDay: true, day: draft.start, endDay: shiftDay(draft.end, -1), startMinute: 9 * 60, endMinute: 10 * 60 }
  const start = wallClock(new Date(draft.start), zone)
  const end = wallClock(new Date(draft.end), zone)
  const days = Math.round((dateFromDay(end.day).getTime() - dateFromDay(start.day).getTime()) / 86_400_000)
  return { title: draft.title, zone, allDay: false, day: start.day, endDay: start.day, startMinute: start.minute, endMinute: days * 1440 + end.minute }
}

function metaOf(draft: EventDraft): Meta {
  const { location, description, calendarId = 'local', block, recurrence, attendees, conference, addConference, links, free, visibility, reminders, color } = draft
  return { location, description, calendarId, block, recurrence, attendees, conference, addConference, links, free, visibility, reminders, color }
}

function draftOf(fields: Fields, meta: Meta, base: EventDraft): EventDraft {
  const zoneChanged = fields.zone !== (base.timeZone ?? LOCAL_ZONE)
  const times = fields.allDay
    ? { start: fields.day, end: shiftDay(fields.endDay < fields.day ? fields.day : fields.endDay, 1), timeZone: undefined, endTimeZone: undefined }
    : {
      start: fromWallClock(fields.day, fields.startMinute, fields.zone).toISOString(),
      end: fromWallClock(fields.day, fields.endMinute, fields.zone).toISOString(),
      timeZone: zoneChanged ? fields.zone : base.timeZone,
      endTimeZone: zoneChanged ? fields.zone : base.endTimeZone,
    }
  const block = !!meta.block && !fields.allDay && meta.calendarId === 'local'
  return {
    ...base, ...meta, ...times, allDay: fields.allDay, title: fields.title.trim() || (block ? 'Focus block' : ''), block: block || undefined,
    location: meta.location || undefined, description: meta.description || undefined, recurrence: meta.recurrence?.length ? meta.recurrence : undefined,
    attendees: meta.attendees?.length ? meta.attendees : undefined, links: meta.links?.length ? meta.links : undefined,
    conference: meta.conference || undefined, addConference: meta.addConference || undefined, free: meta.free || undefined,
  }
}

function same(a: EventDraft, b: EventDraft) {
  return COMPARED.every((key) => JSON.stringify(a[key] || undefined) === JSON.stringify(b[key] || undefined))
}

function reminderLabel(minutes: number) {
  if (minutes === 0) return 'At start'
  if (minutes % 1440 === 0) return `${minutes / 1440} day${minutes > 1440 ? 's' : ''} before`
  if (minutes % 60 === 0) return `${minutes / 60} hour${minutes > 60 ? 's' : ''} before`
  return `${minutes} min before`
}

/** A Notion Calendar–style editor beside the event. Changes save when it closes. */
export function EventPopover({ state, calendars, allowBlocks, done, actions, onToggleTask, onChange, onSave, onDelete, onClose }: {
  state: EditorState; calendars: CalendarSource[]; allowBlocks?: boolean; done: boolean; actions?: ReactNode
  onToggleTask?: (taskId: string) => void; onChange: (draft: EventDraft) => void
  onSave: (draft: EventDraft, existing?: PlannerEvent) => Promise<void>; onDelete: (event: PlannerEvent) => void; onClose: () => void
}) {
  const { draft, existing } = state
  const [fields, setFields] = useState(() => fieldsOf(draft))
  const [meta, setMeta] = useState(() => metaOf(draft))
  const [error, setError] = useState('')
  const [style, setStyle] = useState<CSSProperties>({ opacity: 0 })
  const panel = useRef<HTMLDivElement>(null)
  const committing = useRef(false)
  const readOnly = !!existing?.readOnly
  const next = draftOf(fields, meta, draft)
  const nextRef = useRef(next)
  nextRef.current = next
  const writable = calendars.filter((calendar) => calendar.writable)
  const calendar = calendars.find((current) => current.id === meta.calendarId)
  const google = meta.calendarId !== 'local' && !!calendar
  const googleInstance = google && !!existing?.recurringEventId
  const set = (patch: Partial<Fields>) => setFields((current) => ({ ...current, ...patch }))
  const change = (patch: Partial<Meta>) => setMeta((current) => ({ ...current, ...patch }))

  useEffect(() => { if (!existing) onChange(next) }, [JSON.stringify(next)]) // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    function place() {
      const anchor = document.querySelector(existing ? `[data-event-key="${CSS.escape(state.key)}"]` : '.planner-event[data-ghost=true]')
      const own = panel.current?.getBoundingClientRect()
      if (!own) return
      const box = anchor?.getBoundingClientRect()
      if (!box) { setStyle({ top: Math.max(8, (window.innerHeight - own.height) / 2), left: (window.innerWidth - WIDTH) / 2 }); return }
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
    const onKey = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented) void commitRef.current() }
    document.addEventListener('pointerdown', onPointer, true)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onPointer, true); document.removeEventListener('keydown', onKey) }
  }, [])

  function setStart(minute: number) {
    const length = fields.endMinute - fields.startMinute
    set({ startMinute: minute, endMinute: minute + length })
  }

  function setDay(day: string) {
    // A rule such as "every week on Monday" follows the event to its new day.
    const index = repeatIndex(meta.recurrence, fields.day)
    if (index > 0) change({ recurrence: [repeatOptions(day)[index].rule!] })
    set({ day, endDay: fields.endDay < day ? day : fields.endDay })
  }

  function setAllDay(allDay: boolean) {
    set(allDay ? { allDay, endDay: fields.day } : { allDay, startMinute: 9 * 60, endMinute: 10 * 60 })
  }

  /** Show the same moment in this browser's time zone. */
  function showInMyZone() {
    const start = fromWallClock(fields.day, fields.startMinute, fields.zone)
    const end = fromWallClock(fields.day, fields.endMinute, fields.zone)
    const local = fieldsOf({ ...next, start: start.toISOString(), end: end.toISOString(), timeZone: LOCAL_ZONE })
    setFields({ ...local, title: fields.title })
  }

  async function duplicate() {
    const { recurrence: _recurrence, exdates: _exdates, ...copy } = next
    try {
      await onSave({ ...copy, title: copy.title || 'Untitled' })
      onClose()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not duplicate this event.')
    }
  }

  const days = Math.floor(fields.endMinute / 1440)
  const length = fields.endMinute - fields.startMinute
  const label = zoneLabel(fields.zone, fromWallClock(fields.day, fields.startMinute, fields.zone))
  const otherZone = !fields.allDay && fields.zone !== LOCAL_ZONE
  const kind = draft.taskId ? 'To-do' : meta.block ? 'Focus block' : 'Event'
  const canBlock = allowBlocks && !readOnly && !fields.allDay && !draft.taskId && meta.calendarId === 'local'
  const repeating = !!existing?.recurringEventId
  const color = meta.color ?? calendar?.color

  return (
    <div className="event-popover" ref={panel} style={{ ...style, width: WIDTH }} role="dialog" aria-label={existing ? 'Event details' : 'New event'}
      onPointerDown={(event) => event.stopPropagation()}>
      <header className="event-head">
        {canBlock ? (
          <Menu label="Kind" className="event-kind-trigger" trigger={<>{meta.block && <Target size={13} />}{kind} <ChevronDown size={13} /></>}>
            {(close) => <>
              <MenuItem active={!meta.block} onClick={() => { change({ block: false }); close() }}>Event</MenuItem>
              <MenuItem active={!!meta.block} onClick={() => { change({ block: true }); close() }}><Target size={14} /> Focus block</MenuItem>
            </>}
          </Menu>
        ) : <span className="event-kind-trigger" data-static>{kind}{readOnly && <Lock size={12} aria-label="Read-only" />}</span>}
        <div className="event-head-actions">
          {existing && !readOnly && (
            <Menu label="More" align="end" className="icon-button" trigger={<MoreHorizontal size={16} />}>
              {(close) => <>
                <MenuItem onClick={() => { close(); void duplicate() }}><Copy size={14} /> Duplicate</MenuItem>
                <MenuItem onClick={() => { close(); onDelete(existing) }}><Trash2 size={14} /> {repeating ? 'Delete this event' : 'Delete'}</MenuItem>
                {repeating && <MenuItem onClick={() => { close(); onDelete({ ...existing, id: existing.recurringEventId!, recurringEventId: undefined }) }}><Trash2 size={14} /> Delete all repeats</MenuItem>}
              </>}
            </Menu>
          )}
          <button type="button" className="icon-button" aria-label="Close" onClick={() => void commit()}><X size={16} /></button>
        </div>
      </header>

      <div className="event-popover-title">
        {draft.taskId && (
          <button type="button" className="event-toggle event-toggle-large" aria-pressed={done} aria-label={done ? 'Mark as not done' : 'Mark as done'}
            onClick={() => onToggleTask?.(draft.taskId!)}>{done && <Check size={12} strokeWidth={3} />}</button>
        )}
        <input autoFocus={!existing} value={fields.title} readOnly={readOnly} aria-label="Title"
          placeholder={meta.block ? 'Focus block' : 'New event'} onChange={(event) => set({ title: event.target.value })}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void commit() } }} />
      </div>

      <section className="event-section">
        <div className="event-row">
          <Clock3 size={15} className="event-row-icon" />
          {readOnly ? <span>{timeText(next)}</span> : fields.allDay ? (
            <div className="event-when">
              <DatePicker label="Starts" value={fields.day} clearable={false} onChange={(day) => day && setDay(day)} />
              <ArrowRight size={14} className="muted" />
              <DatePicker label="Ends" value={fields.endDay} clearable={false} onChange={(day) => day && set({ endDay: day < fields.day ? fields.day : day })} />
            </div>
          ) : (
            <div className="event-when">
              <TimePicker label="Start time" value={fields.startMinute} onChange={setStart} />
              <ArrowRight size={14} className="muted" />
              <TimePicker label="End time" value={fields.endMinute} from={fields.startMinute} onChange={(endMinute) => set({ endMinute })} />
              {length > 0 && <span className="event-length">{formatMinutes(length)}{days > 0 && ` · +${days}d`}</span>}
            </div>
          )}
        </div>
        {!readOnly && !fields.allDay && (
          <div className="event-row">
            <span className="event-row-icon" />
            <DatePicker label="Date" value={fields.day} clearable={false} onChange={(day) => day && setDay(day)} />
          </div>
        )}
        {!readOnly && (
          <label className="event-row event-switch">
            <span className="event-row-icon"><Toggle checked={fields.allDay} label="All-day" onChange={setAllDay} /></span>
            <span>All-day</span>
          </label>
        )}
        {!fields.allDay && (
          <div className="event-row">
            <Globe size={15} className="event-row-icon" />
            {readOnly ? <span><span className="muted">{label.offset}</span> {label.city}</span>
              : <ZonePicker zone={fields.zone} label={label} onPick={(zone) => set({ zone })} />}
            {otherZone && !readOnly && (
              <button type="button" className="icon-button event-row-end" title="Show in my time zone" aria-label="Show in my time zone" onClick={showInMyZone}><Undo2 size={14} /></button>
            )}
          </div>
        )}
        {otherZone && <p className="event-hint">{timeText({ ...next, timeZone: undefined })} in your time</p>}
        <div className="event-row">
          <Repeat size={15} className="event-row-icon" />
          {readOnly || googleInstance ? <span className={repeating ? '' : 'muted'}>{repeating ? 'Repeating event' : 'Does not repeat'}</span> : (
            <Menu label="Repeat" className="event-select" trigger={<span className={meta.recurrence ? '' : 'muted'}>{meta.recurrence ? repeatLabel(meta.recurrence, fields.day) : 'Repeat'}</span>}>
              {(close) => repeatOptions(fields.day).map((option) => (
                <MenuItem key={option.label} active={option.rule === meta.recurrence?.[0]} onClick={() => { change({ recurrence: option.rule ? [option.rule] : undefined }); close() }}>{option.label}</MenuItem>
              ))}
            </Menu>
          )}
        </div>
      </section>

      {(!readOnly || meta.attendees?.length || existing?.organizer) && (
        <section className="event-section">
          <People organizer={existing?.organizer} attendees={meta.attendees ?? []} readOnly={readOnly} google={google}
            onChange={(attendees) => change({ attendees })} />
        </section>
      )}

      {(!readOnly || meta.conference || meta.location) && (
        <section className="event-section">
          {(!readOnly || meta.conference) && (
            <div className="event-row">
              <Video size={15} className="event-row-icon" />
              <Conference value={meta.conference} pending={!!meta.addConference} google={google} readOnly={readOnly}
                onChange={(conference) => change({ conference, addConference: undefined })} onAddMeet={(addConference) => change({ addConference })} />
            </div>
          )}
          {(!readOnly || meta.location) && (
            <div className="event-row">
              <MapPin size={15} className="event-row-icon" />
              <input className="event-input" placeholder="Location" value={meta.location ?? ''} readOnly={readOnly} aria-label="Location" onChange={(event) => change({ location: event.target.value })} />
            </div>
          )}
        </section>
      )}

      {(!readOnly || meta.links?.length) && (
        <section className="event-section">
          <Links links={meta.links ?? []} readOnly={readOnly} onChange={(links) => change({ links })} />
        </section>
      )}

      {(!readOnly || meta.description) && (
        <section className="event-section">
          <div className="event-row event-row-top">
            <AlignLeft size={15} className="event-row-icon" />
            <textarea className="event-input" placeholder="Description" rows={1} value={meta.description ?? ''} readOnly={readOnly} aria-label="Description" onChange={(event) => change({ description: event.target.value })} />
          </div>
        </section>
      )}

      <section className="event-section">
        <div className="event-row">
          <span className="event-row-icon">
            {readOnly ? <span className="calendar-dot" style={color ? { background: color } : undefined} />
              : <ColorPicker color={meta.color} fallback={calendar?.color} onPick={(value) => change({ color: value })} />}
          </span>
          {!existing && writable.length > 1 ? (
            <Menu label="Calendar" className="event-select" trigger={<>{calendar?.name ?? 'Calendar'} <ChevronDown size={13} /></>}>
              {(close) => writable.map((option) => (
                <MenuItem key={option.id} active={option.id === meta.calendarId} onClick={() => { change({ calendarId: option.id }); close() }}>
                  <span className="calendar-dot" style={option.color ? { background: option.color } : undefined} /> {option.name}
                </MenuItem>
              ))}
            </Menu>
          ) : <span>{existing?.calendarName ?? calendar?.name ?? 'Local calendar'}</span>}
        </div>
        {!readOnly && (
          <div className="event-row">
            <span className="event-row-icon" />
            <div className="event-pair">
              <Menu label="Show as" className="event-select" trigger={<>{meta.free ? 'Free' : 'Busy'} <ChevronDown size={13} /></>}>
                {(close) => <>
                  <MenuItem active={!meta.free} onClick={() => { change({ free: undefined }); close() }}>Busy</MenuItem>
                  <MenuItem active={!!meta.free} onClick={() => { change({ free: true }); close() }}>Free</MenuItem>
                </>}
              </Menu>
              {google && (
                <Menu label="Visibility" className="event-select" trigger={<>{meta.visibility === 'public' ? 'Public' : meta.visibility === 'private' ? 'Private' : 'Default visibility'} <ChevronDown size={13} /></>}>
                  {(close) => ([[undefined, 'Default visibility'], ['public', 'Public'], ['private', 'Private']] as const).map(([value, text]) => (
                    <MenuItem key={text} active={meta.visibility === value} onClick={() => { change({ visibility: value }); close() }}>{text}</MenuItem>
                  ))}
                </Menu>
              )}
            </div>
          </div>
        )}
        {(!readOnly || meta.reminders?.length) && (
          <div className="event-row event-row-top">
            <Bell size={15} className="event-row-icon" />
            <Reminders value={meta.reminders} google={google} readOnly={readOnly} onChange={(reminders) => {
              if (!google && reminders?.length) askForReminders()
              change({ reminders })
            }} />
          </div>
        )}
      </section>

      {actions && <div className="event-actions">{actions}</div>}
      {repeating && !readOnly && <p className="event-note">{googleInstance ? 'Changes apply to this occurrence.' : 'Changes apply to every repeat. Delete removes just this one.'}</p>}
      {error && <p className="event-error" role="alert">{error}</p>}
    </div>
  )
}

function ZonePicker({ zone, label, onPick }: { zone: string; label: { offset: string; city: string }; onPick: (zone: string) => void }) {
  const anchor = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase().replace(/\s+/g, '_')
  const pinned = [...new Set([zone, LOCAL_ZONE])]
  const zones = needle ? allZones().filter((name) => name.toLowerCase().includes(needle)).slice(0, 60)
    : [...pinned, ...allZones().filter((name) => !pinned.includes(name))].slice(0, 60)
  return <>
    <button type="button" ref={anchor} className="event-select" aria-label="Time zone" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span className="muted">{label.offset}</span> {label.city}
    </button>
    {open && (
      <Popover anchor={anchor} onClose={() => setOpen(false)} className="zone-popover" width={260}>
        <input className="zone-search" autoFocus placeholder="Search time zones" value={query} onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter' && zones[0]) { onPick(zones[0]); setOpen(false) } }} />
        <div className="zone-list" role="listbox" aria-label="Time zones">
          {zones.map((name) => {
            const item = zoneLabel(name)
            return (
              <button type="button" role="option" aria-selected={name === zone} key={name} className="menu-item" data-active={name === zone}
                onClick={() => { onPick(name); setOpen(false) }}>
                <span className="zone-offset">{item.offset}</span>
                <span>{item.city}{name === LOCAL_ZONE && <span className="muted"> · yours</span>}</span>
              </button>
            )
          })}
          {!zones.length && <p className="panel-empty">No matching time zone.</p>}
        </div>
      </Popover>
    )}
  </>
}

function People({ organizer, attendees, readOnly, google, onChange }: {
  organizer?: string; attendees: Attendee[]; readOnly: boolean; google: boolean; onChange: (attendees: Attendee[]) => void
}) {
  const [text, setText] = useState('')
  function add() {
    const emails = text.split(/[\s,;]+/).filter((value) => EMAIL.test(value) && !attendees.some((attendee) => attendee.email === value))
    if (emails.length) onChange([...attendees, ...emails.map((email) => ({ email, status: 'needsAction' as const }))])
    setText('')
  }
  return <>
    {organizer && (
      <div className="event-row">
        <User size={15} className="event-row-icon" />
        <span className="event-ellipsis">Created by <span className="muted">{organizer}</span></span>
      </div>
    )}
    {attendees.map((attendee) => (
      <div className="event-row event-person" key={attendee.email}>
        <span className="event-row-icon"><span className="person-dot" data-status={attendee.status ?? 'needsAction'} title={statusText(attendee.status)} /></span>
        <span className="event-ellipsis" title={attendee.email}>{attendee.name || attendee.email}{attendee.organizer && <span className="muted"> · organizer</span>}</span>
        {!readOnly && !attendee.organizer && (
          <button type="button" className="icon-button event-row-end" aria-label={`Remove ${attendee.email}`} onClick={() => onChange(attendees.filter((current) => current !== attendee))}><X size={13} /></button>
        )}
      </div>
    ))}
    {!readOnly && (
      <div className="event-row">
        {organizer || attendees.length ? <span className="event-row-icon" /> : <User size={15} className="event-row-icon" />}
        <input className="event-input" placeholder="Add participant" value={text} aria-label="Add participant by email" type="email"
          onChange={(event) => setText(event.target.value)} onBlur={add}
          onKeyDown={(event: KeyboardEvent) => { if (event.key === 'Enter' || event.key === ',') { event.preventDefault(); add() } }} />
      </div>
    )}
    {!readOnly && !google && attendees.length > 0 && <p className="event-hint">Invitations go out only from a Google calendar.</p>}
  </>
}

function statusText(status?: Attendee['status']) {
  return status === 'accepted' ? 'Going' : status === 'declined' ? 'Not going' : status === 'tentative' ? 'Maybe' : 'Awaiting reply'
}

function Conference({ value, pending, google, readOnly, onChange, onAddMeet }: {
  value?: string; pending: boolean; google: boolean; readOnly: boolean; onChange: (value?: string) => void; onAddMeet: (add: boolean) => void
}) {
  const [editing, setEditing] = useState(false)
  if (value) {
    const host = (() => { try { return new URL(value).host.replace(/^www\./, '') } catch { return value } })()
    return <>
      <a className="event-join" href={value} target="_blank" rel="noreferrer">Join {host.includes('meet.google') ? 'Google Meet' : host.includes('zoom') ? 'Zoom' : 'call'} <ExternalLink size={12} /></a>
      <button type="button" className="icon-button" title="Copy link" aria-label="Copy call link" onClick={() => void navigator.clipboard?.writeText(value)}><Copy size={13} /></button>
      {!readOnly && <button type="button" className="icon-button event-row-end" aria-label="Remove call" onClick={() => onChange(undefined)}><X size={13} /></button>}
    </>
  }
  if (pending) return <>
    <span className="event-ellipsis">Google Meet <span className="muted">· link made on save</span></span>
    <button type="button" className="icon-button event-row-end" aria-label="Remove Google Meet" onClick={() => onAddMeet(false)}><X size={13} /></button>
  </>
  if (google && !editing) return <>
    <button type="button" className="event-select muted" onClick={() => onAddMeet(true)}>Add Google Meet</button>
    <button type="button" className="event-select muted" onClick={() => setEditing(true)}>Paste link</button>
  </>
  return (
    <input className="event-input" placeholder="Conferencing link" aria-label="Video call link" autoFocus={editing} type="url"
      onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() } }}
      onBlur={(event) => { const link = withScheme(event.target.value); if (link) onChange(link); setEditing(false) }} />
  )
}

function withScheme(text: string) {
  const value = text.trim()
  if (!value) return ''
  return /^[a-z][\w+.-]*:/i.test(value) ? value : `https://${value}`
}

function Links({ links, readOnly, onChange }: { links: string[]; readOnly: boolean; onChange: (links: string[]) => void }) {
  const [text, setText] = useState('')
  function add() {
    const link = withScheme(text)
    if (link && !links.includes(link)) onChange([...links, link])
    setText('')
  }
  return <>
    {links.map((link, index) => (
      <div className="event-row" key={link}>
        {index === 0 ? <Link2 size={15} className="event-row-icon" /> : <span className="event-row-icon" />}
        <a className="event-link event-ellipsis" href={link} target="_blank" rel="noreferrer" title={link}>{link.replace(/^https?:\/\/(www\.)?/, '')}</a>
        {!readOnly && <button type="button" className="icon-button event-row-end" aria-label={`Remove ${link}`} onClick={() => onChange(links.filter((current) => current !== link))}><X size={13} /></button>}
      </div>
    ))}
    {!readOnly && (
      <div className="event-row">
        {links.length ? <span className="event-row-icon" /> : <Link2 size={15} className="event-row-icon" />}
        <input className="event-input" placeholder="Add links and attachments" value={text} aria-label="Add a link" onChange={(event) => setText(event.target.value)} onBlur={add}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); add() } }} />
      </div>
    )}
  </>
}

function ColorPicker({ color, fallback, onPick }: { color?: string; fallback?: string; onPick: (color?: string) => void }) {
  const anchor = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" ref={anchor} className="event-swatch" aria-label="Event color" aria-expanded={open} onClick={() => setOpen(!open)}
      style={{ background: color ?? fallback ?? 'var(--accent)' }} />
    {open && (
      <Popover anchor={anchor} onClose={() => setOpen(false)} className="color-popover">
        <button type="button" className="color-choice" data-default aria-label="Calendar color" aria-pressed={!color} style={{ background: fallback ?? 'var(--accent)' }}
          onClick={() => { onPick(undefined); setOpen(false) }}>{!color && <Check size={12} strokeWidth={3} />}</button>
        {Object.values(GOOGLE_EVENT_COLORS).map((choice) => (
          <button type="button" key={choice.hex} className="color-choice" title={choice.name} aria-label={choice.name} aria-pressed={color === choice.hex} style={{ background: choice.hex }}
            onClick={() => { onPick(choice.hex); setOpen(false) }}>{color === choice.hex && <Check size={12} strokeWidth={3} />}</button>
        ))}
      </Popover>
    )}
  </>
}

function Reminders({ value, google, readOnly, onChange }: { value?: number[]; google: boolean; readOnly: boolean; onChange: (value?: number[]) => void }) {
  const list = value ?? []
  return (
    <div className="event-reminders">
      {value === undefined && google && <span>Default reminders</span>}
      {list.map((minutes) => (
        <span className="event-chip" key={minutes}>{reminderLabel(minutes)}
          {!readOnly && <button type="button" aria-label={`Remove ${reminderLabel(minutes)}`} onClick={() => onChange(list.length > 1 || !google ? list.filter((item) => item !== minutes) : [])}><X size={11} /></button>}
        </span>
      ))}
      {!readOnly && (
        <Menu label="Add reminder" className="event-select muted" trigger={list.length || (value === undefined && google) ? 'Add' : 'Reminders'}>
          {(close) => <>
            {REMINDER_CHOICES.filter((minutes) => !list.includes(minutes)).map((minutes) => (
              <MenuItem key={minutes} onClick={() => { onChange([...list, minutes].sort((a, b) => a - b)); close() }}>{reminderLabel(minutes)}</MenuItem>
            ))}
            {google && value !== undefined && <MenuItem onClick={() => { onChange(undefined); close() }}>Use calendar default</MenuItem>}
          </>}
        </Menu>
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


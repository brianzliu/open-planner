import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, DragEvent, FormEvent, MouseEvent, ReactNode } from 'react'
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Plus, Target, Trash2, X } from 'lucide-react'
import { addDays, dateFromDay, dayKey, type Decoration, type EventDraft, type PlannerEvent, type TaskDrag } from './model'
import { atMinute, dateTimeInput, startOfWeek, timedInterval, timeOfDay } from './calendar-dates'
import './calendar.css'

type View = 'week' | 'month'
type CalendarSource = { id: string; name: string; writable: boolean; primary?: boolean }
type CalendarProps = {
  events: PlannerEvent[]
  date: Date
  onDateChange: (date: Date) => void
  view: View
  onViewChange: (view: View) => void
  onSave: (draft: EventDraft, existing?: PlannerEvent) => Promise<void>
  onDelete: (event: PlannerEvent) => Promise<void>
  pendingTask: (TaskDrag & { taskId?: string; key: number }) | null
  onTaskHandled?: () => void
  calendars: CalendarSource[]
  selectedCalendarId: string
  dragType: string
  decorations?: Decoration[]
  allowBlocks?: boolean
  completedTaskIds?: Set<string>
}

type EditorState = { draft: EventDraft; existing?: PlannerEvent }
type PlacedEvent = { event: PlannerEvent; start: number; end: number; lane: number; lanes: number }

const HOURS = Array.from({ length: 24 }, (_, hour) => hour)
const WEEKDAYS = Array.from({ length: 7 }, (_, day) => day)
const MINUTES_PER_DAY = 1440
const HOUR_HEIGHT = 56
const SHORT_DAY = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const MONTH_YEAR = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })
const SHORT_MONTH = new Intl.DateTimeFormat(undefined, { month: 'short' })
const FULL_DAY = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' })
const SHORT_TIME = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const HOUR_TIME = new Intl.DateTimeFormat(undefined, { hour: 'numeric', timeZone: 'UTC' })
const HOUR_LABELS = HOURS.map((hour) => HOUR_TIME.format(new Date(Date.UTC(2026, 0, 1, hour))))

function weekLabel(start: Date, end: Date): string {
  if (start.getMonth() === end.getMonth()) {
    return `${SHORT_MONTH.format(start)} ${start.getDate()}–${end.getDate()}, ${end.getFullYear()}`
  }
  const startYear = start.getFullYear() === end.getFullYear() ? '' : `, ${start.getFullYear()}`
  return `${SHORT_MONTH.format(start)} ${start.getDate()}${startYear} – ${SHORT_MONTH.format(end)} ${end.getDate()}, ${end.getFullYear()}`
}

function allDayOn(event: PlannerEvent, day: Date) {
  const key = dayKey(day)
  return event.allDay && event.start <= key && event.end > key
}

function eventDraft(day: Date, calendarId: string, title = '', minute = 9 * 60, allDay = false, taskId?: string, duration = 30): EventDraft {
  if (allDay) {
    return { title, allDay, calendarId, start: dayKey(day), end: dayKey(addDays(day, 1)), taskId }
  }
  const start = atMinute(day, minute)
  const end = new Date(start.getTime() + duration * 60000)
  return { title, allDay, calendarId, start: start.toISOString(), end: end.toISOString(), taskId }
}

function readDrag(data: string): TaskDrag | null {
  if (!data) return null
  try {
    const parsed = JSON.parse(data) as TaskDrag
    return parsed.title?.trim() ? parsed : null
  } catch {
    return data.trim() ? { title: data.trim() } : null
  }
}

function placeEvents(events: PlannerEvent[], day: Date): PlacedEvent[] {
  const placements: PlacedEvent[] = []
  for (const event of events) {
    if (event.allDay) continue
    const interval = timedInterval(event.start, event.end, day)
    if (interval) placements.push({ event, ...interval, lane: 0, lanes: 1 })
  }
  placements.sort((a, b) => a.start - b.start || b.end - a.end)
  let group: PlacedEvent[] = []
  let laneEnds: number[] = []
  let groupEnd = -1

  for (const placement of placements) {
    if (placement.start >= groupEnd) {
      for (const item of group) item.lanes = laneEnds.length
      group = []
      laneEnds = []
      groupEnd = -1
    }
    const openLane = laneEnds.findIndex((end) => end <= placement.start)
    placement.lane = openLane === -1 ? laneEnds.length : openLane
    laneEnds[placement.lane] = placement.end
    group.push(placement)
    groupEnd = Math.max(groupEnd, placement.end)
  }
  for (const item of group) item.lanes = laneEnds.length
  return placements
}

function pointerMinute(event: Pick<MouseEvent<HTMLElement>, 'currentTarget' | 'clientY'>) {
  const { top, height } = event.currentTarget.getBoundingClientRect()
  const minute = Math.floor((event.clientY - top) / height * 48) * 30
  return Math.max(0, Math.min(23 * 60 + 30, minute))
}

function eventTime(event: PlannerEvent) {
  if (event.allDay) return 'All day'
  return `${SHORT_TIME.format(new Date(event.start))} – ${SHORT_TIME.format(new Date(event.end))}`
}

function eventKey(event: PlannerEvent) {
  return `${event.calendarId ?? 'local'}:${event.id}`
}

function EventButton({ event, onClick, done, children }: {
  event: PlannerEvent; onClick: (event: PlannerEvent) => void; done?: boolean; children: ReactNode
}) {
  return (
    <button
      className="planner-event"
      type="button"
      data-block={event.block}
      data-task={!!event.taskId}
      data-done={done}
      style={event.color ? { '--event-color': event.color } as CSSProperties : undefined}
      title={`${event.title} · ${eventTime(event)}${event.calendarName ? ` · ${event.calendarName}` : ''}`}
      onClick={(click) => { click.stopPropagation(); onClick(event) }}
    >
      {children}
    </button>
  )
}

function EventIcon({ event, done }: { event: PlannerEvent; done?: boolean }) {
  if (event.block) return <Target size={11} aria-label="Focus block" />
  if (event.taskId) return <span className="event-check" aria-label={done ? 'Done' : 'To-do'}>{done && <Check size={9} strokeWidth={3} />}</span>
  return null
}

export function Calendar({
  events, date, onDateChange, view, onViewChange, onSave, onDelete, pendingTask, onTaskHandled, calendars,
  selectedCalendarId, dragType, decorations = [], allowBlocks, completedTaskIds,
}: CalendarProps) {
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [dropError, setDropError] = useState('')
  const [dropSlot, setDropSlot] = useState<string>()
  const [now, setNow] = useState(() => new Date())
  const handledTask = useRef<number | undefined>(undefined)
  const timelineRef = useRef<HTMLDivElement>(null)
  const weekStart = startOfWeek(date)
  const days = WEEKDAYS.map((offset) => addDays(weekStart, offset))
  const today = dayKey(now)
  const monthStart = startOfWeek(new Date(date.getFullYear(), date.getMonth(), 1))
  const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0)
  const monthDates: Date[] = []
  for (let day = monthStart; day <= addDays(startOfWeek(monthEnd), 6); day = addDays(day, 1)) monthDates.push(day)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (timelineRef.current) timelineRef.current.scrollTop = 7 * HOUR_HEIGHT
  }, [view])

  useEffect(() => {
    if (!pendingTask || pendingTask.key === handledTask.current) return
    handledTask.current = pendingTask.key
    setEditor({ draft: eventDraft(dateFromDay(dayKey(date)), selectedCalendarId, pendingTask.title, undefined, false, pendingTask.taskId ?? pendingTask.id, pendingTask.duration) })
    onTaskHandled?.()
  }, [date, pendingTask, selectedCalendarId, onTaskHandled])

  function navigate(amount: number) {
    onDateChange(view === 'week'
      ? addDays(date, amount * 7)
      : new Date(date.getFullYear(), date.getMonth() + amount, 1))
  }

  function addEvent(day: Date, minute?: number, allDay?: boolean) {
    setEditor({ draft: eventDraft(day, selectedCalendarId, '', minute, allDay) })
  }

  function editEvent(event: PlannerEvent) {
    setEditor({ draft: event, existing: event })
  }

  function onDragOver(event: DragEvent<HTMLElement>, day: Date, timed = false) {
    if (!event.dataTransfer.types.includes(dragType)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    setDropSlot(`${dayKey(day)}:${timed ? pointerMinute(event) : 'all-day'}`)
  }

  async function dropTask(event: DragEvent<HTMLElement>, day: Date, timed = false) {
    const task = readDrag(event.dataTransfer.getData(dragType))
    setDropSlot(undefined)
    if (!task) return
    event.preventDefault()
    setDropError('')
    try {
      await onSave(eventDraft(day, selectedCalendarId, task.title, timed ? pointerMinute(event) : undefined, !timed, task.id, task.duration))
    } catch (error) {
      setDropError(error instanceof Error ? error.message : 'Could not schedule the to-do.')
    }
  }

  function showWeekOf(day: Date) {
    onDateChange(day)
    onViewChange('week')
  }

  return (
    <section className="planner-calendar" aria-label="Calendar">
      <div className="planner-cal-toolbar">
        <div className="planner-cal-range">
          <div className="planner-cal-arrows">
            <button type="button" aria-label={`Previous ${view}`} onClick={() => navigate(-1)}><ChevronLeft size={17} /></button>
            <button type="button" aria-label={`Next ${view}`} onClick={() => navigate(1)}><ChevronRight size={17} /></button>
          </div>
          <h2 aria-live="polite">{view === 'week' ? weekLabel(days[0], days[6]) : MONTH_YEAR.format(date)}</h2>
        </div>
        <div className="planner-cal-actions">
          <button className="planner-cal-today" type="button" onClick={() => onDateChange(new Date())}>Today</button>
          <div className="planner-cal-views" role="group" aria-label="Calendar view">
            <button type="button" aria-pressed={view === 'week'} onClick={() => onViewChange('week')}>Week</button>
            <button type="button" aria-pressed={view === 'month'} onClick={() => onViewChange('month')}>Month</button>
          </div>
          <button className="planner-cal-primary" type="button" onClick={() => addEvent(dateFromDay(dayKey(date)))}>
            <Plus size={16} /> Event
          </button>
        </div>
      </div>
      {dropError && <p className="planner-cal-error planner-cal-drop-error" role="alert">{dropError}</p>}
      {view === 'week' ? (
        <div className="planner-cal-overflow">
          <div className="planner-cal-week">
            <div className="planner-cal-days planner-cal-week-grid">
              <span aria-hidden="true" />
              {days.map((day) => (
                <div className="planner-cal-day-heading" key={dayKey(day)}>
                  <span>{SHORT_DAY.format(day)}</span>
                  <button
                    type="button"
                    aria-label={`Add event on ${FULL_DAY.format(day)}`}
                    aria-current={dayKey(day) === today ? 'date' : undefined}
                    onClick={() => addEvent(day)}
                  >{day.getDate()}</button>
                </div>
              ))}
            </div>
            <div className="planner-cal-allday planner-cal-week-grid">
              <span className="planner-cal-allday-label">All day</span>
              {days.map((day) => {
                const key = dayKey(day)
                return (
                  <div
                    className="planner-cal-allday-cell"
                    data-drop={dropSlot === `${key}:all-day`}
                    key={key}
                    onDragOver={(event) => onDragOver(event, day)}
                    onDragLeave={() => setDropSlot(undefined)}
                    onDrop={(event) => void dropTask(event, day)}
                  >
                    {events.filter((event) => allDayOn(event, day)).map((event) => (
                      <EventButton key={eventKey(event)} event={event} onClick={editEvent} done={!!event.taskId && completedTaskIds?.has(event.taskId)}><EventIcon event={event} done={!!event.taskId && completedTaskIds?.has(event.taskId)} />{event.title}</EventButton>
                    ))}
                  </div>
                )
              })}
            </div>
            <div className="planner-cal-scroll" ref={timelineRef}>
              <div className="planner-cal-timeline planner-cal-week-grid" style={{ height: HOURS.length * HOUR_HEIGHT }}>
                <div className="planner-cal-hours" aria-hidden="true">
                  {HOURS.map((hour) => <span key={hour}>{HOUR_LABELS[hour]}</span>)}
                </div>
                {days.map((day) => {
                  const key = dayKey(day)
                  const current = key === today
                  const targetMinute = dropSlot?.startsWith(`${key}:`) ? Number(dropSlot.split(':')[1]) : NaN
                  const blocks = placeEvents(events.filter((event) => event.block), day)
                  return (
                    <div
                      className="planner-cal-time-column"
                      data-today={current}
                      key={key}
                      onDragOver={(event) => onDragOver(event, day, true)}
                      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDropSlot(undefined) }}
                      onDrop={(event) => void dropTask(event, day, true)}
                    >
                      <div className="planner-cal-time-targets">
                        {HOURS.map((hour) => (
                          <button
                            key={hour}
                            type="button"
                            tabIndex={-1}
                            aria-label={`Add event on ${FULL_DAY.format(day)} at ${HOUR_LABELS[hour]}`}
                            onClick={(click) => {
                              const rect = click.currentTarget.getBoundingClientRect()
                              const halfHour = click.detail && click.clientY > rect.top + rect.height / 2 ? 30 : 0
                              addEvent(day, hour * 60 + halfHour)
                            }}
                          />
                        ))}
                      </div>
                      {blocks.map(({ event, start, end }) => (
                        <div key={eventKey(event)} className="planner-cal-positioned-event planner-cal-block"
                          style={{ top: `${start / MINUTES_PER_DAY * 100}%`, height: `${(end - start) / MINUTES_PER_DAY * 100}%`, left: 3, right: 2 }}>
                          <EventButton event={event} onClick={editEvent}>
                            <strong><EventIcon event={event} />{event.title}</strong>
                            <span>{SHORT_TIME.format(new Date(event.start))} – {SHORT_TIME.format(new Date(event.end))}</span>
                          </EventButton>
                        </div>
                      ))}
                      {placeEvents(events.filter((event) => !event.block), day).map(({ event, start, end, lane, lanes }) => {
                        const inset = blocks.some((block) => block.start < end && block.end > start) ? 10 : 3
                        return (
                        <div
                          key={eventKey(event)}
                          className="planner-cal-positioned-event"
                          data-compact={end - start <= 35}
                          style={{
                            top: `${start / MINUTES_PER_DAY * 100}%`,
                            height: `${(end - start) / MINUTES_PER_DAY * 100}%`,
                            left: `calc(${lane / lanes * (100 - inset / 2)}% + ${inset}px)`,
                            width: `calc(${100 / lanes}% - ${inset + 2}px)`,
                            zIndex: 1,
                          }}
                        >
                          <EventButton event={event} onClick={editEvent} done={!!event.taskId && completedTaskIds?.has(event.taskId)}>
                            <strong><EventIcon event={event} done={!!event.taskId && completedTaskIds?.has(event.taskId)} />{event.title}</strong>
                            <span>{SHORT_TIME.format(new Date(event.start))}</span>
                          </EventButton>
                        </div>
                      )})}
                      {decorations.map((decoration) => {
                        const interval = timedInterval(decoration.start, decoration.end, day)
                        return interval && <div key={`${decoration.start}-${decoration.label}`} className="planner-cal-decoration" title={decoration.label}
                          style={{ top: `${interval.start / MINUTES_PER_DAY * 100}%`, height: `${(interval.end - interval.start) / MINUTES_PER_DAY * 100}%` }}><span>{decoration.label}</span></div>
                      })}
                      {current && <div className="planner-cal-now" aria-hidden="true" style={{ top: `${timeOfDay(now) / MINUTES_PER_DAY * 100}%` }} />}
                      {Number.isFinite(targetMinute) && <div className="planner-cal-drop-slot" aria-hidden="true" style={{ top: targetMinute / 60 * HOUR_HEIGHT, height: HOUR_HEIGHT / 2 }} />}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="planner-cal-overflow">
          <div className="planner-cal-month">
            {WEEKDAYS.map((offset) => <div className="planner-cal-month-weekday" key={offset}>{SHORT_DAY.format(addDays(monthStart, offset))}</div>)}
            {monthDates.map((day) => {
              const key = dayKey(day)
              const dayEvents = events.filter((event) => allDayOn(event, day) || !event.allDay && timedInterval(event.start, event.end, day))
                .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start))
              return (
                <div
                  className="planner-cal-month-cell"
                  key={key}
                  data-outside={day.getMonth() !== date.getMonth()}
                  data-drop={dropSlot === `${key}:all-day`}
                  onDragOver={(event) => onDragOver(event, day)}
                  onDragLeave={() => setDropSlot(undefined)}
                  onDrop={(event) => void dropTask(event, day)}
                >
                  <div className="planner-cal-month-heading">
                    <button type="button" aria-current={key === today ? 'date' : undefined} aria-label={`Show week of ${FULL_DAY.format(day)}`} onClick={() => showWeekOf(day)}>{day.getDate()}</button>
                    <button className="planner-cal-month-add" type="button" aria-label={`Add event on ${FULL_DAY.format(day)}`} onClick={() => addEvent(day, undefined, true)}><Plus size={14} /></button>
                  </div>
                  {dayEvents.slice(0, 3).map((event) => (
                    <EventButton key={eventKey(event)} event={event} onClick={editEvent} done={!!event.taskId && completedTaskIds?.has(event.taskId)}>
                      <EventIcon event={event} done={!!event.taskId && completedTaskIds?.has(event.taskId)} />{!event.allDay && <span>{SHORT_TIME.format(new Date(event.start))} </span>}{event.title}
                    </EventButton>
                  ))}
                  {dayEvents.length > 3 && <button className="planner-cal-more" type="button" onClick={() => showWeekOf(day)}>+{dayEvents.length - 3} more</button>}
                </div>
              )
            })}
          </div>
        </div>
      )}
      {editor && <EventEditor key={editor.existing ? eventKey(editor.existing) : editor.draft.start} state={editor} calendars={calendars} onSave={onSave} onDelete={onDelete} onClose={() => setEditor(null)} allowBlocks={allowBlocks} />}
    </section>
  )
}

function EventEditor({ state, calendars, onSave, onDelete, onClose, allowBlocks }: {
  state: EditorState
  allowBlocks?: boolean
  calendars: CalendarSource[]
  onSave: CalendarProps['onSave']
  onDelete: CalendarProps['onDelete']
  onClose: () => void
}) {
  const { draft, existing } = state
  const dialog = useRef<HTMLDialogElement>(null)
  const [title, setTitle] = useState(draft.title)
  const [allDay, setAllDay] = useState(draft.allDay)
  const [start, setStart] = useState(draft.allDay ? draft.start : dateTimeInput(draft.start))
  const [end, setEnd] = useState(draft.allDay ? dayKey(addDays(dateFromDay(draft.end), -1)) : dateTimeInput(draft.end))
  const [description, setDescription] = useState(draft.description ?? '')
  const [location, setLocation] = useState(draft.location ?? '')
  const [calendarId, setCalendarId] = useState(draft.calendarId ?? '')
  const [block, setBlock] = useState(!!draft.block)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState('')
  const readOnly = existing?.readOnly ?? false
  const available = calendars.filter((calendar) => calendar.writable || calendar.id === calendarId)
  const fieldsType = allDay ? 'date' : 'datetime-local'

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  function closeEditor() {
    dialog.current?.close()
  }

  function toggleAllDay(checked: boolean) {
    if (checked) {
      setStart(start.slice(0, 10))
      setEnd(end.endsWith('T00:00') && end.slice(0, 10) !== start.slice(0, 10)
        ? dayKey(addDays(dateFromDay(end.slice(0, 10)), -1))
        : end.slice(0, 10))
    } else {
      setStart(start ? `${start}T09:00` : '')
      setEnd(end ? `${end}T09:30` : '')
    }
    setAllDay(checked)
  }

  function changeStart(value: string) {
    if (value && start && end) {
      if (allDay) {
        const duration = dateFromDay(end).getTime() - dateFromDay(start).getTime()
        setEnd(dayKey(addDays(dateFromDay(value), Math.max(0, Math.round(duration / 86400000)))))
      } else {
        const duration = new Date(end).getTime() - new Date(start).getTime()
        const nextEnd = new Date(new Date(value).getTime() + Math.max(30 * 60000, duration))
        setEnd(dateTimeInput(nextEnd.toISOString()))
      }
    }
    setStart(value)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (readOnly || busy) return
    if (!title.trim() || !start || !end) {
      setError('Enter a title and both dates.')
      return
    }
    const persistedStart = !draft.allDay && start === dateTimeInput(draft.start) ? draft.start : start
    const persistedEnd = !draft.allDay && end === dateTimeInput(draft.end) ? draft.end : end
    const invalidRange = allDay ? end < start : new Date(persistedEnd) <= new Date(persistedStart)
    if (invalidRange) {
      setError('The end must follow the start.')
      return
    }
    const next: EventDraft = {
      title: title.trim(),
      allDay,
      start: allDay ? start : new Date(persistedStart).toISOString(),
      end: allDay ? dayKey(addDays(dateFromDay(end), 1)) : new Date(persistedEnd).toISOString(),
      description,
      location,
      calendarId,
      timeZone: allDay ? undefined : draft.timeZone,
      endTimeZone: allDay ? undefined : draft.endTimeZone,
      recurrence: draft.recurrence,
      taskId: draft.taskId,
      block: block || undefined,
    }
    setBusy(true)
    setError('')
    try {
      await onSave(next, existing)
      closeEditor()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save this event.')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!existing || readOnly || busy) return
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    setBusy(true)
    setError('')
    try {
      await onDelete(existing)
      closeEditor()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not delete this event.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      className="planner-cal-dialog"
      ref={dialog}
      onClose={onClose}
      aria-labelledby="planner-event-editor-title"
      onCancel={(event) => { if (busy) event.preventDefault() }}
      onClick={(event) => { if (event.target === event.currentTarget && !busy) closeEditor() }}
    >
      <form onSubmit={(event) => void submit(event)}>
        <header className="planner-cal-editor-heading">
          <div className="planner-cal-editor-icon"><CalendarDays size={20} /></div>
          <h2 id="planner-event-editor-title">{readOnly ? 'Event details' : existing ? 'Edit event' : 'New event'}</h2>
          <button type="button" aria-label="Close event editor" disabled={busy} onClick={closeEditor}><X size={19} /></button>
        </header>
        <div className="planner-cal-editor-fields">
          <label className="planner-cal-field">Title<input autoFocus={!readOnly} required value={title} onChange={(event) => setTitle(event.target.value)} readOnly={readOnly} /></label>
          <div className="planner-cal-checks">
            <label className="planner-cal-check"><input type="checkbox" checked={allDay} disabled={readOnly} onChange={(event) => toggleAllDay(event.target.checked)} /><Clock3 size={15} /> All day</label>
            {allowBlocks && !allDay && calendarId === 'local' && <label className="planner-cal-check"><input type="checkbox" checked={block} disabled={readOnly} onChange={(event) => setBlock(event.target.checked)} /><Target size={15} /> Focus block</label>}
          </div>
          <div className="planner-cal-editor-dates">
            <label className="planner-cal-field">Starts<input type={fieldsType} required value={start} onChange={(event) => changeStart(event.target.value)} readOnly={readOnly} /></label>
            <label className="planner-cal-field">Ends<input type={fieldsType} min={start} required value={end} onChange={(event) => setEnd(event.target.value)} readOnly={readOnly} /></label>
          </div>
          {available.length > 0 && (
            <label className="planner-cal-field">
              Calendar
              <select disabled={!!existing} value={calendarId} onChange={(event) => setCalendarId(event.target.value)}>
                {!available.some((calendar) => calendar.id === calendarId) && <option value={calendarId}>{existing?.calendarName ?? 'Local calendar'}</option>}
                {available.map((calendar) => <option key={calendar.id} value={calendar.id}>{calendar.name}</option>)}
              </select>
            </label>
          )}
          <label className="planner-cal-field">Location<input value={location} onChange={(event) => setLocation(event.target.value)} readOnly={readOnly} /></label>
          <label className="planner-cal-field">Description<textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} readOnly={readOnly} /></label>
          {existing?.recurringEventId && !readOnly && <p className="planner-cal-editor-note">Changes apply to this occurrence.</p>}
          {readOnly && <p className="planner-cal-editor-note">This calendar is read-only.</p>}
          {error && <p className="planner-cal-error" role="alert">{error}</p>}
          {confirmDelete && <p className="planner-cal-error" role="status">Delete this event? This can’t be undone.</p>}
        </div>
        <footer className="planner-cal-editor-footer">
          {existing && !readOnly && (
            <button className="planner-cal-delete" type="button" disabled={busy} onClick={() => void remove()}>
              <Trash2 size={15} /> {confirmDelete ? 'Confirm deletion' : 'Delete'}
            </button>
          )}
          <button className="planner-cal-today" type="button" disabled={busy} onClick={() => { if (confirmDelete) setConfirmDelete(false); else closeEditor() }}>{readOnly ? 'Close' : 'Cancel'}</button>
          {!readOnly && !confirmDelete && <button type="submit" className="planner-cal-primary" disabled={busy}>{busy ? 'Saving…' : 'Save event'}</button>}
        </footer>
      </form>
    </dialog>
  )
}

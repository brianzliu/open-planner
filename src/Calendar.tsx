import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, DragEvent, KeyboardEvent as ReactKeyboardEvent, MouseEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { Check, ChevronLeft, ChevronRight, Plus, Target, Undo2 } from 'lucide-react'
import { addDays, dateFromDay, dayKey, shiftDay, type Decoration, type EventDraft, type PlannerEvent, type TaskDrag } from './model'
import { atMinute, startOfWeek, timedInterval, timeOfDay } from './calendar-dates'
import { EventPopover } from './EventPopover'
import './calendar.css'

type View = 'week' | 'month'
export type CalendarSource = { id: string; name: string; writable: boolean; primary?: boolean; color?: string }
type CalendarProps = {
  events: PlannerEvent[]
  date: Date
  onDateChange: (date: Date) => void
  view: View
  onViewChange: (view: View) => void
  onSave: (draft: EventDraft, existing?: PlannerEvent) => Promise<void>
  onDelete: (event: PlannerEvent) => Promise<void>
  /** Bring back a deleted event for Undo. Defaults to saving it again. */
  onRestore?: (event: PlannerEvent) => Promise<void>
  pendingTask: (TaskDrag & { taskId?: string; key: number }) | null
  onTaskHandled?: () => void
  calendars: CalendarSource[]
  selectedCalendarId: string
  dragType: string
  decorations?: Decoration[]
  allowBlocks?: boolean
  completedTaskIds?: Set<string>
  onToggleTask?: (taskId: string) => void
  /** Extra controls in the event editor, such as filling a focus block. */
  eventActions?: (event: PlannerEvent) => ReactNode
}

export type EditorState = { key: string; serial: number; draft: EventDraft; existing?: PlannerEvent }
type PlacedEvent = { event: PlannerEvent; start: number; end: number; lane: number; lanes: number }
type Hit = { day: string; zone: 'timed' | 'allday' | 'month'; minute: number }
type Gesture =
  | { kind: 'create'; zone: Hit['zone']; day: string; from: number; to: number; moved: boolean; pointer: number }
  | { kind: 'move' | 'resize'; keys: string[]; origin: Hit; x: number; y: number; deltaDays: number; deltaMinutes: number; end?: number; moved: boolean; pointer: number; clicked: PlannerEvent; shift: boolean }
type Toast = { message: string; undo?: () => Promise<void> }

const DRAFT_KEY = '__draft'
const WEEKDAYS = Array.from({ length: 7 }, (_, day) => day)
const HOURS = Array.from({ length: 24 }, (_, hour) => hour)
const MINUTES_PER_DAY = 1440
const HOUR_HEIGHT = 56
const SNAP = 15
const SHORT_DAY = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const MONTH_YEAR = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })
const SHORT_MONTH = new Intl.DateTimeFormat(undefined, { month: 'short' })
const FULL_DAY = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' })
const SHORT_TIME = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const HOUR_TIME = new Intl.DateTimeFormat(undefined, { hour: 'numeric', timeZone: 'UTC' })
const HOUR_LABELS = HOURS.map((hour) => HOUR_TIME.format(new Date(Date.UTC(2026, 0, 1, hour))))

function weekLabel(start: Date, end: Date): string {
  if (start.getMonth() === end.getMonth()) return `${SHORT_MONTH.format(start)} ${start.getDate()}–${end.getDate()}, ${end.getFullYear()}`
  const startYear = start.getFullYear() === end.getFullYear() ? '' : `, ${start.getFullYear()}`
  return `${SHORT_MONTH.format(start)} ${start.getDate()}${startYear} – ${SHORT_MONTH.format(end)} ${end.getDate()}, ${end.getFullYear()}`
}

function allDayOn(event: PlannerEvent, key: string) {
  return event.allDay && event.start <= key && event.end > key
}

export function eventKey(event: Pick<PlannerEvent, 'id' | 'calendarId'>) {
  return `${event.calendarId ?? 'local'}:${event.id}`
}

function timedDraft(day: string, calendarId: string, from: number, to: number, extra: Partial<EventDraft> = {}): EventDraft {
  const base = dateFromDay(day)
  return { title: '', allDay: false, calendarId, start: atMinute(base, from).toISOString(), end: atMinute(base, to).toISOString(), ...extra }
}

function allDayDraft(day: string, calendarId: string, extra: Partial<EventDraft> = {}): EventDraft {
  return { title: '', allDay: true, calendarId, start: day, end: shiftDay(day, 1), ...extra }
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

function dropMinute(event: Pick<MouseEvent<HTMLElement>, 'currentTarget' | 'clientY'>) {
  const { top, height } = event.currentTarget.getBoundingClientRect()
  const minute = Math.floor((event.clientY - top) / height * 96) * SNAP
  return Math.max(0, Math.min(MINUTES_PER_DAY - SNAP, minute))
}

function snap(minutes: number) {
  return Math.round(minutes / SNAP) * SNAP
}

function daysApart(from: string, to: string) {
  return Math.round((dateFromDay(to).getTime() - dateFromDay(from).getTime()) / 86400000)
}

/** Shift an event by whole days and minutes, keeping wall-clock times across daylight saving changes. */
function shifted(event: PlannerEvent, days: number, minutes: number): Pick<PlannerEvent, 'start' | 'end'> {
  if (event.allDay) return { start: shiftDay(event.start, days), end: shiftDay(event.end, days) }
  const move = (value: string) => {
    const date = new Date(value)
    date.setDate(date.getDate() + days)
    date.setMinutes(date.getMinutes() + minutes)
    return date.toISOString()
  }
  return { start: move(event.start), end: move(event.end) }
}

export function draftOf(event: PlannerEvent): EventDraft {
  const { id: _id, calendarName: _name, readOnly: _readOnly, recurringEventId: _recurring, ...draft } = event
  return draft
}

function isTyping(target: EventTarget | null) {
  const element = target as HTMLElement | null
  return !!element?.closest?.('input, textarea, select, [contenteditable=true]')
}

export function Calendar({
  events, date, onDateChange, view, onViewChange, onSave, onDelete, onRestore, pendingTask, onTaskHandled, calendars,
  selectedCalendarId, dragType, decorations = [], allowBlocks, completedTaskIds, onToggleTask, eventActions,
}: CalendarProps) {
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [gesture, setGesture] = useState<Gesture | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const [dropSlot, setDropSlot] = useState<string>()
  const [now, setNow] = useState(() => new Date())
  const handledTask = useRef<number | undefined>(undefined)
  const timelineRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLElement>(null)
  const suppressClick = useRef(0)
  const serial = useRef(0)
  const weekStart = startOfWeek(date)
  const days = WEEKDAYS.map((offset) => dayKey(addDays(weekStart, offset)))
  const today = dayKey(now)
  const monthStart = startOfWeek(new Date(date.getFullYear(), date.getMonth(), 1))
  const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0)
  const monthDays: string[] = []
  for (let day = monthStart; day <= addDays(startOfWeek(monthEnd), 6); day = addDays(day, 1)) monthDays.push(dayKey(day))
  const byKey = new Map(events.map((event) => [eventKey(event), event]))
  const writable = (event: PlannerEvent) => !event.readOnly
  const done = (event: PlannerEvent) => !!event.taskId && !!completedTaskIds?.has(event.taskId)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (timelineRef.current) timelineRef.current.scrollTop = 7 * HOUR_HEIGHT
  }, [view])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 6000)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!pendingTask || pendingTask.key === handledTask.current) return
    handledTask.current = pendingTask.key
    const day = dayKey(date)
    const from = day === dayKey(new Date()) ? Math.min(MINUTES_PER_DAY - 60, Math.ceil(timeOfDay(new Date()) / 30) * 30) : 9 * 60
    setEditor({ serial: ++serial.current, key: DRAFT_KEY, draft: timedDraft(day, selectedCalendarId, from, from + (pendingTask.duration ?? 30), { title: pendingTask.title, taskId: pendingTask.taskId ?? pendingTask.id }) })
    onTaskHandled?.()
  }, [date, pendingTask, selectedCalendarId, onTaskHandled])

  const remove = useCallback(async (targets: PlannerEvent[]) => {
    const removable = targets.filter(writable)
    if (!removable.length) return
    setEditor(null)
    setSelected(new Set())
    try {
      await Promise.all(removable.map((event) => onDelete(event)))
      setToast({
        message: removable.length === 1 ? `Deleted “${removable[0].title || 'Untitled'}”` : `Deleted ${removable.length} events`,
        undo: async () => { await Promise.all(removable.map((event) => onRestore ? onRestore(event) : onSave(draftOf(event)))) },
      })
    } catch (failure) {
      setToast({ message: failure instanceof Error ? failure.message : 'Could not delete.' })
    }
  }, [onDelete, onSave, onRestore])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (isTyping(event.target) || event.defaultPrevented) return
      if ((event.key === 'Backspace' || event.key === 'Delete') && selected.size) {
        event.preventDefault()
        void remove([...selected].map((key) => byKey.get(key)).filter((item): item is PlannerEvent => !!item))
      } else if (event.key === 'Escape' && selected.size && !editor) {
        setSelected(new Set())
      } else if (event.key.toLowerCase() === 'z' && (event.metaKey || event.ctrlKey) && toast?.undo) {
        event.preventDefault()
        void toast.undo().then(() => setToast(null))
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  function navigate(amount: number) {
    onDateChange(view === 'week' ? addDays(date, amount * 7) : new Date(date.getFullYear(), date.getMonth() + amount, 1))
  }

  function newEvent(block = false) {
    const visible = view === 'week' ? days : monthDays
    const day = visible.includes(today) ? today : view === 'week' ? days[0] : dayKey(new Date(date.getFullYear(), date.getMonth(), 1))
    const from = day === today ? Math.min(MINUTES_PER_DAY - 60, Math.ceil(timeOfDay(new Date()) / 60) * 60) : 9 * 60
    const length = block ? 120 : 60
    setSelected(new Set())
    setEditor({ serial: ++serial.current, key: DRAFT_KEY, draft: timedDraft(day, block ? 'local' : selectedCalendarId, from, Math.min(MINUTES_PER_DAY, from + length), block ? { title: 'Focus block', block: true } : {}) })
  }

  function openEvent(event: PlannerEvent) {
    const key = eventKey(event)
    setSelected(new Set([key]))
    setEditor({ serial: ++serial.current, key, draft: draftOf(event), existing: event })
  }

  function toggleSelected(event: PlannerEvent) {
    const key = eventKey(event)
    const next = new Set(selected)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setSelected(next)
    setEditor(null)
  }

  /* ——— Pointer gestures: drag to create, move, resize ——— */

  /** The day and minute under the pointer. Off the visible timeline, the nearest column and an extrapolated time. */
  function hitTest(x: number, y: number, prefer?: Hit['zone']): Hit | null {
    const zones = [...(rootRef.current?.querySelectorAll<HTMLElement>('[data-zone]') ?? [])]
    const toHit = (zone: HTMLElement): Hit => {
      const box = zone.getBoundingClientRect()
      return { day: zone.dataset.day!, zone: zone.dataset.zone as Hit['zone'], minute: (y - box.top) / box.height * MINUTES_PER_DAY }
    }
    for (const element of document.elementsFromPoint(x, y)) {
      const zone = (element as HTMLElement).closest?.<HTMLElement>('[data-zone]')
      if (zone && rootRef.current?.contains(zone)) return toHit(zone)
    }
    if (!prefer) return null
    const candidates = zones.filter((zone) => zone.dataset.zone === prefer)
    const column = candidates.find((zone) => { const box = zone.getBoundingClientRect(); return x >= box.left && x < box.right })
      ?? candidates.reduce<HTMLElement | undefined>((best, zone) => {
        const distance = (element: HTMLElement) => { const box = element.getBoundingClientRect(); return Math.min(Math.abs(x - box.left), Math.abs(x - box.right)) }
        return !best || distance(zone) < distance(best) ? zone : best
      }, undefined)
    return column ? toHit(column) : null
  }

  /** Scroll the timeline while dragging near its top or bottom edge. */
  function autoScroll(y: number) {
    const scroller = timelineRef.current
    if (!scroller) return
    const box = scroller.getBoundingClientRect()
    if (y > box.bottom - 32) scroller.scrollTop += 14
    else if (y < box.top + 32 && y > box.top - 80) scroller.scrollTop -= 14
  }

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (event.button !== 0 || event.pointerType === 'touch') return
    const target = event.target as HTMLElement
    if (target.closest('button:not([data-event-key]), .event-toggle, input, a')) return
    const hit = hitTest(event.clientX, event.clientY)
    if (!hit) return
    const eventElement = target.closest<HTMLElement>('[data-event-key]')
    const pointer = event.pointerId
    if (eventElement) {
      const clicked = byKey.get(eventElement.dataset.eventKey!)
      if (!clicked) return
      const resize = !!target.closest('.event-resize')
      const key = eventKey(clicked)
      const group = selected.has(key) && selected.size > 1 && !resize ? [...selected] : [key]
      const keys = group.filter((current) => { const item = byKey.get(current); return item && writable(item) })
      rootRef.current?.setPointerCapture(pointer)
      setGesture({ kind: resize ? 'resize' : 'move', keys, origin: hit, x: event.clientX, y: event.clientY, deltaDays: 0, deltaMinutes: 0, moved: false, pointer, clicked, shift: event.shiftKey })
      return
    }
    if (event.shiftKey) return
    event.preventDefault()
    rootRef.current?.setPointerCapture(pointer)
    const from = hit.zone === 'timed' ? Math.floor(hit.minute / SNAP) * SNAP : 0
    setEditor(null)
    setSelected(new Set())
    setGesture({ kind: 'create', zone: hit.zone, day: hit.day, from, to: from, moved: false, pointer })
  }

  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    if (!gesture || event.pointerId !== gesture.pointer) return
    const zone = gesture.kind === 'create' ? gesture.zone : gesture.origin.zone
    if (zone === 'timed') autoScroll(event.clientY)
    const hit = hitTest(event.clientX, event.clientY, zone)
    if (gesture.kind === 'create') {
      if (!hit || hit.zone !== 'timed' || gesture.zone !== 'timed') return
      const to = Math.max(0, Math.min(MINUTES_PER_DAY, snap(hit.minute)))
      if (to !== gesture.to) setGesture({ ...gesture, to, moved: gesture.moved || Math.abs(to - gesture.from) >= SNAP })
      return
    }
    const moved = gesture.moved || Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 4
    if (!moved || !hit || !gesture.keys.length) return
    if (gesture.kind === 'resize') {
      const start = new Date(gesture.clicked.start)
      const end = atMinute(dateFromDay(hit.day), snap(hit.minute))
      const minutes = Math.max(SNAP, Math.round((end.getTime() - start.getTime()) / 60000))
      setGesture({ ...gesture, moved, end: minutes })
      return
    }
    const sameKind = (hit.zone === 'timed') === (gesture.origin.zone === 'timed')
    const deltaDays = daysApart(gesture.origin.day, hit.day)
    const deltaMinutes = hit.zone === 'timed' && sameKind ? snap(hit.minute - gesture.origin.minute) : 0
    if (deltaDays !== gesture.deltaDays || deltaMinutes !== gesture.deltaMinutes || moved !== gesture.moved) setGesture({ ...gesture, moved, deltaDays, deltaMinutes })
  }

  async function onPointerUp(event: ReactPointerEvent<HTMLElement>) {
    if (!gesture || event.pointerId !== gesture.pointer) return
    rootRef.current?.releasePointerCapture(gesture.pointer)
    const current = gesture
    setGesture(null)
    if (current.kind === 'create') {
      if (current.zone !== 'timed') {
        setEditor({ serial: ++serial.current, key: DRAFT_KEY, draft: allDayDraft(current.day, selectedCalendarId) })
        return
      }
      const [from, to] = current.moved ? [Math.min(current.from, current.to), Math.max(current.from, current.to)] : [Math.floor(current.from / 30) * 30, Math.floor(current.from / 30) * 30 + 30]
      setEditor({ serial: ++serial.current, key: DRAFT_KEY, draft: timedDraft(current.day, selectedCalendarId, from, Math.max(from + SNAP, to)) })
      return
    }
    suppressClick.current = performance.now() + 400
    if (!current.moved || (current.kind === 'move' && !current.deltaDays && !current.deltaMinutes) || (current.kind === 'resize' && current.end === undefined)) {
      if (current.shift) toggleSelected(current.clicked)
      else openEvent(current.clicked)
      return
    }
    const targets = current.keys.map((key) => byKey.get(key)).filter((item): item is PlannerEvent => !!item)
    const changes = targets.map((item) => {
      const next = current.kind === 'resize'
        ? { start: item.start, end: new Date(new Date(item.start).getTime() + current.end! * 60000).toISOString() }
        : shifted(item, current.deltaDays, current.deltaMinutes)
      return { item, next }
    })
    try {
      await Promise.all(changes.map(({ item, next }) => onSave({ ...draftOf(item), ...next }, item)))
      setToast({
        message: current.kind === 'resize' ? 'Event resized' : targets.length === 1 ? 'Event moved' : `Moved ${targets.length} events`,
        undo: async () => { await Promise.all(changes.map(({ item, next }) => onSave(draftOf(item), { ...item, ...next }))) },
      })
    } catch (failure) {
      setToast({ message: failure instanceof Error ? failure.message : 'Could not move the event.' })
    }
  }

  /** Where an event shows while it is being dragged or resized. */
  function displayed(event: PlannerEvent): PlannerEvent {
    if (!gesture || gesture.kind === 'create' || !gesture.moved || !gesture.keys.includes(eventKey(event))) return event
    if (gesture.kind === 'resize') return gesture.end === undefined ? event : { ...event, end: new Date(new Date(event.start).getTime() + gesture.end * 60000).toISOString() }
    return { ...event, ...shifted(event, gesture.deltaDays, gesture.deltaMinutes) }
  }

  const ghost: PlannerEvent | null = gesture?.kind === 'create' && gesture.zone === 'timed' && gesture.moved
    ? { ...timedDraft(gesture.day, selectedCalendarId, Math.min(gesture.from, gesture.to), Math.max(gesture.from, gesture.to)), id: DRAFT_KEY, title: '' }
    : editor && !editor.existing ? { ...editor.draft, id: DRAFT_KEY } : null
  const shown = [...events.map(displayed), ...(ghost ? [ghost] : [])]

  /* ——— Dropping to-dos from the tray ——— */

  function onDragOver(event: DragEvent<HTMLElement>, day: string, timed = false) {
    if (!event.dataTransfer.types.includes(dragType)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    setDropSlot(`${day}:${timed ? dropMinute(event) : 'all-day'}`)
  }

  async function dropTask(event: DragEvent<HTMLElement>, day: string, timed = false) {
    const task = readDrag(event.dataTransfer.getData(dragType))
    setDropSlot(undefined)
    if (!task) return
    event.preventDefault()
    const extra = { title: task.title, taskId: task.id }
    const draft = timed
      ? timedDraft(day, selectedCalendarId, dropMinute(event), Math.min(MINUTES_PER_DAY, dropMinute(event) + (task.duration ?? 30)), extra)
      : allDayDraft(day, selectedCalendarId, extra)
    try {
      await onSave(draft)
    } catch (error) {
      setToast({ message: error instanceof Error ? error.message : 'Could not schedule the to-do.' })
    }
  }

  function showWeekOf(day: string) {
    onDateChange(dateFromDay(day))
    onViewChange('week')
  }

  const chip = (event: PlannerEvent, layout: 'timed' | 'row', compact = false) => {
    const key = event.id === DRAFT_KEY ? DRAFT_KEY : eventKey(event)
    return (
      <EventChip key={key} eventKey={key} event={event} layout={layout} compact={compact} done={done(event)}
        selected={selected.has(key) || editor?.key === key} ghost={event.id === DRAFT_KEY}
        dragging={!!gesture && gesture.kind !== 'create' && gesture.moved && gesture.keys.includes(key)}
        onToggleTask={onToggleTask}
        onOpen={(click) => {
          if (performance.now() < suppressClick.current) return
          if (event.id === DRAFT_KEY) return
          if (click.shiftKey) toggleSelected(event)
          else openEvent(event)
        }} />
    )
  }

  return (
    <section className="planner-calendar" aria-label="Calendar" ref={rootRef} data-gesture={gesture?.kind}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={(event) => void onPointerUp(event)}
      onPointerCancel={() => setGesture(null)}>
      <div className="planner-cal-toolbar">
        <div className="planner-cal-range">
          <h2 aria-live="polite">{view === 'week' ? weekLabel(dateFromDay(days[0]), dateFromDay(days[6])) : MONTH_YEAR.format(date)}</h2>
          <div className="planner-cal-arrows">
            <button type="button" aria-label={`Previous ${view}`} onClick={() => navigate(-1)}><ChevronLeft size={17} /></button>
            <button className="planner-cal-today" type="button" onClick={() => onDateChange(new Date())}>Today</button>
            <button type="button" aria-label={`Next ${view}`} onClick={() => navigate(1)}><ChevronRight size={17} /></button>
          </div>
        </div>
        <div className="planner-cal-actions">
          <div className="planner-cal-views" role="group" aria-label="Calendar view">
            <button type="button" aria-pressed={view === 'week'} onClick={() => onViewChange('week')}>Week</button>
            <button type="button" aria-pressed={view === 'month'} onClick={() => onViewChange('month')}>Month</button>
          </div>
          {allowBlocks && <button className="planner-cal-secondary" type="button" onClick={() => newEvent(true)}><Target size={15} /> Focus block</button>}
          <button className="planner-cal-primary" type="button" onClick={() => newEvent()}><Plus size={16} /> Event</button>
        </div>
      </div>
      {view === 'week' ? (
        <div className="planner-cal-overflow">
          <div className="planner-cal-week">
            <div className="planner-cal-days planner-cal-week-grid">
              <span aria-hidden="true" />
              {days.map((day) => (
                <div className="planner-cal-day-heading" key={day} data-today={day === today}>
                  <span>{SHORT_DAY.format(dateFromDay(day))}</span>
                  <strong aria-current={day === today ? 'date' : undefined}>{dateFromDay(day).getDate()}</strong>
                </div>
              ))}
            </div>
            <div className="planner-cal-allday planner-cal-week-grid">
              <span className="planner-cal-allday-label">All day</span>
              {days.map((day) => (
                <div className="planner-cal-allday-cell" key={day} data-zone="allday" data-day={day} data-drop={dropSlot === `${day}:all-day`}
                  onDragOver={(event) => onDragOver(event, day)} onDragLeave={() => setDropSlot(undefined)} onDrop={(event) => void dropTask(event, day)}>
                  {shown.filter((event) => allDayOn(event, day)).map((event) => chip(event, 'row'))}
                </div>
              ))}
            </div>
            <div className="planner-cal-scroll" ref={timelineRef}>
              <div className="planner-cal-timeline planner-cal-week-grid" style={{ height: HOURS.length * HOUR_HEIGHT }}>
                <div className="planner-cal-hours" aria-hidden="true">{HOURS.map((hour) => <span key={hour}>{HOUR_LABELS[hour]}</span>)}</div>
                {days.map((day) => {
                  const date = dateFromDay(day)
                  const targetMinute = dropSlot?.startsWith(`${day}:`) ? Number(dropSlot.split(':')[1]) : NaN
                  const blocks = placeEvents(shown.filter((event) => event.block), date)
                  return (
                    <div className="planner-cal-time-column" key={day} data-zone="timed" data-day={day} data-today={day === today}
                      aria-label={FULL_DAY.format(date)}
                      onDragOver={(event) => onDragOver(event, day, true)}
                      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDropSlot(undefined) }}
                      onDrop={(event) => void dropTask(event, day, true)}>
                      {blocks.map(({ event, start, end }) => (
                        <div key={eventKey(event)} className="planner-cal-positioned-event planner-cal-block"
                          style={{ top: `${start / MINUTES_PER_DAY * 100}%`, height: `${(end - start) / MINUTES_PER_DAY * 100}%`, left: 2, right: 2 }}>
                          {chip(event, 'timed', end - start <= 30)}
                        </div>
                      ))}
                      {placeEvents(shown.filter((event) => !event.block), date).map(({ event, start, end, lane, lanes }) => {
                        const inset = blocks.some((block) => block.start < end && block.end > start) ? 10 : 2
                        return (
                          <div key={event.id === DRAFT_KEY ? DRAFT_KEY : eventKey(event)} className="planner-cal-positioned-event"
                            style={{
                              top: `${start / MINUTES_PER_DAY * 100}%`, height: `${(end - start) / MINUTES_PER_DAY * 100}%`,
                              left: `calc(${lane / lanes * 100}% + ${inset}px)`, width: `calc(${100 / lanes}% - ${inset + 2}px)`, zIndex: event.id === DRAFT_KEY ? 3 : 1,
                            }}>
                            {chip(event, 'timed', end - start <= 30)}
                          </div>
                        )
                      })}
                      {decorations.map((decoration) => {
                        const interval = timedInterval(decoration.start, decoration.end, date)
                        return interval && <div key={`${decoration.start}-${decoration.label}`} className="planner-cal-decoration" title={decoration.label}
                          style={{ top: `${interval.start / MINUTES_PER_DAY * 100}%`, height: `${(interval.end - interval.start) / MINUTES_PER_DAY * 100}%` }}><span>{decoration.label}</span></div>
                      })}
                      {day === today && <div className="planner-cal-now" aria-hidden="true" style={{ top: `${timeOfDay(now) / MINUTES_PER_DAY * 100}%` }} />}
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
            {monthDays.map((day) => {
              const date = dateFromDay(day)
              const dayEvents = shown.filter((event) => allDayOn(event, day) || (!event.allDay && timedInterval(event.start, event.end, date)))
                .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start))
              return (
                <div className="planner-cal-month-cell" key={day} data-zone="month" data-day={day}
                  data-outside={date.getMonth() !== monthEnd.getMonth()} data-drop={dropSlot === `${day}:all-day`}
                  onDragOver={(event) => onDragOver(event, day)} onDragLeave={() => setDropSlot(undefined)} onDrop={(event) => void dropTask(event, day)}>
                  <div className="planner-cal-month-heading">
                    <button type="button" aria-current={day === today ? 'date' : undefined} aria-label={`Show week of ${FULL_DAY.format(date)}`} onClick={() => showWeekOf(day)}>{date.getDate()}</button>
                  </div>
                  {dayEvents.slice(0, 4).map((event) => chip(event, 'row'))}
                  {dayEvents.length > 4 && <button className="planner-cal-more" type="button" onClick={() => showWeekOf(day)}>{dayEvents.length - 4} more</button>}
                </div>
              )
            })}
          </div>
        </div>
      )}
      {editor && (
        <EventPopover key={editor.serial} state={editor} calendars={calendars} allowBlocks={allowBlocks}
          done={!!editor.draft.taskId && !!completedTaskIds?.has(editor.draft.taskId)} onToggleTask={onToggleTask}
          actions={editor.existing && eventActions?.(editor.existing)}
          onChange={(draft) => setEditor((current) => current && !current.existing ? { ...current, draft } : current)}
          onSave={onSave} onDelete={(event) => remove([event])} onClose={() => { setEditor(null); setSelected(new Set()) }} />
      )}
      {toast && (
        <div className="planner-toast" role="status">
          <span>{toast.message}</span>
          {toast.undo && <button type="button" onClick={() => { void toast.undo!().then(() => setToast(null)) }}><Undo2 size={14} /> Undo</button>}
        </div>
      )}
    </section>
  )
}

function EventChip({ event, eventKey: key, layout, compact, done, selected, ghost, dragging, onOpen, onToggleTask }: {
  event: PlannerEvent; eventKey: string; layout: 'timed' | 'row'; compact: boolean; done: boolean; selected: boolean
  ghost: boolean; dragging: boolean; onOpen: (event: MouseEvent | ReactKeyboardEvent) => void; onToggleTask?: (taskId: string) => void
}) {
  const time = event.allDay ? '' : SHORT_TIME.format(new Date(event.start))
  const range = event.allDay ? 'All day' : `${time} – ${SHORT_TIME.format(new Date(event.end))}`
  const title = event.title || (ghost ? 'New event' : 'Untitled')
  return (
    <div className="planner-event" role="button" tabIndex={ghost ? -1 : 0} data-event-key={ghost ? undefined : key} data-layout={layout}
      data-compact={compact} data-block={event.block} data-task={!!event.taskId} data-done={done} data-selected={selected}
      data-ghost={ghost} data-dragging={dragging} data-readonly={event.readOnly}
      style={event.color ? { '--event-color': event.color } as CSSProperties : undefined}
      aria-label={`${title}, ${range}${event.calendarName ? `, ${event.calendarName}` : ''}`}
      onClick={onOpen}
      onKeyDown={(keyEvent) => { if (keyEvent.key === 'Enter' || keyEvent.key === ' ') { keyEvent.preventDefault(); onOpen(keyEvent) } }}>
      <span className="event-line">
        {event.taskId && (
          <button type="button" className="event-toggle" aria-label={done ? `Mark ${title} as not done` : `Mark ${title} as done`} aria-pressed={done}
            onPointerDown={(pointer) => pointer.stopPropagation()}
            onClick={(click) => { click.stopPropagation(); onToggleTask?.(event.taskId!) }}>
            {done && <Check size={9} strokeWidth={3.5} />}
          </button>
        )}
        {event.block && <Target size={11} className="event-icon" aria-hidden="true" />}
        <span className="event-title">{title}</span>
        {(compact || layout === 'row') && time && <span className="event-time-inline">{time}</span>}
      </span>
      {layout === 'timed' && !compact && <span className="event-time">{range}</span>}
      {layout === 'timed' && !event.readOnly && !ghost && <span className="event-resize" aria-hidden="true" />}
    </div>
  )
}

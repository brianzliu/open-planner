import { useEffect, useState } from 'react'
import { CalendarClock, Car, Sparkles, Target, Wand2 } from 'lucide-react'
import { addDays, dateFromDay, dayKey, LOCAL_CALENDAR, type Decoration, type PlannerEvent, type Task } from '../model'
import { getTasks, isPluginOn, readPluginData, updateLocalEvents, usePlanner, usePluginData, useLocalEvents, useTasks } from '../planner'
import { TimePicker } from '../pickers'
import { Property } from '../ui'
import type { PlannerPlugin } from './types'

const slotTime = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const MINUTE = 60000
type Interval = [number, number]
type WorkHours = { start: string; end: string; days: number; skipWeekends: boolean; reshuffle: boolean }
export const DEFAULT_HOURS: WorkHours = { start: '09:00', end: '17:00', days: 3, skipWeekends: true, reshuffle: true }

/* ——— Buffers and travel time ——— */

type BufferSettings = { buffer: number; travel: number }
const DEFAULT_BUFFERS: BufferSettings = { buffer: 10, travel: 20 }

export function bufferDecorations(events: PlannerEvent[]): Decoration[] {
  const { buffer, travel } = readPluginData('buffers', 'settings', DEFAULT_BUFFERS)
  const decorations: Decoration[] = []
  for (const event of events) {
    if (event.allDay || event.block || event.auto || event.taskId) continue
    const start = new Date(event.start).getTime()
    const end = new Date(event.end).getTime()
    if (buffer) {
      decorations.push({ start: new Date(start - buffer * MINUTE).toISOString(), end: event.start, label: 'Buffer' })
      decorations.push({ start: event.end, end: new Date(end + buffer * MINUTE).toISOString(), label: 'Buffer' })
    }
    if (travel && event.location?.trim()) {
      decorations.push({ start: new Date(start - (buffer + travel) * MINUTE).toISOString(), end: new Date(start - buffer * MINUTE).toISOString(), label: `Travel · ${event.location}` })
    }
  }
  return decorations
}

export const buffers: PlannerPlugin = {
  id: 'buffers',
  name: 'Buffer and travel time',
  emoji: '🚗',
  category: 'Planning',
  description: 'Pad meetings with breathing room and block out travel before events that have a location. The auto-scheduler keeps that time free.',
  decorations: bufferDecorations,
  Settings: () => {
    const [settings, setSettings] = usePluginData('buffers', 'settings', DEFAULT_BUFFERS)
    return (
      <div className="field-row">
        <label className="field">Buffer around meetings
          <select value={settings.buffer} onChange={(event) => setSettings({ ...settings, buffer: Number(event.target.value) })}>
            {[0, 5, 10, 15, 30].map((minutes) => <option key={minutes} value={minutes}>{minutes ? `${minutes} minutes` : 'None'}</option>)}
          </select>
        </label>
        <label className="field">Travel before events with a location
          <select value={settings.travel} onChange={(event) => setSettings({ ...settings, travel: Number(event.target.value) })}>
            {[0, 10, 15, 20, 30, 45, 60].map((minutes) => <option key={minutes} value={minutes}>{minutes ? `${minutes} minutes` : 'None'}</option>)}
          </select>
        </label>
      </div>
    )
  },
  CalendarPanel: () => {
    const [settings] = usePluginData('buffers', 'settings', DEFAULT_BUFFERS)
    return <p className="side-note"><Car size={13} /> {settings.buffer} min buffers · {settings.travel} min travel shown as hatched time.</p>
  },
}

/* ——— The scheduler ——— */

function minutesOf(value: string) {
  const [hours, minutes] = value.split(':').map(Number)
  return hours * 60 + minutes
}

function clockText(minute: number) {
  return `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
}

function subtract(windows: Interval[], busy: Interval[]): Interval[] {
  let free = windows
  for (const [start, end] of busy) {
    free = free.flatMap(([from, to]): Interval[] => {
      if (end <= from || start >= to) return [[from, to]]
      return ([[from, start], [end, to]] as Interval[]).filter(([a, b]) => b - a >= 5 * MINUTE)
    })
  }
  return free
}

function taskScore(task: Task, today: string) {
  return [task.due ?? '9999-12-31', task.priority || 4, task.date && task.date <= today ? 0 : 1, task.order] as const
}

export function scheduleTasks(tasks: Task[], events: PlannerEvent[], options: {
  from: Date; days: number; hours: WorkHours; windows?: Interval[]
}) {
  const today = dayKey(options.from)
  const lastDay = dayKey(addDays(options.from, options.days - 1))
  const startAt = Math.ceil(options.from.getTime() / (15 * MINUTE)) * 15 * MINUTE
  const timed = events.filter((event) => !event.allDay)
  const busy: Interval[] = timed.filter((event) => !event.block)
    .map((event): Interval => [new Date(event.start).getTime(), new Date(event.end).getTime()])
  if (isPluginOn('buffers')) for (const decoration of bufferDecorations(timed)) busy.push([new Date(decoration.start).getTime(), new Date(decoration.end).getTime()])
  const blocks = isPluginOn('time-blocking') ? timed.filter((event) => event.block) : []

  let windows: Interval[] = options.windows ?? []
  if (!options.windows) {
    for (let offset = 0; offset < options.days; offset++) {
      const day = addDays(dateFromDay(today), offset)
      const key = dayKey(day)
      const dayBlocks = blocks.filter((event) => dayKey(new Date(event.start)) === key)
      if (dayBlocks.length) {
        windows.push(...dayBlocks.map((event): Interval => [new Date(event.start).getTime(), new Date(event.end).getTime()]))
        continue
      }
      if (options.hours.skipWeekends && (day.getDay() === 0 || day.getDay() === 6)) continue
      windows.push([day.getTime() + minutesOf(options.hours.start) * MINUTE, day.getTime() + minutesOf(options.hours.end) * MINUTE])
    }
  }
  windows = windows.map(([from, to]): Interval => [Math.max(from, startAt), to]).filter(([from, to]) => to - from >= 5 * MINUTE)
  let free = subtract(windows, busy).sort((a, b) => a[0] - b[0])

  const candidates = tasks.filter((task) => !task.completed && ((task.date && task.date <= lastDay) || (task.due && task.due <= lastDay)))
    .sort((a, b) => {
      const sa = taskScore(a, today)
      const sb = taskScore(b, today)
      for (let i = 0; i < sa.length; i++) if (sa[i] !== sb[i]) return sa[i] < sb[i] ? -1 : 1
      return 0
    })
  const placed: PlannerEvent[] = []
  const unplaced: Task[] = []
  for (const task of candidates) {
    const length = (task.duration ?? 30) * MINUTE
    const earliest = task.date && task.date > today ? dateFromDay(task.date).getTime() : 0
    const index = free.findIndex(([from, to]) => Math.max(from, earliest) + length <= to)
    if (index === -1) { unplaced.push(task); continue }
    const [from, to] = free[index]
    const start = Math.max(from, earliest)
    placed.push({
      id: crypto.randomUUID(), title: task.title, allDay: false, calendarId: LOCAL_CALENDAR, taskId: task.id, auto: true,
      start: new Date(start).toISOString(), end: new Date(start + length).toISOString(),
    })
    free.splice(index, 1, ...([[from, start], [start + length, to]] as Interval[]).filter(([a, b]) => b - a >= 5 * MINUTE))
  }
  return { placed, unplaced }
}

/** Replace upcoming auto-scheduled events with a fresh plan. */
export function runAutoSchedule(events: PlannerEvent[]) {
  const hours = readPluginData('auto-schedule', 'hours', DEFAULT_HOURS)
  const now = Date.now()
  const tasks = getTasks()
  const done = new Set(tasks.filter((task) => task.completed).map((task) => task.id))
  const keep = events.filter((event) => !(event.auto && (new Date(event.end).getTime() > now || !done.has(event.taskId!))))
  const manual = new Set(keep.filter((event) => event.taskId && new Date(event.end).getTime() > now).map((event) => event.taskId))
  const result = scheduleTasks(tasks.filter((task) => !manual.has(task.id)), keep, { from: new Date(), days: hours.days, hours })
  updateLocalEvents((local) => [...local.filter((event) => !(event.auto && (new Date(event.end).getTime() > now || !done.has(event.taskId!)))), ...result.placed])
  return result
}

function ScheduleButton({ compact }: { compact?: boolean }) {
  const planner = usePlanner()
  const [result, setResult] = useState<string>('')
  return <>
    <button type="button" className={compact ? 'button' : 'button button-primary'} onClick={() => {
      const { placed, unplaced } = runAutoSchedule(planner.events)
      setResult(`${placed.length} scheduled${unplaced.length ? ` · ${unplaced.length} didn’t fit` : ''}`)
    }}><Wand2 size={14} /> Auto-schedule</button>
    {result && <span className="muted">{result}</span>}
  </>
}

function AutoScheduleBackground() {
  const planner = usePlanner()
  const [hours] = usePluginData('auto-schedule', 'hours', DEFAULT_HOURS)
  const local = useLocalEvents()
  const tasks = useTasks()
  useEffect(() => {
    if (!hours.reshuffle) return
    const check = () => {
      const now = Date.now()
      const done = new Set(getTasks().filter((task) => task.completed).map((task) => task.id))
      const slipped = local.some((event) => event.auto && event.taskId && !done.has(event.taskId) && new Date(event.end).getTime() < now)
      const freed = local.some((event) => event.auto && event.taskId && done.has(event.taskId) && new Date(event.start).getTime() > now)
      if (slipped || freed) runAutoSchedule(planner.events)
    }
    check()
    const timer = window.setInterval(check, 60_000)
    return () => window.clearInterval(timer)
  }, [hours.reshuffle, local, tasks, planner.events])
  return null
}

function ScheduledBadge({ task }: { task: Task }) {
  const { events } = usePlanner()
  if (task.completed) return null
  const now = Date.now()
  const next = events.filter((event) => event.taskId === task.id && !event.allDay && new Date(event.end).getTime() > now)
    .sort((a, b) => a.start.localeCompare(b.start))[0]
  return next ? <span className="badge badge-blue"><CalendarClock size={11} /> {slotTime.format(new Date(next.start))}</span> : null
}

export const autoSchedule: PlannerPlugin = {
  id: 'auto-schedule',
  name: 'Auto-scheduler',
  emoji: '🪄',
  category: 'Planning',
  description: 'Fills open calendar time with your to-dos by deadline, priority, and estimate, and reshuffles when you slip.',
  requires: ['estimates'],
  TaskBadges: ScheduledBadge,
  Background: AutoScheduleBackground,
  DayProperty: ({ day }) => day === dayKey(new Date()) ? <Property icon={<Sparkles size={15} />} label="Schedule"><ScheduleButton compact /></Property> : null,
  CalendarPanel: () => {
    const [hours] = usePluginData('auto-schedule', 'hours', DEFAULT_HOURS)
    return (
      <section className="side-panel">
        <h2><Wand2 size={15} /> Auto-scheduler</h2>
        <p>Places open to-dos for the next {hours.days} {hours.days === 1 ? 'day' : 'days'} between {hours.start} and {hours.end}{isPluginOn('time-blocking') ? ', inside focus blocks when a day has them' : ''}.</p>
        <div className="button-row"><ScheduleButton /></div>
        <button type="button" className="button" onClick={() => updateLocalEvents((events) => events.filter((event) => !(event.auto && new Date(event.end).getTime() > Date.now())))}>Clear upcoming</button>
      </section>
    )
  },
  Settings: () => {
    const [hours, setHours] = usePluginData('auto-schedule', 'hours', DEFAULT_HOURS)
    return <>
      <div className="field-row">
        <div className="field">Work starts<TimePicker label="Work starts" value={minutesOf(hours.start)} onChange={(minute) => setHours({ ...hours, start: clockText(minute) })} /></div>
        <div className="field">Work ends<TimePicker label="Work ends" value={minutesOf(hours.end)} onChange={(minute) => setHours({ ...hours, end: clockText(minute) })} /></div>
        <label className="field">Look ahead
          <select value={hours.days} onChange={(event) => setHours({ ...hours, days: Number(event.target.value) })}>
            {[1, 3, 5, 7, 14].map((days) => <option key={days} value={days}>{days} {days === 1 ? 'day' : 'days'}</option>)}
          </select>
        </label>
      </div>
      <label className="check-field"><input type="checkbox" checked={hours.skipWeekends} onChange={(event) => setHours({ ...hours, skipWeekends: event.target.checked })} /> Keep weekends free</label>
      <label className="check-field"><input type="checkbox" checked={hours.reshuffle} onChange={(event) => setHours({ ...hours, reshuffle: event.target.checked })} /> Reshuffle when a scheduled to-do slips or finishes early</label>
      <p className="field-help">To-dos without an estimate get 30 minutes. Events you place by hand stay where they are.</p>
    </>
  },
}

/* ——— Time blocking ——— */

function BlocksPanel() {
  const planner = usePlanner()
  const today = dayKey(new Date())
  const blocks = planner.events.filter((event) => event.block && dayKey(new Date(event.start)) >= today && dayKey(new Date(event.start)) <= dayKey(addDays(new Date(), 1)))
    .sort((a, b) => a.start.localeCompare(b.start))
  const [message, setMessage] = useState('')
  function fill(block: PlannerEvent) {
    const start = new Date(block.start).getTime()
    const end = new Date(block.end).getTime()
    const tasks = getTasks()
    const taken = new Set(planner.events.filter((event) => event.taskId && new Date(event.end).getTime() > Date.now()).map((event) => event.taskId))
    const inside = planner.events.filter((event) => !event.block && !event.allDay && new Date(event.start).getTime() < end && new Date(event.end).getTime() > start)
    const hours = readPluginData('auto-schedule', 'hours', DEFAULT_HOURS)
    const { placed, unplaced } = scheduleTasks(tasks.filter((task) => !taken.has(task.id)), inside, {
      from: new Date(Math.max(start, Date.now())), days: 1, hours, windows: [[start, end]],
    })
    updateLocalEvents((events) => [...events, ...placed.map((event) => ({ ...event, auto: undefined }))])
    setMessage(`${placed.length} to-dos placed in “${block.title}”${unplaced.length ? `, ${unplaced.length} left over` : ''}.`)
  }
  function addBlock() {
    const start = new Date()
    start.setMinutes(0, 0, 0)
    start.setHours(start.getHours() + 1)
    const end = new Date(start.getTime() + 120 * MINUTE)
    updateLocalEvents((events) => [...events, { id: crypto.randomUUID(), title: 'Deep work', start: start.toISOString(), end: end.toISOString(), allDay: false, calendarId: LOCAL_CALENDAR, block: true }])
  }
  return (
    <section className="side-panel">
      <h2><Target size={15} /> Focus blocks</h2>
      {blocks.length ? <ul className="block-list">{blocks.map((block) => (
        <li key={block.id}>
          <span><strong>{block.title}</strong><span className="muted">{dayKey(new Date(block.start)) === today ? '' : 'Tomorrow · '}{clock.format(new Date(block.start))}–{clock.format(new Date(block.end))}</span></span>
          <button type="button" className="button" onClick={() => fill(block)}>Fill</button>
        </li>
      ))}</ul> : <p>Reserve time for focused work, then fill it with to-dos. Mark any local event as a focus block in its editor.</p>}
      {message && <p>{message}</p>}
      <button type="button" className="button" onClick={addBlock}><Target size={14} /> New 2-hour block</button>
    </section>
  )
}

export const timeBlocking: PlannerPlugin = {
  id: 'time-blocking',
  name: 'Time blocking',
  emoji: '🧱',
  category: 'Planning',
  description: 'Reserve blocks like “Deep work 9–12” on the calendar and fill them with to-dos. The auto-scheduler fills blocks first.',
  CalendarPanel: BlocksPanel,
}

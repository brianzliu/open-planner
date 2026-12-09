import { useState, type DragEvent, type FormEvent, type ReactNode } from 'react'
import { BellRing, CalendarRange, ChevronLeft, ChevronRight, FileText, Plus } from 'lucide-react'
import { startOfWeek } from '../calendar-dates'
import { addDays, dateFromDay, dayKey, daysBetween, noteMarkdown, notesForDay, TASK_DRAG_TYPE, type Task } from '../model'
import {
  addTask, getTasks, isPlannedOn, plannedDays, setPlannedDays, sortTasks, toggleTask, updateTask, useEntries, usePlanner, usePluginData, usePluginOn, useTasks,
} from '../planner'
import { Checkbox, setTaskDrag } from '../tasks/TaskRow'
import { taskMenu } from '../tasks/TaskMenu'
import { useContextMenu } from '../ContextMenu'
import { PageHeader } from '../ui'
import { Slot } from './Slot'
import type { PlannerPlugin } from './types'
import './overview.css'

type Mode = 'week' | 'month'
const DAY_DRAG_TYPE = 'application/x-open-planner-from-day'
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const monthTitle = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })
const rangeFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

/** Move a dropped to-do to `day`. A to-do spread over several days swaps the day it was dragged from. */
function moveTo(event: DragEvent, day: string) {
  const data = event.dataTransfer.getData(TASK_DRAG_TYPE)
  if (!data) return
  event.preventDefault()
  const { id } = JSON.parse(data) as { id?: string }
  const task = getTasks().find((current) => current.id === id)
  if (!task || isPlannedOn(task, day)) return
  const from = event.dataTransfer.getData(DAY_DRAG_TYPE)
  const days = plannedDays(task)
  if (days.length > 1 && from) setPlannedDays(task.id, [...days.filter((current) => current !== from), day])
  else updateTask(task.id, { date: day })
}

function useDropTarget(day: string) {
  const [over, setOver] = useState(false)
  return {
    'data-drop': over,
    onDragOver: (event: DragEvent) => {
      if (!event.dataTransfer.types.includes(TASK_DRAG_TYPE)) return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
      setOver(true)
    },
    onDragLeave: (event: DragEvent<HTMLElement>) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setOver(false) },
    onDrop: (event: DragEvent) => { setOver(false); moveTo(event, day) },
  }
}

function OverviewTask({ task, day, compact }: { task: Task; day: string; compact?: boolean }) {
  const planner = usePlanner()
  const context = useContextMenu(() => taskMenu(task, planner), `Actions for ${task.title}`)
  return (
    <li className="overview-task" data-done={task.completed} data-selected={planner.selectedTaskId === task.id || context.open} draggable
      onContextMenu={context.onContextMenu}
      onDragStart={(event) => { setTaskDrag(event, { id: task.id, title: task.title, duration: task.duration }); event.dataTransfer.setData(DAY_DRAG_TYPE, day) }}>
      <Checkbox checked={task.completed} label={task.title} onToggle={() => toggleTask(task.id)} />
      <button type="button" className="overview-task-title" onClick={() => planner.selectTask(task.id)}>{task.title}</button>
      {!compact && task.notes?.trim() && <FileText size={12} className="overview-task-icon" aria-label="Has notes" />}
      {context.menu}
    </li>
  )
}

function DueItems({ day, tasks }: { day: string; tasks: Task[] }) {
  const planner = usePlanner()
  const due = tasks.filter((task) => task.due === day && !task.completed && !isPlannedOn(task, day))
  if (!due.length) return null
  return <ul className="overview-due">{due.map((task) => (
    <li key={task.id}><button type="button" onClick={() => planner.selectTask(task.id)}><BellRing size={11} /> <span>{task.title}</span></button></li>
  ))}</ul>
}

function QuickAdd({ day }: { day: string }) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  function submit(event: FormEvent) {
    event.preventDefault()
    if (title.trim()) addTask({ title: title.trim(), date: day })
    setTitle('')
  }
  if (!open) return <button type="button" className="overview-add" aria-label={`Add a to-do on ${rangeFormat.format(dateFromDay(day))}`} onClick={() => setOpen(true)}><Plus size={14} /></button>
  return (
    <form className="overview-add-form" onSubmit={submit}>
      <input autoFocus value={title} placeholder="To-do" aria-label="New to-do" onChange={(event) => setTitle(event.target.value)}
        onBlur={() => { if (!title.trim()) setOpen(false) }} onKeyDown={(event) => { if (event.key === 'Escape') { setTitle(''); setOpen(false) } }} />
    </form>
  )
}

function DayHeading({ day, children }: { day: string; children: React.ReactNode }) {
  const planner = usePlanner()
  const canOpen = planner.pages.some((page) => page.id === 'today')
  return canOpen
    ? <button type="button" className="overview-day-link" onClick={() => planner.openDay(day)}>{children}</button>
    : <span className="overview-day-link">{children}</span>
}

function WeekColumn({ day, tasks }: { day: string; tasks: Task[] }) {
  const { today } = usePlanner()
  const entries = useEntries()
  const drop = useDropTarget(day)
  const planned = sortTasks(tasks.filter((task) => isPlannedOn(task, day)))
  const notes = notesForDay(entries[day]).map(noteMarkdown).join('\n').trim()
  const done = planned.filter((task) => task.completed).length
  return (
    <section className="overview-column" data-today={day === today} data-past={day < today} {...drop} aria-label={rangeFormat.format(dateFromDay(day))}>
      <header>
        <DayHeading day={day}><span>{weekday.format(dateFromDay(day))}</span> <strong>{dateFromDay(day).getDate()}</strong></DayHeading>
        {planned.length > 0 && <span className="overview-count">{done}/{planned.length}</span>}
      </header>
      <ul className="overview-tasks">{planned.map((task) => <OverviewTask key={task.id} task={task} day={day} />)}</ul>
      <DueItems day={day} tasks={tasks} />
      <QuickAdd day={day} />
      {notes && <p className="overview-notes">{notes.split('\n').filter((line) => line.trim()).slice(0, 4).map((line) => line.replace(/^\s*(?:[#>]+|[-*+]\s+\[[ xX]\]|[-*+]|\d+\.)\s*/, '').replace(/[*`_~]+/g, '')).join('\n')}</p>}
      <Slot name="OverviewDay" day={day} />
    </section>
  )
}

function MonthCell({ day, tasks, outside }: { day: string; tasks: Task[]; outside: boolean }) {
  const { today } = usePlanner()
  const entries = useEntries()
  const drop = useDropTarget(day)
  const planned = sortTasks(tasks.filter((task) => isPlannedOn(task, day)))
  const due = tasks.filter((task) => task.due === day && !task.completed && !isPlannedOn(task, day)).length
  return (
    <div className="overview-cell" data-today={day === today} data-outside={outside} {...drop}>
      <header>
        <DayHeading day={day}><strong>{dateFromDay(day).getDate()}</strong></DayHeading>
        {due > 0 && <span className="overview-cell-due" title={`${due} due`}><BellRing size={11} /> {due}</span>}
        {notesForDay(entries[day]).some((note) => note.title.trim() || note.text.trim()) && <FileText size={11} className="overview-task-icon" aria-label="Has notes" />}
      </header>
      <ul className="overview-tasks">{planned.slice(0, 4).map((task) => <OverviewTask key={task.id} task={task} day={day} compact />)}</ul>
      {planned.length > 4 && <span className="overview-more">{planned.length - 4} more</span>}
    </div>
  )
}

/**
 * Week and month views. On its own it is a page with a Week/Month switch. Inside the planner page it gets the
 * mode, the day to start from, and the planner's own view switcher, so the two read as one page.
 */
export function OverviewView({ embedded }: { embedded?: { mode: Mode; anchor: string; switcher: ReactNode } }) {
  const [storedMode, setMode] = usePluginData<Mode>('overview', 'mode', 'week')
  const mode = embedded?.mode ?? storedMode
  const [anchor, setAnchor] = useState(() => embedded?.anchor ?? dayKey(new Date()))
  const { today } = usePlanner()
  const tasks = useTasks()
  const date = dateFromDay(anchor)
  const weekStart = dayKey(startOfWeek(date))
  const monthStart = new Date(date.getFullYear(), date.getMonth(), 1)
  const gridStart = dayKey(startOfWeek(monthStart))
  const monthEnd = dayKey(new Date(date.getFullYear(), date.getMonth() + 1, 0))
  const days = mode === 'week'
    ? daysBetween(weekStart, dayKey(addDays(dateFromDay(weekStart), 6)))
    : daysBetween(gridStart, dayKey(addDays(startOfWeek(dateFromDay(monthEnd)), 6)))
  const range = mode === 'week' ? [days[0], days[6]] : [dayKey(monthStart), monthEnd]
  const inView = days.some((day) => day === today)
  const title = mode === 'week' ? rangeFormat.formatRange(dateFromDay(days[0]), dateFromDay(days[6])) : monthTitle.format(monthStart)
  const step = (amount: number) => setAnchor(mode === 'week'
    ? dayKey(addDays(date, amount * 7))
    : dayKey(new Date(date.getFullYear(), date.getMonth() + amount, 1)))
  const multiDay = usePluginOn('multi-day')
  const visible = tasks.filter((task) => plannedDays(task).some((day) => day >= days[0] && day <= days[days.length - 1]) || (task.due && task.due >= days[0] && task.due <= days[days.length - 1]))

  return (
    <div className="overview-page">
      <PageHeader title={title} actions={<>
        {embedded?.switcher ?? (
          <div className="segmented-control" role="group" aria-label="View">
            <button type="button" aria-pressed={mode === 'week'} onClick={() => setMode('week')}>Week</button>
            <button type="button" aria-pressed={mode === 'month'} onClick={() => setMode('month')}>Month</button>
          </div>
        )}
        {!inView && <button type="button" className="button" onClick={() => setAnchor(today)}>Today</button>}
        <button type="button" className="icon-button" aria-label={`Previous ${mode}`} onClick={() => step(-1)}><ChevronLeft size={17} /></button>
        <button type="button" className="icon-button" aria-label={`Next ${mode}`} onClick={() => step(1)}><ChevronRight size={17} /></button>
      </>} />
      <Slot name="OverviewSummary" start={range[0]} end={range[1]} />
      {mode === 'week' ? (
        <div className="overview-week" data-multi={multiDay}>{days.map((day) => <WeekColumn key={day} day={day} tasks={visible} />)}</div>
      ) : (
        <div className="overview-month">
          {days.slice(0, 7).map((day) => <span key={day} className="overview-weekday">{weekday.format(dateFromDay(day))}</span>)}
          {days.map((day) => <MonthCell key={day} day={day} tasks={visible} outside={day < range[0] || day > range[1]} />)}
        </div>
      )}
    </div>
  )
}

export const overview: PlannerPlugin = {
  id: 'overview',
  name: 'Week and month',
  emoji: '🗓️',
  category: 'Planning',
  description: 'See every day of a week or month at once, past and future, from the Planner page. Drag to-dos between days.',
  defaultEnabled: true,
  pages: [{ id: 'overview', label: 'Week and month', Icon: CalendarRange, emoji: '🗓️', wide: true, foldInto: 'today', Component: () => <OverviewView /> }],
}

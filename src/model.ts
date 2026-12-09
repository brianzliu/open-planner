import { desktopRequest, isDesktop } from './desktop'

export type Priority = 0 | 1 | 2 | 3
export type Recurrence = 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly'
export type TaskStatus = 'todo' | 'doing'
export type Subtask = { id: string; title: string; completed: boolean }
export type TaskSource = { kind: 'github' | 'linear'; id: string; url: string; label?: string; closed?: boolean }

export type Task = {
  id: string
  title: string
  completed: boolean
  completedAt?: string
  createdAt: string
  order: number
  /** The first day the task is planned for (YYYY-MM-DD). Tasks without a date live in the inbox. */
  date?: string
  /** Further days to work on it, for work spread over several days before it is due. */
  workDays?: string[]
  listId?: string
  notes?: string
  due?: string
  duration?: number
  priority?: Priority
  tags?: string[]
  subtasks?: Subtask[]
  recurrence?: Recurrence
  status?: TaskStatus
  timeSpent?: number
  source?: TaskSource
}

export type TaskList = { id: string; name: string; emoji: string; color: string }
export type DayNote = { id: string; text: string; createdAt?: number; title?: string }
export type DayEntry = { notes?: string; notesTitle?: string; cards?: DayNote[] }
export type Entries = Record<string, DayEntry>

export const LEGACY_NOTE_ID = 'daily-note'

export function notesForDay(entry?: DayEntry): DayNote[] {
  const cards = entry?.cards ?? []
  if (entry?.notes === undefined && !entry?.notesTitle) return cards
  return [...cards, { id: LEGACY_NOTE_ID, title: entry.notesTitle, text: entry.notes ?? '' }]
}

export function noteMarkdown(note: Pick<DayNote, 'title' | 'text'>) {
  const title = note.title?.trim()
  return title ? [title, note.text].filter(Boolean).join('\n\n') : note.text
}
/** Version 1 stored tasks inside each day. They migrate into the task store. */
export type LegacyDayEntry = { tasks?: { id: string; title: string; completed: boolean }[]; notes?: string }

export type PlannerEvent = {
  id: string
  title: string
  start: string
  end: string
  allDay: boolean
  description?: string
  location?: string
  calendarId?: string
  calendarName?: string
  readOnly?: boolean
  recurrence?: string[]
  recurringEventId?: string
  timeZone?: string
  endTimeZone?: string
  taskId?: string
  block?: boolean
  auto?: boolean
  color?: string
  /** Who organized it, for events from Google Calendar. */
  organizer?: string
  attendees?: Attendee[]
  /** A video-call link. */
  conference?: string
  /** Ask Google Calendar to create a Meet link when saving. */
  addConference?: boolean
  links?: string[]
  /** Shows as free, so it doesn't block time. */
  free?: boolean
  visibility?: 'public' | 'private'
  /** Minutes before the start. Unset uses the calendar's default. */
  reminders?: number[]
  /** Days skipped in a repeating local event. */
  exdates?: string[]
}
export type Attendee = { email: string; name?: string; status?: 'needsAction' | 'declined' | 'tentative' | 'accepted'; organizer?: boolean }
export type EventDraft = Omit<PlannerEvent, 'id' | 'calendarName' | 'readOnly' | 'recurringEventId'>
export type Decoration = { start: string; end: string; label: string }

export const EMPTY_DAY: DayEntry = { notes: '' }
export const LOCAL_CALENDAR = 'local'
export const TASK_DRAG_TYPE = 'application/x-open-planner-task'
export type TaskDrag = { id?: string; title: string; duration?: number }

export function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function dateFromDay(key: string): Date {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function addDays(date: Date, amount: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + amount)
  return next
}

export function shiftDay(key: string, amount: number): string {
  return dayKey(addDays(dateFromDay(key), amount))
}

export function calendarRange(date: Date, view: 'week' | 'month') {
  const first = dateFromDay(dayKey(date))
  if (view === 'month') first.setDate(1)
  const start = addDays(first, -((first.getDay() + 6) % 7))
  return { start, end: addDays(start, view === 'week' ? 7 : 42) }
}

export function eventFromDraft(draft: EventDraft, id: string = crypto.randomUUID()): PlannerEvent {
  return { ...draft, calendarId: LOCAL_CALENDAR, id }
}

export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = Math.round(minutes % 60)
  if (!hours) return `${rest}m`
  return rest ? `${hours}h ${rest}m` : `${hours}h`
}

export function nextOccurrence(day: string, recurrence: Recurrence): string {
  const date = dateFromDay(day)
  switch (recurrence) {
    case 'daily': return shiftDay(day, 1)
    case 'weekdays': {
      let next = addDays(date, 1)
      while (next.getDay() === 0 || next.getDay() === 6) next = addDays(next, 1)
      return dayKey(next)
    }
    case 'weekly': return shiftDay(day, 7)
    case 'monthly': {
      const next = new Date(date.getFullYear(), date.getMonth() + 1, 1)
      next.setDate(Math.min(date.getDate(), new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()))
      return dayKey(next)
    }
    case 'yearly': return dayKey(new Date(date.getFullYear() + 1, date.getMonth(), date.getDate()))
  }
}

/** Every day a task is planned for, earliest first. `workDays` count only when multi-day planning is on. */
export function daysOf(task: Pick<Task, 'date' | 'workDays'>, multiDay: boolean): string[] {
  const days = [task.date, ...(multiDay ? task.workDays ?? [] : [])].filter((day): day is string => !!day)
  return [...new Set(days)].sort()
}

/** The task fields for a set of planned days: the earliest is `date`, the rest are `workDays`. */
export function plannedFields(days: string[]): Pick<Task, 'date' | 'workDays'> {
  const [date, ...rest] = [...new Set(days)].sort()
  return { date, workDays: rest.length ? rest : undefined }
}

/** Days from `from` to `to`, inclusive. */
export function daysBetween(from: string, to: string, skipWeekends = false): string[] {
  const days: string[] = []
  for (let day = from; day <= to && days.length < 366; day = shiftDay(day, 1)) {
    const weekday = dateFromDay(day).getDay()
    if (!skipWeekends || (weekday !== 0 && weekday !== 6)) days.push(day)
  }
  return days
}

const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

export function dueLabel(due: string, today = dayKey(new Date())) {
  if (due === today) return 'Due today'
  if (due === shiftDay(today, 1)) return 'Due tomorrow'
  if (due < today) return `Overdue · ${shortDate.format(dateFromDay(due))}`
  return `Due ${shortDate.format(dateFromDay(due))}`
}

export const RECURRENCE_LABELS: Record<Recurrence, string> = {
  daily: 'Every day', weekdays: 'Every weekday', weekly: 'Every week', monthly: 'Every month', yearly: 'Every year',
}

export const LIST_COLORS = ['#2383e2', '#9065b0', '#448361', '#d9730d', '#c14c8a', '#d44c47', '#cb912f', '#787774']

export function downloadFile(name: string, content: string, type: string) {
  if (isDesktop) {
    void desktopRequest({ command: 'saveFile', name, contents: content }).catch(() => {})
    return
  }
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = Object.assign(document.createElement('a'), { href: url, download: name })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

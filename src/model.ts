export type Task = { id: string; title: string; completed: boolean }
export type DayEntry = { tasks: Task[]; notes: string }
export type Entries = Record<string, DayEntry>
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
}
export type EventDraft = Omit<PlannerEvent, 'id' | 'calendarName' | 'readOnly' | 'recurringEventId'>

export const EMPTY_DAY: DayEntry = { tasks: [], notes: '' }
export const LOCAL_CALENDAR = 'local'
export const TASK_DRAG_TYPE = 'application/x-open-planner-task'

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

export function calendarRange(date: Date, view: 'week' | 'month') {
  const first = dateFromDay(dayKey(date))
  if (view === 'month') first.setDate(1)
  const start = addDays(first, -((first.getDay() + 6) % 7))
  return { start, end: addDays(start, view === 'week' ? 7 : 42) }
}

export function eventFromDraft(draft: EventDraft, id: string = crypto.randomUUID()): PlannerEvent {
  return { ...draft, calendarId: LOCAL_CALENDAR, id }
}

import { addDays, dateFromDay, dayKey, type PlannerEvent } from './model'

/** The subset of RFC 5545 repeat rules the editor offers, shared with Google Calendar. */

const CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: 'long' })
const MONTH_DAY = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

function ordinal(value: number) {
  const suffix = value % 100 >= 11 && value % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][value % 10] ?? 'th'
  return `${value}${suffix}`
}

export type RepeatOption = { label: string; rule?: string }

export function repeatOptions(day: string): RepeatOption[] {
  const date = dateFromDay(day)
  const weekday = WEEKDAY.format(date)
  const code = CODES[date.getDay()]
  return [
    { label: 'Does not repeat' },
    { label: 'Every day', rule: 'RRULE:FREQ=DAILY' },
    { label: 'Every weekday', rule: 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' },
    { label: `Every week on ${weekday}`, rule: `RRULE:FREQ=WEEKLY;BYDAY=${code}` },
    { label: `Every 2 weeks on ${weekday}`, rule: `RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=${code}` },
    { label: `Every month on the ${ordinal(date.getDate())}`, rule: `RRULE:FREQ=MONTHLY;BYMONTHDAY=${date.getDate()}` },
    { label: `Every year on ${MONTH_DAY.format(date)}`, rule: 'RRULE:FREQ=YEARLY' },
  ]
}

export function repeatIndex(recurrence: string[] | undefined, day: string) {
  const rule = recurrence?.find((line) => line.startsWith('RRULE:'))
  return repeatOptions(day).findIndex((option) => option.rule === rule)
}

export function repeatLabel(recurrence: string[] | undefined, day: string) {
  const index = repeatIndex(recurrence, day)
  return index >= 0 ? repeatOptions(day)[index].label : 'Custom repeat'
}

type Rule = { freq: string; interval: number; byDay?: number[]; byMonthDay?: number; until?: string; count?: number }

function parse(recurrence: string[]): Rule | null {
  const line = recurrence.find((entry) => entry.startsWith('RRULE:'))
  if (!line) return null
  const parts = Object.fromEntries(line.slice(6).split(';').map((part) => part.split('=')))
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(parts.FREQ)) return null
  const until = parts.UNTIL ? `${parts.UNTIL.slice(0, 4)}-${parts.UNTIL.slice(4, 6)}-${parts.UNTIL.slice(6, 8)}` : undefined
  return {
    freq: parts.FREQ, interval: Math.max(1, Number(parts.INTERVAL) || 1), until, count: parts.COUNT ? Number(parts.COUNT) : undefined,
    byDay: parts.BYDAY?.split(',').map((code: string) => CODES.indexOf(code.slice(-2))).filter((index: number) => index >= 0),
    byMonthDay: parts.BYMONTHDAY ? Number(parts.BYMONTHDAY) : undefined,
  }
}

function matches(rule: Rule, start: Date, date: Date) {
  const days = Math.round((date.getTime() - start.getTime()) / 86_400_000)
  switch (rule.freq) {
    case 'DAILY': return days % rule.interval === 0
    case 'WEEKLY': {
      const weekdays = rule.byDay?.length ? rule.byDay : [start.getDay()]
      const weekStart = (value: Date) => addDays(value, -((value.getDay() + 6) % 7)).getTime()
      const weeks = Math.round((weekStart(date) - weekStart(start)) / (7 * 86_400_000))
      return weekdays.includes(date.getDay()) && weeks % rule.interval === 0
    }
    case 'MONTHLY': {
      const months = (date.getFullYear() - start.getFullYear()) * 12 + date.getMonth() - start.getMonth()
      return date.getDate() === (rule.byMonthDay ?? start.getDate()) && months % rule.interval === 0
    }
    default: return date.getMonth() === start.getMonth() && date.getDate() === start.getDate() && (date.getFullYear() - start.getFullYear()) % rule.interval === 0
  }
}

/** Days in [from, to) a repeating event falls on, starting from `startDay`. */
export function occurrenceDays(startDay: string, recurrence: string[], from: string, to: string): string[] {
  const rule = parse(recurrence)
  if (!rule) return startDay >= from && startDay < to ? [startDay] : []
  const start = dateFromDay(startDay)
  const result: string[] = []
  let count = 0
  for (let date = start, guard = 0; guard < 4000; date = addDays(date, 1), guard++) {
    const day = dayKey(date)
    if (day >= to || (rule.until && day > rule.until)) break
    if (!matches(rule, start, date)) continue
    count++
    if (rule.count && count > rule.count) break
    if (day >= from) result.push(day)
  }
  return result
}

function shiftBy(event: PlannerEvent, days: number): Pick<PlannerEvent, 'start' | 'end'> {
  if (event.allDay) return { start: dayKey(addDays(dateFromDay(event.start), days)), end: dayKey(addDays(dateFromDay(event.end), days)) }
  const move = (value: string) => { const date = new Date(value); date.setDate(date.getDate() + days); return date.toISOString() }
  return { start: move(event.start), end: move(event.end) }
}

/** Turn repeating local events into one event per occurrence between `from` and `to`. */
export function expandRepeats(events: PlannerEvent[], from: string, to: string): PlannerEvent[] {
  return events.flatMap((event) => {
    if (!event.recurrence?.length) return [event]
    const startDay = event.allDay ? event.start : dayKey(new Date(event.start))
    const skip = new Set(event.exdates)
    return occurrenceDays(startDay, event.recurrence, from, to).filter((day) => !skip.has(day)).map((day) => {
      const offset = Math.round((dateFromDay(day).getTime() - dateFromDay(startDay).getTime()) / 86_400_000)
      return { ...event, ...shiftBy(event, offset), id: day === startDay ? event.id : `${event.id}@${day}`, recurringEventId: event.id }
    })
  })
}

/** The day an occurrence of a repeating event falls on. */
export function occurrenceDay(event: Pick<PlannerEvent, 'start' | 'allDay'>) {
  return event.allDay ? event.start : dayKey(new Date(event.start))
}

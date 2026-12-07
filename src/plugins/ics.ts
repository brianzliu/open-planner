import { addDays, dayKey, type PlannerEvent } from '../model'

/** Parses iCalendar (.ics) text into planner events, expanding common repeat rules inside a window. */

type Property = { name: string; params: Record<string, string>; value: string }
type ParsedTime = { date: Date; allDay: boolean }

function unfold(text: string): string[] {
  return text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n')
}

function parseLine(line: string): Property | null {
  const colon = line.search(/:(?=(?:[^"]*"[^"]*")*[^"]*$)/)
  if (colon < 0) return null
  const [name, ...rawParams] = line.slice(0, colon).split(';')
  const params: Record<string, string> = {}
  for (const param of rawParams) {
    const [key, value = ''] = param.split('=')
    params[key.toUpperCase()] = value.replace(/^"|"$/g, '')
  }
  return { name: name.toUpperCase(), params, value: line.slice(colon + 1) }
}

function unescapeText(value: string) {
  return value.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1')
}

/** Converts a wall-clock time in an IANA zone to a UTC instant. */
function zonedTime(parts: number[], timeZone: string): Date {
  const [year, month, day, hour, minute, second] = parts
  const guess = Date.UTC(year, month - 1, day, hour, minute, second)
  try {
    const format = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    const read = (instant: number) => {
      const values = Object.fromEntries(format.formatToParts(new Date(instant)).map((part) => [part.type, Number(part.value)]))
      return Date.UTC(values.year, values.month - 1, values.day, values.hour % 24, values.minute, values.second)
    }
    const offset = read(guess) - guess
    const corrected = guess - offset
    return new Date(corrected - (read(corrected) - corrected - offset))
  } catch {
    return new Date(year, month - 1, day, hour, minute, second)
  }
}

function parseTime(property: Property): ParsedTime | null {
  const value = property.value.trim()
  const dateOnly = value.match(/^(\d{4})(\d{2})(\d{2})$/)
  if (dateOnly || property.params.VALUE === 'DATE') {
    const [, y, m, d] = value.match(/^(\d{4})(\d{2})(\d{2})/) ?? []
    return y ? { date: new Date(Number(y), Number(m) - 1, Number(d)), allDay: true } : null
  }
  const match = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/)
  if (!match) return null
  const parts = match.slice(1, 7).map((part) => Number(part ?? 0))
  if (match[7]) return { date: new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], parts[3], parts[4], parts[5])), allDay: false }
  if (property.params.TZID) return { date: zonedTime(parts, property.params.TZID), allDay: false }
  return { date: new Date(parts[0], parts[1] - 1, parts[2], parts[3], parts[4], parts[5]), allDay: false }
}

function parseDuration(value: string): number {
  const match = value.match(/^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/)
  if (!match) return 0
  const [, sign, weeks, days, hours, minutes, seconds] = match
  const ms = (((Number(weeks ?? 0) * 7 + Number(days ?? 0)) * 24 + Number(hours ?? 0)) * 60 + Number(minutes ?? 0)) * 60000 + Number(seconds ?? 0) * 1000
  return sign === '-' ? -ms : ms
}

const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']

function occurrences(start: Date, rule: string, until: Date, exclude: Set<number>): Date[] {
  const parts = Object.fromEntries(rule.split(';').map((part) => part.split('=')))
  const freq = parts.FREQ
  const interval = Number(parts.INTERVAL ?? 1) || 1
  const count = parts.COUNT ? Number(parts.COUNT) : Infinity
  const ruleUntil = parts.UNTIL ? parseTime({ name: 'UNTIL', params: {}, value: parts.UNTIL })?.date : undefined
  const end = ruleUntil && ruleUntil < until ? ruleUntil : until
  const byDay = parts.BYDAY?.split(',').map((day: string) => BYDAY.indexOf(day.slice(-2))).filter((day: number) => day >= 0)
  const result: Date[] = []
  let emitted = 0
  const push = (date: Date) => {
    if (date < start || date > end || emitted >= count) return
    emitted++
    if (!exclude.has(date.getTime())) result.push(date)
  }
  if (freq === 'WEEKLY' && byDay?.length) {
    const weekStart = addDays(start, -start.getDay())
    for (let week = 0; emitted < count && result.length < 500; week += interval) {
      const base = addDays(weekStart, week * 7)
      if (base > end) break
      for (const weekday of [...byDay].sort()) push(addDays(base, weekday))
    }
    return result
  }
  for (let i = 0; emitted < count && result.length < 500; i++) {
    const next = new Date(start)
    if (freq === 'DAILY') next.setDate(start.getDate() + i * interval)
    else if (freq === 'WEEKLY') next.setDate(start.getDate() + i * 7 * interval)
    else if (freq === 'MONTHLY') next.setMonth(start.getMonth() + i * interval)
    else if (freq === 'YEARLY') next.setFullYear(start.getFullYear() + i * interval)
    else { push(start); break }
    if (next > end) break
    push(next)
  }
  return result
}

export function parseIcs(text: string, feed: { id: string; name: string; color: string }, window: { start: Date; end: Date }): PlannerEvent[] {
  const events: PlannerEvent[] = []
  let current: Property[] | null = null
  for (const line of unfold(text)) {
    if (line === 'BEGIN:VEVENT') { current = []; continue }
    if (line === 'END:VEVENT' && current) {
      const get = (name: string) => current!.find((property) => property.name === name)
      const startProperty = get('DTSTART')
      const start = startProperty && parseTime(startProperty)
      if (start && get('STATUS')?.value !== 'CANCELLED') {
        const endProperty = get('DTEND')
        const duration = get('DURATION')
        let length = endProperty ? (parseTime(endProperty)?.date.getTime() ?? start.date.getTime()) - start.date.getTime()
          : duration ? parseDuration(duration.value) : start.allDay ? 86400000 : 3600000
        if (length <= 0) length = start.allDay ? 86400000 : 30 * 60000
        const exclude = new Set(current.filter((property) => property.name === 'EXDATE')
          .flatMap((property) => property.value.split(',').map((value) => parseTime({ ...property, value })?.date.getTime() ?? 0)))
        const rule = get('RRULE')?.value
        const starts = rule ? occurrences(start.date, rule, window.end, exclude) : [start.date]
        const uid = get('UID')?.value ?? `${start.date.getTime()}-${events.length}`
        for (const occurrence of starts) {
          const end = new Date(occurrence.getTime() + length)
          if (end < window.start || occurrence > window.end) continue
          events.push({
            id: `${uid}:${occurrence.getTime()}`,
            title: unescapeText(get('SUMMARY')?.value ?? 'Busy'),
            description: get('DESCRIPTION') ? unescapeText(get('DESCRIPTION')!.value) : undefined,
            location: get('LOCATION') ? unescapeText(get('LOCATION')!.value) : undefined,
            allDay: start.allDay,
            start: start.allDay ? dayKey(occurrence) : occurrence.toISOString(),
            end: start.allDay ? dayKey(addDays(occurrence, Math.max(1, Math.round(length / 86400000)))) : end.toISOString(),
            calendarId: `ics:${feed.id}`,
            calendarName: feed.name,
            readOnly: true,
            color: feed.color,
          })
        }
      }
      current = null
      continue
    }
    if (current) {
      const property = parseLine(line)
      if (property) current.push(property)
    }
  }
  return events
}

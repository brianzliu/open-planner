import { addDays, dateFromDay, dayKey } from './model'

const MINUTES_PER_DAY = 24 * 60

export function startOfWeek(date: Date): Date {
  return addDays(dateFromDay(dayKey(date)), -((date.getDay() + 6) % 7))
}

export function dateTimeInput(value: string): string {
  const date = new Date(value)
  return `${dayKey(date)}T${clockInput(date)}`
}

export function clockInput(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${hours}:${minutes}`
}

export function timeOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes()
}

export function timedInterval(start: string, end: string, day: Date) {
  const nextDay = addDays(day, 1)
  const startDate = new Date(start)
  const endDate = new Date(end)
  if (endDate <= day || startDate >= nextDay) return null
  return {
    start: startDate <= day ? 0 : timeOfDay(startDate),
    end: endDate >= nextDay ? MINUTES_PER_DAY : timeOfDay(endDate),
  }
}

export function atMinute(day: Date, minute: number): Date {
  const start = new Date(day)
  start.setHours(0, minute, 0, 0)
  return start
}

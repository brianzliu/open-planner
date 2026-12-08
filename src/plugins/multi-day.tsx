import { CalendarRange, Sun, X } from 'lucide-react'
import { dateFromDay, dayKey, daysBetween, type Task } from '../model'
import { plannedDays, setPlannedDays } from '../planner'
import { DatePicker } from '../pickers'
import { Property } from '../ui'
import type { PlannerPlugin } from './types'

const chipDate = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

/** Replaces the core "Planned for" field with a set of days, and offers to spread work until the due date. */
function PlannedDaysField({ task }: { task: Task }) {
  const today = dayKey(new Date())
  const days = plannedDays(task)
  const set = (next: string[]) => setPlannedDays(task.id, next)
  const spreadFrom = days[0] && days[0] > today ? days[0] : today
  const canSpread = !!task.due && task.due > spreadFrom && !task.completed
  const spreadDays = (skipWeekends: boolean) => [...days.filter((day) => day < spreadFrom), ...daysBetween(spreadFrom, task.due!, skipWeekends)]
  const same = (other: string[]) => other.length === days.length && other.every((day, index) => day === days[index])
  const spreadOptions = canSpread
    ? ([['Every day', false], ['Weekdays', true]] as const).filter(([, skip]) => !same(spreadDays(skip)))
    : []

  return <>
    <Property icon={<Sun size={15} />} label="Planned for">
      <div className="planned-days">
        {days.map((day) => (
          <span key={day} className="day-chip" data-past={day < today} data-today={day === today}>
            <DatePicker label={`Change ${chipDate.format(dateFromDay(day))}`} value={day} clearable={false} className="day-chip-label"
              onChange={(next) => { if (next) set([...days.filter((current) => current !== day), next]) }}>
              {day === today ? 'Today' : chipDate.format(dateFromDay(day))}
            </DatePicker>
            <button type="button" aria-label={`Remove ${chipDate.format(dateFromDay(day))}`} onClick={() => set(days.filter((current) => current !== day))}><X size={11} /></button>
          </span>
        ))}
        <DatePicker label="Add a day" clearable={false} className="button"
          onChange={(day) => { if (day) set([...days, day]) }}>{days.length ? '+ Day' : 'Pick a day'}</DatePicker>
        {days.length > 1 && <span className="muted planned-count">{days.length} days</span>}
      </div>
    </Property>
    {spreadOptions.length > 0 && (
      <Property icon={<CalendarRange size={15} />} label="Until due">
        <div className="button-row">
          {spreadOptions.map(([label, skip]) => <button key={label} type="button" className="button" onClick={() => set(spreadDays(skip))}>{label}</button>)}
        </div>
      </Property>
    )}
  </>
}

/** "Day 2 of 4" for a to-do spread over several days, as seen from one of them. */
function workDayLabel(task: Task, day: string) {
  const days = plannedDays(task)
  const index = days.indexOf(day)
  return days.length > 1 && index >= 0 ? `Day ${index + 1} of ${days.length}` : null
}

export const multiDay: PlannerPlugin = {
  id: 'multi-day',
  name: 'Multi-day to-dos',
  emoji: '📆',
  category: 'Planning',
  description: 'Plan a to-do for several days before it is due, so bigger work shows up on each day you will spend on it.',
  PlannedFor: PlannedDaysField,
  TaskBadges: ({ task, day }) => {
    const label = day ? workDayLabel(task, day) : null
    return label ? <span className="badge" title="Planned over several days"><CalendarRange size={11} /> {label}</span> : null
  },
}

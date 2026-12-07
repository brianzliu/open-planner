import { CalendarClock, CalendarRange, Sun, X } from 'lucide-react'
import { dateFromDay, dayKey, daysBetween, dueLabel, plannedDays, shiftDay, type Task } from '../model'
import { setPlannedDays, updateTask } from '../planner'
import { Property } from '../ui'

const chipDate = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

/**
 * When to work on a to-do and when it is due. A to-do can be planned for several days,
 * so work that is due later shows up on each day leading up to it.
 */
export function PlannedDaysFields({ task }: { task: Task }) {
  const today = dayKey(new Date())
  const days = plannedDays(task)
  const single = days.length <= 1
  const set = (next: string[]) => setPlannedDays(task.id, next)
  const pick = (day: string) => set(single ? [day] : [...days, day])
  const spreadFrom = days[0] && days[0] > today ? days[0] : today
  const canSpread = !!task.due && task.due > spreadFrom && !task.completed
  const spreadDays = (skipWeekends: boolean) => [...days.filter((day) => day < spreadFrom), ...daysBetween(spreadFrom, task.due!, skipWeekends)]
  const same = (other: string[]) => other.length === days.length && other.every((day, index) => day === days[index])
  const spreadOptions = canSpread
    ? ([['Every day until due', false], ['Weekdays until due', true]] as const).filter(([, skip]) => !same(spreadDays(skip)))
    : []

  return <>
    <Property icon={<Sun size={15} />} label="Planned for">
      <div className="planned-days">
        {days.map((day) => (
          <span key={day} className="day-chip" data-past={day < today} data-today={day === today}>
            {day === today ? 'Today' : chipDate.format(dateFromDay(day))}
            <button type="button" aria-label={`Remove ${chipDate.format(dateFromDay(day))}`} onClick={() => set(days.filter((current) => current !== day))}><X size={11} /></button>
          </span>
        ))}
        <input type="date" className="property-input day-picker" aria-label={single && days.length ? 'Change day' : 'Add a day'} value=""
          onChange={(event) => { if (event.target.value) pick(event.target.value) }} />
        {!days.includes(today) && <button type="button" className="button" onClick={() => pick(today)}>{single ? 'Today' : '+ Today'}</button>}
        {!days.includes(shiftDay(today, 1)) && <button type="button" className="button" onClick={() => pick(shiftDay(today, 1))}>{single ? 'Tomorrow' : '+ Tomorrow'}</button>}
        {days.length > 0 && !single && <span className="muted planned-count">{days.length} days</span>}
      </div>
    </Property>
    <Property icon={<CalendarClock size={15} />} label="Due">
      <input type="date" className="property-input" value={task.due ?? ''} onChange={(event) => updateTask(task.id, { due: event.target.value || undefined })} />
      {task.due && <span className="muted">{dueLabel(task.due, today)}</span>}
    </Property>
    {spreadOptions.length > 0 && (
      <Property icon={<CalendarRange size={15} />} label="Spread out">
        <div className="button-row">
          {spreadOptions.map(([label, skip]) => <button key={label} type="button" className="button" onClick={() => set(spreadDays(skip))}>{label}</button>)}
        </div>
      </Property>
    )}
  </>
}

/** "Day 2 of 4" for a to-do spread over several days, as seen from one of them. */
export function workDayLabel(task: Task, day: string) {
  const days = plannedDays(task)
  const index = days.indexOf(day)
  return days.length > 1 && index >= 0 ? `Day ${index + 1} of ${days.length}` : null
}

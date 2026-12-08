import { CalendarClock, Sun } from 'lucide-react'
import { dayKey, dueLabel, shiftDay, type Task } from '../model'
import { isPlannedOn, planOn, updateTask, useEnabledPlugins } from '../planner'
import { Property } from '../ui'

/** The day a to-do is planned for and the day it is due. A plugin can replace the planned-day field. */
export function PlanFields({ task }: { task: Task }) {
  const Override = useEnabledPlugins().find((plugin) => plugin.PlannedFor)?.PlannedFor
  const today = dayKey(new Date())
  const tomorrow = shiftDay(today, 1)
  return <>
    {Override ? <Override task={task} /> : (
      <Property icon={<Sun size={15} />} label="Planned for">
        <input type="date" className="property-input" value={task.date ?? ''} onChange={(event) => updateTask(task.id, { date: event.target.value || undefined })} />
        {task.date !== today && <button type="button" className="button" onClick={() => updateTask(task.id, { date: today })}>Today</button>}
        {task.date !== tomorrow && <button type="button" className="button" onClick={() => updateTask(task.id, { date: tomorrow })}>Tomorrow</button>}
      </Property>
    )}
    <Property icon={<CalendarClock size={15} />} label="Due">
      <input type="date" className="property-input" value={task.due ?? ''} onChange={(event) => updateTask(task.id, { due: event.target.value || undefined })} />
      {task.due && <span className="muted">{dueLabel(task.due, today)}</span>}
      {task.due && task.due > today && !task.completed && !isPlannedOn(task, today) && <button type="button" className="button" onClick={() => planOn(task, today)}>Work on it today</button>}
    </Property>
  </>
}

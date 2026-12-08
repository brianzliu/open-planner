import { CalendarClock, Sun } from 'lucide-react'
import { dayKey, dueLabel, type Task } from '../model'
import { isPlannedOn, planOn, updateTask, useEnabledPlugins } from '../planner'
import { DatePicker } from '../pickers'
import { Property } from '../ui'

/** The day a to-do is planned for and the day it is due. A plugin can replace the planned-day field. */
export function PlanFields({ task }: { task: Task }) {
  const Override = useEnabledPlugins().find((plugin) => plugin.PlannedFor)?.PlannedFor
  const today = dayKey(new Date())
  return <>
    {Override ? <Override task={task} /> : (
      <Property icon={<Sun size={15} />} label="Planned for">
        <DatePicker label="Planned for" value={task.date} placeholder="Inbox" onChange={(date) => updateTask(task.id, { date })} />
      </Property>
    )}
    <Property icon={<CalendarClock size={15} />} label="Due">
      <DatePicker label="Due" value={task.due} placeholder="No due date" onChange={(due) => updateTask(task.id, { due })}>
        {task.due ? dueLabel(task.due, today) : undefined}
      </DatePicker>
      {task.due && task.due > today && !task.completed && !isPlannedOn(task, today) && <button type="button" className="button" onClick={() => planOn(task, today)}>Work on it today</button>}
    </Property>
  </>
}

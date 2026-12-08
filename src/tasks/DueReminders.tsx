import { useState } from 'react'
import { BellRing, ChevronDown, ChevronRight } from 'lucide-react'
import { shiftDay, type Task } from '../model'
import { isPlannedOn, planOn, sortTasks, usePlanner, useTasks } from '../planner'
import { TaskRow } from './TaskRow'

/**
 * Reminders on a day's page: to-dos due that day that are planned for another day, overdue ones
 * on today, and, on today, a folded list of what is due in the next week.
 */
export function DueReminders({ day }: { day: string }) {
  const { today } = usePlanner()
  const tasks = useTasks().filter((task) => task.due && !task.completed && !isPlannedOn(task, day))
  const isToday = day === today
  const due = sortTasks(tasks.filter((task) => task.due === day || (isToday && task.due! < day)))
  const soon = isToday ? sortTasks(tasks.filter((task) => task.due! > day && task.due! <= shiftDay(day, 7))).sort((a, b) => a.due!.localeCompare(b.due!)) : []
  if (!due.length && !soon.length) return null
  return (
    <section className="due-reminders" aria-label="Due">
      {due.length > 0 && <ReminderGroup label={isToday ? 'Due' : 'Due this day'} tasks={due} day={day} icon open />}
      {soon.length > 0 && <ReminderGroup label="Due this week" tasks={soon} day={day} />}
    </section>
  )
}

function ReminderGroup({ label, tasks, day, icon, open: initial = false }: { label: string; tasks: Task[]; day: string; icon?: boolean; open?: boolean }) {
  const [open, setOpen] = useState(initial)
  const { today } = usePlanner()
  return (
    <div className="task-group">
      <button type="button" className="group-label group-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}{icon && <BellRing size={13} className="due-bell" />} {label} <span>{tasks.length}</span>
      </button>
      {open && (
        <ul className="task-list">
          {tasks.map((task) => (
            <TaskRow key={task.id} task={task} showDate action={
              <button type="button" className="button due-plan" onClick={() => planOn(task, day)}>{day === today ? 'Do today' : 'Plan for this day'}</button>
            } />
          ))}
        </ul>
      )}
    </div>
  )
}

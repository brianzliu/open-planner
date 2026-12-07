import { CalendarClock, CalendarPlus, CalendarRange, Check, FileText, GripVertical, Trash2 } from 'lucide-react'
import { dateFromDay, dayKey, dueLabel, plannedDays, TASK_DRAG_TYPE, type Task, type TaskDrag } from '../model'
import { deleteTask, toggleTask, usePlanner } from '../planner'
import { Slot } from '../plugins/Slot'
import { workDayLabel } from './PlannedDays'

const shortDay = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

export function setTaskDrag(event: React.DragEvent, task: TaskDrag) {
  event.dataTransfer.setData(TASK_DRAG_TYPE, JSON.stringify(task))
  event.dataTransfer.setData('text/plain', task.title)
  event.dataTransfer.effectAllowed = 'copyMove'
}

export function Checkbox({ checked, label, onToggle }: { checked: boolean; label: string; onToggle: () => void }) {
  return (
    <button type="button" className="task-check" aria-label={label} aria-pressed={checked} onClick={onToggle}>
      <span className="checkbox" data-checked={checked} aria-hidden="true">{checked && <Check size={12} strokeWidth={3} />}</span>
    </button>
  )
}

/** A to-do in a list. `day` is the day being viewed, for to-dos spread over several days. */
export function TaskRow({ task, showDate, day }: { task: Task; showDate?: boolean; day?: string }) {
  const planner = usePlanner()
  const selected = planner.selectedTaskId === task.id
  const today = dayKey(new Date())
  const span = day ? workDayLabel(task, day) : null
  const spanDays = plannedDays(task).length
  const dueTone = task.completed || !task.due ? '' : task.due < today ? 'badge-red' : task.due === today ? 'badge-orange' : ''
  return (
    <li className={task.completed ? 'task-row is-done' : 'task-row'} data-selected={selected} draggable
      onDragStart={(event) => setTaskDrag(event, { id: task.id, title: task.title, duration: task.duration })}>
      <span className="task-grip" aria-hidden="true"><GripVertical size={14} /></span>
      <Checkbox checked={task.completed} label={task.title} onToggle={() => toggleTask(task.id)} />
      <button type="button" className="task-main" onClick={() => planner.selectTask(selected ? null : task.id)} aria-label={`Open ${task.title}`}>
        <span className="task-title">{task.title}</span>
        <span className="task-badges">
          {showDate && task.date && <span className="badge">{shortDay.format(dateFromDay(task.date))}{spanDays > 1 ? ` +${spanDays - 1}` : ''}</span>}
          {span && <span className="badge" title="Planned over several days"><CalendarRange size={11} /> {span}</span>}
          {task.due && <span className={`badge ${dueTone}`}><CalendarClock size={11} /> {dueLabel(task.due, today)}</span>}
          {task.notes?.trim() && <span className="badge" title="Has notes"><FileText size={12} /></span>}
          <Slot name="TaskBadges" task={task} />
        </span>
      </button>
      <span className="task-actions">
        <Slot name="TaskActions" task={task} />
        <button type="button" className="icon-button" aria-label={`Schedule ${task.title}`} title="Schedule on calendar"
          onClick={() => planner.schedule({ title: task.title, taskId: task.id, duration: task.duration })}><CalendarPlus size={15} /></button>
        <button type="button" className="icon-button" aria-label={`Delete ${task.title}`} title="Delete to-do"
          onClick={() => { if (selected) planner.selectTask(null); deleteTask(task.id) }}><Trash2 size={14} /></button>
      </span>
    </li>
  )
}

import { useRef } from 'react'
import { CalendarClock, CalendarDays, Check, FileText, Flag, MoreHorizontal } from 'lucide-react'
import { useContextMenu } from '../ContextMenu'
import { DatePicker } from '../pickers'
import { PRIORITIES, priorityMenu, taskMenu } from './TaskMenu'
import { dateFromDay, dayKey, dueLabel, TASK_DRAG_TYPE, type Task, type TaskDrag } from '../model'
import { planOn, toggleTask, updateTask, usePlanner, usePluginOn } from '../planner'
import { Slot } from '../plugins/Slot'

const shortDay = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

export function setTaskDrag(event: React.DragEvent, task: TaskDrag) {
  event.dataTransfer.setData(TASK_DRAG_TYPE, JSON.stringify(task))
  event.dataTransfer.setData('text/plain', task.title)
  event.dataTransfer.effectAllowed = 'copyMove'
}

export function Checkbox({ checked, label, onToggle }: { checked: boolean; label: string; onToggle: () => void }) {
  return (
    <button type="button" className="task-check" aria-label={label} aria-pressed={checked} onClick={onToggle}>
      <span className="checkbox" data-checked={checked} aria-hidden="true"><Check className="task-check-mark" size={12} strokeWidth={3} /></span>
    </button>
  )
}

/** A to-do in a list. `day` is the day being viewed, for to-dos spread over several days. */
export function TaskRow({ task, showDate, day, action }: { task: Task; showDate?: boolean; day?: string; action?: React.ReactNode }) {
  const planner = usePlanner()
  const selected = planner.selectedTaskId === task.id
  const today = dayKey(new Date())
  const dueTone = task.completed || !task.due ? '' : task.due < today ? 'badge-red' : task.due === today ? 'badge-orange' : ''
  const context = useContextMenu(() => taskMenu(task, planner), `Actions for ${task.title}`)
  const more = useRef<HTMLButtonElement>(null)
  const flag = useRef<HTMLButtonElement>(null)
  const priorityOn = usePluginOn('priority')
  const priorityPicker = useContextMenu(() => priorityMenu(task), 'Priority')
  const level = PRIORITIES.find((option) => option.value === task.priority)
  return (
    <li className={task.completed ? 'task-row is-done' : 'task-row'} data-selected={selected} data-menu={context.open || priorityPicker.open} draggable
      onContextMenu={context.onContextMenu}
      onDragStart={(event) => setTaskDrag(event, { id: task.id, title: task.title, duration: task.duration })}>
      <Checkbox checked={task.completed} label={task.title} onToggle={() => toggleTask(task.id)} />
      <button type="button" className="task-main" onClick={() => planner.selectTask(selected ? null : task.id)} aria-label={`Open ${task.title}`}>
        <span className="task-title">{task.title}</span>
        <span className="task-badges">
          {showDate && task.date && <span className="badge">{shortDay.format(dateFromDay(task.date))}</span>}
          {task.due && !(task.completed) && <span className={`badge ${dueTone}`}><CalendarClock size={11} /> {dueLabel(task.due, today)}</span>}
          {task.notes?.trim() && <span className="badge" title="Has notes"><FileText size={12} /></span>}
          <Slot name="TaskBadges" task={task} day={day} />
        </span>
      </button>
      {action}
      <span className="task-actions">
        <Slot name="TaskActions" task={task} />
        {!task.completed && <>
          <DatePicker label="Plan for" value={task.date} className="icon-button task-quick" onChange={(value) => value ? planOn(task, value) : updateTask(task.id, { date: undefined, workDays: undefined })}>
            <CalendarDays size={15} />
          </DatePicker>
          <DatePicker label="Due date" value={task.due} className="icon-button task-quick" onChange={(value) => updateTask(task.id, { due: value })}>
            <CalendarClock size={15} />
          </DatePicker>
          {priorityOn && (
            <button type="button" ref={flag} className="icon-button task-quick" data-set={!!level} aria-label={level ? `Priority: ${level.label}` : 'Priority'} title="Priority"
              onClick={() => flag.current && priorityPicker.openAt(flag.current)}>
              <Flag size={15} color={level?.color} fill={level ? level.color : 'none'} />
            </button>
          )}
        </>}
        <button type="button" ref={more} className="icon-button task-quick" aria-label={`More actions for ${task.title}`} title="More"
          onClick={() => more.current && context.openAt(more.current)}><MoreHorizontal size={15} /></button>
      </span>
      {context.menu}
      {priorityPicker.menu}
    </li>
  )
}

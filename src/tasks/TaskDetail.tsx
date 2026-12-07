import { useEffect } from 'react'
import { CalendarDays, CalendarPlus, ChevronsRight, FolderOpen, Sun, Trash2 } from 'lucide-react'
import { dayKey, shiftDay } from '../model'
import { deleteTask, toggleTask, updateTask, useEnabledPlugins, useLists, usePlanner, useTasks } from '../planner'
import { NoteEditor } from '../notes/NoteEditor'
import { Slot } from '../plugins/Slot'
import { Property } from '../ui'
import { Checkbox } from './TaskRow'

const stamp = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

/** A Notion-style side peek with the task's properties and its own notes. */
export function TaskDetail() {
  const planner = usePlanner()
  const tasks = useTasks()
  const lists = useLists()
  const listsOn = useEnabledPlugins().some((plugin) => plugin.id === 'task-lists' || plugin.id === 'projects')
  const task = tasks.find((current) => current.id === planner.selectedTaskId)
  const today = dayKey(new Date())

  useEffect(() => {
    if (!planner.selectedTaskId) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !(event.target as HTMLElement).closest('textarea, input, [role=menu]')) planner.selectTask(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [planner])

  if (!task) return null
  return (
    <aside className="task-peek" aria-label="To-do details">
      <div className="peek-toolbar">
        <button type="button" className="icon-button" aria-label="Close details" title="Close" onClick={() => planner.selectTask(null)}><ChevronsRight size={18} /></button>
        <span className="peek-crumb">{lists.find((list) => list.id === task.listId)?.name ?? (task.date ? 'Planned' : 'Inbox')}</span>
        <button type="button" className="icon-button" aria-label="Schedule on calendar" title="Schedule on calendar" onClick={() => planner.schedule({ title: task.title, taskId: task.id, duration: task.duration })}><CalendarPlus size={16} /></button>
        <button type="button" className="icon-button" aria-label="Delete to-do" title="Delete" onClick={() => { planner.selectTask(null); deleteTask(task.id) }}><Trash2 size={15} /></button>
      </div>
      <div className="peek-body">
        <div className="peek-title">
          <Checkbox checked={task.completed} label={task.completed ? 'Mark as not done' : 'Mark as done'} onToggle={() => toggleTask(task.id)} />
          <textarea aria-label="To-do title" rows={1} value={task.title} maxLength={200}
            onChange={(event) => updateTask(task.id, { title: event.target.value.replace(/\n/g, ' ') })}
            onBlur={(event) => { if (!event.target.value.trim()) updateTask(task.id, { title: 'Untitled' }) }} />
        </div>
        <dl className="page-properties">
          <Property icon={<Sun size={15} />} label="Planned for">
            <input type="date" className="property-input" value={task.date ?? ''} onChange={(event) => updateTask(task.id, { date: event.target.value || undefined })} />
            {task.date !== today && <button type="button" className="button" onClick={() => updateTask(task.id, { date: today })}>Today</button>}
            {task.date !== shiftDay(today, 1) && <button type="button" className="button" onClick={() => updateTask(task.id, { date: shiftDay(today, 1) })}>Tomorrow</button>}
          </Property>
          {listsOn && (
            <Property icon={<FolderOpen size={15} />} label="List">
              <select className="property-input" value={task.listId ?? ''} onChange={(event) => updateTask(task.id, { listId: event.target.value || undefined })}>
                <option value="">Inbox</option>
                {lists.map((list) => <option key={list.id} value={list.id}>{list.emoji} {list.name}</option>)}
              </select>
            </Property>
          )}
          <Slot name="TaskFields" task={task} />
          <Property icon={<CalendarDays size={15} />} label="Created"><span className="muted">{stamp.format(new Date(task.createdAt))}</span></Property>
          {task.completedAt && <Property icon={<CalendarDays size={15} />} label="Completed"><span className="muted">{stamp.format(new Date(task.completedAt))}</span></Property>}
        </dl>
        <hr className="page-divider" />
        <NoteEditor key={task.id} value={task.notes ?? ''} placeholder="Add notes, links, or details…" day={task.date}
          onChange={(notes) => updateTask(task.id, { notes })} />
      </div>
    </aside>
  )
}

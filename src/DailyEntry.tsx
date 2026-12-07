import { useState, type FormEvent } from 'react'
import { CalendarPlus, Check, GripVertical, Pencil, Plus, Trash2, X } from 'lucide-react'
import { type DayEntry, type Entries, type Task, TASK_DRAG_TYPE } from './model'
import { Suggestions } from './Suggestions'

type DailyEntryProps = {
  date: string
  entry: DayEntry
  entries: Entries
  onChange: (update: (entry: DayEntry) => DayEntry) => void
  onSchedule: (title: string) => void
}

export function setTaskDrag(event: React.DragEvent, title: string) {
  event.dataTransfer.setData(TASK_DRAG_TYPE, title)
  event.dataTransfer.effectAllowed = 'copy'
}

export function DailyEntry({ date, entry, entries, onChange, onSchedule }: DailyEntryProps) {
  const [taskTitle, setTaskTitle] = useState('')
  const [editing, setEditing] = useState<{ id: string; title: string } | null>(null)
  const [notesFocused, setNotesFocused] = useState(false)
  const [noteCaret, setNoteCaret] = useState(0)
  const noteLine = entry.notes.slice(0, noteCaret).split('\n').length - 1
  const noteQuery = entry.notes.split('\n')[noteLine] ?? ''
  const completed = entry.tasks.filter((task) => task.completed).length

  function updateTask(id: string, update: (task: Task) => Task) {
    onChange((day) => ({ ...day, tasks: day.tasks.map((task) => task.id === id ? update(task) : task) }))
  }

  function addTask(event: FormEvent) {
    event.preventDefault()
    const title = taskTitle.trim()
    if (!title) return
    const task = { id: crypto.randomUUID(), title, completed: false }
    onChange((day) => ({ ...day, tasks: [...day.tasks, task] }))
    setTaskTitle('')
  }

  function saveEdit(event: FormEvent) {
    event.preventDefault()
    if (editing?.title.trim()) {
      updateTask(editing.id, (task) => ({ ...task, title: editing.title.trim() }))
      setEditing(null)
    }
  }

  return (
    <div className="daily-sections">
      <section className="work-panel" aria-labelledby="tasks-heading">
        <header className="panel-heading">
          <h2 id="tasks-heading">To-dos</h2>
          {entry.tasks.length > 0 && <span className="progress-label">
            <span className="progress-bar" aria-hidden="true"><span style={{ width: `${completed / entry.tasks.length * 100}%` }} /></span>
            {completed}/{entry.tasks.length}
          </span>}
        </header>
        {entry.tasks.length > 0 ? (
          <ul className="task-list">
            {entry.tasks.map((task) => (
              <li key={task.id} className={task.completed ? 'task-row is-done' : 'task-row'}>
                {editing?.id === task.id ? (
                  <form className="task-edit" onSubmit={saveEdit}>
                    <input autoFocus aria-label="Edit to-do title" maxLength={200} value={editing.title}
                      onChange={(event) => setEditing({ id: task.id, title: event.target.value })}
                      onKeyDown={(event) => { if (event.key === 'Escape') setEditing(null) }} />
                    <button type="submit" className="icon-button" aria-label="Save to-do" disabled={!editing.title.trim()}><Check size={16} /></button>
                    <button type="button" className="icon-button" aria-label="Cancel editing" onClick={() => setEditing(null)}><X size={16} /></button>
                  </form>
                ) : (
                  <>
                    <button type="button" className="task-check" aria-label={task.title} aria-pressed={task.completed}
                      onClick={() => updateTask(task.id, (current) => ({ ...current, completed: !current.completed }))}>
                      <span className="checkbox" aria-hidden="true">{task.completed && <Check size={12} strokeWidth={3} />}</span>
                    </button>
                    <span className="task-title" onDoubleClick={() => setEditing({ id: task.id, title: task.title })}>{task.title}</span>
                    <span className="task-actions">
                      <button type="button" className="icon-button" aria-label={`Schedule ${task.title}`} title="Schedule on calendar" onClick={() => onSchedule(task.title)}><CalendarPlus size={15} /></button>
                      <button type="button" className="icon-button" aria-label={`Edit ${task.title}`} title="Edit to-do" onClick={() => setEditing({ id: task.id, title: task.title })}><Pencil size={14} /></button>
                      <button type="button" className="icon-button" aria-label={`Delete ${task.title}`} title="Delete to-do"
                        onClick={() => onChange((day) => ({ ...day, tasks: day.tasks.filter((item) => item.id !== task.id) }))}><Trash2 size={14} /></button>
                    </span>
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : null}
        <form className="task-composer" onSubmit={addTask}>
          <Plus size={16} aria-hidden="true" />
          <input aria-label="New to-do" placeholder={entry.tasks.length ? 'Add a to-do' : 'What do you want to get done? Press Enter to add'} value={taskTitle} maxLength={200}
            onChange={(event) => setTaskTitle(event.target.value)} />
          <button className="button" type="submit" disabled={!taskTitle.trim()}>Add ↵</button>
        </form>
        <Suggestions entries={entries} query={taskTitle} date={date} onSelect={(title) => setTaskTitle(title.slice(0, 200))} />
      </section>
      <section className="work-panel notes-panel" aria-labelledby="notes-heading">
        <header className="panel-heading"><h2 id="notes-heading">Notes</h2></header>
        <div onFocus={() => setNotesFocused(true)} onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setNotesFocused(false)
        }}>
          <textarea aria-labelledby="notes-heading" placeholder="Write anything you want to remember…" value={entry.notes}
            onSelect={(event) => setNoteCaret(event.currentTarget.selectionStart)}
            onChange={(event) => {
              const { value, selectionStart } = event.currentTarget
              setNoteCaret(selectionStart)
              onChange((day) => ({ ...day, notes: value }))
            }} />
          {notesFocused && <Suggestions entries={entries} query={noteQuery} date={date}
            onSelect={(text) => onChange((day) => {
              const lines = day.notes.split('\n')
              lines[noteLine] = text
              return { ...day, notes: lines.join('\n') }
            })} />}
        </div>
      </section>
    </div>
  )
}

export function TaskTray({ tasks, label, calendarName, onSchedule }: { tasks: Task[]; label: string; calendarName: string; onSchedule: (title: string) => void }) {
  return (
    <aside className="work-panel task-tray" aria-labelledby="tray-heading">
      <header className="panel-heading"><h2 id="tray-heading">To-dos</h2><p>{label}</p></header>
      {tasks.length ? (
        <>
          <p className="tray-hint">Drop onto {calendarName} or select a to-do to pick a time.</p>
          <ul>
            {tasks.map((task) => (
              <li key={task.id}>
                <button className="tray-task" draggable onDragStart={(event) => setTaskDrag(event, task.title)} onClick={() => onSchedule(task.title)}>
                  <GripVertical size={14} aria-hidden="true" /><span>{task.title}</span><CalendarPlus size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : <p className="panel-empty">Add a to-do in your daily planner to schedule it here.</p>}
    </aside>
  )
}

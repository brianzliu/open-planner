import { useState, type FormEvent } from 'react'
import { CalendarPlus, Check, CheckCircle2, Circle, GripVertical, ListTodo, NotebookPen, Pencil, Plus, X } from 'lucide-react'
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
          <div className="section-icon"><ListTodo size={19} /></div>
          <div><h2 id="tasks-heading">To-dos</h2><p>What do you want to get done?</p></div>
          {entry.tasks.length > 0 && <span className="progress-label"><CheckCircle2 size={15} /> {completed} of {entry.tasks.length} done</span>}
        </header>
        <form className="task-composer" onSubmit={addTask}>
          <Plus size={19} aria-hidden="true" />
          <input aria-label="New to-do" placeholder="Add a to-do…" value={taskTitle} maxLength={200}
            onChange={(event) => setTaskTitle(event.target.value)} />
          <button className="button button-primary" type="submit" disabled={!taskTitle.trim()}>Add</button>
        </form>
        <Suggestions entries={entries} query={taskTitle} date={date} onSelect={(title) => setTaskTitle(title.slice(0, 200))} />
        {entry.tasks.length > 0 ? (
          <ul className="task-list">
            {entry.tasks.map((task) => (
              <li key={task.id} className={task.completed ? 'task-row is-done' : 'task-row'}>
                {editing?.id === task.id ? (
                  <form className="task-edit" onSubmit={saveEdit}>
                    <input autoFocus aria-label="Edit to-do title" maxLength={200} value={editing.title}
                      onChange={(event) => setEditing({ id: task.id, title: event.target.value })}
                      onKeyDown={(event) => { if (event.key === 'Escape') setEditing(null) }} />
                    <button type="submit" className="icon-button" aria-label="Save to-do" disabled={!editing.title.trim()}><Check size={17} /></button>
                    <button type="button" className="icon-button" aria-label="Cancel editing" onClick={() => setEditing(null)}><X size={17} /></button>
                  </form>
                ) : (
                  <>
                    <button type="button" className="task-check" aria-label={task.title} aria-pressed={task.completed}
                      onClick={() => updateTask(task.id, (current) => ({ ...current, completed: !current.completed }))}>
                      {task.completed ? <CheckCircle2 size={20} /> : <Circle size={20} />}
                    </button>
                    <span className="task-title">{task.title}</span>
                    <button type="button" className="icon-button" aria-label={`Schedule ${task.title}`} title="Schedule on calendar" onClick={() => onSchedule(task.title)}><CalendarPlus size={17} /></button>
                    <button type="button" className="icon-button" aria-label={`Edit ${task.title}`} title="Edit to-do" onClick={() => setEditing({ id: task.id, title: task.title })}><Pencil size={16} /></button>
                    <button type="button" className="icon-button" aria-label={`Delete ${task.title}`} title="Delete to-do"
                      onClick={() => onChange((day) => ({ ...day, tasks: day.tasks.filter((item) => item.id !== task.id) }))}><X size={17} /></button>
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : <p className="panel-empty">Your to-do list is empty.</p>}
      </section>
      <section className="work-panel notes-panel" aria-labelledby="notes-heading">
        <header className="panel-heading">
          <div className="section-icon"><NotebookPen size={19} /></div>
          <div><h2 id="notes-heading">Notes</h2><p>Keep track of what you want to remember.</p></div>
        </header>
        <div onFocus={() => setNotesFocused(true)} onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setNotesFocused(false)
        }}>
          <textarea aria-labelledby="notes-heading" placeholder="Start writing…" value={entry.notes}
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
      <header className="panel-heading"><div className="section-icon"><ListTodo size={18} /></div><div><h2 id="tray-heading">To-dos</h2><p>{label}</p></div></header>
      {tasks.length ? (
        <>
          <p className="tray-hint">Drop onto {calendarName} or select a to-do to pick a time.</p>
          <ul>
            {tasks.map((task) => (
              <li key={task.id}>
                <button className="tray-task" draggable onDragStart={(event) => setTaskDrag(event, task.title)} onClick={() => onSchedule(task.title)}>
                  <GripVertical size={16} aria-hidden="true" /><span>{task.title}</span><CalendarPlus size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : <p className="panel-empty">Add a to-do in your daily planner to schedule it here.</p>}
    </aside>
  )
}

import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { atMinute } from '../calendar-dates'
import { dateFromDay, dayKey, LOCAL_CALENDAR, type Task } from '../model'
import { addTask, updateLocalEvents, useEnabledPlugins, useEntries, useTasks } from '../planner'
import { Suggestions } from '../Suggestions'

/** The inline "+ Add a to-do" row. Plugins can parse the title for dates, durations, and more. */
export function TaskComposer({ defaults, placeholder, suggestDate }: {
  defaults: Partial<Task>; placeholder: string; suggestDate?: string
}) {
  const [title, setTitle] = useState('')
  const plugins = useEnabledPlugins()
  const tasks = useTasks()
  const entries = useEntries()
  const parser = plugins.find((plugin) => plugin.parseTitle)
  const today = dayKey(new Date())
  const parsed = title.trim() && parser?.parseTitle ? parser.parseTitle(title.trim(), today) : null

  function submit(event: FormEvent) {
    event.preventDefault()
    const text = title.trim()
    if (!text) return
    const { chips: _chips, at, title: cleanTitle, ...fields } = parsed ?? { title: text, chips: [] }
    const task = addTask({ ...defaults, ...fields, title: cleanTitle || text })
    const day = task.date ?? task.due
    if (at !== undefined && day) {
      const start = atMinute(dateFromDay(day), at)
      const end = new Date(start.getTime() + (task.duration ?? 30) * 60000)
      updateLocalEvents((events) => [...events, { id: crypto.randomUUID(), title: task.title, start: start.toISOString(), end: end.toISOString(), allDay: false, calendarId: LOCAL_CALENDAR, taskId: task.id }])
    }
    setTitle('')
  }

  return (
    <>
      <form className="task-composer" onSubmit={submit}>
        <Plus size={16} aria-hidden="true" />
        <input aria-label="New to-do" placeholder={placeholder} value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} />
        <button className="button" type="submit" disabled={!title.trim()}>Add ↵</button>
      </form>
      {parsed && parsed.chips.length > 0 && (
        <div className="parse-preview" aria-live="polite">{parsed.chips.map((chip) => <span className="badge badge-blue" key={chip}>{chip}</span>)}</div>
      )}
      <Suggestions tasks={tasks} entries={entries} query={title} date={suggestDate ?? today} onSelect={(text) => setTitle(text.slice(0, 200))} />
    </>
  )
}


import { Link2 } from 'lucide-react'
import { dateFromDay, dayKey, shiftDay } from '../model'
import { useEntries, usePlanner, useTasks } from '../planner'
import type { PlannerPlugin } from './types'

const linkDate = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

export const markdown: PlannerPlugin = {
  id: 'markdown',
  name: 'Markdown and slash commands',
  emoji: '✍️',
  category: 'Notes',
  description: 'Write notes with headings, checklists, lists, quotes, and code. Type “/” for a block menu, and notes render once you click away.',
}

function Backlinks({ day }: { day: string }) {
  const planner = usePlanner()
  const entries = useEntries()
  const tasks = useTasks()
  const token = `@${day}`
  const fromDays = Object.entries(entries).filter(([date, entry]) => date !== day && entry.notes.includes(token)).map(([date]) => date).sort().reverse()
  const fromTasks = tasks.filter((task) => task.notes?.includes(token))
  if (!fromDays.length && !fromTasks.length) return null
  return (
    <section className="backlinks" aria-labelledby="backlinks-heading">
      <h2 id="backlinks-heading"><Link2 size={14} /> Linked from</h2>
      <ul>
        {fromDays.map((date) => <li key={date}><button type="button" className="day-link" onClick={() => planner.openDay(date)}>{linkDate.format(dateFromDay(date))}</button><span className="muted">{snippet(entries[date].notes, token)}</span></li>)}
        {fromTasks.map((task) => <li key={task.id}><button type="button" className="day-link" onClick={() => planner.selectTask(task.id)}>{task.title}</button><span className="muted">{snippet(task.notes ?? '', token)}</span></li>)}
      </ul>
    </section>
  )
}

function snippet(text: string, token: string) {
  const line = text.split('\n').find((current) => current.includes(token)) ?? ''
  const clean = line.replace(/@(\d{4}-\d{2}-\d{2})/g, (_, day: string) => `@${linkDate.format(dateFromDay(day))}`).trim()
  return clean.length > 90 ? `${clean.slice(0, 90)}…` : clean
}

export const backlinks: PlannerPlugin = {
  id: 'backlinks',
  name: 'Backlinks',
  emoji: '🔗',
  category: 'Notes',
  description: 'Mention a day like @2026-12-03 in any note to link it. Each day lists the notes and to-dos that link to it.',
  requires: ['markdown'],
  DayFooter: Backlinks,
  noteCommands: [
    { id: 'today', label: 'Link to today', hint: 'Mention today’s page', keywords: 'link mention', insert: () => `@${dayKey(new Date())} ` },
    { id: 'tomorrow', label: 'Link to tomorrow', hint: 'Mention tomorrow’s page', keywords: 'link mention', insert: () => `@${shiftDay(dayKey(new Date()), 1)} ` },
    { id: 'yesterday', label: 'Link to yesterday', hint: 'Mention yesterday’s page', keywords: 'link mention', insert: () => `@${shiftDay(dayKey(new Date()), -1)} ` },
  ],
}

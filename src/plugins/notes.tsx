import { Link2 } from 'lucide-react'
import { dateFromDay, dayKey, noteMarkdown, notesForDay, shiftDay } from '../model'
import { useEntries, usePlanner, useTasks } from '../planner'
import type { PlannerPlugin } from './types'

const linkDate = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

export const richText: PlannerPlugin = {
  id: 'rich-text',
  name: 'Rich text notes',
  emoji: '📝',
  category: 'Notes',
  description: 'Notes that format like a doc: ⌘B bold, ⌘I italic, checklists, and Markdown shortcuts such as “# ” or “- [ ] ” as you type. Type “/” for blocks.',
  defaultEnabled: true,
  conflicts: ['markdown'],
}

export const markdown: PlannerPlugin = {
  id: 'markdown',
  name: 'Markdown notes',
  emoji: '✍️',
  category: 'Notes',
  description: 'Write notes as Markdown source that renders when you click away. Type “/” for blocks.',
  conflicts: ['rich-text'],
}

export const latex: PlannerPlugin = {
  id: 'latex',
  name: 'LaTeX math',
  emoji: '∑',
  category: 'Notes',
  description: 'Typeset math in notes: $x^2$ inline and $$…$$ on its own line. Works with rich text and Markdown notes.',
  noteCommands: [
    { id: 'math', label: 'Inline equation', hint: 'LaTeX inside a line', keywords: 'latex tex math formula', insert: () => '$x^2$' },
    { id: 'math-block', label: 'Equation block', hint: 'LaTeX on its own line', keywords: 'latex tex math formula display', insert: () => '$$\n\\sum_{i=1}^{n} i\n$$\n' },
  ],
}

function Backlinks({ day }: { day: string }) {
  const planner = usePlanner()
  const entries = useEntries()
  const tasks = useTasks()
  const token = `@${day}`
  const fromDays = Object.keys(entries).filter((date) => date !== day).sort().reverse().flatMap((date) => {
    const text = notesForDay(entries[date]).map(noteMarkdown).find((note) => note.includes(token))
    return text ? [{ date, text }] : []
  })
  const fromTasks = tasks.filter((task) => task.notes?.includes(token))
  if (!fromDays.length && !fromTasks.length) return null
  return (
    <section className="backlinks" aria-labelledby="backlinks-heading">
      <h2 id="backlinks-heading"><Link2 size={14} /> Linked from</h2>
      <ul>
        {fromDays.map(({ date, text }) => <li key={date}><button type="button" className="day-link" onClick={() => planner.openDay(date)}>{linkDate.format(dateFromDay(date))}</button><span className="muted">{snippet(text, token)}</span></li>)}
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
  DayFooter: Backlinks,
  noteCommands: [
    { id: 'today', label: 'Link to today', hint: 'Mention today’s page', keywords: 'link mention', insert: () => `@${dayKey(new Date())} ` },
    { id: 'tomorrow', label: 'Link to tomorrow', hint: 'Mention tomorrow’s page', keywords: 'link mention', insert: () => `@${shiftDay(dayKey(new Date()), 1)} ` },
    { id: 'yesterday', label: 'Link to yesterday', hint: 'Mention yesterday’s page', keywords: 'link mention', insert: () => `@${shiftDay(dayKey(new Date()), -1)} ` },
  ],
}

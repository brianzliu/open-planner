import { CircleCheck, History, NotebookText } from 'lucide-react'
import { dateFromDay, noteMarkdown, notesForDay, type Entries, type Task } from './model'
import './suggestions.css'

interface SuggestionsProps {
  tasks: Task[]
  entries: Entries
  query: string
  date: string
  onSelect: (text: string) => void
}

interface Match {
  date: string
  text: string
  kind: 'Task' | 'Note'
  score: number
  key: string
}

const suggestionDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
const commonWords = new Set(['and', 'are', 'for', 'had', 'has', 'have', 'the', 'that', 'this', 'was', 'were', 'with', 'what', 'when', 'will', 'you', 'your'])

function words(text: string): string[] {
  return text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').match(/[\p{L}\p{N}]+/gu) ?? []
}

function findMatches(tasks: Task[], entries: Entries, query: string, date: string) {
  const queryWords = words(query.slice(-240))
  const terms = new Set(queryWords.filter(word => word.length > 1 && !commonWords.has(word)))
  if (!terms.size) return []

  const phrase = queryWords.join(' ')
  const latestTerm = queryWords.at(-1)
  const byText = new Map<string, Match>()

  function add(date: string, text: string, kind: Match['kind']) {
    const candidate = words(text)
    const key = candidate.join(' ')
    if (!key || key === phrase) return

    let score = ` ${key}`.includes(` ${phrase}`) ? 6 : 0
    for (const term of terms) {
      if (candidate.includes(term)) score += 4
    }
    if (latestTerm && terms.has(latestTerm) && (score || terms.size === 1)
      && candidate.some(word => word !== latestTerm && word.startsWith(latestTerm))) {
      score += 2
    }
    if (!score) return

    const match = { date, text, kind, key, score }
    const previous = byText.get(key)
    if (!previous || previous.date < date) byText.set(key, match)
  }

  for (const task of tasks) {
    const taskDate = task.date ?? task.createdAt.slice(0, 10)
    if (taskDate < date) add(taskDate, task.title, 'Task')
  }
  for (const [entryDate, entry] of Object.entries(entries)) {
    if (entryDate >= date) continue
    for (const note of notesForDay(entry)) {
      for (const line of noteMarkdown(note).split(/\n+/)) {
        const sentences = line.replace(/^\s*(#{1,3}|[-*]( \[[ x]\])?|\d+\.|>)\s+/, '').trim().split(/(?<=[.!?])\s+/)
        for (const sentence of sentences) add(entryDate, sentence, 'Note')
      }
    }
  }

  return [...byText.values()]
    .sort((a, b) => b.score - a.score || b.date.localeCompare(a.date))
    .slice(0, 4)
}

export function Suggestions({ tasks, entries, query, date, onSelect }: SuggestionsProps) {
  const matches = findMatches(tasks, entries, query, date)
  if (!matches.length) return null

  return (
    <aside className="planner-suggestions" aria-label="Related past entries">
      <p className="planner-suggestion-heading"><History size={14} aria-hidden="true" /> Related past entries</p>
      <ul>
        {matches.map(match => (
          <li key={match.key}>
            <button type="button" className="planner-suggestion" onMouseDown={(event) => event.preventDefault()} onClick={() => onSelect(match.text)}>
              {match.kind === 'Task' ? <CircleCheck size={14} aria-hidden="true" /> : <NotebookText size={14} aria-hidden="true" />}
              <span className="planner-suggestion-text"><span className="visually-hidden">{match.kind}: </span>{match.text}</span>
              <time className="planner-suggestion-date" dateTime={match.date}>{suggestionDate.format(dateFromDay(match.date))}</time>
            </button>
          </li>
        ))}
      </ul>
    </aside>
  )
}

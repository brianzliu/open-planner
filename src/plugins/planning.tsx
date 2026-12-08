import { useEffect } from 'react'
import { CornerDownRight, LayoutTemplate, Trash2 } from 'lucide-react'
import { dateFromDay, dayKey, formatMinutes, type Priority, type Recurrence, RECURRENCE_LABELS, shiftDay, type Subtask } from '../model'
import { addTask, carryOver, getTasks, isBehind, isPlannedOn, isPluginOn, updateTask, usePluginData, useTasks } from '../planner'
import { Menu, MenuItem, askText } from '../ui'
import type { ParsedTitle, PlannerPlugin } from './types'

/* ——— Unfinished to-do rollover ——— */

type RolloverMode = 'auto' | 'ask'

function moveUnfinished(today: string) {
  for (const task of getTasks()) if (isBehind(task, today)) carryOver(task, today)
}

function RolloverBackground() {
  const [mode] = usePluginData<RolloverMode>('rollover', 'mode', 'ask')
  const tasks = useTasks()
  const today = dayKey(new Date())
  const pending = tasks.some((task) => isBehind(task, today))
  useEffect(() => {
    if (mode === 'auto' && pending) moveUnfinished(today)
  }, [mode, pending, today])
  return null
}

function RolloverBanner({ day }: { day: string }) {
  const [mode] = usePluginData<RolloverMode>('rollover', 'mode', 'ask')
  const [dismissed, setDismissed] = usePluginData<string>('rollover', 'dismissed', '')
  const today = dayKey(new Date())
  const late = useTasks().filter((task) => isBehind(task, today))
  if (mode !== 'ask' || day !== today || dismissed === today || !late.length) return null
  return (
    <div className="callout">
      <CornerDownRight size={16} />
      <div>
        <strong>{late.length} unfinished {late.length === 1 ? 'to-do' : 'to-dos'} from earlier</strong>
        <p>{late.slice(0, 3).map((task) => task.title).join(', ')}{late.length > 3 ? `, and ${late.length - 3} more` : ''}</p>
      </div>
      <button type="button" className="button button-primary" onClick={() => moveUnfinished(today)}>Move to today</button>
      <button type="button" className="button" onClick={() => setDismissed(today)}>Dismiss</button>
    </div>
  )
}

export const rollover: PlannerPlugin = {
  id: 'rollover',
  name: 'Unfinished to-do rollover',
  emoji: '↪️',
  category: 'Planning',
  description: 'Carry yesterday’s open to-dos into today, automatically or after asking you each morning.',
  DayPanel: RolloverBanner,
  Background: RolloverBackground,
  Settings: () => {
    const [mode, setMode] = usePluginData<RolloverMode>('rollover', 'mode', 'ask')
    return (
      <label className="field">When a day ends with open to-dos
        <select value={mode} onChange={(event) => setMode(event.target.value as RolloverMode)}>
          <option value="ask">Ask me on the next day</option>
          <option value="auto">Move them to today automatically</option>
        </select>
      </label>
    )
  },
}

/* ——— Templates ——— */

type TemplateTask = { title: string; duration?: number; priority?: Priority; subtasks?: Subtask[]; tags?: string[] }
type Template = { id: string; name: string; tasks: TemplateTask[] }

function TemplateMenu({ day, listId }: { day?: string; listId?: string }) {
  const [templates, setTemplates] = usePluginData<Template[]>('templates', 'items', [])
  const tasks = useTasks().filter((task) => listId ? task.listId === listId : !!day && isPlannedOn(task, day))
  if (!day && !listId) return null
  return (
    <Menu label="Templates" className="button toolbar-button" align="end" trigger={<><LayoutTemplate size={14} /> Templates</>}>
      {(close) => <>
        <p className="menu-label">Add to {listId ? 'this list' : 'this day'}</p>
        {templates.map((template) => (
          <MenuItem key={template.id} onClick={() => {
            for (const item of template.tasks) addTask({ ...item, subtasks: item.subtasks?.map((subtask) => ({ ...subtask, id: crypto.randomUUID(), completed: false })), date: day, listId })
            close()
          }}>{template.name}<span className="menu-meta">{template.tasks.length} to-dos</span></MenuItem>
        ))}
        {!templates.length && <p className="menu-hint">Save a day’s to-dos as a template to reuse them, like “Gym day” or “Travel day”.</p>}
        <hr className="menu-divider" />
        {tasks.length ? <MenuItem onClick={async () => {
          close()
          const name = await askText({ title: 'Save as a template', label: 'Template name', value: listId ? 'My list' : 'My day', action: 'Save' })
          if (name) setTemplates([...templates, { id: crypto.randomUUID(), name, tasks: tasks.map(({ title, duration, priority, subtasks, tags }) => ({ title, duration, priority, subtasks, tags })) }])
        }}>Save these {tasks.length} to-dos as a template</MenuItem> : <p className="menu-hint">Add some to-dos to save them as a template.</p>}
      </>}
    </Menu>
  )
}

export const templates: PlannerPlugin = {
  id: 'templates',
  name: 'Templates',
  emoji: '📐',
  category: 'Organize',
  description: 'Save a set of to-dos, like “Gym day” or “Travel day”, and add it to any day or list in one step.',
  ListToolbar: TemplateMenu,
  Settings: () => {
    const [items, setItems] = usePluginData<Template[]>('templates', 'items', [])
    if (!items.length) return <p className="field-help">No templates yet. Use the Templates menu above a to-do list to save one.</p>
    return <ul className="settings-list">{items.map((template) => (
      <li key={template.id}><span>{template.name} <span className="muted">· {template.tasks.map((task) => task.title).join(', ')}</span></span>
        <button type="button" className="icon-button" aria-label={`Delete ${template.name}`} onClick={() => setItems(items.filter((item) => item.id !== template.id))}><Trash2 size={14} /></button></li>
    ))}</ul>
  },
}

/* ——— Natural-language entry ——— */

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const chipDay = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const chipTime = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

function resolveDay(phrase: string, today: string): string | undefined {
  const text = phrase.toLowerCase().trim()
  const now = dateFromDay(today)
  if (text === 'today' || text === 'tonight') return today
  if (text === 'tomorrow' || text === 'tmr' || text === 'tmrw') return shiftDay(today, 1)
  if (text === 'next week') return shiftDay(today, 7 - ((now.getDay() + 6) % 7))
  const inDays = text.match(/^in (\d+) (day|days|week|weeks)$/)
  if (inDays) return shiftDay(today, Number(inDays[1]) * (inDays[2].startsWith('week') ? 7 : 1))
  const weekday = text.match(/^(next )?(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)[a-z]*$/)
  if (weekday) {
    const target = WEEKDAYS.findIndex((name) => name.startsWith(weekday[2].slice(0, 3)))
    let offset = (target - now.getDay() + 7) % 7 || 7
    if (weekday[1] && offset < 7) offset += 7
    return shiftDay(today, offset)
  }
  const monthDay = text.match(/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{1,2})$/)
  if (monthDay) return yearAhead(MONTHS.indexOf(monthDay[1]), Number(monthDay[2]), today)
  const slash = text.match(/^(\d{1,2})\/(\d{1,2})$/)
  if (slash) return yearAhead(Number(slash[1]) - 1, Number(slash[2]), today)
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text
  return undefined
}

function yearAhead(month: number, day: number, today: string) {
  const year = dateFromDay(today).getFullYear()
  const candidate = dayKey(new Date(year, month, day))
  return candidate < today ? dayKey(new Date(year + 1, month, day)) : candidate
}

const DAY_PATTERN = '(today|tonight|tomorrow|tmrw?|next week|in \\d+ (?:days?|weeks?)|(?:next )?(?:sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)[a-z]*|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \\d{1,2}|\\d{1,2}/\\d{1,2}|\\d{4}-\\d{2}-\\d{2})'

export function parseTitle(input: string, today: string): ParsedTitle | null {
  let text = ` ${input} `
  const result: ParsedTitle = { title: input, chips: [] }
  const take = (pattern: RegExp, handle: (match: RegExpMatchArray) => boolean | void) => {
    const match = text.match(pattern)
    if (match && handle(match) !== false) text = text.replace(match[0], ' ')
  }

  take(new RegExp(`\\s(?:by|due)\\s+${DAY_PATTERN}(?=\\s)`, 'i'), (match) => {
    const day = resolveDay(match[1], today)
    if (!day || !isPluginOn('estimates')) return false
    result.due = day
    result.chips.push(`⚑ Due ${chipDay.format(dateFromDay(day))}`)
  })
  take(new RegExp(`\\s(?:on\\s+)?${DAY_PATTERN}(?=\\s)`, 'i'), (match) => {
    const day = resolveDay(match[1], today)
    if (!day) return false
    result.date = day
    result.chips.push(`📅 ${day === today ? 'Today' : chipDay.format(dateFromDay(day))}`)
    if (/tonight/i.test(match[1]) && result.at === undefined) result.at = 20 * 60
  })
  take(/\s(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)(?=\s)/i, (match) => {
    let hour = Number(match[1]) % 12
    if (match[3].toLowerCase() === 'pm') hour += 12
    result.at = hour * 60 + Number(match[2] ?? 0)
  })
  if (result.at === undefined) take(/\s(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)(?=\s)/, (match) => { result.at = Number(match[1]) * 60 + Number(match[2]) })
  take(/\s(?:for\s+)?(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)(?:\s*(\d+)\s*(?:m|min|mins|minutes))?(?=\s)/i, (match) => {
    if (!isPluginOn('estimates')) return false
    result.duration = Math.round(Number(match[1]) * 60 + Number(match[2] ?? 0))
  })
  if (result.duration === undefined) take(/\s(?:for\s+)?(\d+)\s*(?:m|min|mins|minutes)(?=\s)/i, (match) => {
    if (!isPluginOn('estimates')) return false
    result.duration = Number(match[1])
  })
  take(/\s(?:every\s+(day|weekday|week|month|year)|(daily|weekly|monthly|yearly))(?=\s)/i, (match) => {
    if (!isPluginOn('recurring')) return false
    const word = (match[1] ?? match[2]).toLowerCase()
    const map: Record<string, Recurrence> = { day: 'daily', daily: 'daily', weekday: 'weekdays', week: 'weekly', weekly: 'weekly', month: 'monthly', monthly: 'monthly', year: 'yearly', yearly: 'yearly' }
    result.recurrence = map[word]
    result.chips.push(`🔁 ${RECURRENCE_LABELS[result.recurrence]}`)
  })
  take(/\s(?:!(1|2|3|high|med|medium|low)|p([123]))(?=\s)/i, (match) => {
    if (!isPluginOn('priority')) return false
    const value = (match[1] ?? match[2]).toLowerCase()
    result.priority = (value === 'high' || value === '1' ? 1 : value === 'low' || value === '3' ? 3 : 2) as Priority
    result.chips.push(`🚩 ${['', 'High', 'Medium', 'Low'][result.priority]}`)
  })
  if (isPluginOn('projects')) {
    const tags = [...text.matchAll(/\s#([\p{L}\p{N}_-]+)/gu)].map((match) => match[1].toLowerCase())
    if (tags.length) {
      result.tags = tags
      text = text.replace(/\s#[\p{L}\p{N}_-]+/gu, ' ')
      result.chips.push(...tags.map((tag) => `#${tag}`))
    }
  }

  if (result.at !== undefined) result.chips.push(`⏰ ${chipTime.format(new Date(2026, 0, 1, Math.floor(result.at / 60), result.at % 60))}`)
  if (result.duration) result.chips.push(`⏱ ${formatMinutes(result.duration)}`)
  result.title = text.replace(/\s+/g, ' ').trim() || input
  return result.chips.length ? result : null
}

export const naturalLanguage: PlannerPlugin = {
  id: 'natural-language',
  name: 'Natural-language entry',
  emoji: '💬',
  category: 'Planning',
  description: 'Type “Call dentist tomorrow 3pm 30m” and get a to-do with the date, a calendar slot, and an estimate filled in. Parsing happens on your device.',
  parseTitle,
  Settings: () => (
    <div className="field-help">
      <p>Try these in any to-do field:</p>
      <ul className="example-list">
        <li><code>Call dentist tomorrow 3pm 30m</code></li>
        <li><code>Submit report by friday !high</code></li>
        <li><code>Water plants every week #home</code></li>
        <li><code>Gym next mon at 7:30 for 1h</code></li>
      </ul>
      <p>Deadlines and durations need Time estimates, repeats need Recurring tasks, priorities need Priority, and tags need Projects and tags.</p>
    </div>
  ),
}

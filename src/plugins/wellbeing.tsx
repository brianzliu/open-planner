import { useState } from 'react'
import { Flame, NotebookPen, Plus, Smile, Sparkle, Trash2, Zap } from 'lucide-react'
import { dateFromDay, dayKey, shiftDay } from '../model'
import { appendNotes, readPluginData, usePluginData } from '../planner'
import { EmojiGrid, Menu, RevealProperty } from '../ui'
import { RatingLines } from './charts'
import type { PlannerPlugin } from './types'

const axisDay = new Intl.DateTimeFormat(undefined, { month: 'numeric', day: 'numeric' })

function daysBetween(start: string, end: string) {
  const days: string[] = []
  for (let day = start; day <= end; day = shiftDay(day, 1)) days.push(day)
  return days
}

/* ——— Habit tracker ——— */

type Habit = { id: string; name: string; emoji: string }
type HabitChecks = Record<string, string[]>

function streak(habitId: string, checks: HabitChecks, through = dayKey(new Date())) {
  let count = 0
  let day = checks[through]?.includes(habitId) ? through : shiftDay(through, -1)
  while (checks[day]?.includes(habitId)) { count++; day = shiftDay(day, -1) }
  return count
}

function HabitRow({ day }: { day: string }) {
  const [habits] = usePluginData<Habit[]>('habits', 'items', [])
  const [checks, setChecks] = usePluginData<HabitChecks>('habits', 'checks', {})
  const done = checks[day] ?? []
  const count = habits.filter((habit) => done.includes(habit.id)).length
  return (
    <RevealProperty label="Habits" value={habits.length ? `${count} of ${habits.length} done` : undefined} set={habits.length > 0 && count === habits.length}
      trigger={<><Flame size={15} />{habits.length > 0 && <span className="reveal-value">{count}/{habits.length}</span>}</>}>
      {() => habits.length ? <span className="chip-list">{habits.map((habit) => {
        const checked = done.includes(habit.id)
        const current = streak(habit.id, checks, day)
        return (
          <button type="button" key={habit.id} className="habit-chip" aria-pressed={checked} title={current ? `${current}-day streak` : 'No streak yet'}
            onClick={() => setChecks({ ...checks, [day]: checked ? done.filter((id) => id !== habit.id) : [...done, habit.id] })}>
            <span>{habit.emoji}</span>{habit.name}{current > 1 && <span className="habit-streak">{current}</span>}
          </button>
        )
      })}</span> : <span className="reveal-text">Add habits in the Habit tracker’s settings.</span>}
    </RevealProperty>
  )
}

function HabitSettings() {
  const [habits, setHabits] = usePluginData<Habit[]>('habits', 'items', [])
  const [checks] = usePluginData<HabitChecks>('habits', 'checks', {})
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('🏃')
  return <>
    {habits.length > 0 && <ul className="settings-list">{habits.map((habit) => (
      <li key={habit.id}><span>{habit.emoji} {habit.name} <span className="muted">· {streak(habit.id, checks)}-day streak</span></span>
        <button type="button" className="icon-button" aria-label={`Delete ${habit.name}`} onClick={() => setHabits(habits.filter((item) => item.id !== habit.id))}><Trash2 size={14} /></button></li>
    ))}</ul>}
    <form className="field-row" onSubmit={(event) => {
      event.preventDefault()
      if (!name.trim()) return
      setHabits([...habits, { id: crypto.randomUUID(), name: name.trim(), emoji }])
      setName('')
    }}>
      <Menu label="Habit icon" className="button button-outline emoji-trigger" trigger={emoji}>{(close) => <EmojiGrid onPick={(value) => { setEmoji(value); close() }} />}</Menu>
      <label className="field">New habit<input value={name} placeholder="Read 20 pages" onChange={(event) => setName(event.target.value)} /></label>
      <button type="submit" className="button button-outline" disabled={!name.trim()}><Plus size={14} /> Add</button>
    </form>
  </>
}

export const habits: PlannerPlugin = {
  id: 'habits',
  name: 'Habit tracker',
  emoji: '🔥',
  category: 'Focus & review',
  description: 'Check off daily habits from each day’s properties, keep streaks going, and see them in the week and month views.',
  DayProperty: HabitRow,
  Settings: HabitSettings,
  OverviewDay: ({ day }) => {
    const [items] = usePluginData<Habit[]>('habits', 'items', [])
    const [checks] = usePluginData<HabitChecks>('habits', 'checks', {})
    const done = items.filter((habit) => checks[day]?.includes(habit.id))
    return done.length ? <p className="overview-extra"><Flame size={14} /> {done.map((habit) => `${habit.emoji} ${habit.name}`).join(' · ')}</p> : null
  },
  OverviewSummary: ({ start, end }) => {
    const [items] = usePluginData<Habit[]>('habits', 'items', [])
    const [checks] = usePluginData<HabitChecks>('habits', 'checks', {})
    if (!items.length) return null
    const days = daysBetween(start, end)
    return (
      <section className="overview-panel">
        <h2><Flame size={15} /> Habits</h2>
        <div className="habit-grid" style={{ gridTemplateColumns: `minmax(120px, auto) repeat(${days.length}, minmax(10px, 18px)) auto` }}>
          {items.map((habit) => <div className="habit-grid-row" key={habit.id}>
            <span className="habit-grid-name">{habit.emoji} {habit.name}</span>
            {days.map((day) => <span key={day} className="habit-cell" data-done={!!checks[day]?.includes(habit.id)} title={`${axisDay.format(dateFromDay(day))}: ${checks[day]?.includes(habit.id) ? 'done' : 'not done'}`} />)}
            <span className="muted">{days.filter((day) => checks[day]?.includes(habit.id)).length}/{days.length}</span>
          </div>)}
        </div>
      </section>
    )
  },
}

/* ——— Mood and energy ——— */

type MoodLog = Record<string, { mood?: number; energy?: number }>
const MOODS = ['😞', '🙁', '😐', '🙂', '😄']

function Scale({ value, onChange, icons, label }: { value?: number; onChange: (value?: number) => void; icons: string[]; label: string }) {
  return <span className="rating" role="radiogroup" aria-label={label}>{icons.map((icon, index) => (
    <button type="button" role="radio" aria-checked={value === index + 1} aria-label={`${label} ${index + 1} of 5`} key={index} data-on={value !== undefined && index < value}
      onClick={() => onChange(value === index + 1 ? undefined : index + 1)}>{icon}</button>
  ))}</span>
}

export const mood: PlannerPlugin = {
  id: 'mood',
  name: 'Mood and energy log',
  emoji: '🌤️',
  category: 'Focus & review',
  description: 'Rate your mood and energy from 1 to 5 each day and see how they trend in the week and month views.',
  DayProperty: ({ day }) => {
    const [log, setLog] = usePluginData<MoodLog>('mood', 'log', {})
    const entry = log[day] ?? {}
    const set = (patch: MoodLog[string]) => setLog({ ...log, [day]: { ...entry, ...patch } })
    return <>
      <RevealProperty label="Mood" value={entry.mood ? `${entry.mood} of 5` : undefined} set={!!entry.mood}
        trigger={entry.mood ? <span className="reveal-emoji">{MOODS[entry.mood - 1]}</span> : <Smile size={15} />}>
        {(close) => <Scale label="Mood" icons={MOODS} value={entry.mood} onChange={(value) => { set({ mood: value }); close() }} />}
      </RevealProperty>
      <RevealProperty label="Energy" value={entry.energy ? `${entry.energy} of 5` : undefined} set={!!entry.energy}
        trigger={<><Zap size={15} />{entry.energy && <span className="reveal-value">{entry.energy}</span>}</>}>
        {(close) => <span className="energy"><Scale label="Energy" icons={['⚡', '⚡', '⚡', '⚡', '⚡']} value={entry.energy} onChange={(value) => { set({ energy: value }); close() }} /></span>}
      </RevealProperty>
    </>
  },
  OverviewDay: ({ day }) => {
    const [log] = usePluginData<MoodLog>('mood', 'log', {})
    const entry = log[day]
    if (!entry?.mood && !entry?.energy) return null
    return <p className="overview-extra">{entry.mood ? <>{MOODS[entry.mood - 1]} Mood {entry.mood}/5</> : null}{entry.mood && entry.energy ? ' · ' : ''}{entry.energy ? <>⚡ Energy {entry.energy}/5</> : null}</p>
  },
  OverviewSummary: ({ start, end }) => {
    const [log] = usePluginData<MoodLog>('mood', 'log', {})
    const days = daysBetween(start, end)
    if (!days.some((day) => log[day]?.mood || log[day]?.energy)) return null
    return (
      <section className="overview-panel">
        <h2><Smile size={15} /> Mood and energy</h2>
        <RatingLines days={days.map((day) => axisDay.format(dateFromDay(day)))} series={[
          { name: 'Mood', values: days.map((day) => log[day]?.mood) },
          { name: 'Energy', values: days.map((day) => log[day]?.energy) },
        ]} />
      </section>
    )
  },
}

/* ——— Daily journal prompts ——— */

export const DEFAULT_PROMPTS = [
  'What are three things you’re grateful for today?',
  'What would make today great?',
  'What is one thing you want to remember about today?',
  'What’s on your mind that you haven’t written down yet?',
  'Who could you help or thank today?',
  'What did you learn yesterday?',
  'What are you avoiding, and why?',
  'What would you do today if you weren’t afraid?',
  'What small win are you proud of from this week?',
  'How do you want to feel at the end of today?',
  'What is one thing you can let go of today?',
  'What’s the most important thing you can do today?',
  'What drained your energy recently, and what restored it?',
  'What are you looking forward to?',
]

export function promptFor(day: string) {
  const prompts = readPluginData<string[]>('journal', 'prompts', DEFAULT_PROMPTS)
  const list = prompts.length ? prompts : DEFAULT_PROMPTS
  const index = Math.floor(dateFromDay(day).getTime() / 86400000) % list.length
  return list[(index + list.length) % list.length]
}

function JournalPanel({ day }: { day: string }) {
  const [answered, setAnswered] = usePluginData<Record<string, boolean>>('journal', 'answered', {})
  const [text, setText] = useState('')
  if (day !== dayKey(new Date()) || answered[day]) return null
  const prompt = promptFor(day)
  return (
    <div className="callout callout-stack">
      <div className="callout-head"><NotebookPen size={16} /><strong>Today’s prompt</strong><span className="muted">{prompt}</span></div>
      <textarea className="text-input" rows={1} placeholder="Write a few lines…" value={text} onChange={(event) => setText(event.target.value)} />
      <div className="button-row">
        <button type="button" className="button button-primary" disabled={!text.trim()} onClick={() => { appendNotes(day, `### ${prompt}\n${text.trim()}`); setAnswered({ ...answered, [day]: true }) }}>Save to notes</button>
        <button type="button" className="button" onClick={() => setAnswered({ ...answered, [day]: true })}>Skip today</button>
      </div>
    </div>
  )
}

export const journal: PlannerPlugin = {
  id: 'journal',
  name: 'Daily journal prompts',
  emoji: '📓',
  category: 'Notes',
  description: 'A fresh reflection prompt each morning. Your answer is saved into that day’s notes. With Markdown on, type /prompt to insert it.',
  DayPanel: JournalPanel,
  noteCommands: [{ id: 'prompt', label: 'Journal prompt', hint: 'Insert today’s prompt as a heading', keywords: 'journal reflect', insert: ({ day }) => `### ${promptFor(day ?? dayKey(new Date()))}\n` }],
  Settings: () => {
    const [prompts, setPrompts] = usePluginData<string[]>('journal', 'prompts', DEFAULT_PROMPTS)
    return (
      <label className="field">Prompts, one per line
        <textarea rows={8} value={prompts.join('\n')} onChange={(event) => setPrompts(event.target.value.split('\n'))}
          onBlur={() => setPrompts(prompts.map((prompt) => prompt.trim()).filter(Boolean))} />
        <span className="field-help"><Sparkle size={11} /> One prompt is chosen per day and repeats in order.</span>
      </label>
    )
  },
}

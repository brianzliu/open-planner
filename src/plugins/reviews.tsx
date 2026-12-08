import { useState } from 'react'
import { BarChart3, Moon, Trophy } from 'lucide-react'
import { startOfWeek } from '../calendar-dates'
import { dateFromDay, dayKey, formatMinutes, shiftDay, type Task } from '../model'
import { appendNotes, carryOver, getTasks, isPlannedOn, plannedDays, readPluginData, updateTask, useLists, usePluginData, usePluginOn, useTasks } from '../planner'
import { Property, RevealProperty } from '../ui'
import { HorizontalBars, PairedBars, RatingLines } from './charts'
import type { FocusSession } from './focus'
import type { PlannerPlugin } from './types'

const weekdayShort = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const rangeFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

/* ——— Daily review ——— */

type ReviewSettings = { hour: number; prompts: string[] }
const DEFAULT_REVIEW: ReviewSettings = { hour: 17, prompts: ['What went well today?', 'What got in the way?', 'What’s the top priority for tomorrow?'] }

function DailyReview({ day }: { day: string }) {
  const [settings] = usePluginData('daily-review', 'settings', DEFAULT_REVIEW)
  const [reviewed, setReviewed] = usePluginData<Record<string, 'done' | 'later'>>('daily-review', 'reviewed', {})
  const [opened, setOpened] = usePluginData<string>('daily-review', 'opened', '')
  const [answers, setAnswers] = useState<string[]>([])
  const tasks = useTasks().filter((task) => isPlannedOn(task, day))
  const today = dayKey(new Date())
  const due = day === today && (new Date().getHours() >= settings.hour || opened === day)
  if (!due || reviewed[day]) return null
  const done = tasks.filter((task) => task.completed)
  const open = tasks.filter((task) => !task.completed)
  const tomorrow = shiftDay(day, 1)
  function save() {
    const lines = ['## Daily review', `Done: ${done.length} of ${tasks.length}${done.length ? ` — ${done.map((task) => task.title).join(', ')}` : ''}`]
    settings.prompts.forEach((prompt, index) => { if (answers[index]?.trim()) lines.push(`**${prompt}**`, answers[index].trim()) })
    appendNotes(day, lines.join('\n'))
    setReviewed({ ...reviewed, [day]: 'done' })
  }
  return (
    <section className="review-card" aria-labelledby="review-heading">
      <header><Moon size={16} /><h2 id="review-heading">Daily review</h2><span className="muted">{done.length} of {tasks.length} done</span></header>
      {done.length > 0 && <p className="review-done">✓ {done.map((task) => task.title).join(' · ')}</p>}
      {open.length > 0 && (
        <div className="callout">
          <div><strong>{open.length} still open</strong><p>{open.map((task) => task.title).join(', ')}</p></div>
          <button type="button" className="button button-outline" onClick={() => open.forEach((task) => carryOver(task, tomorrow))}>Move to tomorrow</button>
        </div>
      )}
      {settings.prompts.map((prompt, index) => (
        <label className="field" key={prompt}>{prompt}
          <textarea rows={2} value={answers[index] ?? ''} onChange={(event) => { const next = [...answers]; next[index] = event.target.value; setAnswers(next) }} />
        </label>
      ))}
      <div className="button-row">
        <button type="button" className="button button-primary" onClick={save}>Save to notes</button>
        <button type="button" className="button" onClick={() => setReviewed({ ...reviewed, [day]: 'later' })}>Skip today</button>
        {opened === day && <button type="button" className="button" onClick={() => setOpened('')}>Close</button>}
      </div>
    </section>
  )
}

export const dailyReview: PlannerPlugin = {
  id: 'daily-review',
  name: 'Daily review',
  emoji: '🌙',
  category: 'Focus & review',
  description: 'An end-of-day check-in: see what got done, move what didn’t to tomorrow, and answer a few prompts that save into your notes.',
  DayPanel: DailyReview,
  DayProperty: ({ day }) => {
    const [settings] = usePluginData('daily-review', 'settings', DEFAULT_REVIEW)
    const [reviewed] = usePluginData<Record<string, string>>('daily-review', 'reviewed', {})
    const [opened, setOpened] = usePluginData<string>('daily-review', 'opened', '')
    if (day !== dayKey(new Date())) return null
    const status = reviewed[day] === 'done' ? 'Reviewed' : reviewed[day] === 'later' ? 'Skipped' : new Date().getHours() >= settings.hour || opened === day ? 'Ready below' : null
    return (
      <RevealProperty label={status ? `Review: ${status}` : 'Daily review'} set={reviewed[day] === 'done'} trigger={<Moon size={15} />}>
        {(close) => status ? <span className="reveal-text">{status === 'Ready below' ? 'Your review is ready below.' : status}</span>
          : <button type="button" className="button" onClick={() => { setOpened(day); close() }}>Start review now</button>}
      </RevealProperty>
    )
  },
  Settings: () => {
    const [settings, setSettings] = usePluginData('daily-review', 'settings', DEFAULT_REVIEW)
    return <>
      <label className="field">Show the review from
        <select value={settings.hour} onChange={(event) => setSettings({ ...settings, hour: Number(event.target.value) })}>
          {Array.from({ length: 24 }, (_, hour) => <option key={hour} value={hour}>{new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).format(new Date(2026, 0, 1, hour))}</option>)}
        </select>
      </label>
      <label className="field">Prompts, one per line
        <textarea rows={4} value={settings.prompts.join('\n')} onChange={(event) => setSettings({ ...settings, prompts: event.target.value.split('\n') })}
          onBlur={() => setSettings({ ...settings, prompts: settings.prompts.map((prompt) => prompt.trim()).filter(Boolean) })} />
      </label>
    </>
  },
}

/* ——— Weekly review ——— */

type WeeklySettings = { weekday: number }
/** Monday is 0. The review appears from this day until the week ends. */
const DEFAULT_WEEKLY: WeeklySettings = { weekday: 4 }
const WEEKDAY_NAMES = Array.from({ length: 7 }, (_, index) => new Intl.DateTimeFormat(undefined, { weekday: 'long' }).format(new Date(2026, 0, 5 + index)))

function useRangeStats(start: string, end: string) {
  const tasks = useTasks()
  const [sessions] = usePluginData<FocusSession[]>('focus', 'sessions', [])
  const planned = tasks.filter((task) => plannedDays(task).some((day) => day >= start && day <= end))
  const done = planned.filter((task) => task.completed)
  const rangeSessions = sessions.filter((session) => { const day = dayKey(new Date(session.start)); return day >= start && day <= end })
  return { planned, done, sessions: rangeSessions, focus: rangeSessions.reduce((sum, session) => sum + session.minutes, 0), rate: planned.length ? Math.round(done.length / planned.length * 100) : 0 }
}

function StatRow({ start, end }: { start: string; end: string }) {
  const stats = useRangeStats(start, end)
  const focusOn = usePluginOn('focus')
  return (
    <div className="stat-row">
      <div className="stat"><strong>{stats.planned.length}</strong><span>Planned</span></div>
      <div className="stat"><strong>{stats.done.length}</strong><span>Done</span></div>
      <div className="stat"><strong>{stats.rate}%</strong><span>Completion</span></div>
      {focusOn && <div className="stat"><strong>{formatMinutes(stats.focus)}</strong><span>Focused</span></div>}
    </div>
  )
}

function WeekDetails({ days }: { days: string[] }) {
  const lists = useLists()
  const habitsOn = usePluginOn('habits')
  const moodOn = usePluginOn('mood')
  const { planned, done, sessions } = useRangeStats(days[0], days[6])
  const [reflections, setReflections] = usePluginData<Record<string, string>>('weekly-review', 'reflections', {})
  const byTask = new Map(getTasks().map((task) => [task.id, task]))
  const timeByList = new Map<string, number>()
  const add = (task: Task | undefined, minutes: number) => {
    const key = task?.listId ?? ''
    timeByList.set(key, (timeByList.get(key) ?? 0) + minutes)
  }
  if (sessions.length) for (const session of sessions) add(byTask.get(session.taskId), session.minutes)
  else for (const task of done) if (task.duration) add(task, task.duration)
  const projectRows = [...timeByList.entries()].map(([id, value]) => {
    const list = lists.find((current) => current.id === id)
    return { label: list ? `${list.emoji} ${list.name}` : 'No project', value, color: list?.color }
  }).sort((a, b) => b.value - a.value)
  const wins = [...done].sort((a, b) => (a.priority || 9) - (b.priority || 9) || (b.duration ?? 0) - (a.duration ?? 0)).slice(0, 5)
  const habitItems = readPluginData<{ id: string; name: string; emoji: string }[]>('habits', 'items', [])
  const habitChecks = readPluginData<Record<string, string[]>>('habits', 'checks', {})
  const moodLog = readPluginData<Record<string, { mood?: number; energy?: number }>>('mood', 'log', {})
  return <>
    <section className="review-section">
      <h3>Planned and done</h3>
      <PairedBars names={['Planned', 'Done']} data={days.map((day) => ({
        label: weekdayShort.format(dateFromDay(day)),
        a: planned.filter((task) => isPlannedOn(task, day)).length,
        b: done.filter((task) => task.completedAt && dayKey(new Date(task.completedAt)) === day).length,
      }))} />
    </section>
    {projectRows.length > 0 && (
      <section className="review-section">
        <h3>Where the time went</h3>
        <HorizontalBars data={projectRows} format={formatMinutes} />
      </section>
    )}
    {wins.length > 0 && (
      <section className="review-section">
        <h3><Trophy size={15} /> Wins</h3>
        <ul className="win-list">{wins.map((task) => <li key={task.id}>{task.title}</li>)}</ul>
      </section>
    )}
    {habitsOn && habitItems.length > 0 && (
      <section className="review-section">
        <h3>Habits</h3>
        <HorizontalBars data={habitItems.map((habit) => ({ label: `${habit.emoji} ${habit.name}`, value: days.filter((day) => habitChecks[day]?.includes(habit.id)).length }))} format={(value) => `${value}/7`} max={7} />
      </section>
    )}
    {moodOn && days.some((day) => moodLog[day]) && (
      <section className="review-section">
        <h3>Mood and energy</h3>
        <RatingLines days={days.map((day) => weekdayShort.format(dateFromDay(day)))} series={[
          { name: 'Mood', values: days.map((day) => moodLog[day]?.mood) },
          { name: 'Energy', values: days.map((day) => moodLog[day]?.energy) },
        ]} />
      </section>
    )}
    <section className="review-section">
      <h3>Reflection</h3>
      <textarea className="text-input reflection" rows={4} placeholder="What worked this week? What will you change next week?"
        value={reflections[days[0]] ?? ''} onChange={(event) => setReflections({ ...reflections, [days[0]]: event.target.value })} />
    </section>
  </>
}

/** On the chosen day and the rest of that week, a summary of the week at the top of the day. */
function WeekInReview({ day }: { day: string }) {
  const [settings] = usePluginData('weekly-review', 'settings', DEFAULT_WEEKLY)
  const [reviewed, setReviewed] = usePluginData<Record<string, boolean>>('weekly-review', 'reviewed', {})
  const [open, setOpen] = useState(false)
  const today = dayKey(new Date())
  const start = dayKey(startOfWeek(dateFromDay(day)))
  const days = Array.from({ length: 7 }, (_, index) => shiftDay(start, index))
  const offset = (dateFromDay(day).getDay() + 6) % 7
  if (day > today || offset < settings.weekday || reviewed[start]) return null
  return (
    <section className="review-card" aria-labelledby="week-review-heading">
      <header>
        <BarChart3 size={16} />
        <h2 id="week-review-heading">Your week</h2>
        <span className="muted">{rangeFormat.formatRange(dateFromDay(days[0]), dateFromDay(days[6]))}</span>
      </header>
      <StatRow start={days[0]} end={days[6]} />
      {open && <WeekDetails days={days} />}
      <div className="button-row">
        <button type="button" className="button button-primary" onClick={() => setReviewed({ ...reviewed, [start]: true })}>Done</button>
        <button type="button" className="button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Less' : 'Review the week'}</button>
      </div>
    </section>
  )
}

export const weeklyReview: PlannerPlugin = {
  id: 'weekly-review',
  name: 'Weekly review',
  emoji: '📊',
  category: 'Focus & review',
  description: 'At the end of each week, your day opens with what you planned and finished, time per project, wins, and space to reflect.',
  DayPanel: WeekInReview,
  OverviewSummary: StatRow,
  Settings: () => {
    const [settings, setSettings] = usePluginData('weekly-review', 'settings', DEFAULT_WEEKLY)
    return (
      <label className="field">Review the week on
        <select value={settings.weekday} onChange={(event) => setSettings({ ...settings, weekday: Number(event.target.value) })}>
          {WEEKDAY_NAMES.map((name, index) => <option key={name} value={index}>{name}</option>)}
        </select>
      </label>
    )
  },
}

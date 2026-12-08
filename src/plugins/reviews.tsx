import { useState } from 'react'
import { BarChart3, ChevronLeft, ChevronRight, Moon, Trophy } from 'lucide-react'
import { startOfWeek } from '../calendar-dates'
import { addDays, dateFromDay, dayKey, formatMinutes, shiftDay, type Task } from '../model'
import { appendNotes, carryOver, getTasks, isPlannedOn, plannedDays, readPluginData, updateTask, useLists, usePluginData, usePluginOn, useTasks } from '../planner'
import { PageHeader, Property } from '../ui'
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
    return <Property icon={<Moon size={15} />} label="Review">{status ? <span className="muted">{status}</span> : <button type="button" className="button" onClick={() => setOpened(day)}>Start review now</button>}</Property>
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

function WeeklyReview() {
  const [offset, setOffset] = useState(0)
  const tasks = useTasks()
  const lists = useLists()
  const habitsOn = usePluginOn('habits')
  const moodOn = usePluginOn('mood')
  const [sessions] = usePluginData<FocusSession[]>('focus', 'sessions', [])
  const start = addDays(startOfWeek(new Date()), offset * 7)
  const days = Array.from({ length: 7 }, (_, index) => dayKey(addDays(start, index)))
  const weekKey = days[0]
  const [reflections, setReflections] = usePluginData<Record<string, string>>('weekly-review', 'reflections', {})
  const planned = tasks.filter((task) => plannedDays(task).some((day) => day >= days[0] && day <= days[6]))
  const done = planned.filter((task) => task.completed)
  const weekSessions = sessions.filter((session) => { const day = dayKey(new Date(session.start)); return day >= days[0] && day <= days[6] })
  const focusMinutes = weekSessions.reduce((sum, session) => sum + session.minutes, 0)
  const byTask = new Map(getTasks().map((task) => [task.id, task]))
  const timeByList = new Map<string, number>()
  const add = (task: Task | undefined, minutes: number) => {
    const key = task?.listId ?? ''
    timeByList.set(key, (timeByList.get(key) ?? 0) + minutes)
  }
  if (weekSessions.length) for (const session of weekSessions) add(byTask.get(session.taskId), session.minutes)
  else for (const task of done) if (task.duration) add(task, task.duration)
  const projectRows = [...timeByList.entries()].map(([id, value]) => {
    const list = lists.find((current) => current.id === id)
    return { label: list ? `${list.emoji} ${list.name}` : 'No project', value, color: list?.color }
  }).sort((a, b) => b.value - a.value)
  const wins = [...done].sort((a, b) => (a.priority || 9) - (b.priority || 9) || (b.duration ?? 0) - (a.duration ?? 0)).slice(0, 5)
  const habitItems = readPluginData<{ id: string; name: string; emoji: string }[]>('habits', 'items', [])
  const habitChecks = readPluginData<Record<string, string[]>>('habits', 'checks', {})
  const moodLog = readPluginData<Record<string, { mood?: number; energy?: number }>>('mood', 'log', {})
  const rate = planned.length ? Math.round(done.length / planned.length * 100) : 0

  return (
    <>
      <PageHeader pageId="weekly-review" emoji="📊" title="Weekly review" description="Look back at what you planned, what got done, and where your time went.">
        <Property icon={<BarChart3 size={15} />} label="Week">
          <div className="segmented">
            <button className="icon-button" aria-label="Previous week" onClick={() => setOffset(offset - 1)}><ChevronLeft size={17} /></button>
            <button className="icon-button" aria-label="Next week" disabled={offset >= 0} onClick={() => setOffset(offset + 1)}><ChevronRight size={17} /></button>
          </div>
          <span>{rangeFormat.formatRange(dateFromDay(days[0]), dateFromDay(days[6]))}</span>
          {offset !== 0 && <button className="button" onClick={() => setOffset(0)}>This week</button>}
        </Property>
      </PageHeader>
      <div className="stat-row">
        <div className="stat"><strong>{planned.length}</strong><span>Planned</span></div>
        <div className="stat"><strong>{done.length}</strong><span>Done</span></div>
        <div className="stat"><strong>{rate}%</strong><span>Completion</span></div>
        <div className="stat"><strong>{formatMinutes(focusMinutes)}</strong><span>Focused</span></div>
      </div>
      <section className="review-section">
        <h2>Planned and done by day</h2>
        <PairedBars names={['Planned', 'Done']} data={days.map((day) => ({
          label: weekdayShort.format(dateFromDay(day)),
          a: planned.filter((task) => isPlannedOn(task, day)).length,
          b: done.filter((task) => task.completedAt && dayKey(new Date(task.completedAt)) === day).length,
        }))} />
      </section>
      <section className="review-section">
        <h2>Where the time went</h2>
        {projectRows.length ? <HorizontalBars data={projectRows} format={formatMinutes} />
          : <p className="panel-empty">Use the focus timer or add estimates to completed to-dos to see time by project.</p>}
        <p className="field-help">{weekSessions.length ? 'From focus timer sessions.' : 'From estimates on completed to-dos.'}</p>
      </section>
      <section className="review-section">
        <h2><Trophy size={16} /> Wins</h2>
        {wins.length ? <ul className="win-list">{wins.map((task) => <li key={task.id}>{task.title}</li>)}</ul> : <p className="panel-empty">Completed to-dos will show up here.</p>}
      </section>
      {habitsOn && habitItems.length > 0 && (
        <section className="review-section">
          <h2>Habits</h2>
          <HorizontalBars data={habitItems.map((habit) => ({ label: `${habit.emoji} ${habit.name}`, value: days.filter((day) => habitChecks[day]?.includes(habit.id)).length }))} format={(value) => `${value}/7`} max={7} />
        </section>
      )}
      {moodOn && days.some((day) => moodLog[day]) && (
        <section className="review-section">
          <h2>Mood and energy</h2>
          <RatingLines days={days.map((day) => weekdayShort.format(dateFromDay(day)))} series={[
            { name: 'Mood', values: days.map((day) => moodLog[day]?.mood) },
            { name: 'Energy', values: days.map((day) => moodLog[day]?.energy) },
          ]} />
        </section>
      )}
      <section className="review-section">
        <h2>Reflection</h2>
        <textarea className="text-input reflection" rows={5} placeholder="What worked this week? What will you change next week?"
          value={reflections[weekKey] ?? ''} onChange={(event) => setReflections({ ...reflections, [weekKey]: event.target.value })} />
      </section>
    </>
  )
}

export const weeklyReview: PlannerPlugin = {
  id: 'weekly-review',
  name: 'Weekly review',
  emoji: '📊',
  category: 'Focus & review',
  description: 'A weekly page with planned versus done, time per project, your wins, habits, mood, and space to reflect.',
  pages: [{ id: 'weekly-review', label: 'Weekly review', Icon: BarChart3, emoji: '📊', Component: WeeklyReview }],
}

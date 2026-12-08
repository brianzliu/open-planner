/**
 * Plugin template. Copy this file to `src/plugins/<your-plugin>.tsx`, rename the export,
 * delete the parts you do not need, and add the export to `PLUGINS` in `registry.ts`.
 *
 * This file is type-checked by `npm run build` but is not registered, so it never ships to users.
 * The full authoring guide is `docs/PLUGINS.md`.
 *
 * The example: a daily goal for completed to-dos. It shows progress on each day page, a badge on
 * finished to-dos, a page with recent days, a slash command, and a settings form.
 */
import { Target } from 'lucide-react'
import { dayKey, shiftDay, type Task } from '../model'
import { isPlannedOn, usePluginData, useTasks, writePluginData } from '../planner'
import { PageHeader, Property } from '../ui'
import type { PlannerPlugin } from './types'

// 1. One id, used for the plugin and for every piece of data it stores. Never change it after release:
//    data lives under `open-planner:plugin:<id>:<key>` in localStorage.
const ID = 'daily-goal'

// 2. Settings and other stored values need a fallback. Keep fallbacks in module-level constants.
type Settings = { goal: number }
const DEFAULT_SETTINGS: Settings = { goal: 3 }
const EMPTY_LOG: Record<string, number> = {}

// 3. Small components for the slots you fill. Each slot gets the props listed in `SlotProps` (types.ts).
function GoalProperty({ day }: { day: string }) {
  const [settings] = usePluginData(ID, 'settings', DEFAULT_SETTINGS)
  const done = useTasks().filter((task) => task.date === day && task.completed).length
  return (
    <Property icon={<Target size={15} />} label="Goal">
      <span>{done} of {settings.goal} done{done >= settings.goal ? ' 🎉' : ''}</span>
    </Property>
  )
}

function GoalPage() {
  const [settings] = usePluginData(ID, 'settings', DEFAULT_SETTINGS)
  const tasks = useTasks()
  const today = dayKey(new Date())
  const days = Array.from({ length: 7 }, (_, index) => shiftDay(today, -index))
  return (
    <>
      <PageHeader title="Daily goal" subtitle={`${settings.goal} a day`} />
      <ul className="win-list">
        {days.map((day) => {
          const done = tasks.filter((task) => isPlannedOn(task, day) && task.completed).length
          return <li key={day}>{day}: {done}/{settings.goal}</li>
        })}
      </ul>
    </>
  )
}

function GoalSettings() {
  const [settings, setSettings] = usePluginData(ID, 'settings', DEFAULT_SETTINGS)
  return (
    <label className="field">To-dos to finish each day
      <input type="number" min={1} max={20} value={settings.goal}
        onChange={(event) => setSettings({ ...settings, goal: Math.max(1, Number(event.target.value) || 1) })} />
    </label>
  )
}

// 4. The plugin itself. Everything except the first five fields is optional.
export const templatePlugin: PlannerPlugin = {
  id: ID,
  name: 'Daily goal',
  emoji: '🎯',
  category: 'Focus & review',
  description: 'Set how many to-dos you want to finish each day and see your progress on the day page.',
  // defaultEnabled: true,        // On for new users. Reserve for core layout plugins.
  // requires: ['estimates'],     // Turning this on turns these on.
  // conflicts: ['task-lists'],   // Turning this on turns these off.
  // privacy: 'Sends … to …',     // Required if the plugin sends anything off the device.

  // The card in Settings and setup. Build it from the pv- classes in src/previews/previews.css.
  Preview: () => <>
    <div className="pv-title">Today</div>
    <div className="pv-row"><span className="pv-box pv-anim-check" /><span className="pv-text">Finish 3 to-dos</span></div>
    <div className="pv-meter"><span className="pv-anim-fill" /></div>
  </>,
  DayProperty: GoalProperty,
  TaskBadges: ({ task }: { task: Task }) => task.completed && task.completedAt?.startsWith(dayKey(new Date())) ? <span className="badge">🎯</span> : null,
  Settings: GoalSettings,
  pages: [{ id: ID, label: 'Daily goal', Icon: Target, emoji: '🎯', Component: GoalPage }],
  noteCommands: [{ id: 'goal', label: 'Daily goal', hint: 'Insert today’s goal', keywords: 'target', insert: () => '🎯 Goal: ' }],

  // Non-React hooks run outside components, so use read/write helpers rather than hooks here.
  onTaskCompleted: (task) => {
    const day = task.date ?? dayKey(new Date())
    writePluginData(ID, 'log', (log: Record<string, number>) => ({ ...log, [day]: (log[day] ?? 0) + 1 }), EMPTY_LOG)
  },
}

import { KEYS, pluginRegistry, setPluginEnabled } from './planner'
import { readStored, writeStored } from './storage'

/** Ready-made sets of plugins. Picking one turns its plugins on and the others off; Appearance plugins are left alone. */
export type Preset = { id: string; name: string; emoji: string; blurb: string; plugins: string[] }

/** The plugins that are on by default. */
const BASICS = ['daily-page', 'overview', 'rich-text']

export const PRESETS: Preset[] = [
  { id: 'simple', name: 'Just the basics', emoji: '📝', blurb: 'A day page, notes, and a week view.', plugins: BASICS },
  { id: 'time-blocker', name: 'Time blocker', emoji: '🗓️', blurb: 'Give every to-do a slot on the calendar.',
    plugins: [...BASICS, 'rollover', 'estimates', 'time-blocking', 'auto-schedule', 'buffers', 'focus', 'natural-language'] },
  { id: 'student', name: 'Student', emoji: '🎓', blurb: 'Due dates, classes, problem sets, and math.',
    plugins: [...BASICS, 'rollover', 'latex', 'multi-day', 'recurring', 'estimates', 'priority', 'subtasks', 'weekly-review', 'ics', 'focus'] },
  { id: 'journal', name: 'Journal', emoji: '📓', blurb: 'Write each day and notice patterns.',
    plugins: [...BASICS, 'journal', 'backlinks', 'mood', 'habits', 'daily-review', 'weekly-review'] },
  { id: 'projects', name: 'Projects', emoji: '🧩', blurb: 'Lists, projects, a board, and your issues.',
    plugins: ['task-lists', 'overview', 'rich-text', 'projects', 'priority', 'subtasks', 'board', 'templates', 'issues', 'recurring', 'natural-language'] },
  { id: 'ai', name: 'AI assistant', emoji: '✨', blurb: 'Plan the day, split big to-dos, and chat with your notes.',
    plugins: [...BASICS, 'rollover', 'estimates', 'subtasks', 'time-blocking', 'ai-plan', 'ai-breakdown', 'ai-chat'] },
]

const configurable = () => pluginRegistry().filter((plugin) => plugin.category !== 'Appearance')

export function readFlags() { return readStored<Record<string, boolean>>(KEYS.plugins, {}) }
export function writeFlags(flags: Record<string, boolean>) { writeStored(KEYS.plugins, flags, {}) }

export function applyPreset(preset: Preset) {
  writeStored<Record<string, boolean>>(KEYS.plugins, (previous) => {
    const flags = { ...previous }
    for (const plugin of configurable()) flags[plugin.id] = preset.plugins.includes(plugin.id)
    return flags
  }, {})
  // Pull in anything a chosen plugin needs.
  for (const id of preset.plugins) setPluginEnabled(id, true)
}

/** The preset that matches the plugins that are on, if any. */
export function currentPreset(enabled: Set<string>) {
  const on = configurable().filter((plugin) => enabled.has(plugin.id)).map((plugin) => plugin.id).sort().join()
  return PRESETS.find((preset) => [...new Set(preset.plugins)].filter((id) => configurable().some((plugin) => plugin.id === id)).sort().join() === on)
}

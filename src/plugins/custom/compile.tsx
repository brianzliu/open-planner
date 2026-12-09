import { useMemo } from 'react'
import { ListPlus } from 'lucide-react'
import { dayKey, type Task } from '../../model'
import { addTask, isPlannedOn, PLUGIN_MAKER_ID, useTasks } from '../../planner'
import { useStored } from '../../storage'
import type { PlannerPlugin } from '../types'
import { expandText, PACK_FORMAT, PACK_VERSION, packPluginId, parsePack, WEEKDAYS, type PackBadge, type PackCard, type PackRoutine, type PluginPack } from './pack'

/** Where installed plugin files are kept. It sits under the planner's prefix, so backups and sync carry it along. */
export const PACKS_KEY = 'open-planner:custom-plugins:v1'
const EMPTY_PACKS: PluginPack[] = []

/** The card for a day: weekday filters apply, and a card with several texts takes turns day by day. */
export function visibleCards(cards: PackCard[], day: string) {
  const date = new Date(`${day}T12:00:00`)
  const weekday = WEEKDAYS[date.getDay()]
  const dayNumber = Math.floor(date.getTime() / 86_400_000)
  return cards
    .filter((card) => !card.days || card.days.includes(weekday))
    .map((card) => ({ title: card.title, text: expandText(card.text[((dayNumber % card.text.length) + card.text.length) % card.text.length], day) }))
}

/** The badges that apply to a to-do: its title contains the match, or it carries the tag. */
export function badgesFor(badges: PackBadge[], task: Pick<Task, 'title' | 'tags'>) {
  const title = task.title.toLowerCase()
  const tags = (task.tags ?? []).map((tag) => tag.toLowerCase())
  return badges.filter((badge) => {
    const match = badge.match.toLowerCase().replace(/^#/, '')
    return title.includes(match) || tags.includes(match)
  })
}

function Routine({ routine, day }: { routine: PackRoutine; day: string }) {
  const tasks = useTasks()
  const missing = routine.todos.filter((todo) => !tasks.some((task) => task.title === todo && isPlannedOn(task, day)))
  const label = `${routine.emoji ? `${routine.emoji} ` : ''}${routine.name}`
  return (
    <button type="button" className="button button-outline" disabled={!missing.length}
      title={missing.length ? `Add ${missing.length} ${missing.length === 1 ? 'to-do' : 'to-dos'} to this day` : 'Already on this day'}
      onClick={() => missing.forEach((todo) => addTask({ title: todo, date: day }))}>
      <ListPlus size={14} /> {missing.length ? `Add ${label}` : `${label} added`}
    </button>
  )
}

/** Turn a validated pack into a plugin the planner can run. */
export function compilePack(pack: PluginPack): PlannerPlugin {
  const plugin: PlannerPlugin = {
    id: packPluginId(pack.id),
    name: pack.name,
    emoji: pack.emoji,
    category: pack.category,
    description: pack.description,
    // Imported plugins never take part in templates, and they need the manager that installed them.
    independentOfPresets: true,
    requires: [PLUGIN_MAKER_ID],
    custom: { author: pack.author, version: pack.version },
  }
  if (pack.cards.length || pack.routines.length) {
    plugin.DayPanel = ({ day }: { day: string }) => {
      const cards = visibleCards(pack.cards, day)
      if (!cards.length && !pack.routines.length) return null
      return <>
        {cards.map((card, index) => (
          <div className="callout" key={index}>
            <span aria-hidden="true">{pack.emoji}</span>
            <div>{card.title && <strong>{card.title}</strong>}<p>{card.text}</p></div>
          </div>
        ))}
        {pack.routines.length > 0 && <div className="button-row">{pack.routines.map((routine, index) => <Routine key={index} routine={routine} day={day} />)}</div>}
      </>
    }
  }
  if (pack.badges.length) {
    plugin.TaskBadges = ({ task }: { task: Task }) => {
      const found = badgesFor(pack.badges, task)
      return found.length ? <>{found.map((badge, index) => <span key={index} className="badge" title={badge.label ?? badge.match}>{badge.badge}</span>)}</> : null
    }
  }
  if (pack.snippets.length) {
    plugin.noteCommands = pack.snippets.map((snippet, index) => ({
      id: `${pack.id}-${index}`,
      label: snippet.label,
      hint: snippet.hint ?? 'Insert text',
      keywords: snippet.keywords,
      insert: ({ day }) => expandText(snippet.text, day ?? dayKey(new Date())),
    }))
  }
  return plugin
}

/** The packs saved in this browser. Each is checked again on the way out, since backups can be edited by hand. */
export function usePacks() {
  const [stored, setStored] = useStored(PACKS_KEY, EMPTY_PACKS)
  const packs = useMemo(() => stored.flatMap((pack) => {
    const result = parsePack({ format: PACK_FORMAT, version: PACK_VERSION, plugin: pack })
    return result.ok ? [result.pack] : []
  }), [stored])
  return [packs, setStored] as const
}

/** The built-in plugins plus every installed plugin file. */
export function useCustomPlugins() {
  const [packs] = usePacks()
  return useMemo(() => packs.map(compilePack), [packs])
}

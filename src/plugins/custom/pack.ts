/**
 * Plugin packs: plugins described as plain JSON so anyone can write one without building the app,
 * and share it as a file. A pack holds no code. It can only fill in the pieces listed in `PluginPack`,
 * and everything is checked and length-limited by `parsePack` before it is stored or run.
 * The format is documented in docs/PLUGIN-PACKS.md.
 */
import type { PluginCategory } from '../types'

export const PACK_FORMAT = 'open-planner-plugin'
export const PACK_VERSION = 1

/** Packs may join these categories. Layout, Integrations, AI, and Appearance are for plugins built into the app. */
export const PACK_CATEGORIES = ['Planning', 'Organize', 'Notes', 'Focus & review'] as const satisfies readonly PluginCategory[]
export type PackCategory = typeof PACK_CATEGORIES[number]

export const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
export type Weekday = typeof WEEKDAYS[number]

/** A reminder or prompt card on the day page. */
export type PackCard = {
  title?: string
  /** One text, or several; with several, one is shown each day and they take turns. */
  text: string[]
  /** Show only on these weekdays. Leave out to show every day. */
  days?: Weekday[]
}
/** A `/` command in notes that inserts Markdown. */
export type PackSnippet = { label: string; hint?: string; keywords?: string; text: string }
/** A button on the day page that adds a set of to-dos to that day. */
export type PackRoutine = { name: string; emoji?: string; todos: string[] }
/** A small label on to-dos whose title contains `match` or that carry the tag `#match`. */
export type PackBadge = { match: string; badge: string; label?: string }

export type PluginPack = {
  id: string
  name: string
  emoji: string
  description: string
  category: PackCategory
  author?: string
  version?: string
  cards: PackCard[]
  snippets: PackSnippet[]
  routines: PackRoutine[]
  badges: PackBadge[]
}

export type ParseResult = { ok: true; pack: PluginPack } | { ok: false; errors: string[] }

export const LIMITS = { name: 48, description: 200, author: 60, version: 20, title: 80, text: 600, items: 20, todos: 30, todo: 140, label: 60, match: 40, badge: 8 }

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** `Reading Log!` becomes `reading-log`. */
export function slugify(text: string) {
  return text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
}

/** The id a pack's plugin runs under. The prefix keeps packs from ever colliding with built-in plugins. */
export const packPluginId = (id: string) => `custom-${id}`

/** Fill in the date variables in a pack's text: {{date}}, {{weekday}}, {{month}}, {{year}}, and {{long-date}}. */
export function expandText(text: string, day: string) {
  const date = new Date(`${day}T12:00:00`)
  const valid = !Number.isNaN(date.getTime())
  const part = (options: Intl.DateTimeFormatOptions) => valid ? date.toLocaleDateString(undefined, options) : day
  const values: Record<string, string> = {
    date: day,
    weekday: part({ weekday: 'long' }),
    month: part({ month: 'long' }),
    year: String(valid ? date.getFullYear() : day.slice(0, 4)),
    'long-date': part({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }),
  }
  return text.replace(/\{\{\s*([a-z-]+)\s*\}\}/g, (match, name: string) => values[name] ?? match)
}

/** Check unknown JSON against the pack format. Collects every problem so authors can fix them in one pass. */
export function parsePack(input: unknown): ParseResult {
  const errors: string[] = []
  if (!isObject(input)) return { ok: false, errors: ['The file must contain one JSON object.'] }
  if (input.format !== PACK_FORMAT) return { ok: false, errors: [`"format" must be "${PACK_FORMAT}". This file is not an Open Planner plugin.`] }
  if (typeof input.version !== 'number' || input.version > PACK_VERSION) {
    return { ok: false, errors: [`This plugin file needs a newer Open Planner (it uses format version ${String(input.version)}; this app reads version ${PACK_VERSION}).`] }
  }
  const source = input.plugin
  if (!isObject(source)) return { ok: false, errors: ['"plugin" must be an object.'] }

  const known = new Set(['id', 'name', 'emoji', 'description', 'category', 'author', 'version', 'cards', 'snippets', 'routines', 'badges'])
  for (const key of Object.keys(source)) if (!known.has(key)) errors.push(`"plugin.${key}" is not something plugin files can set.`)

  const text = (value: unknown, path: string, max: number, required = true): string => {
    if (value === undefined || value === null || value === '') {
      if (required) errors.push(`${path} is required.`)
      return ''
    }
    if (typeof value !== 'string') { errors.push(`${path} must be text.`); return '' }
    const trimmed = value.trim()
    if (required && !trimmed) errors.push(`${path} is required.`)
    if (trimmed.length > max) errors.push(`${path} is too long (${trimmed.length} characters; the limit is ${max}).`)
    return trimmed
  }
  const list = (value: unknown, path: string, max: number): unknown[] => {
    if (value === undefined) return []
    if (!Array.isArray(value)) { errors.push(`${path} must be a list.`); return [] }
    if (value.length > max) errors.push(`${path} has ${value.length} entries; the limit is ${max}.`)
    return value.slice(0, max)
  }

  const name = text(source.name, 'plugin.name', LIMITS.name)
  const id = typeof source.id === 'string' && source.id.trim() ? source.id.trim() : slugify(name)
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || id.length > 40) errors.push('plugin.id must be lowercase letters, numbers, and hyphens, such as "reading-log" (up to 40 characters).')
  const emoji = text(source.emoji, 'plugin.emoji', LIMITS.badge, false) || '🧩'
  const description = text(source.description, 'plugin.description', LIMITS.description)
  const category = (source.category ?? 'Organize') as PackCategory
  if (!PACK_CATEGORIES.includes(category)) errors.push(`plugin.category must be one of ${PACK_CATEGORIES.map((item) => `"${item}"`).join(', ')}.`)
  const author = text(source.author, 'plugin.author', LIMITS.author, false)
  const version = text(source.version, 'plugin.version', LIMITS.version, false)

  const cards = list(source.cards, 'plugin.cards', LIMITS.items).map((raw, index): PackCard => {
    const path = `plugin.cards[${index}]`
    if (!isObject(raw)) { errors.push(`${path} must be an object.`); return { text: [] } }
    const texts = (Array.isArray(raw.text) ? raw.text : [raw.text]).slice(0, LIMITS.items)
      .map((entry, position) => text(entry, `${path}.text${Array.isArray(raw.text) ? `[${position}]` : ''}`, LIMITS.text))
    const days = list(raw.days, `${path}.days`, 7).map((day) => {
      if (!WEEKDAYS.includes(day as Weekday)) errors.push(`${path}.days has "${String(day)}"; use ${WEEKDAYS.join(', ')}.`)
      return day as Weekday
    })
    return { title: text(raw.title, `${path}.title`, LIMITS.title, false) || undefined, text: texts, days: days.length ? days : undefined }
  })

  const snippets = list(source.snippets, 'plugin.snippets', LIMITS.items).map((raw, index): PackSnippet => {
    const path = `plugin.snippets[${index}]`
    if (!isObject(raw)) { errors.push(`${path} must be an object.`); return { label: '', text: '' } }
    return {
      label: text(raw.label, `${path}.label`, LIMITS.label),
      hint: text(raw.hint, `${path}.hint`, LIMITS.description, false) || undefined,
      keywords: text(raw.keywords, `${path}.keywords`, LIMITS.description, false) || undefined,
      text: text(raw.text, `${path}.text`, LIMITS.text * 4),
    }
  })

  const routines = list(source.routines, 'plugin.routines', LIMITS.items).map((raw, index): PackRoutine => {
    const path = `plugin.routines[${index}]`
    if (!isObject(raw)) { errors.push(`${path} must be an object.`); return { name: '', todos: [] } }
    const todos = list(raw.todos, `${path}.todos`, LIMITS.todos).map((todo, position) => text(todo, `${path}.todos[${position}]`, LIMITS.todo))
    if (!todos.length) errors.push(`${path}.todos needs at least one to-do.`)
    return { name: text(raw.name, `${path}.name`, LIMITS.label), emoji: text(raw.emoji, `${path}.emoji`, LIMITS.badge, false) || undefined, todos }
  })

  const badges = list(source.badges, 'plugin.badges', LIMITS.items).map((raw, index): PackBadge => {
    const path = `plugin.badges[${index}]`
    if (!isObject(raw)) { errors.push(`${path} must be an object.`); return { match: '', badge: '' } }
    return {
      match: text(raw.match, `${path}.match`, LIMITS.match),
      badge: text(raw.badge, `${path}.badge`, LIMITS.badge),
      label: text(raw.label, `${path}.label`, LIMITS.label, false) || undefined,
    }
  })

  if (!cards.length && !snippets.length && !routines.length && !badges.length) {
    errors.push('A plugin needs at least one of cards, snippets, routines, or badges.')
  }
  if (errors.length) return { ok: false, errors }
  return { ok: true, pack: { id, name, emoji, description, category, author: author || undefined, version: version || undefined, cards, snippets, routines, badges } }
}

/** The file written when a pack is exported, and the shape `parsePack` reads. */
export function packToFile(pack: PluginPack) {
  const { id, name, emoji, description, category, author, version, cards, snippets, routines, badges } = pack
  const plugin = { id, name, emoji, description, category, author, version, cards, snippets, routines, badges }
  const clean = Object.fromEntries(Object.entries(plugin).filter(([, value]) => value !== undefined && !(Array.isArray(value) && !value.length)))
  return JSON.stringify({ format: PACK_FORMAT, version: PACK_VERSION, plugin: clean }, null, 2)
}

/** Parse JSON text, with a readable message when it is not JSON at all. */
export function parsePackText(source: string): ParseResult {
  let data: unknown
  try { data = JSON.parse(source) } catch (error) {
    return { ok: false, errors: [`This is not valid JSON${error instanceof Error ? `: ${error.message}` : '.'}`] }
  }
  return parsePack(data)
}

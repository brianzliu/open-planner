import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { isDesktop } from './desktop'
import {
  calendarRange, dateFromDay, dayKey, daysOf, eventFromDraft, LOCAL_CALENDAR, nextOccurrence, noteMarkdown, plannedFields, shiftDay,
  LEGACY_NOTE_ID, type DayEntry, type DayNote, type Entries, type EventDraft, type LegacyDayEntry, type PlannerEvent, type Task, type TaskList,
} from './model'
import { readStored, useStored, writeStored } from './storage'
import { useGoogleCalendar } from './useGoogleCalendar'
import { expandRepeats, occurrenceDay } from './repeat'
import { useEventReminders } from './reminders'
import type { PlannerPlugin } from './plugins/types'

export const KEYS = {
  tasks: 'open-planner:tasks:v2',
  entries: 'open-planner:entries:v1',
  lists: 'open-planner:lists:v1',
  events: 'open-planner:events:v1',
  plugins: 'open-planner:plugins:v1',
  clientId: 'open-planner:google-client-id:v1',
  icsEvents: 'open-planner:plugin:ics:events',
}

const EMPTY_TASKS: Task[] = []
const EMPTY_ENTRIES: Entries = {}
const EMPTY_LISTS: TaskList[] = []
const EMPTY_EVENTS: PlannerEvent[] = []
const EMPTY_FLAGS: Record<string, boolean> = {}

/** Version 1 kept tasks inside each day entry. Move them into the shared task store once. */
function migrate() {
  if (typeof localStorage === 'undefined' || localStorage.getItem(KEYS.tasks) !== null) return
  const legacy = readStored<Record<string, LegacyDayEntry>>(KEYS.entries, {})
  const tasks: Task[] = []
  const entries: Entries = {}
  for (const [day, entry] of Object.entries(legacy).sort(([a], [b]) => a.localeCompare(b))) {
    const created = dateFromDay(day).toISOString()
    for (const task of entry.tasks ?? []) {
      tasks.push({ id: task.id, title: task.title, completed: task.completed, date: day, createdAt: created, order: tasks.length, completedAt: task.completed ? created : undefined })
    }
    if (entry.notes) entries[day] = { notes: entry.notes }
  }
  writeStored(KEYS.tasks, tasks)
  writeStored(KEYS.entries, entries)
}
migrate()

/** Markdown notes predate rich text, which is now the default. Keep Markdown for those who chose it. */
function migrateNotes() {
  if (typeof localStorage === 'undefined') return
  const flags = readStored<Record<string, boolean>>(KEYS.plugins, {})
  if (flags.markdown && flags['rich-text'] === undefined) writeStored(KEYS.plugins, { ...flags, 'rich-text': false })
}
migrateNotes()

/* ——— Tasks ——— */

export function getTasks() { return readStored(KEYS.tasks, EMPTY_TASKS) }
export function useTasks() { return useStored(KEYS.tasks, EMPTY_TASKS)[0] }

export function addTask(input: Partial<Task> & { title: string }): Task {
  const tasks = getTasks()
  const task: Task = {
    id: crypto.randomUUID(), completed: false, createdAt: new Date().toISOString(),
    order: tasks.reduce((max, current) => Math.max(max, current.order), -1) + 1, ...input,
  }
  writeStored(KEYS.tasks, [...tasks, task])
  return task
}

export function updateTask(id: string, patch: Partial<Task> | ((task: Task) => Partial<Task>)) {
  writeStored<Task[]>(KEYS.tasks, (tasks) => tasks.map((task) => task.id === id ? { ...task, ...(typeof patch === 'function' ? patch(task) : patch) } : task), EMPTY_TASKS)
}

/** Every day a task is planned for. Extra work days count only while the multi-day plugin is on. */
export function plannedDays(task: Pick<Task, 'date' | 'workDays'>) {
  return daysOf(task, isPluginOn('multi-day'))
}

export function isPlannedOn(task: Pick<Task, 'date' | 'workDays'>, day: string) {
  return task.date === day || (!!task.workDays?.includes(day) && isPluginOn('multi-day'))
}

/** Plan a task for exactly these days. An empty list sends it back to the inbox. */
export function setPlannedDays(id: string, days: string[]) {
  updateTask(id, days.length ? plannedFields(days) : { date: undefined, workDays: undefined })
}

/**
 * Bring unfinished work forward to `day`. A task planned for one day moves; a task spread over
 * several days keeps its earlier days as history and gains this one.
 */
export function carryOver(task: Task, day: string) {
  if (isPlannedOn(task, day)) return
  if (task.workDays?.length) setPlannedDays(task.id, [...plannedDays(task), day])
  else updateTask(task.id, { date: day })
}

/** Add `day` to a to-do's plan: a single-day to-do moves there; a multi-day one gains the day. */
export function planOn(task: Task, day: string) {
  if (isPlannedOn(task, day)) return
  if (task.date && isPluginOn('multi-day') && task.date < day) setPlannedDays(task.id, [...plannedDays(task), day])
  else updateTask(task.id, { date: day })
}

/** Whether an unfinished task has nothing planned from `today` on. */
export function isBehind(task: Task, today: string) {
  return !task.completed && !!task.date && plannedDays(task).every((day) => day < today)
}

export function deleteTask(id: string) {
  writeStored<Task[]>(KEYS.tasks, (tasks) => tasks.filter((task) => task.id !== id), EMPTY_TASKS)
}

export function setTaskCompleted(id: string, completed: boolean) {
  const task = getTasks().find((current) => current.id === id)
  if (!task || task.completed === completed) return
  updateTask(id, { completed, completedAt: completed ? new Date().toISOString() : undefined, status: undefined })
  if (!completed) return
  if (task.recurrence && isPluginOn('recurring')) {
    const from = task.date ?? task.due ?? dayKey(new Date())
    const next = nextOccurrence(from, task.recurrence)
    const shift = (day?: string) => day ? dayKey(new Date(dateFromDay(day).getTime() + dateFromDay(next).getTime() - dateFromDay(from).getTime())) : undefined
    const { id: _id, completedAt: _at, timeSpent: _spent, ...rest } = task
    addTask({ ...rest, completed: false, date: task.date ? next : undefined, workDays: task.workDays?.map((day) => shift(day)!), due: shift(task.due) ?? (task.date ? undefined : next), subtasks: task.subtasks?.map((subtask) => ({ ...subtask, completed: false })) })
  }
  for (const plugin of enabledPlugins()) plugin.onTaskCompleted?.(task, plannerRef.current!)
}

export function toggleTask(id: string) {
  const task = getTasks().find((current) => current.id === id)
  if (task) setTaskCompleted(id, !task.completed)
}

/** Order tasks for display. Priority sorting applies when the priority plugin is on. */
export function sortTasks(tasks: Task[]): Task[] {
  const byPriority = isPluginOn('priority')
  return [...tasks].sort((a, b) => {
    if (byPriority) {
      const pa = a.priority || 9
      const pb = b.priority || 9
      if (pa !== pb) return pa - pb
    }
    return a.order - b.order
  })
}

/* ——— Day notes ——— */

export function useEntries() { return useStored(KEYS.entries, EMPTY_ENTRIES)[0] }

function updateDayEntry(day: string, update: (entry: DayEntry) => DayEntry) {
  writeStored<Entries>(KEYS.entries, (entries) => {
    const entry = update(entries[day] ?? {})
    const next = { ...entries }
    if (entry.notes !== undefined || entry.notesTitle || entry.cards?.length) next[day] = entry
    else delete next[day]
    return next
  }, EMPTY_ENTRIES)
}

export function setNotes(day: string, update: string | ((notes: string) => string)) {
  updateDayEntry(day, (entry) => {
    const notes = typeof update === 'function' ? update(noteMarkdown({ title: entry.notesTitle, text: entry.notes ?? '' })) : update
    return { ...entry, notes: notes || undefined, notesTitle: undefined }
  })
}

export function addDayNote(day: string, text: string) {
  const note: DayNote = { id: crypto.randomUUID(), text, createdAt: Date.now() }
  updateDayEntry(day, (entry) => ({ ...entry, cards: [note, ...(entry.cards ?? [])] }))
  return note
}

export function updateDayNote(day: string, id: string, text: string) {
  updateDayEntry(day, (entry) => {
    const cards = entry.cards ?? []
    if (id === LEGACY_NOTE_ID && (entry.notes !== undefined || entry.notesTitle)) {
      return { ...entry, notes: text, notesTitle: undefined }
    }
    return { ...entry, cards: cards.map((note) => note.id === id ? { ...note, title: undefined, text } : note) }
  })
}

export function deleteDayNote(day: string, id: string) {
  updateDayEntry(day, (entry) => ({
    notes: id === LEGACY_NOTE_ID ? undefined : entry.notes,
    notesTitle: id === LEGACY_NOTE_ID ? undefined : entry.notesTitle,
    cards: entry.cards?.filter((note) => note.id !== id),
  }))
}

export function appendNotes(day: string, text: string) {
  if (isPluginOn('note-tiles')) {
    addDayNote(day, text)
    return
  }
  setNotes(day, (notes) => notes.trim() ? `${notes.replace(/\s+$/, '')}\n\n${text}` : text)
}

/* ——— Lists ——— */

export function useLists() { return useStored(KEYS.lists, EMPTY_LISTS)[0] }
export function getLists() { return readStored(KEYS.lists, EMPTY_LISTS) }

export function addList(input: Partial<TaskList> & { name: string }): TaskList {
  const list: TaskList = { id: crypto.randomUUID(), emoji: '📁', color: '#2383e2', ...input }
  writeStored<TaskList[]>(KEYS.lists, (lists) => [...lists, list], EMPTY_LISTS)
  return list
}

export function updateList(id: string, patch: Partial<TaskList>) {
  writeStored<TaskList[]>(KEYS.lists, (lists) => lists.map((list) => list.id === id ? { ...list, ...patch } : list), EMPTY_LISTS)
}

export function deleteList(id: string) {
  writeStored<TaskList[]>(KEYS.lists, (lists) => lists.filter((list) => list.id !== id), EMPTY_LISTS)
  writeStored<Task[]>(KEYS.tasks, (tasks) => tasks.map((task) => task.listId === id ? { ...task, listId: undefined } : task), EMPTY_TASKS)
}

/* ——— Local events ——— */

export function useLocalEvents() { return useStored(KEYS.events, EMPTY_EVENTS)[0] }
export function updateLocalEvents(update: (events: PlannerEvent[]) => PlannerEvent[]) {
  writeStored(KEYS.events, update, EMPTY_EVENTS)
}

function shiftSeries(master: PlannerEvent, occurrence: PlannerEvent, draft: EventDraft) {
  if (draft.allDay !== master.allDay) {
    // Switching between all-day and timed keeps the series on its first day.
    const first = occurrenceDay(master)
    if (draft.allDay) return { start: first, end: shiftDay(first, Math.max(1, Math.round((dateFromDay(draft.end).getTime() - dateFromDay(draft.start).getTime()) / 86_400_000))) }
    const start = new Date(draft.start)
    const date = dateFromDay(first)
    date.setHours(start.getHours(), start.getMinutes())
    return { start: date.toISOString(), end: new Date(date.getTime() + new Date(draft.end).getTime() - start.getTime()).toISOString() }
  }
  if (draft.allDay) {
    const days = Math.round((dateFromDay(draft.start).getTime() - dateFromDay(occurrence.start).getTime()) / 86_400_000)
    const length = Math.round((dateFromDay(draft.end).getTime() - dateFromDay(draft.start).getTime()) / 86_400_000)
    const start = shiftDay(master.start, days)
    return { start, end: shiftDay(start, length) }
  }
  const start = new Date(new Date(master.start).getTime() + new Date(draft.start).getTime() - new Date(occurrence.start).getTime())
  return { start: start.toISOString(), end: new Date(start.getTime() + new Date(draft.end).getTime() - new Date(draft.start).getTime()).toISOString() }
}

/* ——— Plugins ——— */

let registry: PlannerPlugin[] = []
export function pluginRegistry() { return registry }

/** The plugin that installs, edits, and shares plugin files. Plugins made from files need it. */
export const PLUGIN_MAKER_ID = 'plugin-maker'

function pluginFlags() { return readStored(KEYS.plugins, EMPTY_FLAGS) }
function flagOn(flags: Record<string, boolean>, plugin: PlannerPlugin) { return flags[plugin.id] ?? !!plugin.defaultEnabled }

export function isPluginOn(id: string) {
  const plugin = registry.find((current) => current.id === id)
  return !!plugin && flagOn(pluginFlags(), plugin)
}

export function enabledPlugins() {
  const flags = pluginFlags()
  return registry.filter((plugin) => flagOn(flags, plugin))
}

export function useEnabledPlugins() {
  const [flags] = useStored(KEYS.plugins, EMPTY_FLAGS)
  return useMemo(() => registry.filter((plugin) => flagOn(flags, plugin)), [flags, registry]) // eslint-disable-line react-hooks/exhaustive-deps
}

export function usePluginOn(id: string) {
  return useEnabledPlugins().some((plugin) => plugin.id === id)
}

/** Turn a plugin on or off, honoring what it requires and what it conflicts with. */
export function setPluginEnabled(id: string, on: boolean) {
  writeStored<Record<string, boolean>>(KEYS.plugins, (previous) => {
    const flags = { ...previous }
    const visit = (pluginId: string, value: boolean) => {
      const plugin = registry.find((current) => current.id === pluginId)
      if (!plugin || flagOn(flags, plugin) === value) return
      flags[pluginId] = value
      if (value) {
        plugin.requires?.forEach((required) => visit(required, true))
        plugin.conflicts?.forEach((conflict) => visit(conflict, false))
        registry.filter((other) => other.conflicts?.includes(pluginId)).forEach((other) => visit(other.id, false))
      } else {
        registry.filter((other) => other.requires?.includes(pluginId)).forEach((other) => visit(other.id, false))
      }
    }
    visit(id, on)
    return flags
  }, EMPTY_FLAGS)
}

export function usePluginData<T>(pluginId: string, key: string, fallback: T) {
  return useStored(`open-planner:plugin:${pluginId}:${key}`, fallback)
}
export function readPluginData<T>(pluginId: string, key: string, fallback: T) {
  return readStored(`open-planner:plugin:${pluginId}:${key}`, fallback)
}
export function writePluginData<T>(pluginId: string, key: string, update: T | ((previous: T) => T), fallback?: T) {
  writeStored(`open-planner:plugin:${pluginId}:${key}`, update, fallback)
}

/* ——— Planner context: navigation, calendar, and Google ——— */

export type Route = { page: string; param?: string }
export type PendingTask = { title: string; taskId?: string; duration?: number; key: number }
const plannerRef: { current: Planner | null } = { current: null }

function usePlannerState(plugins: PlannerPlugin[]) {
  registry = plugins
  const enabled = useEnabledPlugins()
  const [today, setToday] = useState(() => dayKey(new Date()))
  const [day, setDay] = useState(today)
  const [route, setRoute] = useState<Route>(() => ({ page: '' }))
  const [calendarDate, setCalendarDate] = useState(() => new Date())
  const [calendarView, setCalendarView] = useState<'week' | 'month'>('week')
  const [pendingTask, setPendingTask] = useState<PendingTask | null>(null)
  const [selectedTaskId, selectTask] = useState<string | null>(null)
  const [clientId, setClientId] = useStored(isDesktop ? 'open-planner:google-client-id:macos:v1' : KEYS.clientId,
    isDesktop ? '' : import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '')
  const localEvents = useLocalEvents()
  const [icsEvents] = useStored(KEYS.icsEvents, EMPTY_EVENTS)
  const range = calendarRange(calendarDate, calendarView)
  const google = useGoogleCalendar(clientId, range.start.getTime(), range.end.getTime())
  const taskRequest = useRef(0)
  const icsOn = enabled.some((plugin) => plugin.id === 'ics')
  const windowFrom = [dayKey(range.start), shiftDay(day, -7), shiftDay(today, -7)].sort()[0]
  const windowTo = [dayKey(range.end), shiftDay(day, 42), shiftDay(today, 42)].sort().at(-1)!
  const expanded = useMemo(() => expandRepeats(localEvents, windowFrom, windowTo), [localEvents, windowFrom, windowTo])
  const events = useMemo(() => [...expanded, ...google.events, ...(icsOn ? icsEvents : [])], [expanded, google.events, icsEvents, icsOn])
  useEventReminders(expanded)
  const pages = enabled.flatMap((plugin) => plugin.pages ?? [])
  const home: Route = pages.some((page) => page.id === 'today') ? { page: 'today' }
    : pages.some((page) => page.id === 'tasks') ? { page: 'tasks', param: 'my-day' } : { page: 'calendar' }
  const corePages = ['calendar', 'settings']
  const current = corePages.includes(route.page) || pages.some((page) => page.id === route.page) ? route : home

  useEffect(() => {
    function updateToday() {
      const next = dayKey(new Date())
      if (next === today) return
      setDay((selected) => selected === today ? next : selected)
      setToday(next)
    }
    const timer = window.setInterval(updateToday, 30_000)
    document.addEventListener('visibilitychange', updateToday)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', updateToday)
    }
  }, [today])

  function navigate(page: string, param?: string) {
    if (page === 'today' && current.page !== 'today') setDay(today)
    if (page !== 'calendar') setPendingTask(null)
    if (page === 'calendar' && current.page !== 'calendar') setCalendarDate(dateFromDay(day))
    selectTask(null)
    setRoute({ page, param })
  }

  function openDay(date: string) {
    setDay(date)
    if (pages.some((page) => page.id === 'today')) {
      writePluginData('daily-page', 'view', 'day', 'day')
      setRoute({ page: 'today' })
    } else if (pages.some((page) => page.id === 'tasks')) setRoute({ page: 'tasks', param: 'my-day' })
  }

  function schedule(task: { title: string; taskId?: string; duration?: number }) {
    if (current.page !== 'calendar') setCalendarDate(dateFromDay(day))
    setPendingTask({ ...task, key: ++taskRequest.current })
    setRoute({ page: 'calendar' })
  }

  async function saveEvent(draft: EventDraft, existing?: PlannerEvent) {
    const calendarId = existing?.calendarId ?? draft.calendarId ?? LOCAL_CALENDAR
    if (calendarId !== LOCAL_CALENDAR) {
      await google.save({ ...draft, calendarId }, existing)
      return
    }
    const master = existing?.recurringEventId && localEvents.find((event) => event.id === existing.recurringEventId)
    if (existing && master) {
      // An occurrence of a repeating event: move the whole series by the same amount.
      const repeats = !!draft.recurrence?.length
      const times = repeats ? shiftSeries(master, existing, draft) : { start: draft.start, end: draft.end }
      const saved = { ...eventFromDraft(draft, master.id), ...times, exdates: repeats ? master.exdates : undefined }
      updateLocalEvents((previous) => previous.map((event) => event.id === master.id ? saved : event))
      return
    }
    const saved = { ...eventFromDraft(draft, existing?.id), auto: existing?.auto && draft.start === existing.start ? existing.auto : undefined }
    updateLocalEvents((previous) => existing
      ? previous.map((event) => event.id === existing.id ? saved : event)
      : [...previous, saved])
  }

  async function deleteEvent(event: PlannerEvent) {
    if (event.calendarId && event.calendarId !== LOCAL_CALENDAR) {
      await google.remove(event)
      return
    }
    if (event.recurringEventId) {
      // Skip just this day of a repeating event.
      const skipped = occurrenceDay(event)
      updateLocalEvents((previous) => previous.map((current) => current.id === event.recurringEventId ? { ...current, exdates: [...(current.exdates ?? []), skipped] } : current))
      return
    }
    updateLocalEvents((previous) => previous.filter((current) => current.id !== event.id))
  }

  /** Bring back a deleted event, for Undo. */
  async function restoreEvent(event: PlannerEvent) {
    const local = !event.calendarId || event.calendarId === LOCAL_CALENDAR
    if (local && event.recurringEventId && localEvents.some((current) => current.id === event.recurringEventId)) {
      const skipped = occurrenceDay(event)
      updateLocalEvents((previous) => previous.map((current) => current.id === event.recurringEventId ? { ...current, exdates: current.exdates?.filter((day) => day !== skipped) } : current))
      return
    }
    const { id: _id, calendarName: _name, readOnly: _readOnly, recurringEventId: _recurring, ...draft } = event
    await saveEvent(draft)
  }

  return {
    today, day, setDay, route: current, navigate, openDay, schedule, pendingTask, clearPendingTask: () => setPendingTask(null),
    calendarDate, setCalendarDate, calendarView, setCalendarView, google, clientId, setClientId, events, saveEvent, deleteEvent, restoreEvent,
    selectedTaskId, selectTask, pages, enabled,
  }
}

export type Planner = ReturnType<typeof usePlannerState>
const PlannerContext = createContext<Planner | null>(null)

export function PlannerProvider({ plugins, children }: { plugins: PlannerPlugin[]; children: ReactNode }) {
  const planner = usePlannerState(plugins)
  plannerRef.current = planner
  return <PlannerContext.Provider value={planner}>{children}</PlannerContext.Provider>
}

export function usePlanner(): Planner {
  const planner = useContext(PlannerContext)
  if (!planner) throw new Error('usePlanner must be used inside PlannerProvider')
  return planner
}

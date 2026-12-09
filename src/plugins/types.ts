import type { FC } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { Decoration, PlannerEvent, Priority, Recurrence, Task } from '../model'
import type { Planner } from '../planner'
import type { ShortcutDef } from '../shortcuts'

export type PluginCategory = 'Layout' | 'Planning' | 'Focus & review' | 'Organize' | 'Notes' | 'Integrations' | 'AI' | 'Appearance'

export type PluginPage = {
  id: string
  label: string
  Icon: LucideIcon
  emoji: string
  wide?: boolean
  /** Hidden pages are reachable by navigation but not listed in the sidebar. */
  hidden?: boolean
  /** The id of a page that shows this page's content itself. While that page exists, this one is left out of the sidebar. */
  foldInto?: string
  /** Breadcrumb text for a page that shows different content per parameter. */
  crumb?: (param?: string) => string
  Component: FC<{ param?: string }>
}

/** What a natural-language parser pulled out of a task title. */
export type ParsedTitle = {
  title: string
  date?: string
  due?: string
  duration?: number
  priority?: Priority
  tags?: string[]
  recurrence?: Recurrence
  /** Minutes after midnight; creates a calendar event for the task. */
  at?: number
  chips: string[]
}

export type NoteCommand = {
  id: string
  label: string
  hint: string
  keywords?: string
  /** Returns the text that replaces the typed slash command. */
  insert: (context: { day?: string }) => string
}

export type SlotProps = {
  /** Top of the sidebar, above the page links. For a layout's own navigation. */
  SidebarTop: object
  SidebarSection: object
  DayProperty: { day: string }
  DayPanel: { day: string }
  DayNotes: { day: string }
  DayFooter: { day: string }
  ListToolbar: { day?: string; listId?: string }
  /** `day` is the day being viewed, when the list belongs to one. */
  TaskBadges: { task: Task; day?: string }
  TaskActions: { task: Task }
  TaskFields: { task: Task }
  CalendarPanel: object
  /** Buttons in the Calendar page header. `day` is the day the to-do tray shows. */
  CalendarHeader: { day: string }
  /** Controls in the calendar's event editor. */
  EventActions: { event: PlannerEvent }
  /** Under a day in the week and month views. */
  OverviewDay: { day: string }
  /** Above the week and month views, for the range shown. */
  OverviewSummary: { start: string; end: string }
  Settings: object
  ConnectionSettings: object
  Background: object
  Overlay: object
}
export type SlotName = keyof SlotProps

export type PlannerPlugin = {
  id: string
  name: string
  description: string
  emoji: string
  category: PluginCategory
  defaultEnabled?: boolean
  /** Template changes leave this plugin's toggle alone. */
  independentOfPresets?: boolean
  /** Plugins this one needs. Enabling it enables them. */
  requires?: string[]
  /** Plugins that cannot run alongside this one. Enabling it disables them. */
  conflicts?: string[]
  /** Set on plugins installed from a plugin file, so the plugin list can say where they came from. */
  custom?: { author?: string; version?: string }
  /** Shown on the plugin card when the plugin sends data off this device. */
  privacy?: string
  pages?: PluginPage[]
  onTaskCompleted?: (task: Task, planner: Planner) => void
  parseTitle?: (text: string, today: string) => ParsedTitle | null
  noteCommands?: NoteCommand[]
  /** Keyboard shortcuts this plugin offers. They are listed in Settings, where users can rebind them. */
  shortcuts?: ShortcutDef[]
  decorations?: (events: PlannerEvent[]) => Decoration[]
  /** A small animated mock-up for the plugin's card in setup and Settings. Drawn at about 300×130 and faded at the bottom. */
  Preview?: FC
  /** Replaces the core "Planned for" field in the to-do panel. The first enabled plugin that sets it wins. */
  PlannedFor?: FC<{ task: Task }>
} & { [K in SlotName]?: FC<SlotProps[K]> }

import { calendars } from './calendars'
import { dailyPage } from './daily-page'
import { estimates, priority, projects, recurring, subtasks } from './organize'
import { naturalLanguage, rollover, templates } from './planning'
import { autoSchedule, buffers, timeBlocking } from './scheduling'
import { taskLists } from './task-lists'
import type { PlannerPlugin } from './types'

/** Every plugin that ships with Open Planner, in the order the Plugins page lists them. */
export const PLUGINS: PlannerPlugin[] = [
  dailyPage,
  taskLists,
  estimates,
  autoSchedule,
  timeBlocking,
  buffers,
  recurring,
  rollover,
  naturalLanguage,
  projects,
  priority,
  subtasks,
  templates,
  calendars,
]

import { calendars } from './calendars'
import { dailyPage } from './daily-page'
import { focusTimer } from './focus'
import { backlinks, markdown } from './notes'
import { estimates, priority, projects, recurring, subtasks } from './organize'
import { naturalLanguage, rollover, templates } from './planning'
import { dailyReview, weeklyReview } from './reviews'
import { autoSchedule, buffers, timeBlocking } from './scheduling'
import { taskLists } from './task-lists'
import type { PlannerPlugin } from './types'
import { habits, journal, mood } from './wellbeing'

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
  focusTimer,
  dailyReview,
  weeklyReview,
  habits,
  mood,
  projects,
  priority,
  subtasks,
  templates,
  markdown,
  journal,
  backlinks,
  calendars,
]

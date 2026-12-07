import { dailyPage } from './daily-page'
import { taskLists } from './task-lists'
import type { PlannerPlugin } from './types'

/** Every plugin that ships with Open Planner, in the order the Plugins page lists them. */
export const PLUGINS: PlannerPlugin[] = [
  dailyPage,
  taskLists,
]

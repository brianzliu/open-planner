import { aiBreakdown, aiPlan } from './ai'
import { aiChat } from './ai-chat'
import { density, themes } from './appearance'
import { board } from './board'
import { calendars } from './calendars'
import { dataTools } from './data'
import { dailyPage } from './daily-page'
import { focusTimer } from './focus'
import { issues } from './issues'
import { backlinks, latex, markdown, richText } from './notes'
import { noteTiles } from './note-tiles'
import { estimates, priority, projects, recurring, subtasks } from './organize'
import { multiDay } from './multi-day'
import { overview } from './overview'
import { pluginMaker } from './plugin-maker'
import { naturalLanguage, rollover, templates } from './planning'
import { dailyReview, weeklyReview } from './reviews'
import { autoSchedule, buffers, timeBlocking } from './scheduling'
import { taskLists } from './task-lists'
import { supabaseSync } from './supabase-sync'
import type { PlannerPlugin } from './types'
import { weather } from './weather'
import { habits, journal, mood } from './wellbeing'

/** Every plugin that ships with Open Planner, in the order the Plugins page lists them. */
export const PLUGINS: PlannerPlugin[] = [
  dailyPage,
  taskLists,
  overview,
  estimates,
  multiDay,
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
  board,
  templates,
  noteTiles,
  richText,
  markdown,
  latex,
  journal,
  backlinks,
  calendars,
  issues,
  weather,
  dataTools,
  pluginMaker,
  supabaseSync,
  aiPlan,
  aiBreakdown,
  aiChat,
  themes,
  density,
]

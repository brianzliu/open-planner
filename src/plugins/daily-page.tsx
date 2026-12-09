import { ChevronLeft, ChevronRight, ListTodo } from 'lucide-react'
import { dateFromDay, shiftDay } from '../model'
import { isPlannedOn, sortTasks, usePlanner, usePluginData, usePluginOn, useTasks } from '../planner'
import { DayNoteCollection } from '../notes/DayNoteCollection'
import { DueReminders } from '../tasks/DueReminders'
import { TaskComposer } from '../tasks/TaskComposer'
import { TaskRow } from '../tasks/TaskRow'
import { PageHeader } from '../ui'
import { OverviewView } from './overview'
import { Slot, useHasSlot } from './Slot'
import type { PlannerPlugin } from './types'

const fullDate = new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', year: 'numeric' })
const weekdayName = new Intl.DateTimeFormat(undefined, { weekday: 'long' })

/** Previous and next day, plus a way back to today. */
export function DayNavigator() {
  const { day, setDay, today } = usePlanner()
  return <>
    {day !== today && <button className="button" onClick={() => setDay(today)}>Today</button>}
    <button className="icon-button" aria-label="Previous day" onClick={() => setDay(shiftDay(day, -1))}><ChevronLeft size={17} /></button>
    <button className="icon-button" aria-label="Next day" onClick={() => setDay(shiftDay(day, 1))}><ChevronRight size={17} /></button>
  </>
}

export function dayTitle(day: string, today: string) {
  if (day === today) return 'Today'
  if (day === shiftDay(today, 1)) return 'Tomorrow'
  if (day === shiftDay(today, -1)) return 'Yesterday'
  return weekdayName.format(dateFromDay(day))
}

/** The date under a day's title, with the weekday when the title is relative. */
export function daySubtitle(day: string, today: string) {
  const weekday = weekdayName.format(dateFromDay(day))
  return `${dayTitle(day, today) === weekday ? '' : `${weekday}, `}${fullDate.format(dateFromDay(day))}`
}

type View = 'day' | 'week' | 'month'

/** Day, Week and Month, when the Week and month plugin is on. */
function ViewSwitcher({ view, setView }: { view: View; setView: (view: View) => void }) {
  return (
    <div className="segmented-control" role="group" aria-label="View">
      {(['day', 'week', 'month'] as const).map((value) => (
        <button type="button" key={value} aria-pressed={view === value} onClick={() => setView(value)}>{value[0].toUpperCase() + value.slice(1)}</button>
      ))}
    </div>
  )
}

function DailyPage() {
  const { day, today } = usePlanner()
  const tasks = sortTasks(useTasks().filter((task) => isPlannedOn(task, day)))
  const hasMeta = useHasSlot('DayProperty')
  const overviewOn = usePluginOn('overview')
  const [stored, setView] = usePluginData<View>('daily-page', 'view', 'day')
  const view = overviewOn ? stored : 'day'
  const switcher = overviewOn ? <ViewSwitcher view={view} setView={setView} /> : null
  if (view !== 'day') return <OverviewView key={view} embedded={{ mode: view, anchor: day, switcher }} />
  return (
    <>
      <PageHeader title={dayTitle(day, today)} subtitle={daySubtitle(day, today)}
        actions={<>{switcher}<Slot name="ListToolbar" day={day} /><DayNavigator /></>}>
        {hasMeta && <Slot name="DayProperty" day={day} />}
      </PageHeader>
      <div className="daily-sections" key={day}>
        <Slot name="DayPanel" day={day} />
        <section className="work-panel" aria-label="To-dos">
          <TaskComposer defaults={{ date: day }} suggestDate={day} placeholder="Add a to-do" />
          <ul className="task-list">{tasks.map((task) => <TaskRow key={task.id} task={task} day={day} />)}</ul>
          <DueReminders day={day} />
        </section>
        <DayNotes day={day} />
        <Slot name="DayFooter" day={day} />
      </div>
    </>
  )
}

export function DayNotes({ day }: { day: string }) {
  const hasNotes = useHasSlot('DayNotes')
  return hasNotes ? <Slot name="DayNotes" day={day} /> : <DayNoteCollection key={day} day={day} />
}

export const dailyPage: PlannerPlugin = {
  id: 'daily-page',
  name: 'Daily page',
  emoji: '☀️',
  category: 'Layout',
  description: 'One page per day with that day’s to-dos and notes together. With Week and month on, it also switches to a week or month view.',
  defaultEnabled: true,
  conflicts: ['task-lists'],
  pages: [{ id: 'today', label: 'Planner', Icon: ListTodo, emoji: '☀️', Component: DailyPage }],
}

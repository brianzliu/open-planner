import { ChevronLeft, ChevronRight, ListTodo } from 'lucide-react'
import { dateFromDay, shiftDay } from '../model'
import { isPlannedOn, setNotes, sortTasks, useEntries, usePlanner, useTasks } from '../planner'
import { NoteEditor } from '../notes/NoteEditor'
import { DueReminders } from '../tasks/DueReminders'
import { TaskComposer } from '../tasks/TaskComposer'
import { TaskRow } from '../tasks/TaskRow'
import { PageHeader } from '../ui'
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

function DailyPage() {
  const { day, today } = usePlanner()
  const tasks = sortTasks(useTasks().filter((task) => isPlannedOn(task, day)))
  const hasMeta = useHasSlot('DayProperty')
  return (
    <>
      <PageHeader title={dayTitle(day, today)} subtitle={daySubtitle(day, today)}
        actions={<><Slot name="ListToolbar" day={day} /><DayNavigator /></>}>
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
  const entries = useEntries()
  return (
    <section className="work-panel notes-panel" aria-labelledby="notes-heading">
      <h2 id="notes-heading" className="section-label">Notes</h2>
      <NoteEditor key={day} labelledBy="notes-heading" day={day} suggest value={entries[day]?.notes ?? ''}
        placeholder="Write anything…" onChange={(notes) => setNotes(day, notes)} />
    </section>
  )
}

export const dailyPage: PlannerPlugin = {
  id: 'daily-page',
  name: 'Daily page',
  emoji: '☀️',
  category: 'Layout',
  description: 'One page per day with that day’s to-dos and notes together.',
  defaultEnabled: true,
  conflicts: ['task-lists'],
  pages: [{ id: 'today', label: 'Today', Icon: ListTodo, emoji: '☀️', Component: DailyPage }],
}

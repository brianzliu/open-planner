import { CalendarDays, ChevronLeft, ChevronRight, Clock3, ListTodo } from 'lucide-react'
import { dateFromDay, shiftDay } from '../model'
import { isPlannedOn, setNotes, sortTasks, useEntries, usePlanner, useTasks } from '../planner'
import { NoteEditor } from '../notes/NoteEditor'
import { TaskComposer } from '../tasks/TaskComposer'
import { TaskRow } from '../tasks/TaskRow'
import { PageHeader, Property } from '../ui'
import { Slot } from './Slot'
import type { PlannerPlugin } from './types'

const fullDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
const longWeekday = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

export function DayNavigator() {
  const { day, setDay, today } = usePlanner()
  return (
    <>
      <div className="segmented">
        <button className="icon-button" aria-label="Previous day" onClick={() => setDay(shiftDay(day, -1))}><ChevronLeft size={17} /></button>
        <button className="icon-button" aria-label="Next day" onClick={() => setDay(shiftDay(day, 1))}><ChevronRight size={17} /></button>
      </div>
      <button className="button" onClick={() => setDay(today)} disabled={day === today}>Today</button>
    </>
  )
}

function DailyPage() {
  const { day, today } = usePlanner()
  const tasks = sortTasks(useTasks().filter((task) => isPlannedOn(task, day)))
  const entries = useEntries()
  const completed = tasks.filter((task) => task.completed).length
  return (
    <>
      <PageHeader pageId="today" emoji="☀️" title={day === today ? 'Today' : longWeekday.format(dateFromDay(day))}>
        <Property icon={<CalendarDays size={15} />} label="Date">{fullDate.format(dateFromDay(day))}</Property>
        <Property icon={<Clock3 size={15} />} label="Go to"><DayNavigator /></Property>
        <Slot name="DayProperty" day={day} />
      </PageHeader>
      <hr className="page-divider" />
      <div className="daily-sections" key={day}>
        <Slot name="DayPanel" day={day} />
        <section className="work-panel" aria-labelledby="tasks-heading">
          <header className="panel-heading">
            <h2 id="tasks-heading">To-dos</h2>
            <div className="panel-tools"><Slot name="ListToolbar" day={day} /></div>
            {tasks.length > 0 && <span className="progress-label">
              <span className="progress-bar" aria-hidden="true"><span style={{ width: `${completed / tasks.length * 100}%` }} /></span>
              {completed}/{tasks.length}
            </span>}
          </header>
          {tasks.length > 0 && <ul className="task-list">{tasks.map((task) => <TaskRow key={task.id} task={task} day={day} />)}</ul>}
          <TaskComposer defaults={{ date: day }} suggestDate={day}
            placeholder={tasks.length ? 'Add a to-do' : 'What do you want to get done? Press Enter to add'} />
        </section>
        <section className="work-panel notes-panel" aria-labelledby="notes-heading">
          <header className="panel-heading"><h2 id="notes-heading">Notes</h2></header>
          <NoteEditor labelledBy="notes-heading" day={day} suggest value={entries[day]?.notes ?? ''}
            placeholder="Write anything you want to remember…" onChange={(notes) => setNotes(day, notes)} />
        </section>
        <Slot name="DayFooter" day={day} />
      </div>
    </>
  )
}

export const dailyPage: PlannerPlugin = {
  id: 'daily-page',
  name: 'Daily page',
  emoji: '☀️',
  category: 'Layout',
  description: 'One page per day with to-dos and notes together. Step between days and jot down whatever comes up.',
  defaultEnabled: true,
  conflicts: ['task-lists'],
  pages: [{ id: 'today', label: 'Today', Icon: ListTodo, emoji: '☀️', Component: DailyPage }],
}

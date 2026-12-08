import { CalendarPlus, CircleAlert, GripVertical, Link2, RefreshCw } from 'lucide-react'
import { Calendar } from '../Calendar'
import { dateFromDay, LOCAL_CALENDAR, TASK_DRAG_TYPE } from '../model'
import { isPlannedOn, sortTasks, usePlanner, usePluginOn, useTasks } from '../planner'
import { Slot } from '../plugins/Slot'
import { setTaskDrag } from '../tasks/TaskRow'
import { PageHeader, Property } from '../ui'

const shortDate = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const localCalendar = { id: LOCAL_CALENDAR, name: 'Local calendar', writable: true }

function TaskTray({ calendarName }: { calendarName: string }) {
  const planner = usePlanner()
  const tasks = sortTasks(useTasks().filter((task) => isPlannedOn(task, planner.day) && !task.completed))
  return (
    <aside className="work-panel task-tray" aria-labelledby="tray-heading">
      <header className="panel-heading"><h2 id="tray-heading">To-dos</h2><p>{planner.day === planner.today ? 'Today' : shortDate.format(dateFromDay(planner.day))}</p></header>
      {tasks.length ? (
        <>
          <p className="tray-hint">Drop onto {calendarName} or select a to-do to pick a time.</p>
          <ul>
            {tasks.map((task) => (
              <li key={task.id}>
                <button className="tray-task" draggable onDragStart={(event) => setTaskDrag(event, { id: task.id, title: task.title, duration: task.duration })}
                  onClick={() => planner.schedule({ title: task.title, taskId: task.id, duration: task.duration })}>
                  <GripVertical size={14} aria-hidden="true" /><span>{task.title}</span><CalendarPlus size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : <p className="panel-empty">No open to-dos for this day.</p>}
    </aside>
  )
}

export function CalendarPage() {
  const planner = usePlanner()
  const { google } = planner
  const tasks = useTasks()
  const allowBlocks = usePluginOn('time-blocking')
  const decorations = planner.enabled.flatMap((plugin) => plugin.decorations?.(planner.events) ?? [])
  const completedTaskIds = new Set(tasks.filter((task) => task.completed).map((task) => task.id))
  const googlePrimary = google.calendars.find((calendar) => calendar.primary && calendar.writable) ?? google.calendars.find((calendar) => calendar.writable)
  return (
    <>
      <PageHeader pageId="calendar" emoji="🗓️" title="Calendar" description="Plan your time alongside your to-dos.">
        <Property icon={<Link2 size={15} />} label="Google">
          {google.connected ? (
            <button className="button button-outline" onClick={google.refresh} disabled={google.loading}><RefreshCw size={15} />{google.loading ? 'Syncing…' : 'Sync now'}</button>
          ) : <button className="button button-outline" onClick={() => planner.setSettingsOpen(true)}><Link2 size={15} /> Connect Google</button>}
        </Property>
      </PageHeader>
      {google.error && <p role="status" className="notice"><CircleAlert size={17} />{google.error}</p>}
      <div className="calendar-workspace">
        <Calendar events={planner.events} date={planner.calendarDate} onDateChange={planner.setCalendarDate}
          view={planner.calendarView} onViewChange={planner.setCalendarView} onSave={planner.saveEvent} onDelete={planner.deleteEvent}
          pendingTask={planner.pendingTask} onTaskHandled={planner.clearPendingTask} calendars={[localCalendar, ...google.calendars]}
          selectedCalendarId={googlePrimary?.id ?? LOCAL_CALENDAR} dragType={TASK_DRAG_TYPE}
          decorations={decorations} allowBlocks={allowBlocks} completedTaskIds={completedTaskIds} />
        <div className="calendar-side">
          <TaskTray calendarName={googlePrimary?.name ?? localCalendar.name} />
          <Slot name="CalendarPanel" />
        </div>
      </div>
    </>
  )
}

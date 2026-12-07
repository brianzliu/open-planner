import { useEffect, useRef, useState } from 'react'
import { CalendarCheck2, CalendarDays, ChevronLeft, ChevronRight, CircleAlert, Clock3, Github, Link2, ListTodo, RefreshCw, Settings2, X } from 'lucide-react'
import { Calendar } from './Calendar'
import { DailyEntry, TaskTray } from './DailyEntry'
import { History } from './History'
import { addDays, calendarRange, dateFromDay, dayKey, EMPTY_DAY, eventFromDraft, LOCAL_CALENDAR, TASK_DRAG_TYPE, type DayEntry, type Entries, type EventDraft, type PlannerEvent } from './model'
import { useLocalData } from './storage'
import { useGoogleCalendar } from './useGoogleCalendar'

const fullDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
const shortDate = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const longWeekday = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
const localCalendar = { id: LOCAL_CALENDAR, name: 'Local calendar', writable: true }

const pages = [
  { id: 'today', label: 'Today', icon: '☀️', Icon: ListTodo },
  { id: 'calendar', label: 'Calendar', icon: '🗓️', Icon: CalendarDays },
  { id: 'history', label: 'History', icon: '🕰️', Icon: Clock3 },
] as const

type Page = typeof pages[number]['id']

export function App() {
  const [page, setPage] = useState<Page>('today')
  const [today, setToday] = useState(() => dayKey(new Date()))
  const [day, setDay] = useState(today)
  const [calendarDate, setCalendarDate] = useState(() => new Date())
  const [calendarView, setCalendarView] = useState<'week' | 'month'>('week')
  const [pendingTask, setPendingTask] = useState<{ title: string; key: number } | null>(null)
  const [entries, setEntries, entryError] = useLocalData<Entries>('open-planner:entries:v1', {})
  const [localEvents, setLocalEvents, eventError] = useLocalData<PlannerEvent[]>('open-planner:events:v1', [])
  const [clientId, setClientId, settingsError] = useLocalData('open-planner:google-client-id:v1', import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '')
  const settings = useRef<HTMLDialogElement>(null)
  const range = calendarRange(calendarDate, calendarView)
  const google = useGoogleCalendar(clientId, range.start.getTime(), range.end.getTime())
  const activeDay = entries[day] ?? EMPTY_DAY
  const storageError = entryError || eventError || settingsError
  const googlePrimary = google.calendars.find((calendar) => calendar.primary && calendar.writable)
    ?? google.calendars.find((calendar) => calendar.writable)
  const taskRequest = useRef(0)
  const current = pages.find((item) => item.id === page)!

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

  function navigate(next: Page) {
    if (next === 'today') setDay(today)
    if (next !== 'calendar') setPendingTask(null)
    if (next === 'calendar' && page !== 'calendar') setCalendarDate(dateFromDay(day))
    setPage(next)
  }

  function openDay(date: string) {
    setDay(date)
    setPage('today')
  }

  function schedule(title: string) {
    if (page !== 'calendar') setCalendarDate(dateFromDay(day))
    setPendingTask({ title, key: ++taskRequest.current })
    setPage('calendar')
  }

  function updateDay(update: (entry: DayEntry) => DayEntry) {
    setEntries((previous) => {
      const value = update(previous[day] ?? EMPTY_DAY)
      const next = { ...previous }
      if (value.tasks.length || value.notes) next[day] = value
      else delete next[day]
      return next
    })
  }

  async function saveEvent(draft: EventDraft, existing?: PlannerEvent) {
    const calendarId = existing?.calendarId ?? draft.calendarId ?? LOCAL_CALENDAR
    if (calendarId !== LOCAL_CALENDAR) {
      await google.save({ ...draft, calendarId }, existing)
      return
    }
    const saved = eventFromDraft(draft, existing?.id)
    setLocalEvents((previous) => existing
      ? previous.map((event) => event.id === existing.id ? saved : event)
      : [...previous, saved])
  }

  async function deleteEvent(event: PlannerEvent) {
    if (event.calendarId && event.calendarId !== LOCAL_CALENDAR) {
      await google.remove(event)
      return
    }
    setLocalEvents((previous) => previous.filter((current) => current.id !== event.id))
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="wordmark" aria-label="Open Planner" onClick={() => navigate('today')}>
          <span className="brand-mark"><CalendarCheck2 size={14} strokeWidth={2} /></span>
          <span>Open Planner</span>
        </button>
        <div className="sidebar-group">
          <p className="sidebar-label">Planner</p>
          <nav className="nav-list" aria-label="Workspace">
            {pages.map(({ id, label, Icon }) => (
              <button key={id} className={page === id ? 'nav-item active' : 'nav-item'} aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}>
                <Icon size={18} strokeWidth={1.75} /><span>{label}</span>
              </button>
            ))}
          </nav>
        </div>
        <div className="sidebar-footer">
          <button className="nav-item" aria-label="Settings" onClick={() => settings.current?.showModal()}><Settings2 size={18} strokeWidth={1.75} /><span>Settings</span></button>
          <a className="nav-item source-link" href="https://github.com/brianzliu/open-planner" target="_blank" rel="noreferrer"><Github size={18} strokeWidth={1.75} /><span>Source code</span></a>
        </div>
      </aside>
      <div className="main-column">
        <div className="topbar">
          <div className="breadcrumb">
            <span>Open Planner</span><span className="crumb-sep">/</span>
            <span className="crumb-current">{current.icon} {page === 'today' && day !== today ? shortDate.format(dateFromDay(day)) : current.label}</span>
          </div>
          <div className="topbar-actions">
            {page === 'calendar' && google.connected && <span className="tag tag-blue">Google synced</span>}
          </div>
        </div>
        <main className={page === 'calendar' ? 'workspace workspace-wide' : 'workspace'}>
          {storageError && <p role="status" className="notice"><CircleAlert size={17} />{storageError}</p>}
          {page === 'today' && <>
            <header className="page-heading">
              <div className="page-icon" aria-hidden="true">{current.icon}</div>
              <h1>{day === today ? 'Today' : longWeekday.format(dateFromDay(day))}</h1>
              <dl className="page-properties">
                <div className="page-property"><dt><CalendarDays size={15} /> Date</dt><dd>{fullDate.format(dateFromDay(day))}</dd></div>
                <div className="page-property">
                  <dt><Clock3 size={15} /> Go to</dt>
                  <dd className="heading-actions">
                    <div className="segmented">
                      <button className="icon-button" aria-label="Previous day" onClick={() => setDay(dayKey(addDays(dateFromDay(day), -1)))}><ChevronLeft size={17} /></button>
                      <button className="icon-button" aria-label="Next day" onClick={() => setDay(dayKey(addDays(dateFromDay(day), 1)))}><ChevronRight size={17} /></button>
                    </div>
                    <button className="button" onClick={() => setDay(today)} disabled={day === today}>Today</button>
                  </dd>
                </div>
              </dl>
              <hr className="page-divider" />
            </header>
            <DailyEntry key={day} date={day} entry={activeDay} entries={entries} onChange={updateDay} onSchedule={schedule} />
          </>}
          {page === 'calendar' && <>
            <header className="page-heading">
              <div className="page-icon" aria-hidden="true">{current.icon}</div>
              <h1>Calendar</h1>
              <p className="page-description">Plan your time alongside your to-dos.</p>
              <dl className="page-properties">
                <div className="page-property">
                  <dt><Link2 size={15} /> Google</dt>
                  <dd>
                    {google.connected ? (
                      <button className="button button-outline" onClick={google.refresh} disabled={google.loading}><RefreshCw size={15} />{google.loading ? 'Syncing…' : 'Sync now'}</button>
                    ) : <button className="button button-outline" onClick={() => settings.current?.showModal()}><Link2 size={15} /> Connect Google</button>}
                  </dd>
                </div>
              </dl>
            </header>
            {google.error && <p role="status" className="notice"><CircleAlert size={17} />{google.error}</p>}
            <div className="calendar-workspace">
              <Calendar events={[...localEvents, ...google.events]} date={calendarDate} onDateChange={setCalendarDate}
                view={calendarView} onViewChange={setCalendarView} onSave={saveEvent} onDelete={deleteEvent}
                pendingTask={pendingTask} onTaskHandled={() => setPendingTask(null)} calendars={[localCalendar, ...google.calendars]}
                selectedCalendarId={googlePrimary?.id ?? LOCAL_CALENDAR} dragType={TASK_DRAG_TYPE} />
              <TaskTray calendarName={googlePrimary?.name ?? localCalendar.name} tasks={activeDay.tasks} label={day === today ? 'Today' : shortDate.format(dateFromDay(day))} onSchedule={schedule} />
            </div>
          </>}
          {page === 'history' && <>
            <header className="page-heading">
              <div className="page-icon" aria-hidden="true">{current.icon}</div>
              <h1 id="history-title">History</h1>
              <p className="page-description">Review your notes and to-dos by day.</p>
            </header>
            <History entries={entries} onOpenDay={openDay} />
          </>}
        </main>
      </div>
      <dialog className="settings-dialog" ref={settings} aria-labelledby="settings-heading">
        <div className="dialog-heading"><h2 id="settings-heading">Settings</h2><button className="icon-button" aria-label="Close settings" onClick={() => settings.current?.close()}><X size={18} /></button></div>
        <section>
          <h3><CalendarDays size={18} /> Google Calendar</h3>
          <p>Connect your account to view and manage Google events. Your to-dos and notes stay in this browser.</p>
          <label htmlFor="google-client">Google OAuth client ID</label>
          <input id="google-client" autoComplete="off" spellCheck={false} placeholder="…apps.googleusercontent.com" value={clientId}
            disabled={google.connected || google.connecting} onChange={(event) => setClientId(event.target.value)} />
          <p className="settings-help">Register this origin in your Google Cloud project. <a href="https://developers.google.com/workspace/calendar/api/quickstart/js#authorize_credentials_for_a_web_application" target="_blank" rel="noreferrer">Google setup guide</a></p>
          {google.error && <p role="status" className="notice"><CircleAlert size={16} />{google.error}</p>}
          {google.connected ? <button className="button" onClick={() => void google.disconnect()}>Disconnect Google</button>
            : <button className="button button-primary" disabled={!clientId.trim() || google.connecting} onClick={() => void google.connect()}><Link2 size={17} />{google.connecting ? 'Connecting…' : 'Connect Google'}</button>}
        </section>
      </dialog>
    </div>
  )
}

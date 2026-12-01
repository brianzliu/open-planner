import { useState } from 'react'
import { CheckCircle2, ChevronLeft, ChevronRight, Circle, NotebookText, PanelTopOpen } from 'lucide-react'
import { addDays, dateFromDay, dayKey, type DayEntry, type Entries } from './model'
import './history.css'

type Period = 'week' | 'month'

interface HistoryProps {
  entries: Entries
  onOpenDay: (date: string) => void
}

const dayLabel = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
const fullDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })

function historyRange(period: Period, offset: number, today: Date) {
  if (period === 'week') {
    const end = addDays(today, offset * 7)
    return { start: addDays(end, -6), end }
  }

  const start = new Date(today.getFullYear(), today.getMonth() + offset, 1, 12)
  const end = offset === 0 ? today : new Date(start.getFullYear(), start.getMonth() + 1, 0, 12)
  return { start, end }
}

function DaySummary({ day, date, onOpenDay }: { day: DayEntry; date: string; onOpenDay: () => void }) {
  const completed = day.tasks.filter(task => task.completed).length
  const notes = day.notes.trim()
  const label = dayLabel.format(dateFromDay(date))

  return (
    <li className="history-day">
      <div>
        <h2 className="history-day-date"><time dateTime={date}>{label}</time></h2>
        {day.tasks.length > 0 && <span className="history-day-count">{completed} of {day.tasks.length} done</span>}
      </div>
      <div className="history-day-content">
        {day.tasks.length > 0 && (
          <ul className="history-task-list" aria-label="Tasks">
            {day.tasks.map(task => (
              <li className="history-task" data-complete={task.completed} key={task.id}>
                {task.completed ? <CheckCircle2 size={15} aria-hidden="true" /> : <Circle size={15} aria-hidden="true" />}
                <span><span className="history-visually-hidden">{task.completed ? 'Completed: ' : 'Open: '}</span>{task.title}</span>
              </li>
            ))}
          </ul>
        )}
        {notes && (
          <div className="history-note">
            <div className="history-note-label"><NotebookText size={15} aria-hidden="true" /> Notes</div>
            <p className="history-note-preview">{notes}</p>
          </div>
        )}
        <button className="history-control history-open-day" type="button" aria-label={`Open day for ${label}`} onClick={onOpenDay}>
          Open day <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>
    </li>
  )
}

export function History({ entries, onOpenDay }: HistoryProps) {
  const [period, setPeriod] = useState<Period>('week')
  const [offset, setOffset] = useState(0)
  const today = new Date()
  const { start, end } = historyRange(period, offset, today)
  const startKey = dayKey(start)
  const endKey = dayKey(end)
  const days = Object.entries(entries)
    .filter(([date, day]) => date >= startKey && date <= endKey && (day.tasks.length || day.notes.trim()))
    .sort(([dateA], [dateB]) => dateB.localeCompare(dateA))
  const totals = days.reduce((sum, [, day]) => ({
    tasks: sum.tasks + day.tasks.length,
    completed: sum.completed + day.tasks.filter(task => task.completed).length,
    notes: sum.notes + Number(Boolean(day.notes.trim())),
  }), { tasks: 0, completed: 0, notes: 0 })
  const weekLabel = start.getFullYear() === today.getFullYear() ? shortDate : fullDate
  const range = period === 'month' ? monthLabel.format(start) : weekLabel.formatRange(start, end)

  function selectPeriod(next: Period) {
    if (period === next) return
    setPeriod(next)
    setOffset(0)
  }

  return (
    <section className="history-view" aria-labelledby="history-title">
      <header>
        <h1 id="history-title" className="history-title">History</h1>
        <p className="history-description">Review tasks and notes from previous days.</p>
      </header>

      <div className="history-toolbar">
        <div className="history-navigation" role="group" aria-label="Navigate history dates">
          <button className="history-control" type="button" aria-label={`Previous ${period}`} onClick={() => setOffset(value => value - 1)}>
            <ChevronLeft size={17} aria-hidden="true" />
          </button>
          <span className="history-range" aria-live="polite">{range}</span>
          <button className="history-control" type="button" aria-label={`Next ${period}`} disabled={offset === 0} onClick={() => setOffset(value => value + 1)}>
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        </div>
        <div className="history-periods" role="group" aria-label="History period">
          <button className="history-control" type="button" aria-pressed={period === 'week'} onClick={() => selectPeriod('week')}>Week</button>
          <button className="history-control" type="button" aria-pressed={period === 'month'} onClick={() => selectPeriod('month')}>Month</button>
        </div>
      </div>

      <dl className="history-totals" aria-label="Period totals">
        <div><dt>Tasks</dt><dd>{totals.tasks}</dd></div>
        <div><dt>Completed</dt><dd>{totals.completed}</dd></div>
        <div><dt>{totals.notes === 1 ? 'Day with notes' : 'Days with notes'}</dt><dd>{totals.notes}</dd></div>
      </dl>

      {days.length ? (
        <ul className="history-days" aria-label="Daily entries">
          {days.map(([date, day]) => <DaySummary key={date} day={day} date={date} onOpenDay={() => onOpenDay(date)} />)}
        </ul>
      ) : (
        <p className="history-empty"><PanelTopOpen size={17} aria-hidden="true" /> No tasks or notes in this period.</p>
      )}
    </section>
  )
}

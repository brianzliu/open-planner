import {
  CalendarClock, CalendarDays, CalendarPlus, CircleCheck, Circle, Copy, Flag, FolderInput, PanelRightOpen, Timer, Trash2,
} from 'lucide-react'
import { dateFromDay, dayKey, formatMinutes, shiftDay, type Task } from '../model'
import { addTask, deleteTask, getLists, isPluginOn, planOn, toggleTask, updateTask, type Planner } from '../planner'
import { MonthGrid } from '../pickers'
import type { MenuEntry } from '../ContextMenu'

const SHORT = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
export const PRIORITIES = [{ value: 1, label: 'High', color: 'var(--danger)' }, { value: 2, label: 'Medium', color: '#e8890c' }, { value: 3, label: 'Low', color: 'var(--accent)' }] as const
const ESTIMATES = [15, 30, 45, 60, 90, 120, 180]

function nextMonday(today: string) {
  return shiftDay(today, ((8 - dateFromDay(today).getDay()) % 7) || 7)
}

/** A month grid with shortcuts, inside a menu's side panel. */
function DayPanel({ value, onPick, close, clearLabel }: { value?: string; onPick: (day: string | undefined) => void; close: () => void; clearLabel: string }) {
  const today = dayKey(new Date())
  const pick = (day: string | undefined) => { onPick(day); close() }
  return (
    <div className="context-date">
      <div className="date-shortcuts">
        <button type="button" onClick={() => pick(today)}>Today</button>
        <button type="button" onClick={() => pick(shiftDay(today, 1))}>Tomorrow</button>
        <button type="button" onClick={() => pick(nextMonday(today))}>Next week</button>
      </div>
      <MonthGrid value={value} today={today} onPick={pick} />
      {value && <button type="button" className="date-clear" onClick={() => pick(undefined)}>{clearLabel}</button>}
    </div>
  )
}

/** High, Medium, Low, and None, for the menu and the flag button. */
export function priorityMenu(task: Task): MenuEntry[][] {
  return [[
    ...PRIORITIES.map((option) => ({
      label: option.label, active: task.priority === option.value,
      icon: <Flag size={15} color={option.color} fill={task.priority === option.value ? option.color : 'none'} />,
      run: () => updateTask(task.id, { priority: option.value }),
    })),
    { label: 'None', active: !task.priority, icon: <Flag size={15} />, run: () => updateTask(task.id, { priority: 0 }) },
  ]]
}

/** Everything you can do to a to-do, for its right-click menu and its ••• button. */
export function taskMenu(task: Task, planner: Planner): MenuEntry[][] {
  const today = dayKey(new Date())
  const lists = isPluginOn('task-lists') || isPluginOn('projects') ? getLists() : []
  const plan = (day: string | undefined) => day ? planOn(task, day) : updateTask(task.id, { date: undefined, workDays: undefined })
  return [
    [
      { label: 'Open', icon: <PanelRightOpen size={15} />, run: () => planner.selectTask(task.id) },
      { label: task.completed ? 'Mark as not done' : 'Mark as done', icon: task.completed ? <Circle size={15} /> : <CircleCheck size={15} />, run: () => toggleTask(task.id) },
    ],
    [
      {
        label: 'Plan for', icon: <CalendarDays size={15} />, hint: task.date ? SHORT.format(dateFromDay(task.date)) : undefined,
        panel: (close) => <DayPanel value={task.date} onPick={plan} close={close} clearLabel="Remove from day" />,
      },
      {
        label: 'Due', icon: <CalendarClock size={15} />, hint: task.due ? SHORT.format(dateFromDay(task.due)) : undefined,
        panel: (close) => <DayPanel value={task.due} onPick={(day) => updateTask(task.id, { due: day })} close={close} clearLabel="Clear due date" />,
      },
      ...(task.date !== today ? [{ label: 'Do today', icon: <CalendarDays size={15} />, run: () => planOn(task, today) }] : []),
      ...(isPluginOn('priority') ? [{
        label: 'Priority', icon: <Flag size={15} />, hint: PRIORITIES.find((option) => option.value === task.priority)?.label,
        submenu: priorityMenu(task),
      }] : []),
      ...(isPluginOn('estimates') ? [{
        label: 'Estimate', icon: <Timer size={15} />, hint: task.duration ? formatMinutes(task.duration) : undefined,
        submenu: [
          ESTIMATES.map((minutes) => ({ label: formatMinutes(minutes), active: task.duration === minutes, run: () => updateTask(task.id, { duration: minutes }) })),
          ...(task.duration ? [[{ label: 'Clear estimate', run: () => updateTask(task.id, { duration: undefined }) }]] : []),
        ],
      }] : []),
      ...(lists.length ? [{
        label: 'Move to', icon: <FolderInput size={15} />, hint: lists.find((list) => list.id === task.listId)?.name,
        submenu: [[
          { label: 'Inbox', active: !task.listId, run: () => updateTask(task.id, { listId: undefined }) },
          ...lists.map((list) => ({ label: `${list.emoji} ${list.name}`, active: task.listId === list.id, run: () => updateTask(task.id, { listId: list.id }) })),
        ]],
      }] : []),
      { label: 'Schedule on calendar', icon: <CalendarPlus size={15} />, run: () => planner.schedule({ title: task.title, taskId: task.id, duration: task.duration }) },
    ],
    [
      {
        label: 'Duplicate', icon: <Copy size={15} />,
        run: () => {
          const { id: _id, createdAt: _created, order: _order, completed: _completed, completedAt: _completedAt, timeSpent: _spent, source: _source, ...copy } = task
          addTask({ ...copy, title: `${task.title} (copy)` })
        },
      },
      { label: 'Delete', icon: <Trash2 size={15} />, danger: true, run: () => { if (planner.selectedTaskId === task.id) planner.selectTask(null); deleteTask(task.id) } },
    ],
  ]
}

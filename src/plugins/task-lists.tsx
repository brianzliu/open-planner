import { useState } from 'react'
import { CalendarDays, CalendarRange, CheckCheck, ChevronDown, ChevronRight, Clock3, Inbox, Layers, ListChecks, MoreHorizontal, Plus, Sun } from 'lucide-react'
import { dateFromDay, dayKey, LIST_COLORS, shiftDay, type Task } from '../model'
import { addList, deleteList, getLists, isPlannedOn, plannedDays, sortTasks, updateList, useLists, usePlanner, useTasks } from '../planner'
import { DueReminders } from '../tasks/DueReminders'
import { TaskComposer } from '../tasks/TaskComposer'
import { TaskRow } from '../tasks/TaskRow'
import { EmojiGrid, Menu, MenuItem, PageHeader, askText, askConfirm } from '../ui'
import { daySubtitle } from './daily-page'
import { Slot, useHasSlot } from './Slot'
import type { PlannerPlugin } from './types'

const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
const fullDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })

type SmartView = { id: string; label: string; emoji: string; Icon: typeof Sun; filter: (task: Task, today: string) => boolean }
const SMART_VIEWS: SmartView[] = [
  { id: 'my-day', label: 'My Day', emoji: '☀️', Icon: Sun, filter: (task, today) => isPlannedOn(task, today) },
  { id: 'next7', label: 'Next 7 days', emoji: '🗓️', Icon: CalendarRange, filter: (task, today) => plannedDays(task).some((day) => inWeek(day, today)) || inWeek(task.due, today) },
  { id: 'inbox', label: 'Inbox', emoji: '📥', Icon: Inbox, filter: (task) => !task.listId && !task.date },
  { id: 'all', label: 'All', emoji: '🗂️', Icon: Layers, filter: () => true },
]

function inWeek(day: string | undefined, today: string) {
  return !!day && day >= today && day <= shiftDay(today, 6)
}

function relativeDay(day: string, today: string) {
  if (day === today) return 'Today'
  if (day === shiftDay(today, 1)) return 'Tomorrow'
  if (day < today) return 'Earlier'
  return weekday.format(dateFromDay(day))
}

function useSidebarState() {
  const planner = usePlanner()
  const active = planner.route.page === 'tasks' ? planner.route.param ?? 'my-day' : ''
  const open = useTasks().filter((task) => !task.completed)
  return { planner, active, open }
}

/** My Day, Next 7 days, Inbox, and All, above the other pages. */
function SmartViews() {
  const { planner, active, open } = useSidebarState()
  const today = dayKey(new Date())
  return (
    <nav className="nav-list" aria-label="To-do views">
      {SMART_VIEWS.map(({ id, label, Icon, filter }) => {
        const count = open.filter((task) => filter(task, today)).length
        return (
          <button key={id} className={active === id ? 'nav-item active' : 'nav-item'} onClick={() => planner.navigate('tasks', id)}>
            <Icon size={17} strokeWidth={1.75} /><span>{label}</span>{count > 0 && <span className="nav-count">{count}</span>}
          </button>
        )
      })}
    </nav>
  )
}

/** The user's own lists, below the other pages. */
function ListNav() {
  const { planner, active, open } = useSidebarState()
  const lists = useLists()
  return (
    <nav className="nav-list nav-lists" aria-label="Lists">
      {lists.map((list) => {
        const count = open.filter((task) => task.listId === list.id).length
        return (
          <button key={list.id} className={active === `list:${list.id}` ? 'nav-item active' : 'nav-item'} onClick={() => planner.navigate('tasks', `list:${list.id}`)}>
            <span className="nav-emoji">{list.emoji}</span><span>{list.name}</span>{count > 0 && <span className="nav-count">{count}</span>}
          </button>
        )
      })}
      <button type="button" className="nav-item nav-add" onClick={async () => {
        const name = await askText({ title: 'New list', label: 'List name', action: 'Create' })
        if (!name) return
        const list = addList({ name, emoji: '📋', color: LIST_COLORS[lists.length % LIST_COLORS.length] })
        planner.navigate('tasks', `list:${list.id}`)
      }}><Plus size={17} strokeWidth={1.75} /><span>New list</span></button>
    </nav>
  )
}

function Group({ label, tasks, showDate, collapsible, day }: { label?: string; tasks: Task[]; showDate?: boolean; collapsible?: boolean; day?: string }) {
  const [open, setOpen] = useState(!collapsible)
  if (!tasks.length) return null
  return (
    <section className="task-group">
      {label && (collapsible
        ? <button type="button" className="group-label group-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <ChevronDown size={14} /> : <ChevronRight size={14} />} {label} <span>{tasks.length}</span></button>
        : <h3 className="group-label">{label} <span>{tasks.length}</span></h3>)}
      {open && <ul className="task-list">{tasks.map((task) => <TaskRow key={task.id} task={task} showDate={showDate} day={day} />)}</ul>}
    </section>
  )
}

function TasksPage({ param }: { param?: string }) {
  const planner = usePlanner()
  const tasks = useTasks()
  const lists = useLists()
  const today = dayKey(new Date())
  const view = param ?? 'my-day'
  const list = view.startsWith('list:') ? lists.find((current) => `list:${current.id}` === view) : undefined
  const smart = SMART_VIEWS.find((current) => current.id === view) ?? (list ? undefined : SMART_VIEWS[0])
  const inView = sortTasks(tasks.filter((task) => list ? task.listId === list.id : smart!.filter(task, today)))
  const open = inView.filter((task) => !task.completed)
  const done = inView.filter((task) => task.completed)
  const defaults: Partial<Task> = list ? { listId: list.id } : view === 'my-day' || view === 'next7' ? { date: today } : {}
  const day = view === 'my-day' ? today : undefined
  const hasMeta = useHasSlot('DayProperty')

  let groups: { label?: string; day?: string; tasks: Task[] }[] = [{ tasks: open, day }]
  if (view === 'next7') {
    const byDay = new Map<string, Task[]>()
    for (const task of open) {
      // A to-do spread over several days appears under each of them.
      const planned = plannedDays(task).filter((current) => inWeek(current, today))
      for (const key of planned.length ? planned : [task.due!]) byDay.set(key, [...byDay.get(key) ?? [], task])
    }
    groups = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, items]) => ({ label: relativeDay(key, today), day: key, tasks: items }))
  } else if (view === 'all') {
    groups = [{ label: 'Inbox', tasks: open.filter((task) => !task.listId) },
      ...lists.map((current) => ({ label: `${current.emoji} ${current.name}`, tasks: open.filter((task) => task.listId === current.id) }))]
  }

  const title = list ? `${list.emoji} ${list.name}` : smart!.label
  const listMenu = list && (
    <Menu label="List options" className="icon-button" align="end" trigger={<MoreHorizontal size={17} />}>
      {(close) => <>
        <MenuItem onClick={async () => { close(); const name = await askText({ title: 'Rename list', label: 'List name', value: list.name }); if (name) updateList(list.id, { name }) }}>Rename</MenuItem>
        <p className="menu-label">Icon</p>
        <EmojiGrid onPick={(emoji) => { updateList(list.id, { emoji }); close() }} />
        <p className="menu-label">Color</p>
        <div className="color-row">{LIST_COLORS.map((color) => <button type="button" key={color} aria-label={`Use color ${color}`} style={{ background: color }} onClick={() => { updateList(list.id, { color }); close() }} />)}</div>
        <MenuItem onClick={async () => { close(); if (await askConfirm({ title: `Delete “${list.name}”?`, body: 'Its to-dos move to the inbox.', action: 'Delete list', danger: true })) { deleteList(list.id); planner.navigate('tasks', 'inbox') } }}>Delete list</MenuItem>
      </>}
    </Menu>
  )
  return (
    <div className="tasks-page">
      <PageHeader title={title} subtitle={view === 'my-day' ? daySubtitle(today, today) : undefined}
        actions={<><Slot name="ListToolbar" day={day} listId={list?.id} />{listMenu}</>}>
        {view === 'my-day' && hasMeta && <Slot name="DayProperty" day={today} />}
      </PageHeader>
      <div className="daily-sections">
        {day && <Slot name="DayPanel" day={day} />}
        <section className="work-panel" aria-label={title}>
          {view !== 'completed' && <TaskComposer defaults={defaults} placeholder="Add a to-do" />}
          {groups.map((group, index) => <Group key={group.label ?? index} label={group.label} day={group.day} tasks={group.tasks} showDate={view !== 'my-day' && view !== 'next7'} />)}
          {day && <DueReminders day={day} />}
          <Group label="Completed" tasks={done} showDate collapsible={view !== 'completed'} />
        </section>
        {day && <Slot name="DayFooter" day={day} />}
      </div>
    </div>
  )
}

export const taskLists: PlannerPlugin = {
  id: 'task-lists',
  name: 'Lists',
  emoji: '✅',
  category: 'Layout',
  description: 'My Day, Next 7 days, Inbox, and your own lists, like Microsoft To Do. Notes live inside each to-do.',
  conflicts: ['daily-page'],
  pages: [{ id: 'tasks', label: 'Tasks', Icon: ListChecks, emoji: '✅', hidden: true, Component: TasksPage,
    crumb: (param = 'my-day') => SMART_VIEWS.find((view) => view.id === param)?.label ?? getLists().find((list) => `list:${list.id}` === param)?.name ?? 'Tasks' }],
  SidebarTop: SmartViews,
  SidebarSection: ListNav,
}

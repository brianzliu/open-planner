import { useState } from 'react'
import { CalendarDays, CalendarRange, CheckCheck, ChevronDown, ChevronRight, Clock3, Inbox, Layers, ListChecks, MoreHorizontal, Plus, Sun } from 'lucide-react'
import { dateFromDay, dayKey, isPlannedOn, LIST_COLORS, plannedDays, shiftDay, type Task } from '../model'
import { addList, deleteList, getLists, sortTasks, updateList, useLists, usePlanner, useTasks } from '../planner'
import { TaskComposer } from '../tasks/TaskComposer'
import { TaskRow } from '../tasks/TaskRow'
import { EmojiGrid, Menu, MenuItem, PageHeader, Property } from '../ui'
import { DayNavigator } from './daily-page'
import { Slot } from './Slot'
import type { PlannerPlugin } from './types'

const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
const fullDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })

type SmartView = { id: string; label: string; emoji: string; Icon: typeof Sun; filter: (task: Task, today: string) => boolean }
const SMART_VIEWS: SmartView[] = [
  { id: 'my-day', label: 'My Day', emoji: '☀️', Icon: Sun, filter: (task, today) => isPlannedOn(task, today) },
  { id: 'next7', label: 'Next 7 days', emoji: '🗓️', Icon: CalendarRange, filter: (task, today) => plannedDays(task).some((day) => inWeek(day, today)) || inWeek(task.due, today) },
  { id: 'inbox', label: 'Inbox', emoji: '📥', Icon: Inbox, filter: (task) => !task.listId && !task.date },
  { id: 'all', label: 'All tasks', emoji: '🗂️', Icon: Layers, filter: () => true },
  { id: 'completed', label: 'Completed', emoji: '✅', Icon: CheckCheck, filter: (task) => task.completed },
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

function TaskSidebar() {
  const planner = usePlanner()
  const tasks = useTasks()
  const lists = useLists()
  const today = dayKey(new Date())
  const active = planner.route.page === 'tasks' ? planner.route.param ?? 'my-day' : ''
  const open = tasks.filter((task) => !task.completed)
  return (
    <div className="sidebar-group">
      <p className="sidebar-label">Tasks</p>
      {SMART_VIEWS.map(({ id, label, Icon, filter }) => {
        const count = id === 'completed' ? 0 : open.filter((task) => filter(task, today)).length
        return (
          <button key={id} className={active === id ? 'nav-item active' : 'nav-item'} onClick={() => planner.navigate('tasks', id)}>
            <Icon size={18} strokeWidth={1.75} /><span>{label}</span>{count > 0 && <span className="nav-count">{count}</span>}
          </button>
        )
      })}
      <p className="sidebar-label sidebar-label-row">Lists
        <button type="button" className="icon-button sidebar-add" aria-label="New list" title="New list" onClick={() => {
          const name = prompt('List name')?.trim()
          if (!name) return
          const list = addList({ name, emoji: '📋', color: LIST_COLORS[lists.length % LIST_COLORS.length] })
          planner.navigate('tasks', `list:${list.id}`)
        }}><Plus size={14} /></button>
      </p>
      {lists.map((list) => {
        const count = open.filter((task) => task.listId === list.id).length
        return (
          <button key={list.id} className={active === `list:${list.id}` ? 'nav-item active' : 'nav-item'} onClick={() => planner.navigate('tasks', `list:${list.id}`)}>
            <span className="nav-emoji">{list.emoji}</span><span>{list.name}</span>{count > 0 && <span className="nav-count">{count}</span>}
          </button>
        )
      })}
      {!lists.length && <p className="sidebar-empty">Group tasks into lists like Work or Groceries.</p>}
    </div>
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

  const title = list ? list.name : smart!.label
  return (
    <div className="tasks-page">
      <PageHeader pageId={`tasks:${view}`} emoji={list?.emoji ?? smart!.emoji} title={<>
        {title}
        {list && (
          <Menu label="List options" className="icon-button title-menu" trigger={<MoreHorizontal size={18} />}>
            {(close) => <>
              <MenuItem onClick={() => { const name = prompt('Rename list', list.name)?.trim(); if (name) updateList(list.id, { name }); close() }}>Rename</MenuItem>
              <p className="menu-label">Icon</p>
              <EmojiGrid onPick={(emoji) => { updateList(list.id, { emoji }); close() }} />
              <p className="menu-label">Color</p>
              <div className="color-row">{LIST_COLORS.map((color) => <button type="button" key={color} aria-label={`Use color ${color}`} style={{ background: color }} onClick={() => { updateList(list.id, { color }); close() }} />)}</div>
              <MenuItem onClick={() => { if (confirm(`Delete “${list.name}”? Its tasks move to the inbox.`)) { deleteList(list.id); planner.navigate('tasks', 'inbox') } close() }}>Delete list</MenuItem>
            </>}
          </Menu>
        )}
      </>}>
        {view === 'my-day' && <>
          <Property icon={<CalendarDays size={15} />} label="Date">{fullDate.format(new Date())}</Property>
          <Slot name="DayProperty" day={today} />
        </>}
        {list && <Property icon={<ListChecks size={15} />} label="Open">{open.length} of {inView.length}</Property>}
        {view === 'completed' && <Property icon={<Clock3 size={15} />} label="Completed">{done.length} tasks</Property>}
      </PageHeader>
      <hr className="page-divider" />
      <div className="daily-sections">
        {day && <Slot name="DayPanel" day={day} />}
        <section className="work-panel">
          <header className="panel-heading panel-heading-compact">
            <div className="panel-tools"><Slot name="ListToolbar" day={day} listId={list?.id} /></div>
          </header>
          {view !== 'completed' && <TaskComposer defaults={defaults} placeholder={`Add a task${list ? ` to ${list.name}` : view === 'my-day' ? ' to My Day' : ''}`} />}
          {groups.map((group, index) => <Group key={group.label ?? index} label={group.label} day={group.day} tasks={group.tasks} showDate={view !== 'my-day' && view !== 'next7'} />)}
          {!open.length && view !== 'completed' && <p className="panel-empty">{view === 'my-day' ? 'Nothing planned for today yet. Add a task or pick some from your lists.' : 'No open tasks here.'}</p>}
          <Group label="Completed" tasks={done} showDate collapsible={view !== 'completed'} />
        </section>
        {day && <Slot name="DayFooter" day={day} />}
      </div>
    </div>
  )
}


export const taskLists: PlannerPlugin = {
  id: 'task-lists',
  name: 'Task lists',
  emoji: '✅',
  category: 'Layout',
  description: 'Lists in the TickTick or Microsoft To Do style: My Day, Next 7 days, Inbox, and your own lists. Notes live inside each task instead of on the page.',
  conflicts: ['daily-page'],
  pages: [{ id: 'tasks', label: 'Tasks', Icon: ListChecks, emoji: '✅', hidden: true, Component: TasksPage,
    crumb: (param = 'my-day') => SMART_VIEWS.find((view) => view.id === param)?.label ?? getLists().find((list) => `list:${list.id}` === param)?.name ?? 'Tasks' }],
  SidebarSection: TaskSidebar,
}

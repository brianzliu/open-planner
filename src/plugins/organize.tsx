import { useState } from 'react'
import { Check, Flag, Hash, ListChecks, Plus, Repeat, Tag, Timer, CalendarClock, X } from 'lucide-react'
import { dateFromDay, dayKey, formatMinutes, LIST_COLORS, RECURRENCE_LABELS, shiftDay, type Priority, type Recurrence, type Task } from '../model'
import { addList, getLists, sortTasks, updateTask, useLists, usePlanner, usePluginOn, useTasks } from '../planner'
import { TaskComposer } from '../tasks/TaskComposer'
import { TaskRow } from '../tasks/TaskRow'
import { PageHeader, Property } from '../ui'
import type { PlannerPlugin } from './types'

const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
export const DURATIONS = [5, 10, 15, 30, 45, 60, 90, 120, 180, 240]

export function dueLabel(due: string, today = dayKey(new Date())) {
  if (due === today) return 'Due today'
  if (due === shiftDay(today, 1)) return 'Due tomorrow'
  if (due < today) return `Overdue · ${shortDate.format(dateFromDay(due))}`
  return `Due ${shortDate.format(dateFromDay(due))}`
}

/* ——— Time estimates and deadlines ——— */

function EstimateFields({ task }: { task: Task }) {
  return <>
    <Property icon={<Timer size={15} />} label="Estimate">
      <select className="property-input" value={task.duration ?? ''} onChange={(event) => updateTask(task.id, { duration: Number(event.target.value) || undefined })}>
        <option value="">Empty</option>
        {[...new Set([...DURATIONS, ...(task.duration ? [task.duration] : [])])].sort((a, b) => a - b).map((minutes) => <option key={minutes} value={minutes}>{formatMinutes(minutes)}</option>)}
      </select>
    </Property>
    <Property icon={<CalendarClock size={15} />} label="Deadline">
      <input type="date" className="property-input" value={task.due ?? ''} onChange={(event) => updateTask(task.id, { due: event.target.value || undefined })} />
    </Property>
  </>
}

function EstimateBadges({ task }: { task: Task }) {
  const today = dayKey(new Date())
  const tone = task.completed || !task.due ? '' : task.due < today ? 'badge-red' : task.due === today ? 'badge-orange' : ''
  return <>
    {task.duration ? <span className="badge"><Timer size={11} /> {formatMinutes(task.duration)}</span> : null}
    {task.due && <span className={`badge ${tone}`}><CalendarClock size={11} /> {dueLabel(task.due, today)}</span>}
  </>
}

function PlannedTime({ day }: { day: string }) {
  const tasks = useTasks().filter((task) => task.date === day)
  const open = tasks.filter((task) => !task.completed).reduce((sum, task) => sum + (task.duration ?? 0), 0)
  const done = tasks.filter((task) => task.completed).reduce((sum, task) => sum + (task.duration ?? 0), 0)
  const unestimated = tasks.filter((task) => !task.completed && !task.duration).length
  return (
    <Property icon={<Timer size={15} />} label="Workload">
      {open || done ? <span>{formatMinutes(open)} left{done ? <span className="muted"> · {formatMinutes(done)} done</span> : null}</span> : <span className="muted">No estimates yet</span>}
      {unestimated > 0 && <span className="muted">· {unestimated} without an estimate</span>}
    </Property>
  )
}

export const estimates: PlannerPlugin = {
  id: 'estimates',
  name: 'Time estimates and deadlines',
  emoji: '⏳',
  category: 'Planning',
  description: 'Give to-dos a duration and a due date. Overdue work turns red, and each day shows how much work is planned.',
  TaskFields: EstimateFields,
  TaskBadges: EstimateBadges,
  DayProperty: PlannedTime,
}

/* ——— Priority ——— */

export const PRIORITIES: { value: Priority; label: string; tone: string }[] = [
  { value: 1, label: 'High', tone: 'badge-red' },
  { value: 2, label: 'Medium', tone: 'badge-orange' },
  { value: 3, label: 'Low', tone: 'badge-blue' },
]

export const priority: PlannerPlugin = {
  id: 'priority',
  name: 'Priority',
  emoji: '🚩',
  category: 'Organize',
  description: 'Mark to-dos high, medium, or low. Lists sort by priority, and other plugins use it to decide what comes first.',
  TaskFields: ({ task }) => (
    <Property icon={<Flag size={15} />} label="Priority">
      <select className="property-input" value={task.priority ?? 0} onChange={(event) => updateTask(task.id, { priority: Number(event.target.value) as Priority || undefined })}>
        <option value={0}>None</option>
        {PRIORITIES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </Property>
  ),
  TaskBadges: ({ task }) => {
    const option = PRIORITIES.find((current) => current.value === task.priority)
    return option && !task.completed ? <span className={`badge ${option.tone}`}><Flag size={11} /> {option.label}</span> : null
  },
}

/* ——— Projects and tags ——— */

function TagEditor({ task }: { task: Task }) {
  const [value, setValue] = useState('')
  const tags = task.tags ?? []
  const add = () => {
    const tag = value.trim().replace(/^#/, '').toLowerCase()
    if (tag && !tags.includes(tag)) updateTask(task.id, { tags: [...tags, tag] })
    setValue('')
  }
  return (
    <Property icon={<Tag size={15} />} label="Tags">
      <span className="chip-list">
        {tags.map((tag) => <span className="badge" key={tag}>#{tag}<button type="button" className="chip-remove" aria-label={`Remove ${tag}`} onClick={() => updateTask(task.id, { tags: tags.filter((current) => current !== tag) })}><X size={10} /></button></span>)}
        <input className="property-input tag-input" placeholder="Add a tag" value={value} onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ',') { event.preventDefault(); add() } }} onBlur={add} />
      </span>
    </Property>
  )
}

function ProjectBadges({ task }: { task: Task }) {
  const lists = useLists()
  const planner = usePlanner()
  const list = lists.find((current) => current.id === task.listId)
  const inList = planner.route.param === `list:${task.listId}` || planner.route.param === task.listId
  return <>
    {list && !inList && <span className="badge"><span className="badge-dot" style={{ background: list.color }} />{list.name}</span>}
    {task.tags?.map((tag) => <span className="badge" key={tag}>#{tag}</span>)}
  </>
}

function ProjectSidebar() {
  const planner = usePlanner()
  const lists = useLists()
  const tasks = useTasks()
  const taskListsOn = usePluginOn('task-lists')
  const tags = [...new Set(tasks.flatMap((task) => task.tags ?? []))].sort()
  const active = planner.route.page === 'project' ? planner.route.param : undefined
  return (
    <div className="sidebar-group">
      {!taskListsOn && <>
        <p className="sidebar-label sidebar-label-row">Projects
          <button type="button" className="icon-button sidebar-add" aria-label="New project" title="New project" onClick={() => {
            const name = prompt('Project name')?.trim()
            if (!name) return
            const list = addList({ name, emoji: '📁', color: LIST_COLORS[lists.length % LIST_COLORS.length] })
            planner.navigate('project', list.id)
          }}><Plus size={14} /></button>
        </p>
        {lists.map((list) => (
          <button key={list.id} className={active === list.id ? 'nav-item active' : 'nav-item'} onClick={() => planner.navigate('project', list.id)}>
            <span className="nav-emoji">{list.emoji}</span><span>{list.name}</span>
            <span className="nav-count">{tasks.filter((task) => task.listId === list.id && !task.completed).length || ''}</span>
          </button>
        ))}
        {!lists.length && <p className="sidebar-empty">Group to-dos into projects with their own pages.</p>}
      </>}
      {tags.length > 0 && <>
        <p className="sidebar-label">Tags</p>
        {tags.map((tag) => (
          <button key={tag} className={active === `tag:${tag}` ? 'nav-item active' : 'nav-item'} onClick={() => planner.navigate('project', `tag:${tag}`)}>
            <Hash size={16} strokeWidth={1.75} /><span>{tag}</span>
          </button>
        ))}
      </>}
    </div>
  )
}

function ProjectPage({ param = '' }: { param?: string }) {
  const lists = useLists()
  const all = useTasks()
  const [showDone, setShowDone] = useState(false)
  const tag = param.startsWith('tag:') ? param.slice(4) : undefined
  const list = tag ? undefined : lists.find((current) => current.id === param)
  const tasks = sortTasks(all.filter((task) => tag ? task.tags?.includes(tag) : task.listId === list?.id))
  const open = tasks.filter((task) => !task.completed)
  const done = tasks.filter((task) => task.completed)
  const [filter, setFilter] = useState('')
  const tags = [...new Set(open.flatMap((task) => task.tags ?? []))].filter((current) => current !== tag)
  const visible = filter ? open.filter((task) => task.tags?.includes(filter)) : open
  if (!tag && !list) return <p className="panel-empty">This project no longer exists.</p>
  return (
    <>
      <PageHeader pageId={`project:${param}`} emoji={list?.emoji ?? '🏷️'} title={list?.name ?? `#${tag}`}>
        <Property icon={<ListChecks size={15} />} label="Progress">{done.length} of {tasks.length} done</Property>
        {tags.length > 0 && <Property icon={<Tag size={15} />} label="Filter">
          <span className="chip-list">
            {tags.map((current) => <button type="button" key={current} className={`badge ${filter === current ? 'badge-blue' : ''}`} onClick={() => setFilter(filter === current ? '' : current)}>#{current}</button>)}
          </span>
        </Property>}
      </PageHeader>
      <hr className="page-divider" />
      <section className="work-panel daily-sections">
        <div>
          <TaskComposer defaults={list ? { listId: list.id } : { tags: [tag!] }} placeholder={`Add a to-do to ${list?.name ?? `#${tag}`}`} />
          <ul className="task-list">{visible.map((task) => <TaskRow key={task.id} task={task} showDate />)}</ul>
          {!visible.length && <p className="panel-empty">No open to-dos.</p>}
          {done.length > 0 && <button type="button" className="group-label group-toggle" onClick={() => setShowDone(!showDone)}>{showDone ? 'Hide' : 'Show'} completed <span>{done.length}</span></button>}
          {showDone && <ul className="task-list">{done.map((task) => <TaskRow key={task.id} task={task} showDate />)}</ul>}
        </div>
      </section>
    </>
  )
}

export const projects: PlannerPlugin = {
  id: 'projects',
  name: 'Projects and tags',
  emoji: '🏷️',
  category: 'Organize',
  description: 'File to-dos under color-coded projects with their own pages, add #tags, and filter by either.',
  pages: [{ id: 'project', label: 'Project', Icon: Hash, emoji: '📁', hidden: true, Component: ProjectPage,
    crumb: (param = '') => param.startsWith('tag:') ? `#${param.slice(4)}` : getLists().find((list) => list.id === param)?.name ?? 'Project' }],
  SidebarSection: ProjectSidebar,
  TaskFields: TagEditor,
  TaskBadges: ProjectBadges,
}

/* ——— Subtasks ——— */

function SubtaskFields({ task }: { task: Task }) {
  const [title, setTitle] = useState('')
  const subtasks = task.subtasks ?? []
  const set = (next: Task['subtasks']) => updateTask(task.id, { subtasks: next })
  return (
    <Property icon={<ListChecks size={15} />} label="Subtasks">
      <div className="subtasks">
        {subtasks.map((subtask) => (
          <div className="subtask" key={subtask.id} data-done={subtask.completed}>
            <button type="button" className="task-check" aria-pressed={subtask.completed} aria-label={subtask.title}
              onClick={() => set(subtasks.map((current) => current.id === subtask.id ? { ...current, completed: !current.completed } : current))}>
              <span className="checkbox" data-checked={subtask.completed}>{subtask.completed && <Check size={12} strokeWidth={3} />}</span>
            </button>
            <input className="property-input" value={subtask.title} aria-label="Subtask title"
              onChange={(event) => set(subtasks.map((current) => current.id === subtask.id ? { ...current, title: event.target.value } : current))} />
            <button type="button" className="icon-button" aria-label={`Remove ${subtask.title}`} onClick={() => set(subtasks.filter((current) => current.id !== subtask.id))}><X size={13} /></button>
          </div>
        ))}
        <form className="subtask subtask-new" onSubmit={(event) => {
          event.preventDefault()
          if (!title.trim()) return
          set([...subtasks, { id: crypto.randomUUID(), title: title.trim(), completed: false }])
          setTitle('')
        }}>
          <Plus size={14} />
          <input className="property-input" placeholder="Add a subtask" value={title} onChange={(event) => setTitle(event.target.value)} />
        </form>
      </div>
    </Property>
  )
}

export const subtasks: PlannerPlugin = {
  id: 'subtasks',
  name: 'Subtasks and checklists',
  emoji: '☑️',
  category: 'Organize',
  description: 'Break a to-do into a checklist of smaller steps and see progress at a glance.',
  TaskFields: SubtaskFields,
  TaskBadges: ({ task }) => task.subtasks?.length
    ? <span className="badge"><ListChecks size={11} /> {task.subtasks.filter((subtask) => subtask.completed).length}/{task.subtasks.length}</span>
    : null,
}

/* ——— Recurring tasks ——— */

export const recurring: PlannerPlugin = {
  id: 'recurring',
  name: 'Recurring tasks',
  emoji: '🔁',
  category: 'Planning',
  description: 'Repeat to-dos every day, weekday, week, month, or year. Completing one creates the next occurrence.',
  TaskFields: ({ task }) => (
    <Property icon={<Repeat size={15} />} label="Repeat">
      <select className="property-input" value={task.recurrence ?? ''} onChange={(event) => updateTask(task.id, { recurrence: (event.target.value || undefined) as Recurrence | undefined })}>
        <option value="">Never</option>
        {Object.entries(RECURRENCE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </Property>
  ),
  TaskBadges: ({ task }) => task.recurrence ? <span className="badge"><Repeat size={11} /> {RECURRENCE_LABELS[task.recurrence].replace('Every ', '')}</span> : null,
}

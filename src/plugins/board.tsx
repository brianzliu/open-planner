import { useState } from 'react'
import { Columns3, Plus } from 'lucide-react'
import { dayKey, type Priority, shiftDay, type Task, TASK_DRAG_TYPE, type TaskDrag } from '../model'
import { addTask, isPlannedOn, plannedDays, setTaskCompleted, sortTasks, updateTask, useLists, usePlanner, usePluginOn, useTasks } from '../planner'
import { Checkbox, setTaskDrag } from '../tasks/TaskRow'
import { PageHeader, Property } from '../ui'
import { Slot } from './Slot'
import type { PlannerPlugin } from './types'

type Scope = 'today' | 'week' | 'all'
type GroupBy = 'status' | 'priority' | 'project'
type Column = { id: string; label: string; match: (task: Task) => boolean; patch: (task: Task) => void; defaults: Partial<Task> }

function Card({ task }: { task: Task }) {
  const planner = usePlanner()
  return (
    <li className="board-card" data-selected={planner.selectedTaskId === task.id} data-done={task.completed} draggable
      onDragStart={(event) => setTaskDrag(event, { id: task.id, title: task.title, duration: task.duration })}>
      <Checkbox checked={task.completed} label={task.title} onToggle={() => setTaskCompleted(task.id, !task.completed)} />
      <button type="button" className="board-card-main" onClick={() => planner.selectTask(task.id)}>
        <span className="task-title">{task.title}</span>
        <span className="task-badges"><Slot name="TaskBadges" task={task} /></span>
      </button>
    </li>
  )
}

function Board() {
  const tasks = useTasks()
  const lists = useLists()
  const priorityOn = usePluginOn('priority')
  const [scope, setScope] = useState<Scope>('week')
  const [groupBy, setGroupBy] = useState<GroupBy>('status')
  const [over, setOver] = useState<string | null>(null)
  const today = dayKey(new Date())
  const weekEnd = shiftDay(today, 6)
  const inScope = sortTasks(tasks.filter((task) => {
    if (scope === 'today') return isPlannedOn(task, today) || (!task.completed && !!task.date && plannedDays(task).every((day) => day < today))
    if (scope === 'week') return plannedDays(task).some((day) => day <= weekEnd && (day >= today || !task.completed)) || (!!task.due && task.due <= weekEnd && !task.completed)
    return !task.completed || (task.completedAt ?? '') >= shiftDay(today, -7)
  }))
  const scopeDate = scope === 'all' ? {} : { date: today }

  const columns: Column[] = groupBy === 'status' ? [
    { id: 'todo', label: 'To do', match: (task) => !task.completed && task.status !== 'doing', patch: (task) => { if (task.completed) setTaskCompleted(task.id, false); updateTask(task.id, { status: 'todo' }) }, defaults: { status: 'todo' } },
    { id: 'doing', label: 'In progress', match: (task) => !task.completed && task.status === 'doing', patch: (task) => { if (task.completed) setTaskCompleted(task.id, false); updateTask(task.id, { status: 'doing' }) }, defaults: { status: 'doing' } },
    { id: 'done', label: 'Done', match: (task) => task.completed, patch: (task) => setTaskCompleted(task.id, true), defaults: {} },
  ] : groupBy === 'priority' ? [
    ...([1, 2, 3] as Priority[]).map((value): Column => ({ id: `p${value}`, label: ['', 'High', 'Medium', 'Low'][value], match: (task) => task.priority === value, patch: (task) => updateTask(task.id, { priority: value }), defaults: { priority: value } })),
    { id: 'p0', label: 'No priority', match: (task) => !task.priority, patch: (task) => updateTask(task.id, { priority: undefined }), defaults: {} },
  ] : [
    { id: 'inbox', label: 'No project', match: (task) => !task.listId, patch: (task) => updateTask(task.id, { listId: undefined }), defaults: {} },
    ...lists.map((list): Column => ({ id: list.id, label: `${list.emoji} ${list.name}`, match: (task) => task.listId === list.id, patch: (task) => updateTask(task.id, { listId: list.id }), defaults: { listId: list.id } })),
  ]

  return (
    <>
      <PageHeader pageId="board" emoji="🗂️" title="Board" description="Drag cards between columns to update them.">
        <Property icon={<Columns3 size={15} />} label="Show">
          <select className="property-input" value={scope} onChange={(event) => setScope(event.target.value as Scope)}>
            <option value="today">Today</option><option value="week">Next 7 days</option><option value="all">All open to-dos</option>
          </select>
          <span className="muted">grouped by</span>
          <select className="property-input" value={groupBy} onChange={(event) => setGroupBy(event.target.value as GroupBy)}>
            <option value="status">Status</option>
            {priorityOn && <option value="priority">Priority</option>}
            {lists.length > 0 && <option value="project">Project</option>}
          </select>
        </Property>
      </PageHeader>
      <div className="board">
        {columns.map((column) => {
          const items = inScope.filter(column.match)
          return (
            <section key={column.id} className="board-column" data-over={over === column.id} aria-label={column.label}
              onDragOver={(event) => { if (event.dataTransfer.types.includes(TASK_DRAG_TYPE)) { event.preventDefault(); setOver(column.id) } }}
              onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setOver(null) }}
              onDrop={(event) => {
                event.preventDefault()
                setOver(null)
                const drag = JSON.parse(event.dataTransfer.getData(TASK_DRAG_TYPE) || '{}') as TaskDrag
                const task = tasks.find((current) => current.id === drag.id)
                if (task) column.patch(task)
              }}>
              <h2 className="board-heading"><span className="board-pill" data-column={column.id}>{column.label}</span><span className="muted">{items.length}</span></h2>
              <ul className="board-cards">{items.map((task) => <Card key={task.id} task={task} />)}</ul>
              {column.id !== 'done' && <QuickAdd defaults={{ ...scopeDate, ...column.defaults }} />}
            </section>
          )
        })}
      </div>
    </>
  )
}

function QuickAdd({ defaults }: { defaults: Partial<Task> }) {
  const [title, setTitle] = useState('')
  return (
    <form className="board-add" onSubmit={(event) => { event.preventDefault(); if (title.trim()) { addTask({ ...defaults, title: title.trim() }); setTitle('') } }}>
      <Plus size={14} /><input aria-label="New card" placeholder="New" value={title} onChange={(event) => setTitle(event.target.value)} />
    </form>
  )
}

export const board: PlannerPlugin = {
  id: 'board',
  name: 'Kanban board',
  emoji: '🗂️',
  category: 'Organize',
  description: 'A board of cards by status, priority, or project. Drag a card to a new column to update it.',
  pages: [{ id: 'board', label: 'Board', Icon: Columns3, emoji: '🗂️', wide: true, Component: Board }],
}

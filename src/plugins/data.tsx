import { useState } from 'react'
import { Download, FileJson, FileSpreadsheet, FileText, Upload } from 'lucide-react'
import { dayKey, downloadFile, noteMarkdown, notesForDay, type Entries, type Task, type TaskList } from '../model'
import { getLists, getTasks, isPlannedOn, KEYS, plannedDays } from '../planner'
import { isSecretKey, plannerKeys, readStored, restoreStored } from '../storage'
import type { PlannerPlugin } from './types'
import { askConfirm } from '../ui'

const BACKUP_FORMAT = 'open-planner-backup'

function exportJson() {
  const data: Record<string, unknown> = {}
  for (const key of plannerKeys()) {
    if (isSecretKey(key)) continue
    try { data[key] = JSON.parse(localStorage.getItem(key) ?? 'null') } catch { /* Skip unreadable keys. */ }
  }
  downloadFile(`open-planner-${dayKey(new Date())}.json`, JSON.stringify({ format: BACKUP_FORMAT, version: 2, exported: new Date().toISOString(), data }, null, 2), 'application/json')
}

function exportMarkdown() {
  const tasks = getTasks()
  const lists = getLists()
  const entries = readStored<Entries>(KEYS.entries, {})
  const days = [...new Set([...Object.keys(entries), ...tasks.flatMap((task) => plannedDays(task))])].sort().reverse()
  const line = (task: Task) => `- [${task.completed ? 'x' : ' '}] ${task.title}${task.due ? ` (due ${task.due})` : ''}${task.tags?.length ? ` ${task.tags.map((tag) => `#${tag}`).join(' ')}` : ''}`
  const parts = ['# Open Planner export', '']
  for (const day of days) {
    parts.push(`## ${day}`, '')
    const dayTasks = tasks.filter((task) => isPlannedOn(task, day))
    if (dayTasks.length) parts.push(...dayTasks.map(line), '')
    for (const note of notesForDay(entries[day])) {
      const text = noteMarkdown(note).trim()
      if (text) parts.push(text, '')
    }
  }
  const undated = tasks.filter((task) => !task.date)
  if (undated.length) {
    parts.push('## Undated to-dos', '')
    for (const list of [undefined as TaskList | undefined, ...lists]) {
      const items = undated.filter((task) => task.listId === list?.id)
      if (items.length) parts.push(`### ${list ? list.name : 'Inbox'}`, '', ...items.map(line), '')
    }
  }
  downloadFile(`open-planner-${dayKey(new Date())}.md`, parts.join('\n'), 'text/markdown')
}

function exportCsv() {
  const lists = new Map(getLists().map((list) => [list.id, list.name]))
  const cell = (value: unknown) => {
    const text = value === undefined || value === null ? '' : String(value)
    return /[",\n]/.test(text) || /^[=+\-@]/.test(text) ? `"${text.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : text
  }
  const head = ['title', 'completed', 'planned', 'due', 'list', 'priority', 'estimate_minutes', 'focused_minutes', 'tags', 'notes', 'created', 'completed_at']
  const rows = getTasks().map((task) => [task.title, task.completed, plannedDays(task).join(' '), task.due, task.listId ? lists.get(task.listId) : '', task.priority, task.duration, task.timeSpent, task.tags?.join(' '), task.notes, task.createdAt, task.completedAt].map(cell).join(','))
  downloadFile(`open-planner-tasks-${dayKey(new Date())}.csv`, [head.join(','), ...rows].join('\n'), 'text/csv')
}

function DataSettings() {
  const [message, setMessage] = useState('')
  return <>
    <div className="button-row">
      <button type="button" className="button button-outline" onClick={exportJson}><FileJson size={14} /> Back up (JSON)</button>
      <button type="button" className="button button-outline" onClick={exportMarkdown}><FileText size={14} /> Markdown</button>
      <button type="button" className="button button-outline" onClick={exportCsv}><FileSpreadsheet size={14} /> To-dos (CSV)</button>
    </div>
    <label className="button button-outline file-button"><Upload size={14} /> Restore a JSON backup
      <input type="file" accept="application/json,.json" onChange={async (event) => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        try {
          const backup = JSON.parse(await file.text()) as { format?: string; data?: Record<string, unknown> }
          if (backup.format !== BACKUP_FORMAT || !backup.data) throw new Error('This file is not an Open Planner backup.')
          if (!await askConfirm({ title: 'Restore this backup?', body: 'This replaces your current planner data with the backup. API keys and tokens stay as they are.', action: 'Replace and restore', danger: true })) return
          restoreStored(backup.data)
          setMessage('Backup restored.')
        } catch (error) {
          setMessage(error instanceof Error ? error.message : 'Could not read that file.')
        }
      }} />
    </label>
    {message && <p className="field-help" role="status">{message}</p>}
    <p className="field-help"><Download size={11} /> Backups include to-dos, notes, local events, and plugin data. API keys and tokens are never exported. Keep exports out of Git.</p>
  </>
}

export const dataTools: PlannerPlugin = {
  id: 'data',
  name: 'Import and export',
  emoji: '📦',
  category: 'Integrations',
  description: 'Back up everything as JSON and restore it, or export to Markdown and CSV, so your planner data stays portable.',
  Settings: DataSettings,
}

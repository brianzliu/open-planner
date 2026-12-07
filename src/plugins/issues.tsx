import { useEffect, useState } from 'react'
import { ExternalLink, GitBranch, RefreshCw } from 'lucide-react'
import type { Priority, TaskSource } from '../model'
import { addTask, getTasks, updateTask, usePluginData, writePluginData, readPluginData } from '../planner'
import type { PlannerPlugin } from './types'

type Issue = { source: TaskSource; title: string; due?: string; priority?: Priority }
type SyncStatus = { synced?: string; error?: string; count?: number }

const stamp = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

async function fetchGitHub(token: string): Promise<Issue[]> {
  const response = await fetch('https://api.github.com/issues?filter=assigned&state=open&per_page=100', {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
  })
  if (response.status === 401) throw new Error('GitHub rejected the token.')
  if (!response.ok) throw new Error(`GitHub answered ${response.status}.`)
  const items = await response.json() as { id: number; number: number; title: string; html_url: string; repository?: { name: string } }[]
  return items.map((item) => ({
    title: item.title,
    source: { kind: 'github', id: String(item.id), url: item.html_url, label: `${item.repository?.name ?? ''}#${item.number}` },
  }))
}

async function fetchLinear(key: string): Promise<Issue[]> {
  const query = `{ viewer { assignedIssues(first: 100, filter: { state: { type: { nin: ["completed", "canceled"] } } }) { nodes { id identifier title url dueDate priority } } } }`
  const response = await fetch('https://api.linear.app/graphql', {
    method: 'POST', headers: { Authorization: key, 'Content-Type': 'application/json' }, body: JSON.stringify({ query }),
  })
  if (response.status === 401 || response.status === 400) throw new Error('Linear rejected the API key.')
  if (!response.ok) throw new Error(`Linear answered ${response.status}.`)
  const body = await response.json() as { data?: { viewer: { assignedIssues: { nodes: { id: string; identifier: string; title: string; url: string; dueDate?: string; priority?: number }[] } } }; errors?: { message: string }[] }
  if (!body.data) throw new Error(body.errors?.[0]?.message ?? 'Linear returned no data.')
  // Linear priority: 0 none, 1 urgent, 2 high, 3 medium, 4 low.
  const toPriority = (value?: number): Priority | undefined => value === 1 || value === 2 ? 1 : value === 3 ? 2 : value === 4 ? 3 : undefined
  return body.data.viewer.assignedIssues.nodes.map((node) => ({
    title: node.title, due: node.dueDate ?? undefined, priority: toPriority(node.priority),
    source: { kind: 'linear', id: node.id, url: node.url, label: node.identifier },
  }))
}

/** Adds new assigned issues as to-dos, renames changed ones, and completes ones that were closed. */
function merge(kind: TaskSource['kind'], issues: Issue[]) {
  const existing = getTasks().filter((task) => task.source?.kind === kind)
  const open = new Set(issues.map((issue) => issue.source.id))
  for (const issue of issues) {
    const task = existing.find((current) => current.source?.id === issue.source.id)
    if (!task) addTask({ title: issue.title, source: issue.source, due: issue.due, priority: issue.priority })
    else if (task.title !== issue.title || task.due !== issue.due) updateTask(task.id, { title: issue.title, due: issue.due })
  }
  for (const task of existing) {
    if (!task.completed && task.source && !open.has(task.source.id)) updateTask(task.id, { completed: true, completedAt: new Date().toISOString(), source: { ...task.source, closed: true } })
  }
}

export async function syncIssues() {
  const github = readPluginData('issues', 'github-token', '')
  const linear = readPluginData('issues', 'linear-api-key', '')
  const status: Record<string, SyncStatus> = {}
  for (const [kind, secret, run] of [['github', github, fetchGitHub], ['linear', linear, fetchLinear]] as const) {
    if (!secret) continue
    try {
      const issues = await run(secret)
      merge(kind, issues)
      status[kind] = { synced: new Date().toISOString(), count: issues.length }
    } catch (error) {
      status[kind] = { error: error instanceof TypeError ? 'Could not reach the service. Check your connection.' : error instanceof Error ? error.message : 'Sync failed.' }
    }
  }
  writePluginData('issues', 'status', status)
}

function IssueSync() {
  const [github] = usePluginData('issues', 'github-token', '')
  const [linear] = usePluginData('issues', 'linear-api-key', '')
  useEffect(() => {
    if (!github && !linear) return
    void syncIssues()
    const timer = window.setInterval(() => void syncIssues(), 15 * 60_000)
    return () => window.clearInterval(timer)
  }, [github, linear])
  return null
}

function IssueSettings() {
  const [github, setGithub] = usePluginData('issues', 'github-token', '')
  const [linear, setLinear] = usePluginData('issues', 'linear-api-key', '')
  const [status] = usePluginData<Record<string, SyncStatus>>('issues', 'status', {})
  const [busy, setBusy] = useState(false)
  const line = (kind: string) => {
    const state = status[kind]
    if (!state) return null
    return <p className="field-help" data-error={!!state.error}>{state.error ?? `${state.count} open issues · synced ${stamp.format(new Date(state.synced!))}`}</p>
  }
  return <>
    <label className="field">GitHub personal access token
      <input type="password" autoComplete="off" placeholder="github_pat_…" value={github} onChange={(event) => setGithub(event.target.value.trim())} />
    </label>
    <p className="field-help">A fine-grained token with read access to Issues. Syncs issues and pull requests assigned to you.</p>
    {line('github')}
    <label className="field">Linear API key
      <input type="password" autoComplete="off" placeholder="lin_api_…" value={linear} onChange={(event) => setLinear(event.target.value.trim())} />
    </label>
    <p className="field-help">Create one under Linear → Settings → Security & access. Syncs open issues assigned to you.</p>
    {line('linear')}
    <button type="button" className="button button-outline" disabled={busy || (!github && !linear)} onClick={async () => { setBusy(true); await syncIssues(); setBusy(false) }}>
      <RefreshCw size={14} /> {busy ? 'Syncing…' : 'Sync now'}
    </button>
    <p className="field-help">Keys stay in this browser and are never included in exports.</p>
  </>
}

export const issues: PlannerPlugin = {
  id: 'issues',
  name: 'GitHub and Linear issues',
  emoji: '🐙',
  category: 'Integrations',
  description: 'Bring issues assigned to you in as to-dos. Closed issues are checked off, and each to-do links back to its issue.',
  privacy: 'Your token is sent only to GitHub or Linear, straight from this browser.',
  Background: IssueSync,
  Settings: IssueSettings,
  TaskBadges: ({ task }) => task.source
    ? <a className="badge badge-link" href={task.source.url} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>
      <GitBranch size={11} /> {task.source.label ?? task.source.kind}
    </a>
    : null,
  TaskFields: ({ task }) => task.source
    ? <a className="property-link" href={task.source.url} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Open {task.source.label ?? 'issue'} in {task.source.kind === 'github' ? 'GitHub' : 'Linear'}</a>
    : null,
}

import { useState } from 'react'
import { Check, Sparkles, Wand2, X } from 'lucide-react'
import type { ZodType } from 'zod'
import { dateFromDay, dayKey, LOCAL_CALENDAR, type Task } from '../model'
import { carryOver, isPlannedOn, plannedDays, readPluginData, updateTask, usePlanner, usePluginData, useTasks } from '../planner'
import { DEFAULT_HOURS } from './scheduling'
import type { PlannerPlugin } from './types'

const MODEL = 'claude-opus-5-5'
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const PRIVACY = 'Sends the to-dos and calendar times involved to Anthropic’s Claude API using your own API key.'

/** Asks Claude for structured output that matches a Zod schema. The SDK loads only when first used. */
export async function askClaude<T>(prompt: string, schema: (z: typeof import('zod').z) => ZodType<T>): Promise<T> {
  const apiKey = readPluginData('ai', 'api-key', '')
  if (!apiKey) throw new Error('Add your Anthropic API key in this plugin’s settings first.')
  const [{ default: Anthropic }, { betaZodOutputFormat }, { z }] = await Promise.all([
    import('@anthropic-ai/sdk'), import('@anthropic-ai/sdk/helpers/beta/zod'), import('zod'),
  ])
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true })
  try {
    const message = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: betaZodOutputFormat(schema(z)) },
      messages: [{ role: 'user', content: prompt }],
    })
    if (message.stop_reason === 'refusal') throw new Error('Claude declined this request.')
    if (!message.parsed_output) throw new Error('Claude did not return a usable answer. Try again.')
    return message.parsed_output as T
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) throw new Error('Anthropic rejected the API key. Check it in settings.')
    if (error instanceof Anthropic.RateLimitError) throw new Error('Rate limited by the Anthropic API. Try again in a minute.')
    if (error instanceof Anthropic.APIConnectionError) throw new Error('Could not reach the Anthropic API.')
    if (error instanceof Anthropic.APIError) throw new Error(`The Anthropic API returned an error: ${error.message}`)
    throw error
  }
}

function ApiKeySettings() {
  const [key, setKey] = usePluginData('ai', 'api-key', '')
  return <>
    <label className="field">Anthropic API key
      <input type="password" autoComplete="off" placeholder="sk-ant-…" value={key} onChange={(event) => setKey(event.target.value.trim())} />
    </label>
    <p className="field-help">Create a key in the Claude Console. It is shared by the AI plugins, stays in this browser, and is never exported. Requests use {MODEL}, with fallback to another model if it is unavailable.</p>
  </>
}

/* ——— Plan my day ——— */

type Block = { taskId: string | null; title: string; start: string; end: string }
type Plan = { summary: string; blocks: Block[] }

function toTime(day: string, value: string) {
  const [hours, minutes] = value.split(':').map(Number)
  const date = dateFromDay(day)
  date.setHours(hours, minutes, 0, 0)
  return date
}

function PlanMyDay({ day }: { day: string }) {
  const planner = usePlanner()
  const tasks = useTasks()
  const [hours] = usePluginData('auto-schedule', 'hours', DEFAULT_HOURS)
  const [plan, setPlan] = useState<Plan | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const today = dayKey(new Date())
  if (day < today) return null
  const open = tasks.filter((task) => !task.completed && (isPlannedOn(task, day) || plannedDays(task).every((planned) => planned < day) && !!task.date || (task.due && task.due <= day)))
  const dayStart = dateFromDay(day).getTime()
  const busyTimes = planner.events.filter((event) => !event.allDay && new Date(event.end).getTime() > dayStart && new Date(event.start).getTime() < dayStart + 86_400_000)

  async function run() {
    setBusy(true)
    setError('')
    const hhmm = (value: string) => new Date(value).toTimeString().slice(0, 5)
    const earliest = day === today ? new Date(Math.ceil(Date.now() / 900_000) * 900_000).toTimeString().slice(0, 5) : hours.start
    const prompt = [
      `Plan my day for ${day}. Place each to-do in a time block between ${earliest > hours.start ? earliest : hours.start} and ${hours.end}.`,
      'Do not overlap the existing calendar events. Put high-priority and due-soon work earlier, group shallow tasks, and leave short breaks between long blocks.',
      'Use the to-do\'s estimate when it has one; otherwise estimate a realistic duration. Skip to-dos that do not fit and mention them in the summary.',
      'Times are 24-hour HH:MM in local time. Use the exact to-do id as taskId, or null for a break you add.',
      '',
      'To-dos:',
      ...open.map((task) => JSON.stringify({ id: task.id, title: task.title, estimateMinutes: task.duration, priority: ['none', 'high', 'medium', 'low'][task.priority ?? 0], due: task.due })),
      '',
      'Existing events:',
      ...(busyTimes.length ? busyTimes.map((event) => `${hhmm(event.start)}–${hhmm(event.end)} ${event.title}`) : ['None']),
      '',
      'Write the summary in one or two short sentences, addressed to me.',
    ].join('\n')
    try {
      const result = await askClaude<Plan>(prompt, (z) => z.object({
        summary: z.string(),
        blocks: z.array(z.object({ taskId: z.string().nullable(), title: z.string(), start: z.string(), end: z.string() })),
      }))
      const valid = new Set(open.map((task) => task.id))
      setPlan({
        summary: result.summary,
        blocks: result.blocks.filter((block) => /^\d{2}:\d{2}$/.test(block.start) && /^\d{2}:\d{2}$/.test(block.end) && block.end > block.start && (block.taskId === null || valid.has(block.taskId))),
      })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  async function accept() {
    if (!plan) return
    for (const block of plan.blocks) {
      if (!block.taskId) continue
      await planner.saveEvent({ title: block.title, start: toTime(day, block.start).toISOString(), end: toTime(day, block.end).toISOString(), allDay: false, calendarId: LOCAL_CALENDAR, taskId: block.taskId })
      { const task = open.find((current) => current.id === block.taskId); if (task) carryOver(task, day) }
    }
    setPlan(null)
  }

  if (!plan) {
    if (!open.length) return null
    return (
      <div className="ai-bar">
        <button type="button" className="button button-outline" disabled={busy} onClick={run}><Sparkles size={14} /> {busy ? 'Planning…' : 'Plan my day'}</button>
        <span className="muted">{open.length} open to-do{open.length === 1 ? '' : 's'} · {busyTimes.length} event{busyTimes.length === 1 ? '' : 's'}</span>
        {error && <span className="ai-error" role="alert">{error}</span>}
      </div>
    )
  }
  return (
    <section className="review-card ai-plan" aria-labelledby="ai-plan-heading">
      <header><Sparkles size={16} /><h2 id="ai-plan-heading">Suggested plan</h2></header>
      <p>{plan.summary}</p>
      <ol className="ai-blocks">
        {plan.blocks.map((block, index) => (
          <li key={index} data-break={!block.taskId}>
            <span className="ai-time">{clock.format(toTime(day, block.start))} – {clock.format(toTime(day, block.end))}</span>
            <span>{block.title}</span>
          </li>
        ))}
      </ol>
      <div className="button-row">
        <button type="button" className="button button-primary" onClick={accept}><Check size={14} /> Add to calendar</button>
        <button type="button" className="button" disabled={busy} onClick={run}>{busy ? 'Planning…' : 'Try again'}</button>
        <button type="button" className="button" onClick={() => setPlan(null)}><X size={14} /> Discard</button>
      </div>
    </section>
  )
}

export const aiPlan: PlannerPlugin = {
  id: 'ai-plan',
  name: 'Plan my day with Claude',
  emoji: '✨',
  category: 'AI',
  description: 'Claude proposes a time-blocked plan for the day around your meetings. Review it, then add it to your calendar in one click.',
  privacy: PRIVACY,
  DayPanel: PlanMyDay,
  Settings: ApiKeySettings,
}

/* ——— Task breakdown ——— */

function Breakdown({ task }: { task: Task }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (task.completed) return null
  async function run() {
    setBusy(true)
    setError('')
    try {
      const result = await askClaude<{ steps: string[] }>([
        `Break this to-do into 3 to 7 concrete next actions, each short enough to finish in one sitting: "${task.title}".`,
        task.notes ? `My notes on it:\n${task.notes}` : '',
        task.subtasks?.length ? `Steps I already have (do not repeat them): ${task.subtasks.map((subtask) => subtask.title).join('; ')}` : '',
        'Start each step with a verb and keep it under 10 words.',
      ].filter(Boolean).join('\n\n'), (z) => z.object({ steps: z.array(z.string()) }))
      updateTask(task.id, { subtasks: [...task.subtasks ?? [], ...result.steps.map((title) => ({ id: crypto.randomUUID(), title, completed: false }))] })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="ai-bar">
      <button type="button" className="button button-outline" disabled={busy} onClick={run}><Wand2 size={14} /> {busy ? 'Breaking it down…' : 'Break down with Claude'}</button>
      {error && <span className="ai-error" role="alert">{error}</span>}
    </div>
  )
}

export const aiBreakdown: PlannerPlugin = {
  id: 'ai-breakdown',
  name: 'Task breakdown with Claude',
  emoji: '🪄',
  category: 'AI',
  description: 'Turn a vague to-do into concrete subtasks. Claude reads the title and notes and adds steps you can check off.',
  privacy: 'Sends the to-do’s title, notes, and steps to Anthropic’s Claude API using your own API key.',
  requires: ['subtasks'],
  TaskFields: Breakdown,
  Settings: ApiKeySettings,
}

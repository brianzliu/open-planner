import { useEffect, useRef, useState } from 'react'
import { Check, Sparkles, Wand2, X } from 'lucide-react'
import type { ZodType } from 'zod'
import { dateFromDay, dayKey, LOCAL_CALENDAR, type Task } from '../model'
import { carryOver, isPlannedOn, plannedDays, readPluginData, updateTask, usePlanner, usePluginData, useTasks } from '../planner'
import { DEFAULT_HOURS } from './scheduling'
import { Popover } from '../pickers'
import type { PlannerPlugin } from './types'

const ANTHROPIC_MODEL = 'claude-opus-5-5'
const OPENROUTER_MODEL = 'anthropic/claude-opus-5.5'
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

export type AiProvider = 'anthropic' | 'openrouter'
type Schema<T> = (z: typeof import('zod').z) => ZodType<T>

/**
 * Asks the configured AI provider for an answer that matches a Zod schema.
 * Settings are shared by every AI plugin and live under the `ai` plugin id.
 */
export async function askAI<T>(prompt: string, schema: Schema<T>): Promise<T> {
  const provider = readPluginData<AiProvider>('ai', 'provider', 'anthropic')
  return provider === 'openrouter' ? askOpenRouter(prompt, schema) : askAnthropic(prompt, schema)
}

/** Anthropic's API through the official SDK, which loads only when first used. */
async function askAnthropic<T>(prompt: string, schema: Schema<T>): Promise<T> {
  const apiKey = readPluginData('ai', 'api-key', '')
  if (!apiKey) throw new Error('Add your Anthropic API key in the AI settings first.')
  const [{ default: Anthropic }, { betaZodOutputFormat }, { z }] = await Promise.all([
    import('@anthropic-ai/sdk'), import('@anthropic-ai/sdk/helpers/beta/zod'), import('zod'),
  ])
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true })
  try {
    const message = await client.beta.messages.parse({
      model: ANTHROPIC_MODEL,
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
    if (error instanceof Anthropic.AuthenticationError) throw new Error('Anthropic rejected the API key. Check it in the AI settings.')
    if (error instanceof Anthropic.RateLimitError) throw new Error('Rate limited by the Anthropic API. Try again in a minute.')
    if (error instanceof Anthropic.APIConnectionError) throw new Error('Could not reach the Anthropic API.')
    if (error instanceof Anthropic.APIError) throw new Error(`The Anthropic API returned an error: ${error.message}`)
    throw error
  }
}

/** Any model on OpenRouter, through its chat completions API with a JSON schema response format. */
async function askOpenRouter<T>(prompt: string, schema: Schema<T>): Promise<T> {
  const apiKey = readPluginData('ai', 'openrouter-api-key', '')
  const model = readPluginData('ai', 'openrouter-model', OPENROUTER_MODEL) || OPENROUTER_MODEL
  if (!apiKey) throw new Error('Add your OpenRouter API key in the AI settings first.')
  const { z } = await import('zod')
  const zodSchema = schema(z)
  const { $schema: _, ...jsonSchema } = z.toJSONSchema(zodSchema) as Record<string, unknown>
  let response: Response
  try {
    response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'X-Title': 'Open Planner' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: `${prompt}\n\nReply with only a JSON object that matches this schema:\n${JSON.stringify(jsonSchema)}` }],
        response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema: jsonSchema } },
      }),
    })
  } catch {
    throw new Error('Could not reach OpenRouter.')
  }
  const body = await response.json().catch(() => null) as { choices?: { message?: { content?: string } }[]; error?: { message?: string } } | null
  if (response.status === 401) throw new Error('OpenRouter rejected the API key. Check it in the AI settings.')
  if (response.status === 402) throw new Error('Your OpenRouter account is out of credits.')
  if (response.status === 429) throw new Error('Rate limited by OpenRouter. Try again in a minute.')
  if (!response.ok) throw new Error(`OpenRouter returned an error: ${body?.error?.message ?? response.status}`)
  const content = body?.choices?.[0]?.message?.content ?? ''
  const json = content.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '')
  try {
    return zodSchema.parse(JSON.parse(json))
  } catch {
    throw new Error(`${model} did not return a usable answer. Try again, or pick a model that supports structured outputs.`)
  }
}

/** One piece of a message. Images and PDFs travel as base64. */
export type ChatPart =
  | { type: 'text'; text: string }
  | { type: 'image'; mediaType: string; data: string }
  | { type: 'document'; mediaType: string; data: string; name: string }
export type ChatTurn = { role: 'user' | 'assistant'; content: string | ChatPart[] }

function anthropicContent(content: ChatTurn['content']) {
  if (typeof content === 'string') return content
  return content.map((part) => part.type === 'text' ? { type: 'text', text: part.text }
    : part.type === 'image' ? { type: 'image', source: { type: 'base64', media_type: part.mediaType, data: part.data } }
    : { type: 'document', title: part.name, source: { type: 'base64', media_type: 'application/pdf', data: part.data } })
}

function openRouterContent(content: ChatTurn['content']) {
  if (typeof content === 'string') return content
  return content.map((part) => part.type === 'text' ? { type: 'text', text: part.text }
    : part.type === 'image' ? { type: 'image_url', image_url: { url: `data:${part.mediaType};base64,${part.data}` } }
    : { type: 'file', file: { filename: part.name, file_data: `data:application/pdf;base64,${part.data}` } })
}

/**
 * Streams a chat reply from the configured provider. `onText` gets the whole reply so far.
 * Resolves with the finished text; rejects with an AbortError when `signal` fires.
 */
export async function streamAI(system: string, turns: ChatTurn[], onText: (text: string) => void, signal: AbortSignal): Promise<string> {
  const provider = readPluginData<AiProvider>('ai', 'provider', 'anthropic')
  return provider === 'openrouter' ? streamOpenRouter(system, turns, onText, signal) : streamAnthropic(system, turns, onText, signal)
}

async function streamAnthropic(system: string, turns: ChatTurn[], onText: (text: string) => void, signal: AbortSignal) {
  const apiKey = readPluginData('ai', 'api-key', '')
  if (!apiKey) throw new Error('Add your Anthropic API key in the AI settings first.')
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true })
  try {
    const stream = client.beta.messages.stream({
      model: ANTHROPIC_MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      thinking: { type: 'adaptive' },
      output_config: { effort: 'low' },
      system,
      messages: turns.map((turn) => ({ role: turn.role, content: anthropicContent(turn.content) })) as never,
    }, { signal })
    stream.on('text', (_delta, snapshot) => onText(snapshot))
    const message = await stream.finalMessage()
    if (message.stop_reason === 'refusal') throw new Error('Claude declined this request.')
    return message.content.flatMap((block) => block.type === 'text' ? [block.text] : []).join('')
  } catch (error) {
    if (signal.aborted || error instanceof Anthropic.APIUserAbortError) throw new DOMException('Stopped', 'AbortError')
    if (error instanceof Anthropic.AuthenticationError) throw new Error('Anthropic rejected the API key. Check it in the AI settings.')
    if (error instanceof Anthropic.RateLimitError) throw new Error('Rate limited by the Anthropic API. Try again in a minute.')
    if (error instanceof Anthropic.APIConnectionError) throw new Error('Could not reach the Anthropic API.')
    if (error instanceof Anthropic.APIError) throw new Error(`The Anthropic API returned an error: ${error.message}`)
    throw error
  }
}

async function streamOpenRouter(system: string, turns: ChatTurn[], onText: (text: string) => void, signal: AbortSignal) {
  const apiKey = readPluginData('ai', 'openrouter-api-key', '')
  const model = readPluginData('ai', 'openrouter-model', OPENROUTER_MODEL) || OPENROUTER_MODEL
  if (!apiKey) throw new Error('Add your OpenRouter API key in the AI settings first.')
  let response: Response
  try {
    response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST', signal,
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'X-Title': 'Open Planner' },
      body: JSON.stringify({ model, stream: true, messages: [{ role: 'system', content: system }, ...turns.map((turn) => ({ role: turn.role, content: openRouterContent(turn.content) }))] }),
    })
  } catch (error) {
    if (signal.aborted) throw error
    throw new Error('Could not reach OpenRouter.')
  }
  if (response.status === 401) throw new Error('OpenRouter rejected the API key. Check it in the AI settings.')
  if (response.status === 402) throw new Error('Your OpenRouter account is out of credits.')
  if (response.status === 429) throw new Error('Rate limited by OpenRouter. Try again in a minute.')
  if (!response.ok || !response.body) throw new Error(`OpenRouter returned an error (${response.status}).`)
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  let text = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += value
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data === '[DONE]') return text
      try {
        const chunk = JSON.parse(data) as { choices?: { delta?: { content?: string } }[]; error?: { message?: string } }
        if (chunk.error) throw new Error(`OpenRouter returned an error: ${chunk.error.message ?? 'unknown'}`)
        const delta = chunk.choices?.[0]?.delta?.content
        if (delta) { text += delta; onText(text) }
      } catch (error) {
        if (error instanceof SyntaxError) continue
        throw error
      }
    }
  }
  return text
}

/** Provider and key settings, shared by the AI plugins and the setup screens. */
export function AiSettings() {
  const [provider, setProvider] = usePluginData<AiProvider>('ai', 'provider', 'anthropic')
  const [anthropicKey, setAnthropicKey] = usePluginData('ai', 'api-key', '')
  const [openRouterKey, setOpenRouterKey] = usePluginData('ai', 'openrouter-api-key', '')
  const [model, setModel] = usePluginData('ai', 'openrouter-model', OPENROUTER_MODEL)
  const [models, setModels] = useState<string[]>([])
  useEffect(() => {
    if (provider !== 'openrouter' || models.length) return
    fetch('https://openrouter.ai/api/v1/models')
      .then((response) => response.json() as Promise<{ data: { id: string; supported_parameters?: string[] }[] }>)
      .then(({ data }) => setModels(data.filter((item) => item.supported_parameters?.includes('structured_outputs')).map((item) => item.id).sort()))
      .catch(() => undefined)
  }, [provider, models.length])
  return <>
    <div className="segmented-control" role="radiogroup" aria-label="AI provider">
      {([['anthropic', 'Anthropic'], ['openrouter', 'OpenRouter']] as const).map(([value, label]) => (
        <button type="button" key={value} role="radio" aria-checked={provider === value} onClick={() => setProvider(value)}>{label}</button>
      ))}
    </div>
    {provider === 'anthropic' ? <>
      <label className="field">Anthropic API key
        <input type="password" autoComplete="off" placeholder="sk-ant-…" value={anthropicKey} onChange={(event) => setAnthropicKey(event.target.value.trim())} />
      </label>
      <p className="field-help">Uses {ANTHROPIC_MODEL}, falling back to another Claude model if it is unavailable.</p>
    </> : <>
      <label className="field">OpenRouter API key
        <input type="password" autoComplete="off" placeholder="sk-or-…" value={openRouterKey} onChange={(event) => setOpenRouterKey(event.target.value.trim())} />
      </label>
      <label className="field">Model
        <input list="openrouter-models" spellCheck={false} value={model} onChange={(event) => setModel(event.target.value.trim())} />
        <datalist id="openrouter-models">{models.map((id) => <option key={id} value={id} />)}</datalist>
      </label>
      <p className="field-help">Any OpenRouter model that supports structured outputs.</p>
    </>}
    <p className="field-help">Keys stay in this browser and are never exported.</p>
  </>
}

function aiPrivacy(what: string) {
  return `Sends ${what} to the AI provider you choose, Anthropic or OpenRouter, using your own API key.`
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
  const anchor = useRef<HTMLButtonElement>(null)
  const today = dayKey(new Date())
  if (day < today) return null
  const open = tasks.filter((task) => !task.completed && (isPlannedOn(task, day) || plannedDays(task).every((planned) => planned < day) && !!task.date || (task.due && task.due <= day)))
  const dayStart = dateFromDay(day).getTime()
  const busyTimes = planner.events.filter((event) => !event.allDay && !event.free && new Date(event.end).getTime() > dayStart && new Date(event.start).getTime() < dayStart + 86_400_000)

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
      const result = await askAI<Plan>(prompt, (z) => z.object({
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

  const label = day === today ? 'Plan my day' : `Plan ${shortDay.format(dateFromDay(day))}`
  return <>
    <button type="button" ref={anchor} className="button button-outline" disabled={busy || !open.length} onClick={plan ? () => setPlan(null) : run}
      title={open.length ? 'Ask AI for a time-blocked plan around your meetings' : 'No open to-dos for this day'}>
      <Sparkles size={14} /> {busy ? 'Planning…' : label}
    </button>
    {(plan || error) && (
      <Popover anchor={anchor} onClose={() => { setPlan(null); setError('') }} className="ai-plan-popover" width={380}>
        {error ? <p className="ai-error" role="alert">{error}</p> : plan && <section className="ai-plan" aria-labelledby="ai-plan-heading">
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
        </section>}
      </Popover>
    )}
  </>
}

const shortDay = new Intl.DateTimeFormat(undefined, { weekday: 'short' })

export const aiPlan: PlannerPlugin = {
  id: 'ai-plan',
  name: 'Plan my day with AI',
  emoji: '✨',
  category: 'AI',
  description: 'A Plan my day button on the Calendar page. AI proposes a time-blocked plan around your meetings; review it, then add it to your calendar in one click.',
  privacy: aiPrivacy('the to-dos and calendar times involved'),
  CalendarHeader: PlanMyDay,
  Settings: AiSettings,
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
      const result = await askAI<{ steps: string[] }>([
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
      <button type="button" className="button button-outline" disabled={busy} onClick={run}><Wand2 size={14} /> {busy ? 'Breaking it down…' : 'Break down'}</button>
      {error && <span className="ai-error" role="alert">{error}</span>}
    </div>
  )
}

export const aiBreakdown: PlannerPlugin = {
  id: 'ai-breakdown',
  name: 'AI task breakdown',
  emoji: '🪄',
  category: 'AI',
  description: 'Turn a vague to-do into concrete subtasks. AI reads the title and notes and adds steps you can check off.',
  privacy: aiPrivacy('the to-do’s title, notes, and steps'),
  requires: ['subtasks'],
  TaskFields: Breakdown,
  Settings: AiSettings,
}

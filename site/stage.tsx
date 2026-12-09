import { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { PRESETS } from '../src/presets'
import { PLUGINS } from '../src/plugins/registry'
import { PluginCard } from '../src/previews/PluginCard'
import { PackPreview } from '../src/plugins/custom/PackPreview'
import { packToFile, parsePackText, type PluginPack } from '../src/plugins/custom/pack'
import templateSource from '../src/plugins/custom/template.json?raw'
import { PREVIEWS } from '../src/previews/previews'
import '../src/plugins.css'
import './app-tokens.css'

/*
 * The demos on this page are the planner itself: the hero runs the real app (in its demo mode) and switches
 * templates through its own preset code, and the plugin cards and plugin file preview are its own components.
 */

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const QUESTION = 'What did I decide about the learning-rate schedule?'
const TODOS = ['Call the dentist', 'Book flights to Boston', 'Email the thesis committee']
const SECONDS: Record<string, number> = { simple: 10, 'time-blocker': 18, student: 15, journal: 16, projects: 12, ai: 14 }
type DemoWindow = Window & { __demoControl?: { applyPreset: (id: string) => void } }
type Stage = { frame: HTMLIFrameElement; cursor: HTMLElement; scale: () => number; alive: () => boolean }

const find = (doc: Document, selector: string, text?: string) =>
  [...doc.querySelectorAll<HTMLElement>(selector)].find((element) => !text || element.textContent?.trim().startsWith(text) || element.getAttribute('aria-label')?.startsWith(text))

/** Moves the on-screen cursor to an element in the planner and returns once it has arrived. */
async function pointAt(stage: Stage, element: HTMLElement | undefined, anchor: 'center' | 'left' = 'center') {
  if (!element || !stage.alive()) return false
  const box = element.getBoundingClientRect()
  const s = stage.scale()
  const x = (anchor === 'left' ? box.left + Math.min(48, box.width / 2) : box.left + box.width / 2) * s
  const y = (box.top + box.height / 2) * s
  stage.cursor.style.transform = `translate(${x}px, ${y}px)`
  stage.cursor.dataset.show = 'true'
  await sleep(780)
  return stage.alive()
}

async function tap(stage: Stage, element: HTMLElement | undefined, anchor: 'center' | 'left' = 'center') {
  if (!await pointAt(stage, element, anchor)) return false
  stage.cursor.dataset.click = 'false'
  void stage.cursor.offsetWidth
  stage.cursor.dataset.click = 'true'
  await sleep(160)
  element!.focus({ preventScroll: true })
  element!.click()
  await sleep(380)
  return stage.alive()
}

async function write(stage: Stage, field: HTMLInputElement | HTMLTextAreaElement | undefined, text: string) {
  if (!field || !await tap(stage, field, 'left')) return false
  const view = field.ownerDocument.defaultView as Window & typeof globalThis
  const proto = field instanceof view.HTMLTextAreaElement ? view.HTMLTextAreaElement.prototype : view.HTMLInputElement.prototype
  const setValue = Object.getOwnPropertyDescriptor(proto, 'value')!.set!
  for (let length = 1; length <= text.length; length++) {
    if (!stage.alive()) return false
    setValue.call(field, text.slice(0, length))
    field.dispatchEvent(new Event('input', { bubbles: true }))
    await sleep(34)
  }
  await sleep(260)
  return stage.alive()
}

/**
 * Drags a to-do from one place in the planner to another with the app's own drag and drop: the page sees a real
 * dragstart, dragover and drop, while a copy of the to-do rides along with the cursor so the move is visible.
 */
async function drag(stage: Stage, source: HTMLElement | undefined, target: HTMLElement | undefined, at?: { x?: number; y?: number }) {
  if (!source || !target || !await pointAt(stage, source, 'left')) return false
  const view = stage.frame.contentWindow as Window & typeof globalThis
  const overlay = stage.cursor.parentElement!
  const ghost = document.createElement('div')
  ghost.className = 'drag-ghost'
  ghost.textContent = (source.querySelector('.task-main, .overview-task-title, .board-card-main, .tray-task')?.textContent ?? source.textContent ?? '').trim().slice(0, 34)
  ghost.style.transform = stage.cursor.style.transform
  overlay.insertBefore(ghost, stage.cursor)
  void ghost.offsetWidth
  ghost.dataset.show = 'true'
  const transfer = new view.DataTransfer()
  const fire = (node: HTMLElement, type: string, x: number, y: number) =>
    node.dispatchEvent(new view.DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transfer, clientX: x, clientY: y }))
  const from = source.getBoundingClientRect()
  fire(source, 'dragstart', from.left + from.width / 2, from.top + from.height / 2)
  await sleep(120)
  const box = target.getBoundingClientRect()
  const x = at?.x ?? box.left + box.width / 2
  const y = at?.y ?? box.top + box.height / 2
  const move = `translate(${x * stage.scale()}px, ${y * stage.scale()}px)`
  stage.cursor.style.transform = move
  ghost.style.transform = move
  await sleep(480)
  fire(target, 'dragover', x, y)
  await sleep(420)
  fire(target, 'dragover', x, y)
  fire(target, 'drop', x, y)
  fire(source, 'dragend', x, y)
  ghost.dataset.drop = 'true'
  await sleep(700)
  ghost.remove()
  return stage.alive()
}

/** A recording of the real planner: the template is applied through the app's own preset code, then the cursor works the real controls. */
async function record(stage: Stage, id: string, round: number) {
  const win = stage.frame.contentWindow as DemoWindow | null
  const doc = stage.frame.contentDocument
  if (!win?.__demoControl || !doc) return
  stage.cursor.dataset.show = 'false'
  win.__demoControl.applyPreset(id)
  win.scrollTo(0, 0)
  // Back to the day view, whatever the last recording left behind.
  await sleep(300)
  const day = find(doc, 'button', 'Day')
  if (day && day.getAttribute('aria-pressed') === 'false') day.click()
  await sleep(450)
  if (!stage.alive()) return
  const unchecked = () => doc.querySelector<HTMLElement>('.task-check[aria-pressed="false"]') ?? undefined
  const form = () => doc.querySelector<HTMLFormElement>('form.task-composer')

  if (id === 'simple') {
    if (!await tap(stage, find(doc, '.nav-item', 'Planner'))) return
    if (!await write(stage, doc.querySelector<HTMLInputElement>('input[aria-label="New to-do"]') ?? undefined, TODOS[round % TODOS.length])) return
    form()?.requestSubmit()
    await sleep(700)
    await tap(stage, unchecked())
  } else if (id === 'time-blocker') {
    // Drag two to-dos onto the calendar yourself, then let the auto-scheduler place the rest.
    if (!await tap(stage, find(doc, '.nav-item', 'Calendar'))) return
    win.scrollTo(0, 0)
    await sleep(400)
    if (!await tap(stage, find(doc, 'button', 'Clear upcoming'))) return
    win.scrollTo({ top: 150, behavior: 'smooth' })
    await sleep(900)
    const column = (day: string) => doc.querySelector<HTMLElement>(`.planner-cal-time-column[data-day="${day}"]`) ?? undefined
    const hour = (target: HTMLElement | undefined, h: number) => target && { y: target.getBoundingClientRect().top + (h / 24) * target.getBoundingClientRect().height }
    const tray = (text: string) => [...doc.querySelectorAll<HTMLElement>('.tray-task')].find((chip) => chip.textContent?.includes(text))
    const thu = column('2026-12-10')
    const fri = column('2026-12-11')
    if (!await drag(stage, tray('Reply'), thu, hour(thu, 9.25))) return
    if (!await drag(stage, tray('Draft issue'), fri, hour(fri, 10))) return
    win.scrollTo({ top: 0, behavior: 'smooth' })
    await sleep(800)
    if (!await tap(stage, find(doc, 'button', 'Auto-schedule'))) return
    win.scrollTo({ top: 310, behavior: 'smooth' })
    await sleep(2200)
  } else if (id === 'student') {
    // A student's week: start a focus session, then plan the week by dragging an assignment to its due day.
    if (!await tap(stage, find(doc, '.nav-item', 'Planner'))) return
    if (!await tap(stage, doc.querySelector<HTMLElement>('[aria-label^="Focus on Derive"]') ?? undefined)) return
    await sleep(900)
    if (!await tap(stage, find(doc, 'button', 'Week'))) return
    await sleep(900)
    const due = [...doc.querySelectorAll<HTMLElement>('.overview-column')].find((column) => column.getAttribute('aria-label') === 'Dec 11')
    const draft = [...doc.querySelectorAll<HTMLElement>('.overview-task')].find((item) => item.textContent?.includes('Draft issue'))
    if (!await drag(stage, draft, due)) return
    await sleep(700)
    if (!await tap(stage, find(doc, 'button', 'Month'))) return
    await sleep(1600)
  } else if (id === 'journal') {
    // A day's check-in: tick a habit, log the mood, write the prompt's answer, and save it to notes.
    if (!await tap(stage, find(doc, '.nav-item', 'Planner'))) return
    if (!await tap(stage, doc.querySelector<HTMLElement>('[aria-label^="Habits"]') ?? undefined)) return
    await sleep(300)
    if (!await tap(stage, [...doc.querySelectorAll<HTMLElement>('button')].find((button) => button.textContent?.includes('Run')))) return
    await sleep(500)
    if (!await tap(stage, doc.querySelector<HTMLElement>('[aria-label^="Mood"]') ?? undefined)) return
    await sleep(300)
    if (!await tap(stage, doc.querySelector<HTMLElement>('[role="radio"][aria-label="Mood 5 of 5"]') ?? undefined)) return
    await sleep(500)
    const note = doc.querySelector<HTMLTextAreaElement>('textarea[placeholder*="few lines"]') ?? undefined
    if (!await write(stage, note, 'Avoiding the appendix. It feels huge. Start with one proof.')) return
    await tap(stage, find(doc, 'button', 'Save to notes'))
    await sleep(800)
  } else if (id === 'projects') {
    // Move cards across the board as the work moves.
    if (!await tap(stage, find(doc, '.nav-item', 'Board'))) return
    await sleep(600)
    const column = (label: string) => doc.querySelector<HTMLElement>(`.board-column[aria-label="${label}"]`) ?? undefined
    const card = (text: string) => [...doc.querySelectorAll<HTMLElement>('.board-card')].find((item) => item.textContent?.includes(text))
    if (!await drag(stage, card('Office hours slides'), column('In progress'))) return
    await sleep(500)
    if (!await drag(stage, card('Renew library books'), column('Done'))) return
    await sleep(900)
  } else if (id === 'ai') {
    if (!await tap(stage, find(doc, 'button', 'New chat'))) return
    await sleep(300)
    if (!await write(stage, doc.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message"]') ?? undefined, QUESTION)) return
    ;(doc.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message"]'))?.form?.requestSubmit()
  }
}

function TemplateStage() {
  const [index, setIndex] = useState(0)
  const [held, setHeld] = useState(false)
  const [ready, setReady] = useState(false)
  const [size, setSize] = useState({ w: 960, h: 600, s: 0.6 })
  const frame = useRef<HTMLIFrameElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const run = useRef(0)
  const rounds = useRef(0)
  const cursor = useRef<HTMLDivElement>(null)
  const scale = useRef(0.6)
  const preset = PRESETS[index]
  scale.current = size.s

  // Fit the planner to the window: scaled down on wide screens, at its natural size and layout on phones.
  useEffect(() => {
    const element = box.current
    if (!element) return
    const fit = () => {
      const width = element.clientWidth
      setSize(width < 640 ? { w: width, h: 540, s: 1 } : { w: 960, h: 600, s: width / 960 })
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  // The planner is ready once its demo controls exist.
  useEffect(() => {
    if (ready) return
    const timer = window.setInterval(() => {
      const win = frame.current?.contentWindow as DemoWindow | null
      if (win?.__demoControl && frame.current?.contentDocument?.querySelector('.app-shell')) { window.clearInterval(timer); setReady(true) }
    }, 120)
    return () => window.clearInterval(timer)
  }, [ready])

  useEffect(() => {
    if (!ready || !frame.current) return
    const ticket = ++run.current
    const round = rounds.current++
    void record({ frame: frame.current!, cursor: cursor.current!, scale: () => scale.current, alive: () => run.current === ticket }, preset.id, round)
  }, [ready, preset.id])

  return (
    <div className="stage" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={(event) => { if (event.target !== frame.current) setHeld(true) }} onBlur={(event) => { if (event.target !== frame.current) setHeld(false) }}>
      <div role="tablist" aria-label="Templates" className="stage-tabs">
        {PRESETS.map((item, position) => (
          <button key={item.id} type="button" role="tab" id={`tab-${item.id}`} aria-selected={position === index} aria-controls="stage-panel"
            tabIndex={position === index ? 0 : -1} onClick={() => setIndex(position)}
            onKeyDown={(event) => {
              const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
              if (!step) return
              const next = (position + step + PRESETS.length) % PRESETS.length
              setIndex(next)
              document.getElementById(`tab-${PRESETS[next].id}`)?.focus()
            }}>
            {item.name}
          </button>
        ))}
      </div>
      <div className="stage-window app-ui" role="tabpanel" id="stage-panel" aria-labelledby={`tab-${preset.id}`}>
        <div className="live" ref={box} style={{ height: size.h * size.s }}>
          <iframe ref={frame} src="./app/?demo" title="The Open Planner app running with sample data" tabIndex={-1} aria-hidden="true"
            style={{ width: size.w, height: size.h, transform: `scale(${size.s})` }} />
          <div className="cursor" ref={cursor} aria-hidden="true" data-show="false" data-click="false">
            <svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l15 9-7 1.8L9 20z" fill="#111" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /></svg>
          </div>
        </div>
        {ready && <span key={`bar-${index}`} className="stage-progress" data-held={held} style={{ animationDuration: `${SECONDS[preset.id]}s` }}
          onAnimationEnd={() => setIndex((value) => (value + 1) % PRESETS.length)} aria-hidden="true" />}
      </div>
      <p className="stage-caption" aria-live="polite">
        <strong>{preset.name}.</strong> {preset.blurb}
      </p>
    </div>
  )
}

const APPLE_LOGO = (
  <svg className="from-logo" viewBox="0 0 64 64" aria-hidden="true"><rect x="1" y="1" width="62" height="62" rx="14" fill="#fff" stroke="#d9dce3" /><text x="32" y="22" textAnchor="middle" fontFamily="-apple-system, system-ui, sans-serif" fontSize="11" fontWeight="700" fill="#ff3b30">WED</text><text x="32" y="52" textAnchor="middle" fontFamily="-apple-system, system-ui, sans-serif" fontSize="29" fill="#1c1c1e">9</text></svg>
)
type Source = { name: string; logo: string | null }
const SOURCES: Record<string, Source> = {
  motion: { name: 'Motion', logo: 'motion' }, fantastical: { name: 'Fantastical', logo: 'fantastical' }, todoist: { name: 'Todoist', logo: 'todoist' },
  sunsama: { name: 'Sunsama', logo: 'sunsama' }, apple: { name: 'Apple Calendar', logo: null }, todo: { name: 'Microsoft To Do', logo: 'microsoft-todo' },
  notion: { name: 'Notion', logo: 'notion' }, google: { name: 'Google Calendar', logo: 'google-calendar' },
}
// What each app is known for, as Open Planner plugins. Each app has a fixed set; Open Planner lets you take any of them.
const APP_FEATURES: Record<string, string[]> = {
  motion: ['auto-schedule', 'time-blocking', 'estimates', 'priority', 'recurring', 'board'],
  sunsama: ['time-blocking', 'estimates', 'daily-review', 'weekly-review', 'rollover', 'focus'],
  todoist: ['natural-language', 'recurring', 'board', 'subtasks', 'priority', 'projects'],
  fantastical: ['natural-language', 'weather', 'ics', 'overview'],
  apple: ['buffers', 'ics', 'overview', 'recurring'],
  todo: ['task-lists', 'subtasks', 'recurring'],
  notion: ['board', 'templates', 'markdown', 'rich-text', 'backlinks'],
  google: ['ics', 'overview', 'recurring'],
}
// The cards on show, picked so every app's set lands mostly on screen.
const SHOWN = ['auto-schedule', 'time-blocking', 'estimates', 'priority', 'recurring', 'board', 'natural-language', 'subtasks', 'weekly-review', 'rollover', 'focus', 'weather']
const SCENES: { app: string; add: string[] }[] = [
  { app: 'motion', add: ['natural-language', 'weekly-review'] },
  { app: 'todoist', add: ['time-blocking', 'weather'] },
  { app: 'sunsama', add: ['board', 'auto-schedule'] },
]

function Logo({ source }: { source: string }) {
  return source === 'apple' ? APPLE_LOGO : <img className="from-logo" src={`./logos/${SOURCES[source].logo}.png`} alt="" width="28" height="28" />
}

/**
 * One compact recording of the picker: choose an app and you get the handful of features it ships with,
 * then the cursor adds two more, which the apps would not let you do. Visitors can take over by clicking.
 */
function PluginGrid() {
  const byId = useMemo(() => new Map(PLUGINS.map((plugin) => [plugin.id, plugin])), [])
  const rest = useMemo(() => PLUGINS.filter((plugin) => PREVIEWS[plugin.id] && plugin.category !== 'Appearance' && !SHOWN.includes(plugin.id)), [])
  const apps = Object.keys(SOURCES)
  const [picked, setPicked] = useState<Map<string, 'app' | 'own'>>(new Map())
  const [activeApp, setActiveApp] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const cursor = useRef<HTMLDivElement>(null)
  const touched = useRef(false)

  const chooseApp = (app: string) => { setActiveApp(app); setPicked(new Map(APP_FEATURES[app].map((id) => [id, 'app' as const]))) }
  const chooseTemplate = (ids: string[]) => { setActiveApp(null); setPicked(new Map(ids.map((id) => [id, 'own' as const]))) }
  const toggle = (id: string, value: boolean) => setPicked((previous) => {
    const next = new Map(previous)
    if (value) next.set(id, 'own'); else next.delete(id)
    return next
  })
  const activePreset = PRESETS.find((preset) => !activeApp && preset.plugins.length === picked.size && preset.plugins.every((id) => picked.has(id)))

  useEffect(() => { document.documentElement.dataset.cardsReady = 'true' }, [])

  // The recording. It stops for good the first time a visitor touches the picker.
  useEffect(() => {
    const root = box.current
    if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let visible = false
    let alive = true
    const watcher = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting }, { threshold: 0.3 })
    watcher.observe(root)
    const stop = () => { touched.current = true; alive = false; if (cursor.current) cursor.current.dataset.show = 'false' }
    root.addEventListener('pointerdown', stop)
    const live = () => alive && !touched.current
    const go = async (element: Element | null) => {
      const pointer = cursor.current
      if (!element || !pointer) return false
      const from = root.getBoundingClientRect()
      const to = element.getBoundingClientRect()
      pointer.style.transform = `translate(${to.left - from.left + to.width / 2}px, ${to.top - from.top + Math.min(to.height / 2, 90)}px)`
      pointer.dataset.show = 'true'
      await sleep(820)
      if (!live()) return false
      pointer.dataset.click = 'false'
      void pointer.offsetWidth
      pointer.dataset.click = 'true'
      await sleep(140)
      ;(element as HTMLElement).click()
      await sleep(420)
      return live()
    }
    void (async () => {
      await sleep(1200)
      for (let round = 0; live(); round++) {
        while (live() && !visible) await sleep(400)
        const scene = SCENES[round % SCENES.length]
        if (!await go(root.querySelector(`[data-app="${scene.app}"]`))) break
        await sleep(1500)
        for (const id of scene.add) {
          if (!live() || !await go(root.querySelector(`[data-plugin="${id}"] button`))) return
        }
        await sleep(2200)
      }
    })()
    return () => { alive = false; watcher.disconnect(); root.removeEventListener('pointerdown', stop) }
  }, [])

  const card = (id: string) => {
    const plugin = byId.get(id)
    if (!plugin) return null
    const source = picked.get(id)
    return (
      <li key={id} className="pick-cell" data-plugin={id} data-source={source ?? 'off'}>
        <ul className="plugin-cards">
          <PluginCard plugin={plugin} on={picked.has(id)} onToggle={(value) => toggle(id, value)} />
        </ul>
      </li>
    )
  }

  return (
    <div className="picker" ref={box}>
      <div className="chip-row" data-kind="apps" role="group" aria-label="Other planners">
        <span className="chip-label">Other apps</span>
        {apps.map((app) => (
          <button key={app} type="button" className="app-chip" data-app={app} aria-pressed={activeApp === app} onClick={() => chooseApp(app)}>
            <Logo source={app} />{SOURCES[app].name}
          </button>
        ))}
      </div>
      <div className="chip-row" data-kind="own" role="group" aria-label="Open Planner templates">
        <span className="chip-label">Open Planner</span>
        {PRESETS.map((preset) => (
          <button key={preset.id} type="button" aria-pressed={activePreset?.id === preset.id} onClick={() => chooseTemplate(preset.plugins)}>{preset.name}</button>
        ))}
        <button type="button" onClick={() => { setActiveApp(null); setPicked(new Map()) }}>Clear all</button>
      </div>
      <ul className="pick-grid app-ui">
        {SHOWN.map(card)}
        {all && rest.map((plugin) => card(plugin.id))}
      </ul>
      {!all && rest.length > 0 && <button type="button" className="more-plugins" onClick={() => setAll(true)}>Show all {SHOWN.length + rest.length} plugins</button>}
      <div className="cursor" ref={cursor} aria-hidden="true" data-show="false" data-click="false">
        <svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l15 9-7 1.8L9 20z" fill="#111" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /></svg>
      </div>
    </div>
  )
}

const stage = document.getElementById('stage')
if (stage) { stage.textContent = ''; createRoot(stage).render(<TemplateStage />) }
const grid = document.getElementById('plugin-grid')
if (grid) { grid.textContent = ''; createRoot(grid).render(<PluginGrid />) }

/* A live plugin file: edit the JSON and the planner's own validator and preview respond. */
const STUDY_WEEK = `{
  "format": "open-planner-plugin",
  "version": 1,
  "plugin": {
    "id": "study-week",
    "name": "Study week",
    "emoji": "📚",
    "description": "A reminder and a routine for exam week.",
    "cards": [
      { "title": "Exam week", "text": "Two hours of review before lunch." }
    ],
    "routines": [
      { "name": "Review block", "emoji": "📚", "todos": ["Flashcards", "Practice problems"] }
    ],
    "badges": [{ "match": "report", "badge": "📝" }]
  }
}`

/**
 * A recording of sharing a plugin: the cursor writes a plugin file, exports it, and a friend imports it.
 * The editor, validator, and preview are the app's own. Clicking anywhere stops the recording and hands the controls over.
 */
function PluginFileDemo() {
  const [source, setSource] = useState(templateSource)
  const [imported, setImported] = useState<PluginPack | null>(null)
  const [writing, setWriting] = useState(false)
  const result = useMemo(() => parsePackText(source), [source])
  const root = useRef<HTMLDivElement>(null)
  const cursor = useRef<HTMLDivElement>(null)
  const file = useRef<HTMLDivElement>(null)
  const latest = useRef(result)
  latest.current = result

  const save = () => {
    const text = result.ok ? packToFile(result.pack) : source
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const link = Object.assign(document.createElement('a'), { href: url, download: result.ok ? `${result.pack.id}.plugin.json` : 'open-planner-plugin-template.json' })
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const bring = () => { if (result.ok) setImported(result.pack) }
  const plain = useMemo(() => {
    const parsed = parsePackText(templateSource)
    return parsed.ok ? { ...parsed.pack, cards: [], routines: [], snippets: [], badges: [] } : null
  }, [])

  useEffect(() => {
    const element = root.current
    if (!element) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { const parsed = parsePackText(templateSource); if (parsed.ok) setImported(parsed.pack); return }
    let visible = false
    let alive = true
    const watcher = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting }, { threshold: 0.35 })
    watcher.observe(element)
    const stop = () => { alive = false; setWriting(false); if (cursor.current) cursor.current.dataset.show = 'false'; if (file.current) file.current.dataset.show = 'false' }
    element.addEventListener('pointerdown', stop)
    const point = (target: Element, dx = 0.5, dy = 0.5) => {
      const from = element.getBoundingClientRect()
      const box = target.getBoundingClientRect()
      return `translate(${box.left - from.left + box.width * dx}px, ${box.top - from.top + box.height * dy}px)`
    }
    const go = async (target: Element | null, dx = 0.5, dy = 0.5) => {
      const pointer = cursor.current
      if (!target || !pointer) return false
      pointer.style.transform = point(target, dx, dy)
      pointer.dataset.show = 'true'
      await sleep(820)
      if (!alive) return false
      pointer.dataset.click = 'false'
      void pointer.offsetWidth
      pointer.dataset.click = 'true'
      await sleep(160)
      return alive
    }
    void (async () => {
      while (alive) {
        while (alive && !visible) await sleep(400)
        if (!alive) return
        setImported(null)
        setSource('')
        await sleep(700)
        const editor = element.querySelector('textarea')
        if (!await go(editor, 0.3, 0.2)) return
        editor?.focus({ preventScroll: true })
        setWriting(true)
        for (let length = 0; length < STUDY_WEEK.length; length += 5) {
          if (!alive) return
          setSource(STUDY_WEEK.slice(0, length + 5))
          await sleep(26)
        }
        setSource(STUDY_WEEK)
        setWriting(false)
        await sleep(900)
        const exportButton = element.querySelector('[data-step="export"]')
        const importButton = element.querySelector('[data-step="import"]')
        if (!await go(exportButton)) return
        const chip = file.current
        if (!chip || !exportButton || !importButton) return
        chip.style.transition = 'none'
        chip.style.transform = point(exportButton, 0.5, 0.5)
        chip.dataset.show = 'true'
        void chip.offsetWidth
        chip.style.transition = ''
        await sleep(60)
        chip.style.transform = point(importButton, 0.5, 0.5)
        if (cursor.current) cursor.current.style.transform = point(importButton)
        await sleep(1100)
        chip.dataset.show = 'false'
        if (!alive) return
        await sleep(200)
        if (!await go(importButton)) return
        const parsed = latest.current
        if (parsed.ok) setImported(parsed.pack)
        await sleep(4200)
        if (cursor.current) cursor.current.dataset.show = 'false'
        await sleep(600)
      }
    })()
    return () => { alive = false; watcher.disconnect(); element.removeEventListener('pointerdown', stop) }
  }, [])

  return (
    <div className="make" ref={root}>
      <div className="make-editor">
        <div className="make-bar">
          <span><b>You</b>{result.ok ? `${result.pack.id}.plugin.json` : 'plugin.json'}</span>
          <button type="button" onClick={() => setSource(templateSource)} disabled={source === templateSource}>Reset</button>
          <button type="button" data-step="export" onClick={save}>Export</button>
        </div>
        <textarea aria-label="Plugin file" aria-invalid={!result.ok && !writing} aria-describedby="make-status" spellCheck={false} value={source} onChange={(event) => setSource(event.target.value)} />
        <div id="make-status" role="status" className="make-status" data-ok={result.ok} data-writing={writing}>
          {writing ? 'Writing…' : result.ok ? 'Valid plugin file.' : source ? result.errors[0] : 'Write a plugin file.'}
        </div>
      </div>
      <div className="make-preview app-ui">
        <div className="make-friend">
          <p className="make-label">A friend’s planner</p>
          <button type="button" data-step="import" onClick={bring} disabled={!result.ok}>Import plugin file</button>
        </div>
        {imported
          ? <PackPreview pack={imported} key={imported.id} />
          : plain && <div className="make-plain"><PackPreview pack={plain} key="plain" /></div>}
      </div>
      <div className="drag-ghost make-file" ref={file} aria-hidden="true" data-show="false">{result.ok ? `${result.pack.id}.plugin.json` : 'plugin.json'}</div>
      <div className="cursor" ref={cursor} aria-hidden="true" data-show="false" data-click="false">
        <svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l15 9-7 1.8L9 20z" fill="#111" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /></svg>
      </div>
    </div>
  )
}
const make = document.getElementById('make-demo')
if (make) { make.textContent = ''; createRoot(make).render(<PluginFileDemo />) }

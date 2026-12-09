import { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { PRESETS } from '../src/presets'
import { PLUGINS } from '../src/plugins/registry'
import { PluginCard } from '../src/previews/PluginCard'
import { PackPreview } from '../src/plugins/custom/PackPreview'
import { packToFile, parsePackText } from '../src/plugins/custom/pack'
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
// How long each template stays on screen, in seconds, and the page of the real planner that shows it off.
const SCRIPT: Record<string, { seconds: number; page: string | null }> = {
  simple: { seconds: 7, page: 'Planner' }, 'time-blocker': { seconds: 8, page: 'Calendar' }, student: { seconds: 8, page: 'Planner' },
  journal: { seconds: 7, page: 'Planner' }, projects: { seconds: 8, page: 'Board' }, ai: { seconds: 13, page: null },
}
type DemoWindow = Window & { __demoControl?: { applyPreset: (id: string) => void } }

function press(doc: Document, selector: string, text: string) {
  const target = [...doc.querySelectorAll<HTMLElement>(selector)].find((element) => element.textContent?.trim().startsWith(text))
  target?.click()
  return !!target
}

/** Drives the real planner in the frame: applies the template, then opens the page that shows it off. */
async function drive(frame: HTMLIFrameElement, id: string, alive: () => boolean) {
  const win = frame.contentWindow as DemoWindow | null
  const doc = frame.contentDocument
  if (!win?.__demoControl || !doc) return
  win.__demoControl.applyPreset(id)
  await sleep(300)
  if (!alive()) return
  const { page } = SCRIPT[id]
  win.scrollTo(0, 0)
  if (page) {
    press(doc, '.nav-item', page)
    win.scrollTo(0, 0)
    if (id === 'time-blocker') {
      // Let the auto-scheduler place the to-dos, then scroll down to the week it fills.
      await sleep(900)
      if (!alive()) return
      press(doc, 'button', 'Auto-schedule')
      await sleep(900)
      if (!alive()) return
      ;[...doc.querySelectorAll<HTMLElement>('button')].find((element) => element.textContent?.includes('Focus block'))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
    return
  }
  press(doc, 'button', 'New chat')
  await sleep(600)
  const box = doc.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message"]')
  if (!box || !alive()) return
  const setValue = Object.getOwnPropertyDescriptor((doc.defaultView as Window & typeof globalThis).HTMLTextAreaElement.prototype, 'value')!.set!
  for (let length = 1; length <= QUESTION.length && alive(); length++) {
    setValue.call(box, QUESTION.slice(0, length))
    box.dispatchEvent(new Event('input', { bubbles: true }))
    await sleep(34)
  }
  if (!alive()) return
  await sleep(250)
  box.form?.requestSubmit()
}

function TemplateStage() {
  const [index, setIndex] = useState(0)
  const [held, setHeld] = useState(false)
  const [ready, setReady] = useState(false)
  const [size, setSize] = useState({ w: 960, h: 600, s: 0.6 })
  const frame = useRef<HTMLIFrameElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const run = useRef(0)
  const preset = PRESETS[index]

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
    void drive(frame.current, preset.id, () => run.current === ticket)
  }, [ready, preset.id])

  return (
    <div className="stage" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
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
        <div className="stage-chrome" aria-hidden="true"><i /><i /><i /><span>Open Planner</span></div>
        <div className="live" ref={box} style={{ height: size.h * size.s }}>
          <iframe ref={frame} src="./app/?demo" title="The Open Planner app running with sample data" tabIndex={-1} aria-hidden="true"
            style={{ width: size.w, height: size.h, transform: `scale(${size.s})` }} />
        </div>
        {ready && <span key={`bar-${index}`} className="stage-progress" data-held={held} style={{ animationDuration: `${SCRIPT[preset.id].seconds}s` }}
          onAnimationEnd={() => setIndex((value) => (value + 1) % PRESETS.length)} aria-hidden="true" />}
      </div>
      <p className="stage-caption" aria-live="polite">
        <strong>{preset.name}.</strong> {preset.blurb}
      </p>
    </div>
  )
}

function PluginGrid() {
  const shown = useMemo(() => PLUGINS.filter((plugin) => PREVIEWS[plugin.id] && plugin.category !== 'Appearance'), [])
  const [on, setOn] = useState(() => new Set(PRESETS[2].plugins))
  const [all, setAll] = useState(false)
  const activePreset = PRESETS.find((preset) => preset.plugins.length === on.size && preset.plugins.every((id) => on.has(id)))

  useEffect(() => { document.documentElement.dataset.cardsReady = 'true' }, [])

  return (
    <div className="grid-demo">
      <div className="grid-presets" role="group" aria-label="Start from a template">
        {PRESETS.map((preset) => (
          <button key={preset.id} type="button" aria-pressed={activePreset?.id === preset.id} onClick={() => setOn(new Set(preset.plugins))}>{preset.name}</button>
        ))}
        <button type="button" onClick={() => setOn(new Set())}>Clear all</button>
      </div>
      <ul className="plugin-cards app-ui">
        {(all ? shown : shown.slice(0, 12)).map((plugin) => (
          <PluginCard key={plugin.id} plugin={plugin} on={on.has(plugin.id)}
            onToggle={(value) => setOn((previous) => { const next = new Set(previous); if (value) next.add(plugin.id); else next.delete(plugin.id); return next })} />
        ))}
      </ul>
      {!all && shown.length > 12 && <button type="button" className="more-plugins" onClick={() => setAll(true)}>Show all {shown.length} plugins</button>}
    </div>
  )
}

const stage = document.getElementById('stage')
if (stage) { stage.textContent = ''; createRoot(stage).render(<TemplateStage />) }
const grid = document.getElementById('plugin-grid')
if (grid) { grid.textContent = ''; createRoot(grid).render(<PluginGrid />) }

/* A live plugin file: edit the JSON and the planner's own validator and preview respond. */
function PluginFileDemo() {
  const [source, setSource] = useState(templateSource)
  const result = useMemo(() => parsePackText(source), [source])
  const save = () => {
    const text = result.ok ? packToFile(result.pack) : source
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const link = Object.assign(document.createElement('a'), { href: url, download: result.ok ? `${result.pack.id}.plugin.json` : 'open-planner-plugin-template.json' })
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <>
      <div className="make-editor">
        <div className="make-bar">
          <span>{result.ok ? `${result.pack.id}.plugin.json` : 'plugin.json'}</span>
          <button type="button" onClick={() => setSource(templateSource)} disabled={source === templateSource}>Reset</button>
          <button type="button" onClick={save}>Download</button>
        </div>
        <textarea aria-label="Plugin file" aria-invalid={!result.ok} aria-describedby="make-status" spellCheck={false} value={source} onChange={(event) => setSource(event.target.value)} />
        <div id="make-status" role="status" className="make-status" data-ok={result.ok}>
          {result.ok ? 'Valid plugin file.' : result.errors[0]}
        </div>
      </div>
      <div className="make-preview app-ui">
        <p className="make-label">What it adds</p>
        {result.ok ? <PackPreview pack={result.pack} key={result.pack.id} /> : <p className="make-empty">Fix the error to see the preview.</p>}
      </div>
    </>
  )
}
const make = document.getElementById('make-demo')
if (make) { make.textContent = ''; createRoot(make).render(<PluginFileDemo />) }

import { useState, type FC } from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import { pluginRegistry, setPluginEnabled, usePlanner } from './planner'
import { PluginBoundary } from './plugins/Slot'
import type { PlannerPlugin, PluginCategory } from './plugins/types'
import { useStored } from './storage'
import { Toggle } from './ui'

export const SETUP_KEY = 'open-planner:onboarded:v1'

type Step = { title: string; hint: string; categories: PluginCategory[]; configure?: boolean }

/** Plugin categories, grouped into screens. Steps with no plugins are skipped. */
const STEPS: Step[] = [
  { title: 'How do you like to plan?', hint: 'Pick a layout for your to-dos.', categories: ['Layout'] },
  { title: 'Planning', hint: 'Tools for deciding what to do and when.', categories: ['Planning'] },
  { title: 'Organizing', hint: 'Ways to sort to-dos and write notes.', categories: ['Organize', 'Notes'] },
  { title: 'Focus and reflection', hint: 'Stay on task and look back on your days.', categories: ['Focus & review'] },
  { title: 'Connections', hint: 'Bring in other calendars, issues, and your data.', categories: ['Integrations'] },
  { title: 'AI', hint: 'Let AI plan your day or break down big to-dos. Bring your own Anthropic or OpenRouter key.', categories: ['AI'], configure: true },
  { title: 'Appearance', hint: 'Make it yours.', categories: ['Appearance'], configure: true },
]

/** Optional first-run screens that walk through the plugins, a few at a time. */
export function Setup() {
  const [done, setDone] = useStored(SETUP_KEY, false)
  const [index, setIndex] = useState(-1)
  const { enabled } = usePlanner()
  const plugins = pluginRegistry()
  const steps = STEPS.map((step) => ({ ...step, plugins: plugins.filter((plugin) => step.categories.includes(plugin.category)) })).filter((step) => step.plugins.length)
  if (done) return null
  const on = new Set(enabled.map((plugin) => plugin.id))
  const finish = () => { setDone(true); setIndex(-1) }

  if (index < 0) {
    return (
      <div className="setup" role="dialog" aria-modal="true" aria-labelledby="setup-title">
        <div className="setup-body">
          <h1 id="setup-title">Set up your planner</h1>
          <p className="setup-hint">Everything beyond a to-do list is a plugin. Pick what you want now, or skip and start with the basics. You can change anything later in Settings.</p>
          <div className="setup-actions">
            <button type="button" className="button" onClick={finish}>Skip</button>
            <button type="button" className="button button-primary" onClick={() => setIndex(0)}>Start</button>
          </div>
        </div>
      </div>
    )
  }

  const step = steps[index]
  const last = index === steps.length - 1
  const settings = step.configure ? [...new Set(step.plugins.filter((plugin) => on.has(plugin.id) && plugin.Settings).map((plugin) => plugin.Settings!))] : []
  return (
    <div className="setup" role="dialog" aria-modal="true" aria-labelledby="setup-title">
      <div className="setup-body" key={index}>
        <p className="setup-progress" aria-label={`Step ${index + 1} of ${steps.length}`}>
          {steps.map((current, position) => <span key={current.title} data-done={position <= index} />)}
        </p>
        <h1 id="setup-title">{step.title}</h1>
        <p className="setup-hint">{step.hint}</p>
        {step.categories[0] === 'Layout'
          ? <LayoutChoice plugins={step.plugins} on={on} />
          : <ul className="plugin-list setup-list">{step.plugins.map((plugin) => <SetupRow key={plugin.id} plugin={plugin} active={on.has(plugin.id)} />)}</ul>}
        {settings.map((Settings: FC, position) => <div className="setup-settings" key={position}><PluginBoundary name="Settings"><Settings /></PluginBoundary></div>)}
        <div className="setup-actions">
          <button type="button" className="icon-button" aria-label="Back" onClick={() => setIndex(index - 1)}><ArrowLeft size={16} /></button>
          <button type="button" className="button setup-skip" onClick={finish}>Skip the rest</button>
          <button type="button" className="button button-primary" onClick={() => last ? finish() : setIndex(index + 1)}>{last ? 'Done' : 'Next'}</button>
        </div>
      </div>
    </div>
  )
}

function LayoutChoice({ plugins, on }: { plugins: PlannerPlugin[]; on: Set<string> }) {
  return (
    <div className="setup-choices" role="radiogroup" aria-label="Layout">
      {plugins.map((plugin) => (
        <button type="button" key={plugin.id} role="radio" aria-checked={on.has(plugin.id)} className="setup-choice" onClick={() => setPluginEnabled(plugin.id, true)}>
          <span className="setup-choice-emoji" aria-hidden="true">{plugin.emoji}</span>
          <strong>{plugin.name}</strong>
          <span>{plugin.description}</span>
          {on.has(plugin.id) && <Check size={16} className="setup-check" aria-hidden="true" />}
        </button>
      ))}
    </div>
  )
}

function SetupRow({ plugin, active }: { plugin: PlannerPlugin; active: boolean }) {
  return (
    <li className="plugin-row" data-on={active}>
      <div className="plugin-row-main">
        <span className="setup-emoji" aria-hidden="true">{plugin.emoji}</span>
        <div className="plugin-text">
          <strong>{plugin.name}</strong>
          <p>{plugin.description}</p>
          {plugin.privacy && <p className="plugin-privacy">{plugin.privacy}</p>}
        </div>
        <Toggle checked={active} label={`${active ? 'Turn off' : 'Turn on'} ${plugin.name}`} onChange={(value) => setPluginEnabled(plugin.id, value)} />
      </div>
    </li>
  )
}

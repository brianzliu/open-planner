import { useState, type FC } from 'react'
import { ArrowLeft } from 'lucide-react'
import { pluginRegistry, setPluginEnabled, usePlanner } from './planner'
import { PluginBoundary } from './plugins/Slot'
import type { PluginCategory } from './plugins/types'
import { PluginCard } from './previews/PluginCard'
import { useStored } from './storage'
import { Presets } from './PresetPicker'

export const SETUP_KEY = 'open-planner:onboarded:v1'

type Step = { title: string; hint: string; categories: PluginCategory[]; configure?: boolean }

/** Plugin categories, grouped into screens. Steps with no plugins are skipped. */
const STEPS: Step[] = [
  { title: 'How do you like to plan?', hint: 'Pick one layout for your to-dos.', categories: ['Layout'] },
  { title: 'Planning', hint: 'Pick the tools that decide what to do and when.', categories: ['Planning'] },
  { title: 'Organizing', hint: 'Ways to sort and size your to-dos.', categories: ['Organize'] },
  { title: 'Notes', hint: 'How you want to write.', categories: ['Notes'] },
  { title: 'Focus and reflection', hint: 'Stay on task and look back.', categories: ['Focus & review'] },
  { title: 'Connections', hint: 'Bring in other calendars, issues, and your data.', categories: ['Integrations'] },
  { title: 'AI', hint: 'Plan your day or break down big to-dos with your own Anthropic or OpenRouter key.', categories: ['AI'], configure: true },
  { title: 'Appearance', hint: 'Make it yours.', categories: ['Appearance'], configure: true },
]

/** Optional first-run screens that walk through the plugins, a few at a time, as cards with previews. */
export function Setup() {
  const [done, setDone] = useStored(SETUP_KEY, false)
  const [index, setIndex] = useState(-1)
  const { enabled } = usePlanner()
  const plugins = pluginRegistry()
  const steps = STEPS.map((step) => ({ ...step, plugins: plugins.filter((plugin) => step.categories.includes(plugin.category)) })).filter((step) => step.plugins.length)
  if (done) return null
  const on = new Set(enabled.map((plugin) => plugin.id))
  const names = new Map(plugins.map((plugin) => [plugin.id, plugin.name]))
  const finish = () => { setDone(true); setIndex(-1) }

  if (index < 0) {
    return (
      <div className="setup" role="dialog" aria-modal="true" aria-labelledby="setup-title">
        <div className="setup-body setup-welcome">
          <h1 id="setup-title">Set up your planner</h1>
          <p className="setup-hint">Pick a starting point. Everything is a plugin, so you can switch templates or fine-tune them any time in Settings.</p>
          <Presets />
          <div className="setup-actions">
            <button type="button" className="button setup-skip" onClick={() => setIndex(0)}>Customize each plugin</button>
            <button type="button" className="button button-primary" onClick={finish}>Done</button>
          </div>
        </div>
      </div>
    )
  }

  const step = steps[index]
  const last = index === steps.length - 1
  const radio = step.categories[0] === 'Layout'
  const settings = step.configure ? [...new Set(step.plugins.filter((plugin) => on.has(plugin.id) && plugin.Settings).map((plugin) => plugin.Settings!))] : []
  return (
    <div className="setup" role="dialog" aria-modal="true" aria-labelledby="setup-title">
      <div className="setup-body" key={index}>
        <p className="setup-progress" aria-label={`Step ${index + 1} of ${steps.length}`}>
          {steps.map((current, position) => <span key={current.title} data-done={position <= index} />)}
        </p>
        <h1 id="setup-title">{step.title}</h1>
        <p className="setup-hint">{step.hint}</p>
        <ul className="plugin-cards" role={radio ? 'radiogroup' : undefined} aria-label={step.title}>
          {step.plugins.map((plugin) => (
            <PluginCard key={plugin.id} plugin={plugin} radio={radio} on={on.has(plugin.id)}
              needs={plugin.requires?.map((id) => names.get(id)).join(', ')}
              onToggle={(value) => setPluginEnabled(plugin.id, value)} />
          ))}
        </ul>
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

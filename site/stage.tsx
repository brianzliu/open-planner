import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { PRESETS } from '../src/presets'
import { PLUGINS } from '../src/plugins/registry'
import { PluginCard } from '../src/previews/PluginCard'
import { PREVIEWS } from '../src/previews/previews'
import { TemplatePreview } from '../src/previews/templates'
import '../src/plugins.css'
import './app-tokens.css'

/*
 * The demos on this page are the planner's own components: the animated template scenes and plugin cards
 * from src/previews, driven by the real presets and plugin registry.
 */

const CYCLE_SECONDS = 7

function TemplateStage() {
  const [index, setIndex] = useState(0)
  const [held, setHeld] = useState(false)
  const preset = PRESETS[index]
  const names = useMemo(() => new Map(PLUGINS.map((plugin) => [plugin.id, plugin.name])), [])
  const extras = preset.plugins.filter((id) => !['daily-page', 'overview', 'note-tiles', 'rich-text'].includes(id)).slice(0, 4)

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
        <div className="stage-scene" key={preset.id}><TemplatePreview id={preset.id} /></div>
        <span key={`bar-${index}`} className="stage-progress" data-held={held} style={{ animationDuration: `${CYCLE_SECONDS}s` }}
          onAnimationEnd={() => setIndex((value) => (value + 1) % PRESETS.length)} aria-hidden="true" />
      </div>
      <p className="stage-caption" aria-live="polite">
        <strong>{preset.name}.</strong> {preset.blurb} Turns on {extras.map((id) => names.get(id) ?? id).join(', ')}, and more.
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

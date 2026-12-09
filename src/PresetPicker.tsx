import { useId, useState } from 'react'
import { Check } from 'lucide-react'
import { usePlanner } from './planner'
import { applyPreset, currentPreset, PRESETS, readFlags, writeFlags, type Preset } from './presets'
import { TemplatePreview } from './previews/templates'

/** Templates with previews in setup and an explicit Apply action in Settings. */
export function Presets({ compact = false, onPick }: { compact?: boolean; onPick?: (preset: Preset) => void }) {
  const { enabled } = usePlanner()
  const [undo, setUndo] = useState<{ name: string; flags: Record<string, boolean> } | null>(null)
  const [choice, setChoice] = useState<Preset | null>(null)
  const radioGroup = useId()
  const active = currentPreset(new Set(enabled.map((plugin) => plugin.id)))

  function pick(preset: Preset) {
    if (active?.id === preset.id) return
    setUndo({ name: preset.name, flags: readFlags() })
    applyPreset(preset)
    setChoice(null)
    onPick?.(preset)
  }

  return <>
    {compact ? <>
      <fieldset className="settings-template-options" aria-label="Choose a template">
        {PRESETS.map((preset) => {
          const current = active?.id === preset.id
          return (
            <label className="settings-row settings-template-row" key={preset.id}>
              <input type="radio" name={radioGroup} checked={(choice?.id ?? active?.id) === preset.id} onChange={() => setChoice(preset)} />
              <span className="settings-row-copy"><strong>{preset.name}</strong><span>{preset.blurb}</span></span>
              {current && <span className="settings-template-current">Current</span>}
            </label>
          )
        })}
      </fieldset>
      <button type="button" className="button button-primary settings-template-apply" disabled={!choice || choice.id === active?.id}
        onClick={() => { if (choice) pick(choice) }}>Apply template</button>
    </> : <ul className="preset-cards" role="radiogroup" aria-label="Templates">
      {PRESETS.map((preset) => {
        const selected = active?.id === preset.id
        return (
          <li key={preset.id}>
            <button type="button" role="radio" aria-checked={selected} className="preset-card" onClick={() => pick(preset)}>
              <TemplatePreview id={preset.id} />
              <span className="preset-text">
                <span className="preset-name"><strong>{preset.name}</strong>{selected && <span className="preset-check"><Check size={12} strokeWidth={3} /></span>}</span>
                <span className="preset-blurb">{preset.blurb}</span>
                <span className="preset-count">{new Set(preset.plugins).size} plugins</span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>}
    {!active && !undo && <p className="settings-note">You’re using your own mix of plugins.</p>}
    {undo && (
      <p className="settings-note" role="status">Switched to {undo.name}.{' '}
        <button type="button" className="link-button" onClick={() => { writeFlags(undo.flags); setUndo(null); setChoice(null) }}>Undo</button>
      </p>
    )}
  </>
}

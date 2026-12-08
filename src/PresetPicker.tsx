import { useState } from 'react'
import { Check } from 'lucide-react'
import { pluginRegistry, usePlanner } from './planner'
import { applyPreset, currentPreset, PRESETS, readFlags, writeFlags, type Preset } from './presets'

/** Template cards. Picking one switches the plugins over, with Undo. */
export function Presets({ onPick }: { onPick?: (preset: Preset) => void }) {
  const { enabled } = usePlanner()
  const [undo, setUndo] = useState<{ name: string; flags: Record<string, boolean> } | null>(null)
  const active = currentPreset(new Set(enabled.map((plugin) => plugin.id)))
  const plugins = new Map(pluginRegistry().map((plugin) => [plugin.id, plugin]))
  return <>
    <ul className="preset-cards" role="radiogroup" aria-label="Templates">
      {PRESETS.map((preset) => {
        const selected = active?.id === preset.id
        return (
          <li key={preset.id}>
            <button type="button" role="radio" aria-checked={selected} className="preset-card" onClick={() => {
              if (selected) return
              setUndo({ name: preset.name, flags: readFlags() })
              applyPreset(preset)
              onPick?.(preset)
            }}>
              <span className="preset-emoji" aria-hidden="true">{preset.emoji}</span>
              <strong>{preset.name}</strong>
              <span className="preset-blurb">{preset.blurb}</span>
              <span className="preset-plugins" aria-label={`${preset.plugins.length} plugins`}>
                {preset.plugins.map((id) => plugins.get(id)).filter((plugin) => plugin).map((plugin) => <span key={plugin!.id} title={plugin!.name}>{plugin!.emoji}</span>)}
              </span>
              {selected && <span className="preset-check"><Check size={12} strokeWidth={3} /></span>}
            </button>
          </li>
        )
      })}
    </ul>
    {!active && !undo && <p className="settings-note">You’re using your own mix of plugins.</p>}
    {undo && (
      <p className="settings-note" role="status">Switched to {undo.name}.{' '}
        <button type="button" className="link-button" onClick={() => { writeFlags(undo.flags); setUndo(null) }}>Undo</button>
      </p>
    )}
  </>
}

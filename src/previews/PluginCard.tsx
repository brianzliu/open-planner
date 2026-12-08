import { useId } from 'react'
import { Check, Lock, Settings2 } from 'lucide-react'
import type { PlannerPlugin } from '../plugins/types'
import { PluginPreview } from './previews'

/** A plugin as a card: an animated preview of what it does, its name, and whether it is on. Click to switch it. */
export function PluginCard({ plugin, on, onToggle, radio, needs, settingsOpen, onSettings }: {
  plugin: PlannerPlugin; on: boolean; onToggle: (on: boolean) => void; radio?: boolean
  needs?: string; settingsOpen?: boolean; onSettings?: () => void
}) {
  const describedBy = useId()
  return (
    <li className="plugin-card" data-on={on}>
      <button type="button" className="plugin-card-hit" role={radio ? 'radio' : 'switch'} aria-checked={on} aria-describedby={describedBy}
        title={plugin.description} onClick={() => onToggle(radio ? true : !on)}>
        <PluginPreview plugin={plugin} />
        <span className="plugin-card-foot">
          <span className="plugin-card-name">{plugin.name}</span>
          <span className="plugin-card-check" aria-hidden="true">{on && <Check size={12} strokeWidth={3} />}</span>
        </span>
      </button>
      <span id={describedBy} className="visually-hidden">{plugin.description}{needs ? ` Needs ${needs}.` : ''}</span>
      {(plugin.privacy || needs) && (
        <p className="plugin-card-note">{plugin.privacy ? <><Lock size={11} /> {plugin.privacy}</> : `Needs ${needs}`}</p>
      )}
      {onSettings && (
        <button type="button" className="icon-button plugin-card-gear" aria-label={`${plugin.name} settings`} aria-expanded={settingsOpen} title="Settings" onClick={onSettings}>
          <Settings2 size={14} />
        </button>
      )}
    </li>
  )
}

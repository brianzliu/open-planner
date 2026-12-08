import { useState } from 'react'
import { CircleAlert } from 'lucide-react'
import { pluginRegistry, setPluginEnabled, usePlanner } from '../planner'
import { PluginBoundary } from '../plugins/Slot'
import type { PluginCategory } from '../plugins/types'
import { SETUP_KEY } from '../Setup'
import { writeStored } from '../storage'
import { PluginCard } from '../previews/PluginCard'
import { PageHeader } from '../ui'

export const CATEGORIES: PluginCategory[] = ['Layout', 'Planning', 'Focus & review', 'Organize', 'Notes', 'Integrations', 'AI', 'Appearance']

/** Plugins, grouped by category, then Google Calendar. */
export function SettingsPage() {
  return <>
    <PageHeader title="Settings" actions={<button type="button" className="button" onClick={() => writeStored(SETUP_KEY, false)}>Run setup</button>} />
    <PluginList />
    <section className="settings-group" aria-labelledby="google-heading">
      <h2 id="google-heading">Google Calendar</h2>
      <GoogleSettings />
    </section>
  </>
}

function PluginList() {
  const { enabled } = usePlanner()
  const [open, setOpen] = useState<string | null>(null)
  const plugins = pluginRegistry()
  const on = new Set(enabled.map((plugin) => plugin.id))
  const names = new Map(plugins.map((plugin) => [plugin.id, plugin.name]))
  return <>
    {CATEGORIES.map((category) => {
      const group = plugins.filter((plugin) => plugin.category === category)
      if (!group.length) return null
      const expanded = group.find((plugin) => plugin.id === open && on.has(plugin.id) && plugin.Settings)
      const Settings = expanded?.Settings
      return (
        <section className="settings-group" key={category} aria-labelledby={`category-${category}`}>
          <h2 id={`category-${category}`}>{category}</h2>
          <ul className="plugin-cards" role={category === 'Layout' ? 'radiogroup' : undefined} aria-labelledby={`category-${category}`}>
            {group.map((plugin) => {
              const active = on.has(plugin.id)
              return (
                <PluginCard key={plugin.id} plugin={plugin} on={active} radio={category === 'Layout'}
                  needs={plugin.requires?.map((id) => names.get(id)).join(', ')}
                  onToggle={(value) => setPluginEnabled(plugin.id, value)}
                  settingsOpen={expanded?.id === plugin.id}
                  onSettings={active && plugin.Settings ? () => setOpen(open === plugin.id ? null : plugin.id) : undefined} />
              )
            })}
          </ul>
          {expanded && Settings && (
            <div className="plugin-settings-panel">
              <h3>{expanded.name}</h3>
              <PluginBoundary name={expanded.name}><Settings /></PluginBoundary>
            </div>
          )}
        </section>
      )
    })}
  </>
}

export function GoogleSettings() {
  const { google, clientId, setClientId } = usePlanner()
  return <div className="settings-form">
    <label className="field">OAuth client ID
      <input autoComplete="off" spellCheck={false} placeholder="…apps.googleusercontent.com" value={clientId}
        disabled={google.connected || google.connecting} onChange={(event) => setClientId(event.target.value)} />
    </label>
    <p className="field-help">Register this site’s address in your Google Cloud project. <a href="https://developers.google.com/workspace/calendar/api/quickstart/js#authorize_credentials_for_a_web_application" target="_blank" rel="noreferrer">Setup guide</a></p>
    {google.error && <p role="status" className="notice"><CircleAlert size={16} />{google.error}</p>}
    <div>{google.connected
      ? <button className="button button-outline" onClick={() => void google.disconnect()}>Disconnect</button>
      : <button className="button button-primary" disabled={!clientId.trim() || google.connecting} onClick={() => void google.connect()}>{google.connecting ? 'Connecting…' : 'Connect'}</button>}</div>
  </div>
}

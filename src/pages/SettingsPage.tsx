import { useState } from 'react'
import { ChevronDown, ChevronRight, CircleAlert } from 'lucide-react'
import { pluginRegistry, setPluginEnabled, usePlanner } from '../planner'
import { PluginBoundary } from '../plugins/Slot'
import type { PluginCategory } from '../plugins/types'
import { SETUP_KEY } from '../Setup'
import { writeStored } from '../storage'
import { PageHeader, Toggle } from '../ui'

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
      return (
        <section className="settings-group" key={category} aria-labelledby={`category-${category}`}>
          <h2 id={`category-${category}`}>{category}</h2>
          <ul className="plugin-list">
            {group.map((plugin) => {
              const active = on.has(plugin.id)
              const Settings = active ? plugin.Settings : undefined
              const expanded = open === plugin.id && !!Settings
              const needs = plugin.requires?.map((id) => names.get(id)).join(', ')
              return (
                <li key={plugin.id} className="plugin-row" data-on={active}>
                  <div className="plugin-row-main">
                    {Settings
                      ? <button type="button" className="icon-button" aria-label={`${expanded ? 'Hide' : 'Show'} ${plugin.name} settings`} aria-expanded={expanded} onClick={() => setOpen(expanded ? null : plugin.id)}>{expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</button>
                      : <span className="icon-spacer" />}
                    <div className="plugin-text">
                      <strong>{plugin.name}</strong>
                      <p>{plugin.description}{needs ? ` Needs ${needs}.` : ''}</p>
                      {plugin.privacy && <p className="plugin-privacy">{plugin.privacy}</p>}
                    </div>
                    <Toggle checked={active} label={`${active ? 'Turn off' : 'Turn on'} ${plugin.name}`} onChange={(value) => setPluginEnabled(plugin.id, value)} />
                  </div>
                  {expanded && Settings && <div className="plugin-settings"><PluginBoundary name={plugin.name}><Settings /></PluginBoundary></div>}
                </li>
              )
            })}
          </ul>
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

import { useId, useRef, useState } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { enabledPlugins, pluginRegistry, setPluginEnabled, usePlanner } from '../planner'
import { PluginBoundary } from '../plugins/Slot'
import type { PlannerPlugin, PluginCategory } from '../plugins/types'
import { Toggle } from '../ui'

const CATEGORIES = ['Layout', 'Planning', 'Focus & review', 'Organize', 'Notes', 'Integrations', 'AI'] as const satisfies readonly PluginCategory[]
type PluginView = 'enabled' | 'all' | typeof CATEGORIES[number]

export function PluginBrowser({ initialView = 'enabled' }: { initialView?: PluginView }) {
  const { enabled } = usePlanner()
  const [view, setView] = useState<PluginView>(initialView)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const viewControl = useRef<HTMLSelectElement>(null)
  const layoutGroup = useId()
  const plugins = pluginRegistry()
  const on = new Set(enabled.map((plugin) => plugin.id))
  const names = new Map(plugins.map((plugin) => [plugin.id, plugin.name]))
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const displayView = terms.length ? 'all' : view
  const visible = plugins.filter((plugin) => {
    if (plugin.category === 'Appearance') return false
    if (displayView === 'enabled' && !on.has(plugin.id)) return false
    if (displayView !== 'all' && displayView !== 'enabled' && plugin.category !== displayView) return false
    const text = `${plugin.name} ${plugin.category} ${plugin.description}`.toLowerCase()
    return terms.every((term) => text.includes(term))
  })

  function toggle(plugin: PlannerPlugin, checked: boolean) {
    setPluginEnabled(plugin.id, checked)
    const next = new Set(enabledPlugins().map((item) => item.id))
    const related = plugins.filter((item) => item.id !== plugin.id && on.has(item.id) !== next.has(item.id))
    setMessage(related.map((item) => `${item.name} also turned ${next.has(item.id) ? 'on' : 'off'}.`).join(' '))
    if (open && !next.has(open)) setOpen(null)
    if (displayView === 'enabled' && !checked) viewControl.current?.focus()
  }

  return <>
    <div className="settings-plugin-toolbar">
      <label className="settings-plugin-search">
        <Search size={15} aria-hidden="true" />
        <input type="search" aria-label="Search all plugins" placeholder="Search all plugins" value={query}
          onChange={(event) => { setQuery(event.target.value); setMessage('') }} />
      </label>
      <select aria-label="Show plugins" ref={viewControl} value={displayView} onChange={(event) => {
        setView(event.target.value as PluginView)
        setQuery('')
        setMessage('')
        setOpen(null)
      }}>
        <option value="enabled">Enabled plugins</option>
        <option value="all">All plugins</option>
        <optgroup label="By category">
          {CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
        </optgroup>
      </select>
    </div>
    <p className="settings-plugin-message" role="status">
      {message || (terms.length ? `${visible.length} ${visible.length === 1 ? 'plugin' : 'plugins'} found` : '')}
    </p>
    {CATEGORIES.map((category) => {
      const group = visible.filter((plugin) => plugin.category === category)
      if (!group.length) return null
      return (
        <section key={category} className="settings-plugin-group">
          <h3>{category}</h3>
          <ul className="settings-rows">
            {group.map((plugin) => {
              const active = on.has(plugin.id)
              const Settings = plugin.Settings
              const expanded = active && open === plugin.id && !!Settings
              const nameId = `settings-plugin-${plugin.id}`
              const panelId = `${nameId}-options`
              const requires = plugin.requires?.map((id) => names.get(id) ?? id).join(', ')
              const replaces = !active && category !== 'Layout' && enabled.filter((item) =>
                plugin.conflicts?.includes(item.id) || item.conflicts?.includes(plugin.id)).map((item) => item.name).join(', ')
              return (
                <li key={plugin.id}>
                  <div className="settings-row settings-plugin-row">
                    <div className="settings-row-copy">
                      <strong id={nameId}>{plugin.name}</strong>
                      <p>{plugin.description}</p>
                      {requires && <p>Requires {requires}.</p>}
                      {replaces && <p>Turns off {replaces}.</p>}
                      {plugin.custom && <p>Plugin file{plugin.custom.author ? ` by ${plugin.custom.author}` : ''}. It adds no code and sends nothing off this device.</p>}
                      {plugin.privacy && <p>{plugin.privacy}</p>}
                      {active && Settings && (
                        <button type="button" className="button settings-configure" aria-label={`Configure ${plugin.name}`}
                          aria-expanded={expanded} aria-controls={expanded ? panelId : undefined}
                          onClick={() => setOpen(expanded ? null : plugin.id)}>
                          Configure <ChevronDown size={13} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    {category === 'Layout'
                      ? <input className="settings-layout-radio" type="radio" name={layoutGroup} aria-labelledby={nameId} checked={active} onChange={() => toggle(plugin, true)} />
                      : <Toggle checked={active} label={plugin.name} onChange={(checked) => toggle(plugin, checked)} />}
                  </div>
                  {expanded && Settings && (
                    <div className="settings-plugin-options" id={panelId}>
                      <PluginBoundary name={plugin.name}><Settings /></PluginBoundary>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )
    })}
    {!visible.length && (
      <div className="settings-empty">
        <p>{terms.length ? 'No plugins match your search.' : 'No plugins are enabled.'}</p>
        {!terms.length && <button type="button" className="button button-outline" onClick={() => setView('all')}>Browse plugins</button>}
      </div>
    )}
  </>
}

import { useState } from 'react'
import { Puzzle, Settings2, ShieldAlert } from 'lucide-react'
import { pluginRegistry, setPluginEnabled, usePlanner } from '../planner'
import { PluginBoundary } from '../plugins/Slot'
import type { PluginCategory } from '../plugins/types'
import { PageHeader, Property, Toggle } from '../ui'

const CATEGORIES: PluginCategory[] = ['Layout', 'Planning', 'Focus & review', 'Organize', 'Notes', 'Integrations', 'AI', 'Appearance']

export function PluginsPage() {
  const { enabled } = usePlanner()
  const [configuring, setConfiguring] = useState<string | null>(null)
  const plugins = pluginRegistry()
  const on = new Set(enabled.map((plugin) => plugin.id))
  const names = new Map(plugins.map((plugin) => [plugin.id, plugin.name]))
  return (
    <>
      <PageHeader pageId="plugins" emoji="🧩" title="Plugins" description="Shape the planner around how you work. Plugins keep their data in this browser unless a card says otherwise.">
        <Property icon={<Puzzle size={15} />} label="Installed">{on.size} of {plugins.length}</Property>
      </PageHeader>
      {CATEGORIES.map((category) => {
        const group = plugins.filter((plugin) => plugin.category === category)
        if (!group.length) return null
        return (
          <section className="plugin-section" key={category} aria-labelledby={`plugins-${category}`}>
            <h2 id={`plugins-${category}`}>{category}</h2>
            {category === 'Layout' && <p className="plugin-section-hint">Choose one layout for your to-dos. Both work with every other plugin.</p>}
            <div className="plugin-grid">
              {group.map((plugin) => {
                const active = on.has(plugin.id)
                const Settings = plugin.Settings
                return (
                  <article className="plugin-card" data-on={active} key={plugin.id}>
                    <header>
                      <span className="plugin-emoji" aria-hidden="true">{plugin.emoji}</span>
                      <h3>{plugin.name}</h3>
                      <Toggle checked={active} label={`${active ? 'Disable' : 'Enable'} ${plugin.name}`} onChange={(value) => setPluginEnabled(plugin.id, value)} />
                    </header>
                    <p>{plugin.description}</p>
                    {(plugin.requires?.length || plugin.conflicts?.length) ? (
                      <p className="plugin-meta">
                        {plugin.requires?.length ? <>Needs {plugin.requires.map((id) => names.get(id)).join(', ')}. </> : null}
                        {plugin.conflicts?.length ? <>Replaces {plugin.conflicts.map((id) => names.get(id)).join(', ')}.</> : null}
                      </p>
                    ) : null}
                    {plugin.privacy && <p className="plugin-privacy"><ShieldAlert size={13} /> {plugin.privacy}</p>}
                    {active && Settings && (
                      <button type="button" className="button plugin-configure" aria-expanded={configuring === plugin.id}
                        onClick={() => setConfiguring(configuring === plugin.id ? null : plugin.id)}><Settings2 size={14} /> Configure</button>
                    )}
                    {active && Settings && configuring === plugin.id && (
                      <div className="plugin-settings"><PluginBoundary name={plugin.name}><Settings /></PluginBoundary></div>
                    )}
                  </article>
                )
              })}
            </div>
          </section>
        )
      })}
    </>
  )
}

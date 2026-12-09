import { useState } from 'react'
import { Copy, Download, FileDown, Pencil, Plus, Trash2, Upload } from 'lucide-react'
import { downloadFile } from '../model'
import { KEYS, PLUGIN_MAKER_ID, setPluginEnabled } from '../planner'
import { writeStored } from '../storage'
import { askConfirm } from '../ui'
import { usePacks } from './custom/compile'
import { PackPreview } from './custom/PackPreview'
import { packPluginId, packToFile, parsePackText, type PluginPack } from './custom/pack'
import templateSource from './custom/template.json?raw'
import type { PlannerPlugin } from './types'

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`

/** What a plugin file adds, in words, so it can be reviewed before it is installed. */
export function describePack(pack: PluginPack) {
  return [
    pack.cards.length && plural(pack.cards.length, 'day card'),
    pack.snippets.length && plural(pack.snippets.length, 'slash command'),
    pack.routines.length && plural(pack.routines.length, 'to-do routine'),
    pack.badges.length && plural(pack.badges.length, 'to-do badge'),
  ].filter(Boolean).join(', ')
}

type Draft = { source: string; editing?: string }

function PluginMakerSettings() {
  const [packs, setPacks] = usePacks()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [message, setMessage] = useState('')
  const [justInstalled, setJustInstalled] = useState<PluginPack | null>(null)
  const result = draft ? parsePackText(draft.source) : null

  async function install() {
    if (!draft || !result?.ok) return
    const { pack } = result
    const existing = packs.some((item) => item.id === pack.id)
    if (existing && draft.editing !== pack.id) {
      if (!await askConfirm({ title: `Replace “${pack.name}”?`, body: 'A plugin with this id is already installed. Installing this file replaces it.', action: 'Replace', danger: true })) return
    }
    setPacks((previous) => existing
      ? previous.map((item) => item.id === pack.id ? pack : item)
      : [...previous, pack])
    setDraft(null)
    setJustInstalled(pack)
    setMessage(draft.editing === pack.id ? `Saved changes to ${pack.name}.` : `Installed ${pack.name}.`)
  }

  async function remove(pack: PluginPack) {
    if (!await askConfirm({ title: `Remove “${pack.name}”?`, body: 'This removes the plugin from this browser. Your to-dos and notes are not changed. Export it first if you want to keep a copy.', action: 'Remove', danger: true })) return
    writeStored<Record<string, boolean>>(KEYS.plugins, ({ [packPluginId(pack.id)]: _removed, ...rest }) => rest, {})
    setPacks((previous) => previous.filter((item) => item.id !== pack.id))
    setJustInstalled(null)
    setMessage(`Removed ${pack.name}.`)
  }

  async function copy(pack: PluginPack) {
    try {
      await navigator.clipboard.writeText(packToFile(pack))
      setMessage(`Copied ${pack.name} as JSON. Paste it into a message or a Gist to share it.`)
    } catch {
      setMessage('Could not copy. Use Export to save a file instead.')
    }
  }

  async function readFile(file: File | undefined) {
    if (!file) return
    if (file.size > 200_000) { setMessage('That file is too large to be a plugin file.'); return }
    setJustInstalled(null)
    setMessage('')
    setDraft({ source: await file.text() })
  }

  if (draft && result) {
    return (
      <div className="maker">
        <label className="field">{draft.editing ? 'Edit plugin file' : 'Plugin file (JSON)'}
          <textarea className="maker-source" rows={16} spellCheck={false} value={draft.source}
            aria-invalid={!result.ok} aria-describedby="maker-status"
            onChange={(event) => setDraft({ ...draft, source: event.target.value })} />
        </label>
        <div id="maker-status" className="maker-status" role="status">
          {result.ok
            ? <p className="field-help"><strong>{result.pack.emoji} {result.pack.name}</strong> adds {describePack(result.pack)}. Plugin files contain no code. They can only add the pieces listed here.</p>
            : <ul className="maker-errors">{result.errors.slice(0, 6).map((error) => <li key={error}>{error}</li>)}{result.errors.length > 6 && <li>and {result.errors.length - 6} more.</li>}</ul>}
        </div>
        {result.ok && <PackPreview pack={result.pack} key={result.pack.id} />}
        <div className="button-row">
          <button type="button" className="button button-primary" disabled={!result.ok} onClick={() => void install()}>{draft.editing ? 'Save changes' : 'Install plugin'}</button>
          <button type="button" className="button" onClick={() => setDraft(null)}>Cancel</button>
          {!draft.editing && <button type="button" className="button" onClick={() => setDraft({ source: templateSource })}>Start from the template</button>}
        </div>
      </div>
    )
  }

  return (
    <div className="maker">
      <p className="field-help">Plugin files are small JSON files that add day cards, slash commands, to-do routines, and badges. They contain no code, so you can share and import them safely. <a href="https://github.com/brianzliu/open-planner/blob/main/docs/PLUGIN-PACKS.md" target="_blank" rel="noreferrer">Plugin file guide</a></p>
      {packs.length > 0 && (
        <ul className="maker-list">
          {packs.map((pack) => (
            <li key={pack.id}>
              <span className="maker-emoji" aria-hidden="true">{pack.emoji}</span>
              <div>
                <strong>{pack.name}</strong>
                <p className="field-help">{[pack.author && `by ${pack.author}`, pack.version && `v${pack.version}`, describePack(pack)].filter(Boolean).join(' · ')}</p>
              </div>
              <div className="button-row">
                <button type="button" className="icon-button" aria-label={`Edit ${pack.name}`} title="Edit" onClick={() => { setMessage(''); setJustInstalled(null); setDraft({ source: packToFile(pack), editing: pack.id }) }}><Pencil size={14} /></button>
                <button type="button" className="icon-button" aria-label={`Export ${pack.name}`} title="Export to a file" onClick={() => downloadFile(`${pack.id}.plugin.json`, packToFile(pack), 'application/json')}><Download size={14} /></button>
                <button type="button" className="icon-button" aria-label={`Copy ${pack.name} as JSON`} title="Copy as JSON" onClick={() => void copy(pack)}><Copy size={14} /></button>
                <button type="button" className="icon-button" aria-label={`Remove ${pack.name}`} title="Remove" onClick={() => void remove(pack)}><Trash2 size={14} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="button-row">
        <button type="button" className="button button-outline" onClick={() => { setMessage(''); setJustInstalled(null); setDraft({ source: templateSource }) }}><Plus size={14} /> New plugin</button>
        <label className="button button-outline file-button"><Upload size={14} /> Import a file
          <input type="file" accept="application/json,.json" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; void readFile(file) }} />
        </label>
        <button type="button" className="button button-outline" onClick={() => downloadFile('open-planner-plugin-template.json', templateSource, 'application/json')}><FileDown size={14} /> Download the template</button>
      </div>
      {message && (
        <p className="field-help" role="status">
          {message}
          {justInstalled && <> <button type="button" className="link-button" onClick={() => { setPluginEnabled(packPluginId(justInstalled.id), true); setMessage(`${justInstalled.name} is on.`); setJustInstalled(null) }}>Turn it on</button></>}
        </p>
      )}
      {!message && packs.length > 0 && <p className="field-help">Installed plugins appear in the plugin list under their category. Turn them on there.</p>}
    </div>
  )
}

export const pluginMaker: PlannerPlugin = {
  id: PLUGIN_MAKER_ID,
  name: 'Plugin files',
  emoji: '🧩',
  category: 'Integrations',
  description: 'Write your own plugin, or import and export plugin files to share with other people.',
  independentOfPresets: true,
  Settings: PluginMakerSettings,
}

import { useEffect, useState } from 'react'
import { ArrowLeft, Blocks, CalendarDays, Check, ChevronDown, ChevronRight, CircleAlert, Copy, ExternalLink, Settings2 } from 'lucide-react'
import { isDesktop } from '../desktop'
import { preloadGoogle } from '../google'
import { pluginRegistry, setPluginEnabled, usePlanner } from '../planner'
import { PluginBoundary, Slot } from '../plugins/Slot'
import type { PluginCategory } from '../plugins/types'
import { Presets } from '../PresetPicker'
import { SETUP_KEY } from '../Setup'
import { writeStored } from '../storage'
import { PluginCard } from '../previews/PluginCard'
import { comboFor, comboParts, isUsableCombo, useBindings, useCombo, type ShortcutDef } from '../shortcuts'
import { Dialog, PageHeader } from '../ui'

export const CATEGORIES: PluginCategory[] = ['Layout', 'Planning', 'Focus & review', 'Organize', 'Notes', 'Integrations', 'AI', 'Appearance']

/** Templates first, then a way into the individual plugins, then connections. Plugins get their own page. */
export function SettingsPage() {
  const { enabled, route, navigate } = usePlanner()
  const configurable = enabled.filter((plugin) => plugin.category !== 'Appearance').length
  if (route.param === 'plugins') return <>
    <button type="button" className="back-link" onClick={() => navigate('settings')}><ArrowLeft size={15} /> Settings</button>
    <PageHeader title="Plugins" subtitle={`${configurable} on`} />
    <p className="settings-lead">Turn on what you need. Each card shows what the plugin adds; the gear opens its options.</p>
    <PluginList />
  </>
  return <>
    <PageHeader title="Settings" actions={<button type="button" className="button" onClick={() => writeStored(SETUP_KEY, false)}>Run setup</button>} />
    <section className="settings-group" aria-labelledby="templates-heading">
      <h2 id="templates-heading">Start from a template</h2>
      <Presets />
      <button type="button" className="integration-row settings-link" onClick={() => navigate('settings', 'plugins')}>
        <span className="integration-icon"><Blocks size={18} /></span>
        <span className="integration-text">
          <strong>Customize plugins</strong>
          <span>{configurable} on · Turn individual features on or off</span>
        </span>
        <ChevronRight size={16} className="settings-link-chevron" />
      </button>
    </section>
    <ShortcutSettings />
    <section className="settings-group" aria-labelledby="connections-heading">
      <h2 id="connections-heading">Connections</h2>
      <GoogleSettings />
      <Slot name="ConnectionSettings" />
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
        <div className="settings-subgroup" key={category}>
          <h3 id={`category-${category}`}>{category}</h3>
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
        </div>
      )
    })}
  </>
}

/** One row: status and a Connect button. The client ID and how to get one live in a dialog. */
export function GoogleSettings() {
  const { google, clientId } = usePlanner()
  const [dialog, setDialog] = useState(false)
  const count = google.calendars.length
  return <>
    <div className="integration-row">
      <span className="integration-icon"><CalendarDays size={18} /></span>
      <span className="integration-text">
        <strong>Google Calendar</strong>
        <span>{google.connected ? `Connected · ${count} calendar${count === 1 ? '' : 's'}` : google.connecting ? 'Connecting…' : 'See and edit your Google events here'}</span>
      </span>
      {!google.connected && !google.connecting && clientId.trim() && (
        <button type="button" className="icon-button" aria-label="Google OAuth client settings" title="Google OAuth client settings" onClick={() => setDialog(true)}><Settings2 size={15} /></button>
      )}
      {google.connected
        ? <button type="button" className="button" onClick={() => void google.disconnect()}>Disconnect</button>
        : google.connecting && isDesktop
          ? <button type="button" className="button" onClick={google.cancelConnect}>Cancel sign-in</button>
          : <button type="button" className="button" disabled={google.connecting} onClick={() => clientId.trim() ? void google.connect() : setDialog(true)}>Connect</button>}
    </div>
    {google.error && !dialog && <p role="status" className="notice"><CircleAlert size={16} />{google.error}</p>}
    {dialog && <GoogleDialog onClose={() => setDialog(false)} />}
  </>
}

const STEPS: { title: string; body: string; link?: [string, string] }[] = [
  { title: 'Create a Google Cloud project', body: 'Sign in with the Google account whose calendar you want, and create a project. Any name works.', link: ['Open Google Cloud', 'https://console.cloud.google.com/projectcreate'] },
  { title: 'Turn on the Google Calendar API', body: 'With the project selected, enable the Google Calendar API.', link: ['Enable the API', 'https://console.cloud.google.com/apis/library/calendar-json.googleapis.com'] },
  { title: 'Set up the consent screen', body: 'Under Google Auth Platform, give the app a name and your email. In Audience, keep it External and add yourself as a test user.', link: ['Open Google Auth Platform', 'https://console.cloud.google.com/auth/overview'] },
  {
    title: 'Create an OAuth client',
    body: isDesktop ? 'In Clients, create a client of type Desktop app.' : 'In Clients, create a client of type Web application. Under Authorized JavaScript origins, add this address.',
    link: ['Open Clients', 'https://console.cloud.google.com/auth/clients'],
  },
  {
    title: 'Enter your client credentials',
    body: isDesktop ? 'Download the client JSON and copy its client ID and client secret into the fields above.' : 'Copy the Client ID, which ends in .apps.googleusercontent.com.',
  },
]

function GoogleDialog({ onClose }: { onClose: () => void }) {
  const { google, clientId, setClientId } = usePlanner()
  const [value, setValue] = useState(clientId)
  const [secret, setSecret] = useState('')
  const [guide, setGuide] = useState(!clientId.trim())
  const [copied, setCopied] = useState(false)
  const valid = value.trim().endsWith('.apps.googleusercontent.com')
  const canConnect = valid && !google.connecting && (!isDesktop || !!secret.trim() || value.trim() === clientId)
  useEffect(() => { void preloadGoogle().catch(() => {}) }, [])
  useEffect(() => { if (google.connected) onClose() }, [google.connected, onClose])

  function connect() {
    if (!canConnect) return
    setClientId(value.trim())
    void google.connect(value.trim(), secret.trim())
  }

  function close() {
    if (isDesktop && google.connecting) google.cancelConnect()
    onClose()
  }

  return (
    <Dialog title="Connect Google Calendar" onClose={close} footer={<>
      <button type="button" className="button" onClick={close}>Cancel</button>
      <button type="button" className="button button-primary" disabled={!canConnect} onClick={connect}>{google.connecting ? 'Connecting…' : 'Connect'}</button>
    </>}>
      <p className="dialog-lead">{isDesktop
        ? 'Use a Desktop app OAuth client from your Google Cloud project. Open Planner will open your default browser for sign-in.'
        : 'Open Planner needs a client ID from your Google Cloud project.'}</p>
      <label className="field">Client ID
        <input data-autofocus autoComplete="off" spellCheck={false} placeholder="1234…apps.googleusercontent.com" value={value} disabled={google.connecting}
          onChange={(event) => setValue(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') connect() }} />
      </label>
      {isDesktop && <label className="field">Client secret
        <input type="password" autoComplete="off" spellCheck={false} value={secret} disabled={google.connecting}
          onChange={(event) => setSecret(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') connect() }} />
      </label>}
      {value.trim() && !valid && <p className="field-help">A client ID ends in .apps.googleusercontent.com.</p>}
      {isDesktop && google.connecting && <p role="status" className="field-help">Finish signing in through your browser.</p>}
      {google.error && <p role="status" className="notice"><CircleAlert size={16} />{google.error}</p>}
      <button type="button" className="settings-disclosure dialog-disclosure" aria-expanded={guide} onClick={() => setGuide(!guide)}>
        {guide ? <ChevronDown size={15} /> : <ChevronRight size={15} />} How to get a client ID
      </button>
      {guide && (
        <ol className="setup-guide">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <span className="setup-guide-number">{index + 1}</span>
              <div>
                <strong>{step.title}</strong>
                <p>{step.body}</p>
                {index === 3 && !isDesktop && (
                  <button type="button" className="setup-guide-origin" onClick={() => { void navigator.clipboard?.writeText(location.origin); setCopied(true) }}>
                    <code>{location.origin}</code>{copied ? <Check size={13} /> : <Copy size={13} />}
                  </button>
                )}
                {step.link && <a href={step.link[1]} target="_blank" rel="noreferrer">{step.link[0]} <ExternalLink size={12} /></a>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </Dialog>
  )
}

/** Keyboard shortcuts from the plugins that are on. Click one, then press the keys you want. */
function ShortcutSettings() {
  const { enabled } = usePlanner()
  const { custom, setCustom } = useBindings()
  const shortcuts = enabled.flatMap((plugin) => plugin.shortcuts ?? [])
  const [recording, setRecording] = useState<string | null>(null)
  const [problem, setProblem] = useState('')
  const bound = (shortcut: ShortcutDef) => custom[shortcut.id] ?? shortcut.default

  useEffect(() => {
    if (!recording) return
    function onKey(event: KeyboardEvent) {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') { setRecording(null); setProblem(''); return }
      const combo = comboFor(event)
      if (!combo) return
      if (!isUsableCombo(combo)) { setProblem('Include ⌘, Ctrl or Alt so it doesn’t interfere with typing.'); return }
      const clash = shortcuts.find((other) => other.id !== recording && bound(other) === combo)
      if (clash) { setProblem(`That’s already used for “${clash.label}”.`); return }
      const target = shortcuts.find((shortcut) => shortcut.id === recording)!
      setCustom((previous) => {
        const next = { ...previous }
        if (combo === target.default) delete next[target.id]
        else next[target.id] = combo
        return next
      })
      setRecording(null)
      setProblem('')
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  })

  if (!shortcuts.length) return null
  return (
    <section className="settings-group" aria-labelledby="shortcuts-heading">
      <h2 id="shortcuts-heading">Shortcuts</h2>
      <ul className="shortcut-list">
        {shortcuts.map((shortcut) => <ShortcutRow key={shortcut.id} shortcut={shortcut} recording={recording === shortcut.id}
          onRecord={() => { setProblem(''); setRecording(recording === shortcut.id ? null : shortcut.id) }}
          onReset={() => setCustom((previous) => { const next = { ...previous }; delete next[shortcut.id]; return next })} />)}
      </ul>
      {problem && <p className="field-help" role="status">{problem}</p>}
    </section>
  )
}

function ShortcutRow({ shortcut, recording, onRecord, onReset }: { shortcut: ShortcutDef; recording: boolean; onRecord: () => void; onReset: () => void }) {
  const combo = useCombo(shortcut)
  return (
    <li className="shortcut-row">
      <span>{shortcut.label}</span>
      {combo !== shortcut.default && !recording && <button type="button" className="link-button" onClick={onReset}>Reset</button>}
      <button type="button" className="shortcut-keys" data-recording={recording} aria-label={`${shortcut.label} shortcut: ${comboParts(combo).join(' ')}. Change`} onClick={onRecord}>
        {recording ? <span className="shortcut-hint">Press keys…</span> : comboParts(combo).map((part, index) => <kbd key={index}>{part}</kbd>)}
      </button>
    </li>
  )
}

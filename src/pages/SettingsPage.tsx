import { useEffect, useRef, useState } from 'react'
import { Blocks, CalendarDays, Check, ChevronDown, ChevronRight, CircleAlert, Copy, ExternalLink, Keyboard, Layers, Palette, Plug, Settings2 } from 'lucide-react'
import { isDesktop } from '../desktop'
import { preloadGoogle } from '../google'
import { pluginRegistry, setPluginEnabled, usePlanner } from '../planner'
import { PluginBoundary, Slot } from '../plugins/Slot'
import { Presets } from '../PresetPicker'
import { SETUP_KEY } from '../Setup'
import { writeStored } from '../storage'
import { comboFor, comboParts, isUsableCombo, useBindings, useCombo, type ShortcutDef } from '../shortcuts'
import { Dialog, PageHeader, Toggle } from '../ui'
import { PluginBrowser } from './PluginBrowser'
import './settings.css'

const SECTIONS = [
  { id: 'appearance', label: 'Appearance', Icon: Palette },
  { id: 'plugins', label: 'Plugins', Icon: Blocks },
  { id: 'templates', label: 'Templates', Icon: Layers },
  { id: 'connections', label: 'Connections', Icon: Plug },
  { id: 'shortcuts', label: 'Shortcuts', Icon: Keyboard },
] as const
const INTEGRATION_PLUGINS = 'plugins/integrations'

export function SettingsPage() {
  const { route, navigate } = usePlanner()
  const integrations = route.param === INTEGRATION_PLUGINS
  const id = integrations ? 'plugins' : route.param
  const section = SECTIONS.find((item) => item.id === id) ?? SECTIONS[0]
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => { heading.current?.focus() }, [route.param])

  return (
    <div className="settings-page">
      <PageHeader title="Settings" />
      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings sections">
          {SECTIONS.map(({ id, label, Icon }) => (
            <button key={id} type="button" aria-current={section.id === id ? 'page' : undefined}
              onClick={() => navigate('settings', id)}>
              <Icon size={15} strokeWidth={1.75} aria-hidden="true" />{label}
            </button>
          ))}
        </nav>
        <section className="settings-panel" aria-labelledby="settings-panel-title">
          <h2 id="settings-panel-title" tabIndex={-1} ref={heading}>{section.label}</h2>
          {section.id === 'appearance' && <AppearanceSettings />}
          {section.id === 'plugins' && <PluginBrowser key={integrations ? 'integrations' : 'plugins'} initialView={integrations ? 'Integrations' : 'enabled'} />}
          {section.id === 'templates' && <TemplateSettings />}
          {section.id === 'connections' && <ConnectionSettings />}
          {section.id === 'shortcuts' && <ShortcutSettings />}
        </section>
      </div>
    </div>
  )
}

function AppearanceSettings() {
  const { enabled } = usePlanner()
  return <div className="settings-appearance">
    {pluginRegistry().filter((plugin) => plugin.category === 'Appearance').map((plugin) => {
      const active = enabled.includes(plugin)
      const Settings = plugin.Settings
      return (
        <section className="settings-appearance-group" key={plugin.id} aria-labelledby={`appearance-${plugin.id}`}>
          <div className="settings-row">
            <div className="settings-row-copy">
              <h3 id={`appearance-${plugin.id}`}>{plugin.name}</h3>
              {!active && <p>{plugin.description}</p>}
            </div>
            <Toggle checked={active} label={plugin.name} onChange={(value) => setPluginEnabled(plugin.id, value)} />
          </div>
          {active && Settings && (
            <div className="settings-appearance-options"><PluginBoundary name={plugin.name}><Settings /></PluginBoundary></div>
          )}
        </section>
      )
    })}
  </div>
}

function TemplateSettings() {
  return <>
    <p className="settings-panel-description">Applying a template switches your planner to that set of plugins.</p>
    <Presets compact />
    <div className="settings-row settings-setup-row">
      <div className="settings-row-copy">
        <h3>Guided setup</h3>
        <p>Walk through the planner options step by step.</p>
      </div>
      <button type="button" className="button button-outline" onClick={() => writeStored(SETUP_KEY, false)}>Run setup</button>
    </div>
  </>
}

function ConnectionSettings() {
  const { navigate } = usePlanner()
  return <div className="settings-connections">
    <GoogleSettings />
    <Slot name="ConnectionSettings" />
    <button type="button" className="settings-row settings-integration-link" onClick={() => navigate('settings', INTEGRATION_PLUGINS)}>
      <span className="settings-row-copy">
        <strong>Integration plugins</strong>
        <span>More calendars, issue trackers, and import and export tools.</span>
      </span>
      <ChevronRight size={15} aria-hidden="true" />
    </button>
  </div>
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

  if (!shortcuts.length) return <p className="settings-empty">Shortcuts appear here when you enable a plugin that provides them.</p>
  return (
    <>
      <p className="settings-panel-description">Choose a shortcut to record a new key combination.</p>
      <ul className="shortcut-list">
        {shortcuts.map((shortcut) => <ShortcutRow key={shortcut.id} shortcut={shortcut} recording={recording === shortcut.id}
          onRecord={() => { setProblem(''); setRecording(recording === shortcut.id ? null : shortcut.id) }}
          onReset={() => setCustom((previous) => { const next = { ...previous }; delete next[shortcut.id]; return next })} />)}
      </ul>
      {problem && <p className="field-help" role="status">{problem}</p>}
    </>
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

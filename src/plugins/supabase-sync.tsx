import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react'
import { Database } from 'lucide-react'
import { downloadFile } from '../model'
import { usePluginData } from '../planner'
import { askConfirm, Dialog } from '../ui'
import setupSql from '../../supabase/migrations/20261209000000_open_planner_sync.sql?raw'
import type { PlannerPlugin } from './types'
import type { Connection, Project } from './supabase-sync/client'
import { SYNC_ID } from './supabase-sync/workspace'

const PROJECT_KEY = 'project-api-key'
const CAPACITY_MESSAGE = 'This Open Planner project is full. Use your own Supabase project or continue in this browser.'
const WEB_SYNC = window.isSecureContext && /^https?:$/.test(location.protocol)

function projectFrom(url: string, key: string): Project {
  const address = new URL(url.trim())
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(address.hostname)
  if ((address.protocol !== 'https:' && !(local && address.protocol === 'http:'))
    || address.username || address.password || address.pathname !== '/' || address.search || address.hash) {
    throw new Error('Enter the Supabase project URL, such as https://your-project.supabase.co.')
  }
  key = key.trim()
  const legacyPayload = key.split('.')[1]
  let legacyAnon = false
  if (legacyPayload && key.split('.').length === 3) {
    try { legacyAnon = JSON.parse(atob(legacyPayload.replace(/-/g, '+').replace(/_/g, '/'))).role === 'anon' } catch { /* Use a publishable key. */ }
  }
  if (!/^sb_publishable_[\w-]+$/.test(key) && !legacyAnon) {
    throw new Error('Enter your publishable key (or legacy anon key) from Supabase.')
  }
  return { url: address.origin, key }
}

const deploymentUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const deploymentKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
let hosted: Project | null = null
let hostedError = ''
if (deploymentUrl || deploymentKey) {
  try { hosted = projectFrom(deploymentUrl ?? '', deploymentKey ?? '') }
  catch { hostedError = 'The hosted Supabase project is configured incorrectly. You can connect your own project.' }
}

type ConnectionState = { connection?: Connection; error?: string }
const EMPTY_CONNECTION: ConnectionState = {}
let current = EMPTY_CONNECTION
const listeners = new Set<() => void>()

function publish(next: ConnectionState) {
  current = next
  listeners.forEach((listener) => listener())
}

function useConnection() {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }, () => current)
}

function SupabaseBackground() {
  const [project] = usePluginData<Project | null>(SYNC_ID, PROJECT_KEY, null)
  const target = project ?? hosted

  useEffect(() => {
    if (!target || !WEB_SYNC) return
    let active = true
    let dispose: (() => void) | undefined
    void import('./supabase-sync/client').then(({ connectProject }) => {
      if (active) dispose = connectProject(target, (connection) => publish({ connection }))
    }).catch(() => {
      if (active) publish({ error: 'Could not initialize Supabase. Reload and try again.' })
    })
    return () => { active = false; dispose?.(); publish(EMPTY_CONNECTION) }
  }, [target])

  return null
}

function ProjectForm({ initial, onSave }: { initial: Project | null; onSave: (project: Project) => void }) {
  const [url, setUrl] = useState(initial?.url ?? '')
  const [key, setKey] = useState(initial?.key ?? '')
  const [error, setError] = useState('')
  function save(event: FormEvent) {
    event.preventDefault()
    setError('')
    try { onSave(projectFrom(url, key)) }
    catch (problem) { setError(problem instanceof TypeError ? 'Enter your Supabase project URL.' : (problem as Error).message) }
  }

  return <form className="supabase-fields" onSubmit={save}>
    <details>
      <summary>Set up a Supabase project</summary>
      <ol>
        <li>Create a Free project in the <a href="https://supabase.com/dashboard/new" target="_blank" rel="noreferrer">Supabase dashboard</a>.</li>
        <li>Download the setup SQL, paste it into the project’s SQL Editor, and run it.</li>
        <li>In Authentication → Hooks, enable <strong>Before User Created</strong> with <code>public.open_planner_before_signup</code>.</li>
        <li>In Authentication → URL Configuration, add <code>{redirectUrl()}</code> to the redirect URLs. Enable the Email provider.</li>
        <li>Copy the project URL and its publishable key from the project’s Connect dialog.</li>
      </ol>
      <button type="button" className="button button-outline" onClick={() => downloadFile('open-planner-supabase.sql', setupSql, 'text/plain')}>Download setup SQL</button>
    </details>
    <label className="field">Project URL
      <input type="url" required placeholder="https://your-project.supabase.co" value={url} onChange={(event) => setUrl(event.target.value)} />
    </label>
    <label className="field">Publishable key
      <input type="password" required autoComplete="off" value={key} onChange={(event) => setKey(event.target.value)} />
    </label>
    {error && <p className="notice" role="alert">{error}</p>}
    <div className="button-row"><button className="button button-primary">Use this project</button></div>
  </form>
}

const redirectUrl = () => new URL(import.meta.env.BASE_URL, location.href).href

function AccountForm({ connection }: { connection: Connection }) {
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  function switchMode(value: typeof mode) {
    setPassword('')
    setMessage('')
    setError('')
    setMode(value)
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    setMessage('')
    setError('')
    setBusy(true)
    const { auth } = connection.client
    try {
      if (mode === 'signup') {
        const { data, error } = await auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: redirectUrl() } })
        if (error) {
          if (error.message.includes('This Open Planner project is full')) throw new Error(CAPACITY_MESSAGE)
          if (error.code === 'unexpected_failure' && /database error saving new user/i.test(error.message)) {
            throw new Error('This Supabase project couldn’t register another account. Try again, use your own project, or continue in this browser.')
          }
          throw error
        }
        setPassword('')
        if (!data.session) setMessage('Check your email for a confirmation link, then sign in.')
      } else if (mode === 'reset') {
        const { error } = await auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectUrl() })
        if (error) throw error
        setMessage('If an account exists for this address, look for a password reset link in your email.')
      } else {
        const { error } = await auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not reach Supabase. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return <form className="supabase-fields" onSubmit={(event) => void submit(event)}>
    <label className="field">Email
      <input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
    </label>
    {mode !== 'reset' && <label className="field">Account password
      <input type="password" minLength={mode === 'signup' ? 6 : undefined} required
        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
        value={password} onChange={(event) => setPassword(event.target.value)} />
    </label>}
    {message && <p className="field-help" role="status">{message}</p>}
    {error && <p className="notice" role="alert">{error}</p>}
    <div className="button-row">
      <button type="submit" className="button button-primary" disabled={busy}>
        {busy ? 'Working…' : { signin: 'Sign in', signup: 'Create account', reset: 'Send reset email' }[mode]}
      </button>
      {mode !== 'signin' && <button type="button" className="button" disabled={busy} onClick={() => switchMode('signin')}>Sign in</button>}
      {mode === 'signin' && <>
        <button type="button" className="button" disabled={busy} onClick={() => switchMode('signup')}>Create account</button>
        <button type="button" className="button" disabled={busy} onClick={() => switchMode('reset')}>Forgot password?</button>
      </>}
    </div>
  </form>
}

function UnlockForm({ connection }: { connection: Connection }) {
  const [passphrase, setPassphrase] = useState('')
  const [verify, setVerify] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const creating = connection.status.revision === null
  const busy = connection.status.phase === 'checking'
  if (busy && !submitted) return <p role="status" className="field-help">Checking your cloud planner…</p>

  return <form className="supabase-fields" onSubmit={(event) => {
    event.preventDefault()
    if (creating && passphrase !== verify) return
    setSubmitted(true)
    void connection.sync?.unlock(passphrase)
    setPassphrase('')
    setVerify('')
  }}>
    <p className="field-help">{creating
      ? 'Choose a unique passphrase of at least 12 characters. Save it somewhere safe. It encrypts this planner, and resetting your account password can’t recover it.'
      : 'Enter the workspace passphrase to decrypt your cloud planner in this tab.'}</p>
    <label className="field">Workspace passphrase
      <input type="password" required minLength={creating ? 12 : undefined} autoComplete={creating ? 'new-password' : 'off'} value={passphrase}
        onChange={(event) => setPassphrase(event.target.value)} />
    </label>
    {creating && <label className="field">Confirm workspace passphrase
      <input type="password" required autoComplete="new-password" value={verify} onChange={(event) => setVerify(event.target.value)} />
    </label>}
    {creating && verify && passphrase !== verify && <p className="field-help">The passphrases must match.</p>}
    <div className="button-row"><button className="button button-primary" disabled={busy || (creating && passphrase !== verify)}>
      {busy ? 'Unlocking…' : creating ? 'Set passphrase' : 'Unlock cloud planner'}
    </button></div>
  </form>
}

function WorkspaceSettings({ connection }: { connection: Connection }) {
  const { client, session, status, sync } = connection
  const [signOutError, setSignOutError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const needsChoice = status.phase === 'unlinked' || status.phase === 'conflict'

  async function choose(action: 'upload' | 'download') {
    if (action === 'download' || status.revision) {
      const useCloud = action === 'download'
      if (!await askConfirm({
        title: useCloud ? 'Replace this browser’s planner?' : 'Replace the cloud planner?',
        body: useCloud ? 'The encrypted cloud copy will replace the planner and chats in this browser.' : 'The planner and chats in this browser will replace the encrypted cloud copy.',
        action: useCloud ? 'Use cloud copy' : 'Use browser copy',
        danger: true,
      })) return
    }
    await sync?.run(action, status.revision)
  }

  return <div className="supabase-fields">
    <p className="field-help">Signed in as {session?.user.email}. The planner stays in this browser when you sign out. Use a separate browser profile on a shared device.</p>
    {status.message && <p role={status.phase === 'error' || status.phase === 'locked' ? 'alert' : 'status'} className="notice">{status.message}</p>}
    {(status.phase === 'checking' || status.phase === 'locked') && <UnlockForm connection={connection} />}
    {status.phase === 'syncing' && <p className="field-help" role="status">Syncing encrypted planner…</p>}
    {status.phase === 'synced' && <p className="field-help" role="status">Encrypted sync is on in this tab.</p>}
    {needsChoice && <>
      {status.phase === 'unlinked' && <p className="field-help">{status.revision
        ? 'Choose the planner to use on this browser. Future changes will sync while the tab is unlocked.'
        : 'Sync the planner and chats in this browser to start an encrypted cloud copy.'}</p>}
      <div className="button-row">
        <button type="button" className="button button-primary" onClick={() => void choose('upload')}>
          {status.revision ? 'Use browser copy' : 'Sync this browser'}
        </button>
        {status.revision && <button type="button" className="button button-outline" onClick={() => void choose('download')}>Use cloud copy</button>}
      </div>
    </>}
    {signOutError && <p className="notice" role="alert">{signOutError}</p>}
    <div className="button-row">
      {(status.phase === 'synced' || status.phase === 'error') && (
        <button type="button" className="button button-outline" onClick={() => void sync?.run()}>Sync now</button>
      )}
      <button type="button" className="button" disabled={signingOut} onClick={async () => {
        setSignOutError('')
        setSigningOut(true)
        try {
          const { error } = await client.auth.signOut({ scope: 'local' })
          if (error) throw error
        } catch (error) {
          setSignOutError(error instanceof Error ? error.message : 'Could not sign out. Try again.')
        } finally {
          setSigningOut(false)
        }
      }}>Sign out</button>
    </div>
  </div>
}

function SupabaseSettings() {
  const [project, setProject] = usePluginData<Project | null>(SYNC_ID, PROJECT_KEY, null)
  const [editing, setEditing] = useState(!(project ?? hosted))
  const { connection, error } = useConnection()
  const target = project ?? hosted
  const switchProject = (next: Project | null) => { setProject(next); setEditing(false) }

  if (!WEB_SYNC) return <p className="field-help">Open the web app over HTTPS or localhost to set up encrypted sync.</p>

  return <div className="supabase-fields">
    <p className="field-help">Sync to-dos, notes, local events, chats, attachments, and plugin data. Your browser encrypts the contents before sending them to Supabase.</p>
    {hostedError && <p className="notice" role="status">{hostedError}</p>}
    {target && !editing && <p className="field-help">{project ? `Your Supabase project · ${project.url}` : 'Hosted Open Planner project'}</p>}
    {connection?.session ? <WorkspaceSettings connection={connection} /> : editing || !target
      ? <ProjectForm initial={project} onSave={switchProject} />
      : connection ? <AccountForm key={target.url} connection={connection} />
        : error ? <p role="alert" className="notice">{error}</p> : <p role="status" className="field-help">Loading Supabase…</p>}
    {!connection?.session && <div className="button-row">
      {target && !editing && <button type="button" className="button button-outline" onClick={() => setEditing(true)}>
        {project ? 'Edit project' : 'Use your own Supabase project'}
      </button>}
      {target && editing && <button type="button" className="button" onClick={() => setEditing(false)}>Cancel</button>}
      {project && <button type="button" className="button" onClick={() => switchProject(null)}>{hosted ? 'Use hosted project' : 'Remove project'}</button>}
    </div>}
  </div>
}

function SupabaseConnection() {
  const { connection } = useConnection()
  const [open, setOpen] = useState(false)
  const synced = connection?.status.phase === 'synced'
  return <>
    <div className="integration-row">
      <span className="integration-icon"><Database size={18} /></span>
      <span className="integration-text">
        <strong>Supabase sync</strong>
        <span>{synced ? 'Encrypted sync is on' : connection?.session ? 'Signed in · Open to check sync' : 'Sync your planner and chats'}</span>
      </span>
      <button type="button" className="button" onClick={() => setOpen(true)}>{connection?.session ? 'Manage' : 'Connect'}</button>
    </div>
    {open && <Dialog title="Supabase sync" onClose={() => setOpen(false)}><SupabaseSettings /></Dialog>}
  </>
}

function RecoveryDialog() {
  const { connection } = useConnection()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!connection?.recovering) return null

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!connection) return
    setBusy(true)
    setError('')
    try {
      const { error } = await connection.client.auth.updateUser({ password })
      if (error) throw error
      setPassword('')
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not update your password. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return <Dialog title="Set a new account password" onClose={() => { if (!busy) void connection.client.auth.signOut({ scope: 'local' }) }}>
    <form className="supabase-fields" onSubmit={(event) => void submit(event)}>
      <label className="field">New account password
        <input type="password" autoComplete="new-password" minLength={6} required value={password} onChange={(event) => setPassword(event.target.value)} />
      </label>
      {error && <p className="notice" role="alert">{error}</p>}
      <div className="button-row"><button className="button button-primary" disabled={busy}>Update password</button></div>
    </form>
  </Dialog>
}

export const supabaseSync: PlannerPlugin = {
  id: SYNC_ID,
  name: 'Supabase sync',
  emoji: '☁️',
  category: 'Integrations',
  defaultEnabled: true,
  independentOfPresets: true,
  description: 'Sync your encrypted planner, chats, and attachments to hosted Supabase or a project you own.',
  privacy: 'Sends your account details and encrypted planner, chat history, and attachments to the selected Supabase project.',
  Background: SupabaseBackground,
  Overlay: RecoveryDialog,
  Settings: SupabaseSettings,
  ConnectionSettings: SupabaseConnection,
}

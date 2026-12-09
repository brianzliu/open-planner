import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { readPluginData, writePluginData } from '../../planner'
import { watchStored } from '../../storage'
import { createWorkspaceCipher, type EncryptedWorkspace, type WorkspaceCipher } from './encryption'
import { browserWorkspace, filesForUpload, isWorkspaceKey, prepareCloudFiles, replaceBrowserWorkspace, SYNC_ID, workspaceFingerprint } from './workspace'

export type Project = { url: string; key: string }
type Remote = { revision: string; planner_data: EncryptedWorkspace; file_ids: string[] }
type Manifest = { salt: string; file_ids: string[] }
type Saved = { revision: string; fingerprint: string }
type Binding = { project: string; account: string; saved: Saved | null; pending?: Saved }
type SyncPhase = 'checking' | 'locked' | 'unlinked' | 'syncing' | 'synced' | 'conflict' | 'error'
type Action = 'auto' | 'upload' | 'download'
export type SyncStatus = { phase: SyncPhase; revision?: string | null; message?: string }
const BINDING_KEY = 'sync-state-secret'
const POLL_MS = 60_000

const messageOf = (error: unknown) => error instanceof Error ? error.message : 'Could not reach Supabase. Your changes are in this browser.'

function rpcError(error: { code: string; message: string }, status: number) {
  if (error.code === 'PT409') return new Error('The cloud planner changed. Sync again to review the latest version.')
  if (error.code === 'PT413') return new Error('Your cloud planner is full. Remove some data or ask your project owner to raise the limit.')
  if (error.code === 'PT507' || error.code === '53100' || error.code === '25006' || status === 507) {
    return new Error('This Supabase project is out of storage. Your changes are in this browser.')
  }
  if (status === 413) return new Error('This update is too large to send at once. Sync smaller groups of attachments.')
  if (error.code === 'PGRST202') return new Error('Run the Open Planner SQL migration in this Supabase project, then try again.')
  if (status === 401 || status === 403) return new Error('Your Supabase session expired. Sign in again to sync.')
  return new Error('Cloud sync failed. Your changes are in this browser. Try again or check your Supabase project.')
}

function createWorkspaceSync(client: SupabaseClient, project: Project, session: () => Session | null, account: string, publish: (status: SyncStatus) => void) {
  const stop = new AbortController()
  const { signal } = stop
  let cipher: WorkspaceCipher | undefined
  let running = false
  let timer: number | undefined
  let status: SyncStatus = { phase: 'checking' }

  function show(next: SyncStatus) {
    if (signal.aborted) return
    status = next
    publish(next)
  }

  function binding() {
    const saved = readPluginData<Binding | null>(SYNC_ID, BINDING_KEY, null)
    return saved?.project === project.url && saved.account === account ? saved : null
  }

  function remember(saved: Saved | null, pending?: Saved) {
    writePluginData<Binding>(SYNC_ID, BINDING_KEY, { project: project.url, account, saved, pending })
  }

  async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
    signal.throwIfAborted()
    const current = session()
    if (!current || current.user.id !== account) throw new Error('Sign in again to sync your planner.')
    // Keep an in-flight request bound to the account that initiated it.
    const response = await client.rpc(name, args)
      .setHeader('Authorization', `Bearer ${current.access_token}`).abortSignal(signal)
    signal.throwIfAborted()
    if (response.error) throw rpcError(response.error, response.status)
    return response.data as T
  }

  async function run(action: Action = 'auto', reviewed?: string | null) {
    if (running || signal.aborted) return
    if (!cipher && action === 'auto' && status.phase === 'locked') return
    running = true
    let revision: string | null | undefined
    try {
      const work = async () => {
        revision = await call<string | null>('open_planner_workspace_revision')
        if (!cipher) { show({ phase: 'locked', revision }); return }

        const previous = binding()
        let saved = previous?.saved
        if (previous?.pending && previous.pending.revision === revision) {
          saved = previous.pending
          remember(saved)
        }

        if (action !== 'auto' && revision !== reviewed) {
          show({ phase: saved ? 'conflict' : 'unlinked', revision, message: 'The cloud planner changed. Review it before choosing a copy.' })
          return
        }
        if (action === 'auto' && !saved) { show({ phase: 'unlinked', revision }); return }

        const data = browserWorkspace()
        const fingerprint = await workspaceFingerprint(data)
        const localChanged = fingerprint !== saved?.fingerprint
        const remoteChanged = revision !== saved?.revision
        if (action === 'auto') {
          if (!localChanged && !remoteChanged) { show({ phase: 'synced', revision }); return }
          if (remoteChanged && (localChanged || !revision)) {
            show({ phase: 'conflict', revision, message: 'Your browser and cloud copies have different changes. Choose which copy to keep.' })
            return
          }
        }

        show({ phase: 'syncing', revision })
        if (action === 'download' || (action === 'auto' && remoteChanged)) {
          const remote = await call<Remote | null>('open_planner_read_workspace')
          if (!remote || remote.revision !== revision) throw new Error('The cloud planner changed. Try syncing again.')
          if (remote.planner_data.salt !== cipher.salt) {
            cipher = undefined
            show({ phase: 'locked', revision, message: 'The cloud workspace changed. Unlock it with its current passphrase.' })
            return
          }
          const activeCipher = cipher
          const workspace = await activeCipher.open(remote.planner_data)
          await prepareCloudFiles(workspace, remote.file_ids, async (file) => {
            const contents = await call<string | null>('open_planner_read_attachment', { file_id: file.id })
            if (contents === null) throw new Error('A cloud attachment changed. Try syncing again.')
            return activeCipher.openFile(contents, file.id, file.type)
          }, signal)
          signal.throwIfAborted()
          if (JSON.stringify(browserWorkspace()) !== JSON.stringify(data)) {
            show({ phase: 'conflict', revision, message: 'You made changes while the cloud copy was downloading. Choose which copy to keep.' })
            return
          }
          replaceBrowserWorkspace(workspace)
          remember({ revision: remote.revision, fingerprint: await workspaceFingerprint(browserWorkspace()) })
        } else {
          const manifest = revision ? await call<Manifest | null>('open_planner_file_manifest', { expected_revision: revision }) : null
          if (revision && !manifest) throw new Error('The cloud planner changed. Try syncing again.')
          if (manifest && manifest.salt !== cipher.salt) {
            cipher = undefined
            show({ phase: 'locked', revision, message: 'The cloud workspace changed. Unlock it with its current passphrase.' })
            return
          }
          const files = await filesForUpload(data, manifest?.file_ids ?? [], cipher.sealFile, signal)
          const snapshot = await cipher.seal(data)
          signal.throwIfAborted()
          const pending = previous?.pending?.fingerprint === fingerprint && previous.pending.revision !== revision
            ? previous.pending : { revision: crypto.randomUUID(), fingerprint }
          // A first-time link becomes active only once its upload has committed.
          remember(saved ?? null, pending)
          revision = await call<string>('open_planner_save_workspace', {
            expected_revision: revision, next_revision: pending.revision,
            snapshot, file_ids: files.ids, new_files: files.newFiles,
          })
          remember({ revision, fingerprint })
        }
        show({ phase: 'synced', revision })
      }

      if (navigator.locks) await navigator.locks.request('open-planner:supabase-sync', { signal }, work)
      else await work()
    } catch (error) {
      show({ phase: 'error', revision, message: messageOf(error) })
    } finally {
      running = false
    }
  }

  async function unlock(passphrase: string) {
    if (running || signal.aborted) return
    running = true
    const last = status
    show({ ...last, phase: 'checking', message: undefined })
    try {
      const remote = await call<Remote | null>('open_planner_read_workspace')
      if (Boolean(last.revision) !== Boolean(remote)) {
        show({ phase: 'locked', revision: remote?.revision ?? null, message: 'The cloud planner changed. Review its passphrase settings.' })
        return
      }
      const candidate = await createWorkspaceCipher(passphrase, account, remote?.planner_data.salt)
      if (remote) await candidate.open(remote.planner_data)
      signal.throwIfAborted()
      cipher = candidate
    } catch (error) {
      show({ phase: 'locked', revision: last.revision, message: messageOf(error) })
    } finally {
      running = false
      if (cipher) void run()
    }
  }

  function queueSync() {
    if (timer !== undefined) return
    timer = window.setTimeout(() => {
      timer = undefined
      if (running) queueSync()
      else void run()
    }, 4_000)
  }
  const unwatch = watchStored((key) => {
    if (cipher && isWorkspaceKey(key) && binding()?.saved) queueSync()
  })
  const refresh = () => {
    if (status.phase === 'unlinked' || status.phase === 'conflict') return
    if (document.visibilityState === 'visible' && navigator.onLine) void run()
  }
  const interval = window.setInterval(refresh, POLL_MS)
  window.addEventListener('online', refresh)
  document.addEventListener('visibilitychange', refresh)
  void run()

  return {
    run, unlock,
    dispose() {
      stop.abort()
      unwatch()
      window.clearTimeout(timer)
      window.clearInterval(interval)
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', refresh)
    },
  }
}

type WorkspaceSync = ReturnType<typeof createWorkspaceSync>
export type Connection = {
  client: SupabaseClient
  session: Session | null
  recovering: boolean
  sync: WorkspaceSync | null
  status: SyncStatus
}

export function connectProject(project: Project, publish: (connection: Connection) => void) {
  const client = createClient(project.url, project.key, {
    auth: { storageKey: `open-planner:plugin:${SYNC_ID}:auth-token:${project.url}`, flowType: 'pkce' },
  })
  let session: Session | null = null
  let recovering = false
  let sync: WorkspaceSync | null = null
  let status: SyncStatus = { phase: 'checking' }
  const emit = () => publish({ client, session, recovering, sync, status })

  const { data: { subscription } } = client.auth.onAuthStateChange((event, next) => {
    const previousId = session?.user.id
    session = next
    if (event === 'PASSWORD_RECOVERY') recovering = true
    if (event === 'USER_UPDATED' || !next) recovering = false
    if (!next || recovering || previousId !== next.user.id || !sync) {
      sync?.dispose()
      status = { phase: 'checking' }
      // Start outside the Auth callback so any SDK calls can acquire the Auth lock.
      sync = null
      if (next && !recovering) queueMicrotask(() => {
        if (disposed || session?.user.id !== next.user.id || recovering || sync) return
        sync = createWorkspaceSync(client, project, () => session, next.user.id, (nextStatus) => {
          status = nextStatus
          emit()
        })
        emit()
      })
    }
    emit()
  })
  let disposed = false
  return () => {
    disposed = true
    sync?.dispose()
    subscription.unsubscribe()
    void client.auth.dispose()
  }
}

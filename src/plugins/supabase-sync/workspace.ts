import { KEYS } from '../../planner'
import { getStorageError, isSecretKey, plannerKeys, readStored, restoreStored, STORAGE_PREFIX } from '../../storage'
import type { Chat } from '../ai-chat'
import { getFile, putFiles, type Attachment } from '../chat-files'

export const SYNC_ID = 'supabase-sync'
const PLUGIN_PREFIX = `${STORAGE_PREFIX}plugin:${SYNC_ID}:`
const CHATS_KEY = `${STORAGE_PREFIX}plugin:ai-chat:chats`
const DEVICE_KEYS = new Set([
  KEYS.clientId, KEYS.icsEvents,
  `${STORAGE_PREFIX}onboarded:v1`, `${STORAGE_PREFIX}reminders-fired`,
  `${STORAGE_PREFIX}plugin:ics:feeds`, `${STORAGE_PREFIX}plugin:ics:status`,
  `${STORAGE_PREFIX}plugin:issues:status`, `${STORAGE_PREFIX}plugin:weather:forecast`,
])
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i

export type Workspace = Record<string, unknown>

export function isWorkspaceKey(key: string) {
  return key.startsWith(STORAGE_PREFIX) && !key.startsWith(PLUGIN_PREFIX) && !isSecretKey(key) && !DEVICE_KEYS.has(key)
}

function portableData(data: Workspace): Workspace {
  const workspace: Workspace = {}
  for (const key of Object.keys(data).sort()) {
    if (!isWorkspaceKey(key)) continue
    if (key === KEYS.plugins) {
      const flags = { ...data[key] as Record<string, boolean> }
      delete flags[SYNC_ID]
      if (Object.keys(flags).length) workspace[key] = flags
    } else {
      workspace[key] = data[key]
    }
  }
  return workspace
}

export function browserWorkspace() {
  if (getStorageError()) throw new Error('Browser storage is unavailable. Cloud sync is paused to protect your changes.')
  return portableData(Object.fromEntries(plannerKeys().filter(isWorkspaceKey).map((key) => [key, JSON.parse(localStorage.getItem(key) ?? 'null')])))
}

export async function workspaceFingerprint(data: Workspace) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(data)))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function attachments(data: Workspace) {
  const chats = (data[CHATS_KEY] ?? []) as Chat[]
  const files = new Map<string, Attachment>()
  for (const chat of chats) {
    for (const message of chat.messages) {
      for (const file of message.attachments ?? []) if (UUID.test(file.id)) files.set(file.id, file)
    }
  }
  return files
}

export async function filesForUpload(workspace: Workspace, alreadyCloud: string[], encrypt: (blob: Blob, id: string) => Promise<string>, signal: AbortSignal) {
  const files = attachments(workspace)
  const existing = new Set(alreadyCloud)
  const newFiles: Record<string, string> = {}
  for (const id of files.keys()) {
    signal.throwIfAborted()
    if (existing.has(id)) continue
    const blob = await getFile(id)
    if (blob) newFiles[id] = await encrypt(blob, id)
  }
  return { ids: [...files.keys()], newFiles }
}

export async function prepareCloudFiles(workspace: Workspace, fileIds: string[], download: (file: Attachment) => Promise<Blob>, signal: AbortSignal) {
  const files = new Map<string, Blob>()
  const expected = new Set(fileIds)
  for (const [id, file] of attachments(workspace)) {
    signal.throwIfAborted()
    if (!expected.has(id) || await getFile(id)) continue
    files.set(id, await download(file))
  }
  signal.throwIfAborted()
  await putFiles(files)
}

export function replaceBrowserWorkspace(data: Workspace) {
  const workspace = portableData(data)
  const cloudToggle = readStored<Record<string, boolean>>(KEYS.plugins, {})[SYNC_ID]
  if (cloudToggle !== undefined) {
    workspace[KEYS.plugins] = { ...workspace[KEYS.plugins] as Record<string, boolean>, [SYNC_ID]: cloudToggle }
  }
  restoreStored(workspace, isWorkspaceKey)
}

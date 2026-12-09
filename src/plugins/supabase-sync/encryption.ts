import { toBase64 } from '../chat-files'
import type { Workspace } from './workspace'

const encoder = new TextEncoder()
const decoder = new TextDecoder()
const NONCE_BYTES = 12

export type EncryptedWorkspace = { version: 1; salt: string; contents: string }

function decodeBase64(value: string) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0))
}

export async function createWorkspaceCipher(passphrase: string, accountId: string, salt?: string) {
  if (!salt && passphrase.trim().length < 12) throw new Error('Use a workspace passphrase with at least 12 characters.')
  const saltBytes = salt ? decodeBase64(salt) : crypto.getRandomValues(new Uint8Array(16))
  if (saltBytes.length !== 16) throw new Error('The cloud workspace has an invalid encryption salt.')
  const material = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey'])
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBytes, iterations: 600_000, hash: 'SHA-256' },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  )
  const encodedSalt = btoa(String.fromCharCode(...saltBytes))

  async function encrypt(bytes: BufferSource, name: string) {
    const iv = crypto.getRandomValues(new Uint8Array(NONCE_BYTES))
    const sealed = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: encoder.encode(`open-planner:v1:${accountId}:${name}`) }, key, bytes,
    )
    return toBase64(new Blob([iv, sealed]))
  }

  async function decrypt(contents: string, name: string) {
    const bytes = decodeBase64(contents)
    return crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.subarray(0, NONCE_BYTES), additionalData: encoder.encode(`open-planner:v1:${accountId}:${name}`) },
      key, bytes.subarray(NONCE_BYTES),
    )
  }

  return {
    salt: encodedSalt,
    async seal(workspace: Workspace): Promise<EncryptedWorkspace> {
      return { version: 1, salt: encodedSalt, contents: await encrypt(encoder.encode(JSON.stringify(workspace)), 'workspace') }
    },
    async open(workspace: EncryptedWorkspace): Promise<Workspace> {
      if (workspace.version !== 1) throw new Error('Update Open Planner to open this cloud workspace.')
      if (workspace.salt !== encodedSalt) throw new Error('Unlock the cloud workspace with its current passphrase.')
      try {
        return JSON.parse(decoder.decode(await decrypt(workspace.contents, 'workspace'))) as Workspace
      } catch {
        throw new Error('Could not decrypt the cloud workspace. Check your workspace passphrase.')
      }
    },
    async sealFile(blob: Blob, id: string) { return encrypt(await blob.arrayBuffer(), id) },
    async openFile(contents: string, id: string, type: string) {
      return new Blob([await decrypt(contents, id)], { type })
    },
  }
}

export type WorkspaceCipher = Awaited<ReturnType<typeof createWorkspaceCipher>>

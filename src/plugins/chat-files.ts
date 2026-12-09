import { useEffect, useState } from 'react'

/** A file attached to a chat message. The bytes live in IndexedDB, so they don't use up the space reserved for planner data. */
export type Attachment = { id: string; name: string; type: string; size: number }
export type AttachmentKind = 'image' | 'pdf' | 'text'

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']
const TEXT_EXTENSIONS = /\.(txt|md|markdown|csv|tsv|json|jsonl|xml|html?|css|js|jsx|ts|tsx|py|rb|go|rs|java|c|h|cpp|cs|php|sh|sql|yaml|yml|toml|ini|log|tex|bib|ics|srt)$/i
const MAX_TEXT = 300_000
const MAX_PDF = 10_000_000
const MAX_IMAGE = 3_500_000
const MAX_SIDE = 2000

export const ACCEPT = [...IMAGE_TYPES, 'application/pdf', 'text/*', '.md', '.csv', '.json', '.tex', '.ics', '.py', '.js', '.ts', '.tsx'].join(',')

export function kindOf(file: { type: string; name: string }): AttachmentKind | null {
  if (IMAGE_TYPES.includes(file.type)) return 'image'
  if (file.type === 'application/pdf') return 'pdf'
  if (file.type.startsWith('text/') || file.type === 'application/json' || TEXT_EXTENSIONS.test(file.name)) return 'text'
  return null
}

/** Checks a dropped file, shrinking large images. Resolves to the file to keep, or a message saying why not. */
export async function prepareFile(file: File): Promise<{ blob: Blob; name: string; type: string } | string> {
  const kind = kindOf(file)
  if (!kind) return `${file.name} can’t be read by the AI. Images, PDFs and text files work.`
  if (kind === 'text') return file.size > MAX_TEXT ? `${file.name} is too long. Text files can be up to 300 KB.` : { blob: file, name: file.name, type: file.type || 'text/plain' }
  if (kind === 'pdf') return file.size > MAX_PDF ? `${file.name} is too large. PDFs can be up to 10 MB.` : { blob: file, name: file.name, type: 'application/pdf' }
  if (file.size <= MAX_IMAGE && file.type !== 'image/png') return { blob: file, name: file.name, type: file.type }
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    if (scale === 1 && file.size <= MAX_IMAGE) return { blob: file, name: file.name, type: file.type }
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88))
    if (!blob) throw new Error('encode')
    return { blob, name: file.name.replace(/\.\w+$/, '') + '.jpg', type: 'image/jpeg' }
  } catch {
    return file.size <= MAX_IMAGE ? { blob: file, name: file.name, type: file.type } : `${file.name} is too large to attach.`
  }
}

/* ——— IndexedDB ——— */

let opened: Promise<IDBDatabase> | undefined
function database() {
  opened ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('open-planner-files', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('files')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => { opened = undefined; reject(request.error) }
  })
  return opened
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('files', mode)
    const request = work(transaction.objectStore('files'))
    transaction.oncomplete = () => resolve(request ? request.result : undefined)
    transaction.onerror = () => reject(transaction.error)
  })
}

export const putFile = (id: string, blob: Blob) => run('readwrite', (store) => { store.put(blob, id) })
export const putFiles = (files: Map<string, Blob>) => files.size ? run('readwrite', (store) => {
  for (const [id, blob] of files) store.put(blob, id)
}) : Promise.resolve()
export const getFile = (id: string) => run<Blob | undefined>('readonly', (store) => store.get(id))
export const deleteFiles = (ids: string[]) => ids.length ? run('readwrite', (store) => { ids.forEach((id) => store.delete(id)) }) : Promise.resolve()

/** A temporary address for a stored image, for showing it. */
export function useFileUrl(id: string, enabled = true) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!enabled) return
    let created: string | undefined
    let cancelled = false
    getFile(id).then((blob) => { if (blob && !cancelled) { created = URL.createObjectURL(blob); setUrl(created) } }).catch(() => undefined)
    return () => { cancelled = true; if (created) URL.revokeObjectURL(created) }
  }, [id, enabled])
  return url
}

export async function toBase64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

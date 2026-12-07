import { useCallback, useSyncExternalStore } from 'react'

/**
 * A shared, browser-local key/value store. Every component and plugin that reads the same key
 * sees the same value, and changes made in another tab arrive through the storage event.
 */
type Slot = { value: unknown; listeners: Set<() => void> }
type Update<T> = T | ((previous: T) => T)

export const STORAGE_PREFIX = 'open-planner:'
const slots = new Map<string, Slot>()
const errorListeners = new Set<() => void>()
let storageError = ''

function setStorageError(message: string) {
  if (message === storageError) return
  storageError = message
  errorListeners.forEach((listener) => listener())
}

function slot(key: string, fallback: unknown): Slot {
  let current = slots.get(key)
  if (!current) {
    let value = fallback
    try {
      const stored = localStorage.getItem(key)
      if (stored !== null) value = JSON.parse(stored)
    } catch {
      setStorageError('Saved data could not be read. Changes will stay in this session.')
    }
    current = { value, listeners: new Set() }
    slots.set(key, current)
  }
  return current
}

export function readStored<T>(key: string, fallback: T): T {
  return (slot(key, fallback).value as T | undefined) ?? fallback
}

export function writeStored<T>(key: string, update: Update<T>, fallback?: T) {
  const current = slot(key, fallback)
  const previous = (current.value as T | undefined) ?? fallback as T
  const next = typeof update === 'function' ? (update as (previous: T) => T)(previous) : update
  if (Object.is(next, current.value)) return
  current.value = next
  try {
    if (next === undefined) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(next))
    setStorageError('')
  } catch {
    setStorageError('Browser storage is unavailable or full. Changes may be lost when you close this page.')
  }
  current.listeners.forEach((listener) => listener())
}

export function useStored<T>(key: string, fallback: T) {
  const current = slot(key, fallback)
  const value = useSyncExternalStore(
    useCallback((listener: () => void) => {
      current.listeners.add(listener)
      return () => { current.listeners.delete(listener) }
    }, [current]),
    () => current.value as T,
  ) ?? fallback
  const set = useCallback((update: Update<T>) => writeStored(key, update, fallback), [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return [value, set] as const
}

export function useStorageError() {
  return useSyncExternalStore((listener) => {
    errorListeners.add(listener)
    return () => { errorListeners.delete(listener) }
  }, () => storageError)
}

/** Every planner key currently in this browser, for backups. */
export function plannerKeys(): string[] {
  return Object.keys(localStorage).filter((key) => key.startsWith(STORAGE_PREFIX))
}

/** Replace planner data from a backup and refresh every reader. */
export function restoreStored(data: Record<string, unknown>) {
  for (const key of plannerKeys()) if (!(key in data) && !isSecretKey(key)) localStorage.removeItem(key)
  for (const [key, value] of Object.entries(data)) {
    if (!key.startsWith(STORAGE_PREFIX) || isSecretKey(key)) continue
    writeStored(key, value)
  }
  for (const [key, current] of slots) {
    if (key in data || isSecretKey(key)) continue
    current.value = undefined
    current.listeners.forEach((listener) => listener())
  }
}

/** Keys holding credentials. They never leave the browser in exports. */
export function isSecretKey(key: string) {
  return /secret|token|api-key/i.test(key)
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (!event.key || !slots.has(event.key)) return
    const current = slots.get(event.key)!
    try {
      current.value = event.newValue === null ? undefined : JSON.parse(event.newValue)
    } catch {
      return
    }
    current.listeners.forEach((listener) => listener())
  })
}

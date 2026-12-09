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
const changeListeners = new Set<(key: string) => void>()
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
  changeListeners.forEach((listener) => listener(key))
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

export function getStorageError() { return storageError }

export function watchStored(listener: (key: string) => void) {
  changeListeners.add(listener)
  return () => { changeListeners.delete(listener) }
}

/** Every planner key currently in this browser, for backups. */
export function plannerKeys(): string[] {
  return Object.keys(localStorage).filter((key) => key.startsWith(STORAGE_PREFIX))
}

/** Replace planner data from a backup and refresh readers after the write succeeds. */
export function restoreStored(data: Record<string, unknown>, include = (_key: string) => true) {
  const restorable = (key: string) => key.startsWith(STORAGE_PREFIX) && !isSecretKey(key) && include(key)
  const keys = new Set([...plannerKeys(), ...slots.keys(), ...Object.keys(data)].filter(restorable))
  const changes = [...keys].map((key) => {
    const value = Object.hasOwn(data, key) ? data[key] : undefined
    return { key, value, before: localStorage.getItem(key), after: JSON.stringify(value) ?? null }
  })
  const changed = changes.filter(({ before, after }) => before !== after)
  try {
    for (const { key } of changed) localStorage.removeItem(key)
    for (const { key, after } of changed) if (after !== null) localStorage.setItem(key, after)
  } catch (error) {
    for (const { key } of changed) localStorage.removeItem(key)
    for (const { key, before } of changed) if (before !== null) localStorage.setItem(key, before)
    throw error
  }
  if (changed.length) setStorageError('')
  for (const { key, value, before, after } of changes) {
    const current = slots.get(key)
    if (current && !Object.is(current.value, value)) {
      current.value = value
      current.listeners.forEach((listener) => listener())
    }
    if (before !== after) changeListeners.forEach((listener) => listener(key))
  }
}

/** Keys holding credentials. They never leave the browser in exports. */
export function isSecretKey(key: string) {
  return /secret|token|api-key/i.test(key)
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.storageArea !== localStorage) return
    if (event.key && event.newValue !== localStorage.getItem(event.key)) return
    const keys = event.key ? [event.key] : [...slots.keys()]
    for (const key of keys) {
      const current = slots.get(key)
      if (current) {
        const stored = localStorage.getItem(key)
        try {
          current.value = stored === null ? undefined : JSON.parse(stored)
        } catch {
          continue
        }
        current.listeners.forEach((listener) => listener())
      }
      changeListeners.forEach((listener) => listener(key))
    }
  })
}

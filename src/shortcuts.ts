import { useEffect, useRef } from 'react'
import { useStored } from './storage'

/** A keyboard shortcut a plugin offers. Users can rebind it in Settings. */
export type ShortcutDef = { id: string; label: string; default: string }

export const SHORTCUTS_KEY = 'open-planner:shortcuts:v1'
const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const MODIFIER_KEYS = new Set(['Meta', 'Control', 'Alt', 'Shift'])

/** `Mod` is ⌘ on a Mac and Ctrl elsewhere. A combo reads like `Mod+Shift+K`. */
export function comboFor(event: KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(event.key)) return null
  const code = event.code
  const key = code.startsWith('Key') ? code.slice(3) : code.startsWith('Digit') ? code.slice(5) : event.key.length === 1 ? event.key.toUpperCase() : event.key
  const parts: string[] = []
  if (MAC ? event.metaKey : event.ctrlKey) parts.push('Mod')
  if (MAC && event.ctrlKey) parts.push('Ctrl')
  if (!MAC && event.metaKey) parts.push('Meta')
  if (event.altKey) parts.push('Alt')
  if (event.shiftKey) parts.push('Shift')
  return [...parts, key].join('+')
}

/** Shortcuts need a modifier, so they never get in the way of typing. Function keys are the exception. */
export const isUsableCombo = (combo: string) => combo.includes('+') || /^F\d+$/.test(combo)

const SYMBOLS: Record<string, string> = { Mod: MAC ? '⌘' : 'Ctrl', Ctrl: MAC ? '⌃' : 'Ctrl', Meta: MAC ? '⌘' : 'Win', Alt: MAC ? '⌥' : 'Alt', Shift: MAC ? '⇧' : 'Shift' }
export function comboParts(combo: string) {
  return combo.split('+').map((part) => SYMBOLS[part] ?? part.replace('Arrow', ''))
}

export function useBindings() {
  const [custom, setCustom] = useStored<Record<string, string>>(SHORTCUTS_KEY, {})
  return { custom, setCustom }
}

/** The combo a shortcut is bound to right now. */
export function useCombo(shortcut: ShortcutDef) {
  const [custom] = useStored<Record<string, string>>(SHORTCUTS_KEY, {})
  return custom[shortcut.id] ?? shortcut.default
}

/** Runs `run` whenever the shortcut's keys are pressed. Editors that handle the keys themselves, such as ⌘K for links, get them first. */
export function useShortcut(shortcut: ShortcutDef, run: () => void) {
  const combo = useCombo(shortcut)
  const latest = useRef(run)
  latest.current = run
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.repeat || comboFor(event) !== combo) return
      event.preventDefault()
      latest.current()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [combo])
}

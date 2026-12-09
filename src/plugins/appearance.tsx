import { useEffect, useId, useLayoutEffect } from 'react'
import { usePluginData } from '../planner'
import type { PlannerPlugin } from './types'
import './appearance.css'

const FONT_SETS = [
  { id: 'system', name: 'System', fonts: 'Your device fonts' },
  { id: 'studio', name: 'Studio', fonts: 'Bricolage Grotesque + Inter' },
  { id: 'notebook', name: 'Notebook', fonts: 'Source Serif 4 + Source Sans 3' },
  { id: 'blueprint', name: 'Blueprint', fonts: 'IBM Plex Mono + IBM Plex Sans' },
] as const

type FontSet = typeof FONT_SETS[number]['id']
type ThemeSettings = { accent: string; font: FontSet | 'default' | 'serif' | 'mono' }
const THEME_ID = 'themes'
const DEFAULT_THEME: ThemeSettings = { accent: '#2383e2', font: 'system' }
const ACCENTS = [
  { name: 'Blue', value: '#2383e2' }, { name: 'Purple', value: '#9065b0' }, { name: 'Green', value: '#448361' },
  { name: 'Orange', value: '#d9730d' }, { name: 'Pink', value: '#c14c8a' }, { name: 'Red', value: '#d44c47' }, { name: 'Graphite', value: '#5f5e5b' },
]
const ACCENT_VARS = ['--accent', '--accent-hover', '--accent-soft', '--accent-ink']

function fontSetFor(font: ThemeSettings['font']): FontSet {
  if (font === 'serif') return 'notebook'
  if (font === 'mono') return 'blueprint'
  return FONT_SETS.find((option) => option.id === font)?.id ?? 'system'
}

function ThemeBackground() {
  const [{ accent, font }] = usePluginData(THEME_ID, 'settings', DEFAULT_THEME)
  const fontSet = fontSetFor(font)
  useLayoutEffect(() => {
    const root = document.documentElement
    if (accent !== DEFAULT_THEME.accent) {
      root.style.setProperty('--accent', accent)
      root.style.setProperty('--accent-hover', `color-mix(in srgb, ${accent} 85%, black)`)
      root.style.setProperty('--accent-soft', `color-mix(in srgb, ${accent} 14%, var(--canvas))`)
      root.style.setProperty('--accent-ink', `color-mix(in srgb, ${accent} 75%, var(--ink-strong))`)
    }
    root.dataset.fontSet = fontSet
    return () => {
      ACCENT_VARS.forEach((name) => root.style.removeProperty(name))
      delete root.dataset.fontSet
    }
  }, [accent, fontSet])
  return null
}

function ThemeSettingsForm() {
  const [theme, setTheme] = usePluginData(THEME_ID, 'settings', DEFAULT_THEME)
  const fontGroup = useId()
  const fontSet = fontSetFor(theme.font)

  return <>
    <div className="field">Accent color
      <div className="accent-swatches" role="radiogroup" aria-label="Accent color">
        {ACCENTS.map((accent) => (
          <button type="button" key={accent.value} role="radio" aria-checked={theme.accent === accent.value} aria-label={accent.name} title={accent.name}
            className="accent-swatch" style={{ background: accent.value }} onClick={() => setTheme((previous) => ({ ...previous, accent: accent.value }))} />
        ))}
      </div>
    </div>
    <fieldset className="font-sets">
      <legend>Font set</legend>
      <div className="font-set-grid">
        {FONT_SETS.map(({ id, name, fonts }) => (
          <label className="font-set-option" data-font-set={id} key={id}>
            <input type="radio" name={fontGroup} value={id} checked={fontSet === id}
              aria-labelledby={`${fontGroup}-${id}-name`} aria-describedby={`${fontGroup}-${id}-fonts`}
              onChange={() => setTheme((previous) => ({ ...previous, font: id }))} />
            <span id={`${fontGroup}-${id}-name`}>{name}</span>
            <span className="font-set-preview" aria-hidden="true"><strong>Plan the week</strong><span>Review notes</span></span>
            <span className="font-set-families" id={`${fontGroup}-${id}-fonts`}>{fonts}</span>
          </label>
        ))}
      </div>
    </fieldset>
  </>
}

export const themes: PlannerPlugin = {
  id: THEME_ID,
  name: 'Theme',
  emoji: '🎨',
  category: 'Appearance',
  description: 'Pick an accent color and a font set for your planner.',
  defaultEnabled: true,
  Background: ThemeBackground,
  Settings: ThemeSettingsForm,
}

type Density = 'compact' | 'comfortable' | 'spacious'

export const density: PlannerPlugin = {
  id: 'density',
  name: 'Density',
  emoji: '📏',
  category: 'Appearance',
  description: 'Fit more on screen with a compact layout, or give everything more room.',
  Background: () => {
    const [value] = usePluginData<Density>('density', 'value', 'comfortable')
    useEffect(() => {
      document.documentElement.dataset.density = value
      return () => { delete document.documentElement.dataset.density }
    }, [value])
    return null
  },
  Settings: () => {
    const [value, setValue] = usePluginData<Density>('density', 'value', 'comfortable')
    return (
      <div className="segmented-control" role="radiogroup" aria-label="Density">
        {(['compact', 'comfortable', 'spacious'] as Density[]).map((option) => (
          <button type="button" key={option} role="radio" aria-checked={value === option} onClick={() => setValue(option)}>{option[0].toUpperCase() + option.slice(1)}</button>
        ))}
      </div>
    )
  },
}

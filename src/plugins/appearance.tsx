import { useEffect } from 'react'
import { usePluginData } from '../planner'
import type { PlannerPlugin } from './types'

type ThemeSettings = { accent: string; font: 'default' | 'serif' | 'mono' }
const DEFAULT_THEME: ThemeSettings = { accent: '#2383e2', font: 'default' }
const ACCENTS = [
  { name: 'Blue', value: '#2383e2' }, { name: 'Purple', value: '#9065b0' }, { name: 'Green', value: '#448361' },
  { name: 'Orange', value: '#d9730d' }, { name: 'Pink', value: '#c14c8a' }, { name: 'Red', value: '#d44c47' }, { name: 'Graphite', value: '#5f5e5b' },
]
const ACCENT_VARS = ['--accent', '--accent-hover', '--accent-soft', '--accent-ink']

function ThemeBackground() {
  const [theme] = usePluginData('themes', 'settings', DEFAULT_THEME)
  useEffect(() => {
    const root = document.documentElement
    if (theme.accent !== DEFAULT_THEME.accent) {
      root.style.setProperty('--accent', theme.accent)
      root.style.setProperty('--accent-hover', `color-mix(in srgb, ${theme.accent} 85%, black)`)
      root.style.setProperty('--accent-soft', `color-mix(in srgb, ${theme.accent} 14%, var(--canvas))`)
      root.style.setProperty('--accent-ink', `color-mix(in srgb, ${theme.accent} 75%, var(--ink-strong))`)
    }
    root.dataset.font = theme.font
    return () => {
      ACCENT_VARS.forEach((name) => root.style.removeProperty(name))
      delete root.dataset.font
    }
  }, [theme.accent, theme.font])
  return null
}

export const themes: PlannerPlugin = {
  id: 'themes',
  name: 'Themes and page icons',
  emoji: '🎨',
  category: 'Appearance',
  description: 'Pick an accent color and font, and give each page its own icon and cover, like a Notion page.',
  Background: ThemeBackground,
  Settings: () => {
    const [theme, setTheme] = usePluginData('themes', 'settings', DEFAULT_THEME)
    return <>
      <div className="field">Accent color
        <div className="accent-swatches" role="radiogroup" aria-label="Accent color">
          {ACCENTS.map((accent) => (
            <button type="button" key={accent.value} role="radio" aria-checked={theme.accent === accent.value} aria-label={accent.name} title={accent.name}
              className="accent-swatch" style={{ background: accent.value }} onClick={() => setTheme({ ...theme, accent: accent.value })} />
          ))}
        </div>
      </div>
      <label className="field">Font
        <select value={theme.font} onChange={(event) => setTheme({ ...theme, font: event.target.value as ThemeSettings['font'] })}>
          <option value="default">Default</option><option value="serif">Serif</option><option value="mono">Mono</option>
        </select>
      </label>
      <p className="field-help">Hover over a page title to change its icon or add a cover.</p>
    </>
  },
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

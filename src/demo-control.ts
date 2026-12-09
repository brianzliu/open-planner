import { applyPreset, PRESETS } from './presets'

/** Lets the website's embedded demo switch templates in the running planner. */
export function exposeDemoControl() {
  Object.assign(window, { __demoControl: { applyPreset: (id: string) => { const preset = PRESETS.find((item) => item.id === id); if (preset) applyPreset(preset) } } })
}

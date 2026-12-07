import { Component, type ComponentType, type ReactNode } from 'react'
import { CircleAlert } from 'lucide-react'
import { useEnabledPlugins } from '../planner'
import type { SlotName, SlotProps } from './types'

export class PluginBoundary extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: unknown) { console.error(`Plugin "${this.props.name}" failed`, error) }
  render() {
    if (this.state.failed) return <span className="plugin-error" role="status"><CircleAlert size={13} /> {this.props.name} hit an error</span>
    return this.props.children
  }
}

/** Renders every enabled plugin's contribution to one place in the interface. */
export function Slot<K extends SlotName>({ name, ...props }: { name: K } & SlotProps[K]) {
  const plugins = useEnabledPlugins()
  return <>
    {plugins.map((plugin) => {
      const Contribution = plugin[name] as ComponentType<SlotProps[K]> | undefined
      return Contribution
        ? <PluginBoundary key={plugin.id} name={plugin.name}><Contribution {...(props as unknown as SlotProps[K])} /></PluginBoundary>
        : null
    })}
  </>
}

export function useHasSlot(name: SlotName) {
  return useEnabledPlugins().some((plugin) => plugin[name])
}

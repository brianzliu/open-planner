import { CalendarDays, CircleAlert, Settings2 } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { isDesktop } from './desktop'
import { PlannerProvider, usePlanner } from './planner'
import { CalendarPage } from './pages/CalendarPage'
import { SettingsPage } from './pages/SettingsPage'
import { Setup } from './Setup'
import { useCustomPlugins } from './plugins/custom/compile'
import { PLUGINS } from './plugins/registry'
import { Slot } from './plugins/Slot'
import { useStorageError } from './storage'
import { TaskDetail } from './tasks/TaskDetail'
import { AskHost } from './ui'
import './desktop.css'
import './plugins.css'

const CORE_PAGES = [
  { id: 'calendar', label: 'Calendar', Icon: CalendarDays, wide: true },
]

export function App() {
  const custom = useCustomPlugins()
  const plugins = useMemo(() => [...PLUGINS, ...custom], [custom])
  return <PlannerProvider plugins={plugins}><Shell /></PlannerProvider>
}

function Shell() {
  const planner = usePlanner()
  const storageError = useStorageError()
  const { route, navigate } = planner
  const pluginPages = planner.pages
  const navPages = [...pluginPages.filter((page) => !page.hidden && !(page.foldInto && pluginPages.some((other) => other.id === page.foldInto))), ...CORE_PAGES]
  const current = [...pluginPages, ...CORE_PAGES].find((page) => page.id === route.page)
  const PluginPage = pluginPages.find((page) => page.id === route.page)?.Component
  const link = (id: string, className = 'nav-item') => ({ className: route.page === id ? `${className} active` : className, 'aria-current': route.page === id ? 'page' as const : undefined, onClick: () => navigate(id) })

  useEffect(() => {
    if (!isDesktop) return
    const openSettings = () => navigate('settings')
    window.addEventListener('open-planner:settings', openSettings)
    return () => window.removeEventListener('open-planner:settings', openSettings)
  }, [navigate])

  return (
    <div className="app-shell" data-macos={isDesktop || undefined}>
      <aside className="sidebar">
        <div className="sidebar-header">
          {isDesktop
            ? <img className="sidebar-logo" src={`${import.meta.env.BASE_URL}planner.svg`} alt="Open Planner" width={22} height={22} />
            : <span className="sidebar-brand">Open Planner</span>}
          <button aria-label="Settings" title="Settings" {...link('settings', 'sidebar-tool')}>
            <Settings2 size={17} strokeWidth={1.75} />
          </button>
        </div>
        <div className="sidebar-scroll">
          <Slot name="SidebarTop" />
          <nav className="nav-list" aria-label="Pages">
            {navPages.map(({ id, label, Icon }) => <button key={id} aria-label={label} title={label} {...link(id)}><Icon size={17} strokeWidth={1.75} /><span>{label}</span></button>)}
          </nav>
          <Slot name="SidebarSection" />
        </div>
      </aside>
      <div className="main-column" data-peek={!!planner.selectedTaskId}>
        <main className={current?.wide ? 'workspace workspace-wide' : 'workspace'}>
          {storageError && <p role="status" className="notice"><CircleAlert size={17} />{storageError}</p>}
          {PluginPage && <PluginPage param={route.param} />}
          {route.page === 'calendar' && <CalendarPage />}
          {route.page === 'settings' && <SettingsPage />}
        </main>
      </div>
      <TaskDetail />
      <Slot name="Overlay" />
      <Slot name="Background" />
      <Setup />
      <AskHost />
    </div>
  )
}

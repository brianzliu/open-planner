import { CalendarDays, CircleAlert, Clock3, Settings2 } from 'lucide-react'
import { History } from './History'
import { PlannerProvider, usePlanner } from './planner'
import { CalendarPage } from './pages/CalendarPage'
import { SettingsPage } from './pages/SettingsPage'
import { Setup } from './Setup'
import { PLUGINS } from './plugins/registry'
import { Slot } from './plugins/Slot'
import { useStorageError } from './storage'
import { TaskDetail } from './tasks/TaskDetail'
import { PageHeader } from './ui'
import './plugins.css'

const CORE_PAGES = [
  { id: 'calendar', label: 'Calendar', Icon: CalendarDays, wide: true },
  { id: 'history', label: 'History', Icon: Clock3, wide: false },
]

export function App() {
  return <PlannerProvider plugins={PLUGINS}><Shell /></PlannerProvider>
}

function Shell() {
  const planner = usePlanner()
  const storageError = useStorageError()
  const { route, navigate } = planner
  const pluginPages = planner.pages
  const navPages = [...pluginPages.filter((page) => !page.hidden), ...CORE_PAGES]
  const current = [...pluginPages, ...CORE_PAGES].find((page) => page.id === route.page)
  const PluginPage = pluginPages.find((page) => page.id === route.page)?.Component
  const link = (id: string) => ({ className: route.page === id ? 'nav-item active' : 'nav-item', 'aria-current': route.page === id ? 'page' as const : undefined, onClick: () => navigate(id) })

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-scroll">
          <Slot name="SidebarTop" />
          <nav className="nav-list" aria-label="Pages">
            {navPages.map(({ id, label, Icon }) => <button key={id} {...link(id)}><Icon size={17} strokeWidth={1.75} /><span>{label}</span></button>)}
          </nav>
          <Slot name="SidebarSection" />
        </div>
        <div className="sidebar-footer">
          <button {...link('settings')}><Settings2 size={17} strokeWidth={1.75} /><span>Settings</span></button>
        </div>
      </aside>
      <div className="main-column" data-peek={!!planner.selectedTaskId}>
        <main className={current?.wide ? 'workspace workspace-wide' : 'workspace'}>
          {storageError && <p role="status" className="notice"><CircleAlert size={17} />{storageError}</p>}
          {PluginPage && <PluginPage param={route.param} />}
          {route.page === 'calendar' && <CalendarPage />}
          {route.page === 'history' && <>
            <PageHeader title="History" titleId="history-title" />
            <History onOpenDay={planner.openDay} />
          </>}
          {route.page === 'settings' && <SettingsPage />}
        </main>
      </div>
      <TaskDetail />
      <Slot name="Overlay" />
      <Slot name="Background" />
      <Setup />
    </div>
  )
}

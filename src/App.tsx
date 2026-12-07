import { useEffect, useRef } from 'react'
import { CalendarCheck2, CalendarDays, CircleAlert, Clock3, Github, Link2, Puzzle, Settings2, X } from 'lucide-react'
import { History } from './History'
import { PlannerProvider, usePlanner } from './planner'
import { CalendarPage } from './pages/CalendarPage'
import { PluginsPage } from './pages/PluginsPage'
import { PLUGINS } from './plugins/registry'
import { Slot } from './plugins/Slot'
import { useStorageError } from './storage'
import { TaskDetail } from './tasks/TaskDetail'
import { PageHeader } from './ui'
import './plugins.css'

const CORE_PAGES = [
  { id: 'calendar', label: 'Calendar', emoji: '🗓️', Icon: CalendarDays, wide: true },
  { id: 'history', label: 'History', emoji: '🕰️', Icon: Clock3, wide: false },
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
  const allPages = [...pluginPages, ...CORE_PAGES, { id: 'plugins', label: 'Plugins', emoji: '🧩', Icon: Puzzle, wide: false }]
  const current = allPages.find((page) => page.id === route.page) ?? allPages[0]
  const PluginPage = pluginPages.find((page) => page.id === route.page)?.Component
  const peek = !!planner.selectedTaskId

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="wordmark" aria-label="Open Planner" onClick={() => planner.openDay(planner.today)}>
          <span className="brand-mark"><CalendarCheck2 size={14} strokeWidth={2} /></span>
          <span>Open Planner</span>
        </button>
        <div className="sidebar-scroll">
          <div className="sidebar-group">
            <p className="sidebar-label">Planner</p>
            <nav className="nav-list" aria-label="Workspace">
              {navPages.map(({ id, label, Icon }) => (
                <button key={id} className={route.page === id ? 'nav-item active' : 'nav-item'} aria-current={route.page === id ? 'page' : undefined} onClick={() => navigate(id)}>
                  <Icon size={18} strokeWidth={1.75} /><span>{label}</span>
                </button>
              ))}
            </nav>
          </div>
          <Slot name="SidebarSection" />
        </div>
        <div className="sidebar-footer">
          <button className={route.page === 'plugins' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('plugins')}><Puzzle size={18} strokeWidth={1.75} /><span>Plugins</span></button>
          <button className="nav-item" aria-label="Settings" onClick={() => planner.setSettingsOpen(true)}><Settings2 size={18} strokeWidth={1.75} /><span>Settings</span></button>
          <a className="nav-item source-link" href="https://github.com/brianzliu/open-planner" target="_blank" rel="noreferrer"><Github size={18} strokeWidth={1.75} /><span>Source code</span></a>
        </div>
      </aside>
      <div className="main-column" data-peek={peek}>
        <div className="topbar">
          <div className="breadcrumb">
            <span>Open Planner</span><span className="crumb-sep">/</span>
            <span className="crumb-current">{current.emoji} {('crumb' in current && current.crumb?.(route.param)) || current.label}</span>
          </div>
          <div className="topbar-actions">
            {route.page === 'calendar' && planner.google.connected && <span className="tag tag-blue">Google synced</span>}
          </div>
        </div>
        <main className={current.wide ? 'workspace workspace-wide' : 'workspace'}>
          {storageError && <p role="status" className="notice"><CircleAlert size={17} />{storageError}</p>}
          {PluginPage && <PluginPage param={route.param} />}
          {route.page === 'calendar' && <CalendarPage />}
          {route.page === 'history' && <>
            <PageHeader pageId="history" emoji="🕰️" title="History" titleId="history-title" description="Review your notes and to-dos by day." />
            <History onOpenDay={planner.openDay} />
          </>}
          {route.page === 'plugins' && <PluginsPage />}
        </main>
      </div>
      <TaskDetail />
      <Slot name="Overlay" />
      <Slot name="Background" />
      <SettingsDialog />
    </div>
  )
}

function SettingsDialog() {
  const planner = usePlanner()
  const { google, clientId, setClientId } = planner
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (planner.settingsOpen && !dialog.current?.open) dialog.current?.showModal()
    if (!planner.settingsOpen && dialog.current?.open) dialog.current.close()
  }, [planner.settingsOpen])
  return (
    <dialog className="settings-dialog" ref={dialog} aria-labelledby="settings-heading" onClose={() => planner.setSettingsOpen(false)}>
      <div className="dialog-heading"><h2 id="settings-heading">Settings</h2><button className="icon-button" aria-label="Close settings" onClick={() => planner.setSettingsOpen(false)}><X size={18} /></button></div>
      <section>
        <h3><CalendarDays size={18} /> Google Calendar</h3>
        <p>Connect your account to view and manage Google events. Your to-dos and notes stay in this browser.</p>
        <label htmlFor="google-client">Google OAuth client ID</label>
        <input id="google-client" autoComplete="off" spellCheck={false} placeholder="…apps.googleusercontent.com" value={clientId}
          disabled={google.connected || google.connecting} onChange={(event) => setClientId(event.target.value)} />
        <p className="settings-help">Register this origin in your Google Cloud project. <a href="https://developers.google.com/workspace/calendar/api/quickstart/js#authorize_credentials_for_a_web_application" target="_blank" rel="noreferrer">Google setup guide</a></p>
        {google.error && <p role="status" className="notice"><CircleAlert size={16} />{google.error}</p>}
        {google.connected ? <button className="button button-outline" onClick={() => void google.disconnect()}>Disconnect Google</button>
          : <button className="button button-primary" disabled={!clientId.trim() || google.connecting} onClick={() => void google.connect()}><Link2 size={17} />{google.connecting ? 'Connecting…' : 'Connect Google'}</button>}
      </section>
      <section className="settings-plugins">
        <h3><Puzzle size={18} /> Plugins</h3>
        <p>Turn features on and off, and configure each one, from the Plugins page.</p>
        <button className="button button-outline" onClick={() => { planner.setSettingsOpen(false); planner.navigate('plugins') }}>Manage plugins</button>
      </section>
    </dialog>
  )
}

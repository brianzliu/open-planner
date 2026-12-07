import { useEffect, useState } from 'react'
import { CalendarPlus, RefreshCw, Trash2, Upload } from 'lucide-react'
import { addDays, LIST_COLORS, type PlannerEvent } from '../model'
import { KEYS, readPluginData, usePluginData, writePluginData } from '../planner'
import { writeStored } from '../storage'
import { parseIcs } from './ics'
import type { PlannerPlugin } from './types'

type Feed = { id: string; name: string; url?: string; content?: string; color: string }
type FeedStatus = Record<string, { synced?: string; error?: string; count?: number }>

const stamp = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

async function syncFeeds() {
  const feeds = readPluginData<Feed[]>('ics', 'feeds', [])
  const window = { start: addDays(new Date(), -60), end: addDays(new Date(), 180) }
  const events: PlannerEvent[] = []
  const status: FeedStatus = {}
  for (const feed of feeds) {
    try {
      let text = feed.content ?? ''
      if (feed.url) {
        const response = await fetch(feed.url.replace(/^webcal:/i, 'https:'))
        if (!response.ok) throw new Error(`The server answered ${response.status}.`)
        text = await response.text()
      }
      if (!text.includes('BEGIN:VCALENDAR')) throw new Error('That address did not return an iCalendar feed.')
      const parsed = parseIcs(text, feed, window)
      events.push(...parsed)
      status[feed.id] = { synced: new Date().toISOString(), count: parsed.length }
    } catch (error) {
      status[feed.id] = { error: error instanceof TypeError ? 'This server blocks browser access. Download the .ics file and import it instead.' : error instanceof Error ? error.message : 'Could not read this calendar.' }
    }
  }
  writeStored(KEYS.icsEvents, events)
  writePluginData('ics', 'status', status)
}

function FeedSync() {
  const [feeds] = usePluginData<Feed[]>('ics', 'feeds', [])
  useEffect(() => {
    void syncFeeds()
    const timer = window.setInterval(() => void syncFeeds(), 30 * 60_000)
    return () => window.clearInterval(timer)
  }, [feeds])
  return null
}

function FeedSettings() {
  const [feeds, setFeeds] = usePluginData<Feed[]>('ics', 'feeds', [])
  const [status] = usePluginData<FeedStatus>('ics', 'status', {})
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const color = () => LIST_COLORS[(feeds.length + 1) % LIST_COLORS.length]
  return <>
    {feeds.length > 0 && <ul className="settings-list">{feeds.map((feed) => {
      const state = status[feed.id]
      return (
        <li key={feed.id}>
          <span><span className="badge-dot inline-dot" style={{ background: feed.color }} /> {feed.name}
            <span className="muted"> · {state?.error ? <span className="error-text">{state.error}</span> : state?.synced ? `${state.count} events, synced ${stamp.format(new Date(state.synced))}` : 'Syncing…'}</span></span>
          <button type="button" className="icon-button" aria-label={`Remove ${feed.name}`} onClick={() => setFeeds(feeds.filter((item) => item.id !== feed.id))}><Trash2 size={14} /></button>
        </li>
      )
    })}</ul>}
    <form className="field-row" onSubmit={(event) => {
      event.preventDefault()
      if (!url.trim()) return
      setFeeds([...feeds, { id: crypto.randomUUID(), name: name.trim() || 'Calendar', url: url.trim(), color: color() }])
      setName('')
      setUrl('')
    }}>
      <label className="field">Name<input value={name} placeholder="Work (Outlook)" onChange={(event) => setName(event.target.value)} /></label>
      <label className="field field-wide">ICS or webcal address<input value={url} placeholder="https://outlook.office365.com/owa/calendar/…/calendar.ics" onChange={(event) => setUrl(event.target.value)} /></label>
      <button type="submit" className="button button-outline" disabled={!url.trim()}><CalendarPlus size={14} /> Subscribe</button>
    </form>
    <div className="button-row">
      <label className="button button-outline file-button"><Upload size={14} /> Import .ics file
        <input type="file" accept=".ics,text/calendar" onChange={async (event) => {
          const file = event.target.files?.[0]
          if (!file) return
          const content = await file.text()
          setFeeds([...feeds, { id: crypto.randomUUID(), name: file.name.replace(/\.ics$/i, ''), content, color: color() }])
          event.target.value = ''
        }} />
      </label>
      <button type="button" className="button" disabled={busy || !feeds.length} onClick={async () => { setBusy(true); await syncFeeds(); setBusy(false) }}><RefreshCw size={14} /> Sync now</button>
    </div>
    <p className="field-help">Outlook: Settings → Calendar → Shared calendars → Publish a calendar, then copy the ICS link. Apple iCloud: share the calendar publicly and copy its webcal link. Subscriptions are read-only and refresh every 30 minutes.</p>
  </>
}

export const calendars: PlannerPlugin = {
  id: 'ics',
  name: 'More calendars',
  emoji: '📆',
  category: 'Integrations',
  description: 'Show Outlook, iCloud, and any other iCalendar (ICS) feed next to your events. Subscribe by address or import a file.',
  privacy: 'Your browser fetches each calendar address directly.',
  Background: FeedSync,
  Settings: FeedSettings,
}

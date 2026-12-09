import { useEffect } from 'react'
import { notificationPermission, requestNotifications, showNotification } from './desktop'
import type { PlannerEvent } from './model'
import { readStored, writeStored } from './storage'

const FIRED = 'open-planner:reminders-fired'
const LATE = 10 * 60_000

/** Ask once for permission to show reminders as system notifications. */
export function askForReminders() {
  requestNotifications()
}

/** Show a notification for each reminder on a local event while the planner is open. Google sends its own. */
export function useEventReminders(events: PlannerEvent[]) {
  useEffect(() => {
    const due = events.filter((event) => event.reminders?.length && (!event.calendarId || event.calendarId === 'local'))
    if (!due.length) return
    let active = true
    async function check() {
      if (await notificationPermission() !== 'granted' || !active) return
      const now = Date.now()
      const fired = new Set(readStored<string[]>(FIRED, []))
      const fresh: string[] = []
      for (const event of due) {
        const start = new Date(event.allDay ? `${event.start}T09:00` : event.start).getTime()
        for (const minutes of event.reminders!) {
          const at = start - minutes * 60_000
          const key = `${event.id}|${event.start}|${minutes}`
          if (now < at || now - at > LATE || fired.has(key)) continue
          fresh.push(key)
          const when = minutes === 0 ? 'Starting now' : `Starts in ${minutes >= 60 ? `${Math.round(minutes / 60)} h` : `${minutes} min`}`
          showNotification(event.title || 'Event', when, key)
        }
      }
      if (fresh.length) writeStored<string[]>(FIRED, (previous) => [...previous, ...fresh].slice(-200), [])
    }
    void check()
    const timer = window.setInterval(check, 30_000)
    return () => { active = false; window.clearInterval(timer) }
  }, [events])
}

import { addDays, dateFromDay, dayKey } from './model'
import { desktopRequest, isDesktop } from './desktop'
import type { Attendee, EventDraft, PlannerEvent } from './model'

const IDENTITY_SCRIPT = 'https://accounts.google.com/gsi/client'
const CALENDAR_API = 'https://www.googleapis.com/calendar/v3'
export const GOOGLE_CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.events',
] as const


interface TokenResponse {
  access_token?: string
  expires_in?: number | string
  error?: string
}

interface GoogleOAuth {
  initTokenClient(settings: {
    client_id: string
    scope: string
    include_granted_scopes: boolean
    callback: (response: TokenResponse) => void
    error_callback: (error: { type: string }) => void
  }): { requestAccessToken(settings: { prompt: string }): void }
  hasGrantedAllScopes(response: TokenResponse, scope: string): boolean
  revoke(token: string, callback: (response: { successful: boolean }) => void): void
}

const getOAuth = () => (window as Window & {
  google?: { accounts?: { oauth2?: GoogleOAuth } }
}).google?.accounts?.oauth2

export interface GoogleCalendar {
  id: string
  name: string
  writable: boolean
  primary?: boolean
  timeZone?: string
}

export class GoogleCalendarError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message)
    this.name = 'GoogleCalendarError'
  }
}

let identityLoad: Promise<GoogleOAuth> | undefined

function loadIdentity(): Promise<GoogleOAuth> {
  const ready = getOAuth()
  if (ready) return Promise.resolve(ready)

  identityLoad ??= new Promise<GoogleOAuth>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = IDENTITY_SCRIPT
    script.async = true
    const fail = () => {
      window.clearTimeout(timeout)
      script.remove()
      reject(new GoogleCalendarError('Google sign-in could not load. Check your connection and try again.'))
    }
    const timeout = window.setTimeout(fail, 12000)
    script.addEventListener('error', fail, { once: true })
    script.addEventListener('load', () => {
      const oauth = getOAuth()
      if (!oauth) {
        fail()
        return
      }
      window.clearTimeout(timeout)
      resolve(oauth)
    }, { once: true })
    document.head.append(script)
  }).catch((error: unknown) => {
    identityLoad = undefined
    throw error
  })

  return identityLoad
}

export async function preloadGoogle(): Promise<void> {
  if (!isDesktop) await loadIdentity()
}

export async function connectGoogle(clientId: string, clientSecret?: string): Promise<string> {
  if (!clientId.trim()) {
    throw new GoogleCalendarError('Set a Google OAuth client ID to connect your calendar.')
  }

  if (isDesktop) {
    return desktopRequest({ command: 'connectGoogle', clientId, ...(clientSecret ? { clientSecret } : {}) })
  }

  // Use the preloaded library in the same user gesture whenever it is ready.
  const oauth = getOAuth() ?? await loadIdentity()
  return new Promise((resolve, reject) => {
    const client = oauth.initTokenClient({
      client_id: clientId.trim(),
      scope: GOOGLE_CALENDAR_SCOPES.join(' '),
      include_granted_scopes: false,
      callback: (response) => {
        const expiresIn = Number(response.expires_in)
        if (response.error || !response.access_token || !Number.isFinite(expiresIn) || expiresIn <= 0) {
          reject(new GoogleCalendarError('Google Calendar authorization did not complete.'))
          return
        }
        if (!GOOGLE_CALENDAR_SCOPES.every((scope) => oauth.hasGrantedAllScopes(response, scope))) {
          reject(new GoogleCalendarError('Grant access to Google Calendar events to connect.'))
          return
        }
        resolve(response.access_token)
      },
      error_callback: ({ type }) => {
        const message = type === 'popup_failed_to_open'
          ? 'Allow pop-ups for this site and try connecting again.'
          : 'Google Calendar sign-in did not complete.'
        reject(new GoogleCalendarError(message))
      },
    })
    client.requestAccessToken({ prompt: 'select_account' })
  })
}

export function cancelGoogleConnection() {
  if (isDesktop) void desktopRequest({ command: 'cancelGoogle' }).catch(() => {})
}

export async function disconnectGoogle(token: string): Promise<void> {
  if (isDesktop) {
    await desktopRequest({ command: 'disconnectGoogle', token })
    return
  }
  const oauth = await loadIdentity()
  return new Promise((resolve, reject) => {
    oauth.revoke(token, ({ successful }) => {
      if (successful) resolve()
      else reject(new GoogleCalendarError('Google could not revoke calendar access.'))
    })
  })
}

interface GoogleCalendarResource {
  id: string
  summary?: string
  summaryOverride?: string
  accessRole: 'freeBusyReader' | 'reader' | 'writer' | 'owner'
  primary?: boolean
  timeZone?: string
}

interface GoogleEventTime {
  date?: string
  dateTime?: string
  timeZone?: string
}

interface GoogleEventResource {
  id: string
  summary?: string
  status?: string
  eventType?: string
  locked?: boolean
  start?: GoogleEventTime
  end?: GoogleEventTime
  description?: string
  location?: string
  recurrence?: string[]
  recurringEventId?: string
  colorId?: string
  transparency?: 'opaque' | 'transparent'
  visibility?: 'default' | 'public' | 'private' | 'confidential'
  organizer?: { email?: string; displayName?: string; self?: boolean }
  attendees?: { email?: string; displayName?: string; responseStatus?: Attendee['status']; organizer?: boolean; resource?: boolean }[]
  hangoutLink?: string
  conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] }
  reminders?: { useDefault?: boolean; overrides?: { method?: string; minutes?: number }[] }
  extendedProperties?: { private?: Record<string, string> }
}

/** Google Calendar's event colors, by colorId. */
export const GOOGLE_EVENT_COLORS: Record<string, { name: string; hex: string }> = {
  '1': { name: 'Lavender', hex: '#7986cb' }, '2': { name: 'Sage', hex: '#33b679' }, '3': { name: 'Grape', hex: '#8e24aa' },
  '4': { name: 'Flamingo', hex: '#e67c73' }, '5': { name: 'Banana', hex: '#f6bf26' }, '6': { name: 'Tangerine', hex: '#f4511e' },
  '7': { name: 'Peacock', hex: '#039be5' }, '8': { name: 'Graphite', hex: '#616161' }, '9': { name: 'Blueberry', hex: '#3f51b5' },
  '10': { name: 'Basil', hex: '#0b8043' }, '11': { name: 'Tomato', hex: '#d50000' },
}
const LINKS_KEY = 'openPlannerLinks'

interface Page<T> {
  items?: T[]
  nextPageToken?: string
}

function calendarEventsPath(calendarId: string): string {
  return `/calendars/${encodeURIComponent(calendarId)}/events`
}

function eventPath(calendarId: string, eventId: string): string {
  return `${calendarEventsPath(calendarId)}/${encodeURIComponent(eventId)}`
}

async function googleRequest<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${CALENDAR_API}${path}`, {
      ...init,
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    })
  } catch (error) {
    if (init.signal?.aborted) throw error
    throw new GoogleCalendarError('Google Calendar is unreachable. Check your connection and try again.')
  }
  if (response.ok) {
    if (response.status === 204) return undefined as T
    try {
      return await response.json() as T
    } catch (error) {
      if (init.signal?.aborted) throw error
      throw new GoogleCalendarError('Google Calendar returned an unreadable response. Try refreshing.')
    }
  }

  const messages: Record<number, string> = {
    400: 'Google Calendar did not accept these event details. Check the dates and event information.',
    401: 'Your Google Calendar session expired. Reconnect to continue.',
    403: 'Google Calendar denied this request. Check your calendar permissions or Google API setup.',
    404: 'This Google calendar or event could not be found.',
    409: 'Google Calendar detected a conflict. Refresh the calendar and try again.',
    410: 'This Google Calendar event is no longer available.',
    429: 'Google Calendar is receiving too many requests. Try again shortly.',
  }
  const message = messages[response.status] ?? 'Google Calendar could not complete the request. Try again shortly.'
  throw new GoogleCalendarError(message, response.status)
}

async function listAll<T>(
  token: string,
  path: string,
  query: URLSearchParams,
  signal?: AbortSignal,
): Promise<T[]> {
  const items: T[] = []
  let pageToken: string | undefined
  do {
    if (pageToken) query.set('pageToken', pageToken)
    const page: Page<T> = await googleRequest(token, `${path}?${query}`, { signal })
    items.push(...(page.items ?? []))
    pageToken = page.nextPageToken
  } while (pageToken)
  return items
}

export async function listGoogleCalendars(token: string, signal?: AbortSignal): Promise<GoogleCalendar[]> {
  const query = new URLSearchParams({ minAccessRole: 'reader', maxResults: '250' })
  const calendars = await listAll<GoogleCalendarResource>(token, '/users/me/calendarList', query, signal)
  return calendars.map((calendar) => ({
    id: calendar.id,
    name: calendar.summaryOverride || calendar.summary || 'Untitled calendar',
    writable: calendar.accessRole === 'owner' || calendar.accessRole === 'writer',
    primary: calendar.primary,
    timeZone: calendar.timeZone,
  })).sort((left, right) => Number(Boolean(right.primary)) - Number(Boolean(left.primary)) || left.name.localeCompare(right.name))
}

function normalizeEvent(event: GoogleEventResource, calendar: GoogleCalendar): PlannerEvent | undefined {
  const allDay = Boolean(event.start?.date)
  const start = allDay ? event.start?.date : event.start?.dateTime
  const end = allDay ? event.end?.date : event.end?.dateTime
  if (!event.id || !start || !end || event.status === 'cancelled') return undefined
  return {
    id: event.id,
    title: event.summary || 'Untitled event',
    start,
    end,
    allDay,
    description: event.description,
    location: event.location,
    calendarId: calendar.id,
    calendarName: calendar.name,
    readOnly: !calendar.writable || Boolean(event.locked) || Boolean(event.eventType && event.eventType !== 'default'),
    recurrence: event.recurrence,
    recurringEventId: event.recurringEventId,
    timeZone: event.start?.timeZone,
    endTimeZone: event.end?.timeZone,
    color: event.colorId ? GOOGLE_EVENT_COLORS[event.colorId]?.hex : undefined,
    free: event.transparency === 'transparent' || undefined,
    visibility: event.visibility === 'public' || event.visibility === 'private' ? event.visibility : event.visibility === 'confidential' ? 'private' : undefined,
    organizer: event.organizer?.displayName || event.organizer?.email,
    attendees: event.attendees?.filter((attendee) => attendee.email && !attendee.resource).map((attendee) => ({
      email: attendee.email!, name: attendee.displayName, status: attendee.responseStatus, organizer: attendee.organizer,
    })),
    conference: event.hangoutLink ?? event.conferenceData?.entryPoints?.find((entry) => entry.entryPointType === 'video')?.uri,
    reminders: event.reminders?.useDefault === false ? (event.reminders.overrides ?? []).map((reminder) => reminder.minutes ?? 0) : undefined,
    links: event.extendedProperties?.private?.[LINKS_KEY]?.split('\n').filter(Boolean) || undefined,
  }
}

export async function listGoogleEvents(
  token: string,
  calendar: GoogleCalendar,
  start: Date,
  end: Date,
  signal?: AbortSignal,
): Promise<PlannerEvent[]> {
  // Google filters all-day events in the calendar's time zone. Pad the API
  // window, then apply local-day boundaries to the returned date-only events.
  const padding = 2 * 24 * 60 * 60 * 1000
  const query = new URLSearchParams({
    timeMin: new Date(start.getTime() - padding).toISOString(),
    timeMax: new Date(end.getTime() + padding).toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '2500',
  })
  const resources = await listAll<GoogleEventResource>(token, calendarEventsPath(calendar.id), query, signal)
  const firstDay = dayKey(start)
  const endDay = dayKey(end)
  const lastDay = end > dateFromDay(endDay) ? dayKey(addDays(end, 1)) : endDay
  return resources.flatMap((resource) => {
    const event = normalizeEvent(resource, calendar)
    if (!event) return []
    const overlaps = event.allDay
      ? event.end > firstDay && event.start < lastDay
      : new Date(event.end) > start && new Date(event.start) < end
    return overlaps ? [event] : []
  })
}

function eventTime(value: string, allDay: boolean, timeZone: string | undefined, converting: boolean) {
  if (!converting) return allDay ? { date: value } : { dateTime: value, timeZone }
  // A patch between date formats needs to clear the previous representation.
  return allDay
    ? { date: value, dateTime: null, timeZone: null }
    : { dateTime: value, timeZone, date: null }
}

export async function saveGoogleEvent(token: string, draft: EventDraft, existing?: PlannerEvent): Promise<PlannerEvent> {
  const calendarId = draft.calendarId ?? existing?.calendarId
  if (!calendarId) throw new GoogleCalendarError('Choose a Google calendar to save this event.')
  if (existing?.readOnly) throw new GoogleCalendarError('This Google Calendar event is read-only.')
  if (existing && existing.calendarId !== calendarId) {
    throw new GoogleCalendarError('Choose the original Google calendar when editing this event.')
  }

  const converting = existing !== undefined && existing.allDay !== draft.allDay
  const colorId = Object.entries(GOOGLE_EVENT_COLORS).find(([, color]) => color.hex === draft.color)?.[0]
  const attendeesChanged = JSON.stringify(draft.attendees ?? []) !== JSON.stringify(existing?.attendees ?? [])
  const conferenceRemoved = !!existing?.conference && !draft.conference
  const body = JSON.stringify({
    summary: draft.title,
    start: eventTime(draft.start, draft.allDay, draft.timeZone ?? existing?.timeZone, converting),
    end: eventTime(draft.end, draft.allDay, draft.endTimeZone ?? existing?.endTimeZone, converting),
    description: draft.description ?? (existing?.description ? '' : undefined),
    location: draft.location ?? (existing?.location ? '' : undefined),
    recurrence: existing?.recurringEventId ? undefined : draft.recurrence ?? (existing?.recurrence ? [] : undefined),
    colorId: colorId ?? (existing?.color ? null : undefined),
    transparency: draft.free ? 'transparent' : 'opaque',
    visibility: draft.visibility ?? 'default',
    attendees: attendeesChanged ? (draft.attendees ?? []).map((attendee) => ({ email: attendee.email, displayName: attendee.name, responseStatus: attendee.status, organizer: attendee.organizer })) : undefined,
    reminders: draft.reminders ? { useDefault: false, overrides: draft.reminders.map((minutes) => ({ method: 'popup', minutes })) } : { useDefault: true },
    extendedProperties: { private: { [LINKS_KEY]: (draft.links ?? []).join('\n') } },
    conferenceData: draft.addConference && !draft.conference
      ? { createRequest: { requestId: crypto.randomUUID(), conferenceSolutionKey: { type: 'hangoutsMeet' } } }
      : conferenceRemoved ? null : undefined,
  })
  const query = new URLSearchParams()
  if (draft.addConference || conferenceRemoved) query.set('conferenceDataVersion', '1')
  if (attendeesChanged) query.set('sendUpdates', 'all')
  const path = `${existing ? eventPath(calendarId, existing.id) : calendarEventsPath(calendarId)}${query.size ? `?${query}` : ''}`
  const resource = await googleRequest<GoogleEventResource>(token, path, { method: existing ? 'PATCH' : 'POST', body })
  const event = normalizeEvent(resource, { id: calendarId, name: existing?.calendarName ?? 'Google Calendar', writable: true })
  if (!event) throw new GoogleCalendarError('Refresh Google Calendar to see the saved event.')
  return event
}

export async function deleteGoogleEvent(token: string, event: PlannerEvent): Promise<void> {
  if (!event.calendarId) throw new GoogleCalendarError('The event has no Google calendar.')
  if (event.readOnly) throw new GoogleCalendarError('This Google Calendar event is read-only.')
  try {
    await googleRequest<void>(token, eventPath(event.calendarId, event.id), { method: 'DELETE' })
  } catch (error) {
    if (!(error instanceof GoogleCalendarError && error.status === 410)) throw error
  }
}

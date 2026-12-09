import { useEffect, useRef, useState } from 'react'
import { cancelGoogleConnection, connectGoogle, deleteGoogleEvent, disconnectGoogle, listGoogleCalendars, listGoogleEvents, preloadGoogle, saveGoogleEvent, type GoogleCalendar } from './google'
import { type EventDraft, type PlannerEvent } from './model'

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Google Calendar is unavailable.'
}

function expired(error: unknown) {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 401
}

export function useGoogleCalendar(clientId: string, rangeStart: number, rangeEnd: number) {
  const [token, setToken] = useState('')
  const [calendars, setCalendars] = useState<GoogleCalendar[]>([])
  const [events, setEvents] = useState<PlannerEvent[]>([])
  const [error, setError] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [loading, setLoading] = useState(false)
  const [revision, setRevision] = useState(0)
  const signIn = useRef<AbortController | null>(null)
  const refresh = () => setRevision((previous) => previous + 1)

  function clearSession() {
    setToken('')
    setCalendars([])
    setEvents([])
    setLoading(false)
  }

  function handleError(error: unknown) {
    if (expired(error)) {
      clearSession()
      setError('Your Google Calendar session expired. Reconnect to continue syncing.')
    } else {
      setError(message(error))
    }
  }

  /** Pass `id` when the client ID was just entered and isn't in state yet. */
  async function connect(id = clientId, clientSecret?: string) {
    if (signIn.current) return
    const request = new AbortController()
    signIn.current = request
    setConnecting(true)
    setError('')
    try {
      const accessToken = await connectGoogle(id.trim(), clientSecret)
      if (!accessToken || request.signal.aborted) return
      const available = await listGoogleCalendars(accessToken, request.signal)
      if (request.signal.aborted) return
      setCalendars(available)
      setToken(accessToken)
    } catch (error) {
      if (!request.signal.aborted) handleError(error)
    } finally {
      signIn.current = null
      setConnecting(false)
    }
  }

  function cancelConnect() {
    signIn.current?.abort()
    cancelGoogleConnection()
  }

  async function disconnect() {
    clearSession()
    setError('')
    try {
      await disconnectGoogle(token)
    } catch (error) {
      setError(message(error))
    }
  }

  useEffect(() => {
    if (clientId.trim().endsWith('.apps.googleusercontent.com')) void preloadGoogle().catch(() => {})
  }, [clientId])

  useEffect(() => {
    if (!token) return
    const request = new AbortController()
    setLoading(true)
    async function load() {
      const results = await Promise.allSettled(calendars.map((calendar) =>
        listGoogleEvents(token, calendar, new Date(rangeStart), new Date(rangeEnd), request.signal)))
      if (request.signal.aborted) return
      const failures = results.filter((result) => result.status === 'rejected')
      const authFailure = failures.find((result) => expired(result.reason))
      if (authFailure) {
        handleError(authFailure.reason)
        return
      }
      setEvents(results.flatMap((result) => result.status === 'fulfilled' ? result.value : []))
      setError(failures.length ? `Some calendars could not be loaded. ${message(failures[0].reason)}` : '')
      setLoading(false)
    }
    void load()
    return () => request.abort()
  }, [token, calendars, rangeStart, rangeEnd, revision])

  useEffect(() => {
    if (!token) return
    function refreshVisible() {
      if (document.visibilityState === 'visible') refresh()
    }
    const interval = window.setInterval(refreshVisible, 60_000)
    document.addEventListener('visibilitychange', refreshVisible)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', refreshVisible)
    }
  }, [token])

  async function save(draft: EventDraft, existing?: PlannerEvent) {
    if (!token) throw new Error('Connect Google Calendar to save this event.')
    try {
      await saveGoogleEvent(token, draft, existing)
      refresh()
    } catch (error) {
      if (expired(error)) handleError(error)
      throw error
    }
  }

  async function remove(event: PlannerEvent) {
    if (!token) throw new Error('Connect Google Calendar to delete this event.')
    try {
      await deleteGoogleEvent(token, event)
      refresh()
    } catch (error) {
      if (expired(error)) handleError(error)
      throw error
    }
  }

  return { connected: !!token, calendars, events, error, connecting, loading, connect, cancelConnect, disconnect, refresh, save, remove }
}

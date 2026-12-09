import { useEffect, useState, type CSSProperties } from 'react'
import { Coffee, Pause, Play, Square, Timer, TimerReset } from 'lucide-react'
import { notificationPermission, requestNotifications, showNotification } from '../desktop'
import { formatMinutes, type Task } from '../model'
import { getTasks, readPluginData, updateTask, usePluginData, writePluginData } from '../planner'
import type { PlannerPlugin } from './types'

type Phase = 'focus' | 'break'
type TimerState = { taskId: string; title: string; phase: Phase; endsAt?: number; remaining?: number; phaseStart: number; length: number }
type FocusSettings = { focus: number; rest: number; sound: boolean }
export type FocusSession = { taskId: string; title: string; start: string; minutes: number }
const DEFAULT_SETTINGS: FocusSettings = { focus: 25, rest: 5, sound: true }

function chime() {
  try {
    const audio = new AudioContext()
    for (const [index, frequency] of [660, 880].entries()) {
      const oscillator = audio.createOscillator()
      const gain = audio.createGain()
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0.0001, audio.currentTime + index * 0.18)
      gain.gain.exponentialRampToValueAtTime(0.2, audio.currentTime + index * 0.18 + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + index * 0.18 + 0.5)
      oscillator.connect(gain).connect(audio.destination)
      oscillator.start(audio.currentTime + index * 0.18)
      oscillator.stop(audio.currentTime + index * 0.18 + 0.55)
    }
  } catch { /* Audio is optional. */ }
}

function logFocus(state: TimerState, minutes: number) {
  if (minutes < 1) return
  updateTask(state.taskId, (task) => ({ timeSpent: (task.timeSpent ?? 0) + minutes }))
  writePluginData<FocusSession[]>('focus', 'sessions', (sessions) => [...sessions, { taskId: state.taskId, title: state.title, start: new Date(state.phaseStart).toISOString(), minutes }], [])
}

function startFocus(task: Pick<Task, 'id' | 'title'>) {
  const settings = readPluginData('focus', 'settings', DEFAULT_SETTINGS)
  const current = readPluginData<TimerState | null>('focus', 'timer', null)
  if (current?.phase === 'focus') stopTimer()
  const length = settings.focus * 60000
  writePluginData<TimerState | null>('focus', 'timer', { taskId: task.id, title: task.title, phase: 'focus', endsAt: Date.now() + length, phaseStart: Date.now(), length })
  requestNotifications()
}

function stopTimer() {
  const state = readPluginData<TimerState | null>('focus', 'timer', null)
  if (state?.phase === 'focus') {
    const elapsed = state.length - (state.endsAt ? Math.max(0, state.endsAt - Date.now()) : state.remaining ?? state.length)
    logFocus(state, Math.round(elapsed / 60000))
  }
  writePluginData('focus', 'timer', null)
}

function notify(text: string) {
  if (readPluginData('focus', 'settings', DEFAULT_SETTINGS).sound) chime()
  if (document.hidden) void notificationPermission().then((permission) => {
    if (permission === 'granted') showNotification('Open Planner', text)
  })
}

function TimerOverlay() {
  const [state, setState] = usePluginData<TimerState | null>('focus', 'timer', null)
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!state?.endsAt) return
    const timer = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(timer)
  }, [state?.endsAt])
  const left = state ? state.endsAt ? Math.max(0, state.endsAt - now) : state.remaining ?? 0 : 0

  useEffect(() => {
    if (!state?.endsAt || left > 0) return
    if (state.phase === 'focus') {
      logFocus(state, Math.round(state.length / 60000))
      const rest = readPluginData('focus', 'settings', DEFAULT_SETTINGS).rest * 60000
      notify(`Focus session done: ${state.title}. Take a ${rest / 60000}-minute break.`)
      setState({ ...state, phase: 'break', endsAt: Date.now() + rest, phaseStart: Date.now(), length: rest })
    } else {
      notify('Break over. Ready for another round?')
      setState({ ...state, phase: 'focus', endsAt: undefined, remaining: readPluginData('focus', 'settings', DEFAULT_SETTINGS).focus * 60000, phaseStart: Date.now(), length: readPluginData('focus', 'settings', DEFAULT_SETTINGS).focus * 60000 })
    }
  }, [left, state, setState])

  const label = `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`
  useEffect(() => {
    if (!state) return
    const previous = document.title
    document.title = `${state.endsAt ? label : 'Paused'} · ${state.phase === 'focus' ? state.title : 'Break'}`
    return () => { document.title = previous }
  }, [state, label])

  if (!state) return null
  const progress = 1 - left / state.length
  return (
    <div className="focus-timer" data-phase={state.phase} role="timer" aria-label={`${state.phase === 'focus' ? 'Focus' : 'Break'} timer`}>
      <span className="focus-ring" style={{ '--progress': `${progress * 360}deg` } as CSSProperties}>{state.phase === 'focus' ? <Timer size={14} /> : <Coffee size={14} />}</span>
      <span className="focus-text"><strong>{label}</strong><span>{state.phase === 'focus' ? state.title : 'Break'}</span></span>
      {state.endsAt
        ? <button type="button" className="icon-button" aria-label="Pause" onClick={() => setState({ ...state, endsAt: undefined, remaining: left })}><Pause size={15} /></button>
        : <button type="button" className="icon-button" aria-label="Resume" onClick={() => setState({ ...state, endsAt: Date.now() + (state.remaining ?? 0) })}><Play size={15} /></button>}
      {state.phase === 'break' && <button type="button" className="icon-button" aria-label="Skip break" onClick={() => {
        const task = getTasks().find((current) => current.id === state.taskId)
        startFocus(task ?? { id: state.taskId, title: state.title })
      }}><TimerReset size={15} /></button>}
      <button type="button" className="icon-button" aria-label="Stop timer" onClick={stopTimer}><Square size={13} /></button>
    </div>
  )
}

export const focusTimer: PlannerPlugin = {
  id: 'focus',
  name: 'Focus timer',
  emoji: '🍅',
  category: 'Focus & review',
  description: 'Start a Pomodoro timer on any to-do. Breaks follow automatically, and the time you focus is logged on the to-do.',
  Overlay: TimerOverlay,
  TaskActions: ({ task }) => task.completed ? null : (
    <button type="button" className="icon-button" aria-label={`Focus on ${task.title}`} title="Start focus timer" onClick={() => startFocus(task)}><Timer size={15} /></button>
  ),
  TaskBadges: ({ task }) => task.timeSpent ? <span className="badge" title="Time focused"><Timer size={11} /> {formatMinutes(task.timeSpent)} focused</span> : null,
  Settings: () => {
    const [settings, setSettings] = usePluginData('focus', 'settings', DEFAULT_SETTINGS)
    return <>
      <div className="field-row">
        <label className="field">Focus length
          <select value={settings.focus} onChange={(event) => setSettings({ ...settings, focus: Number(event.target.value) })}>
            {[15, 20, 25, 30, 45, 50, 60, 90].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
          </select>
        </label>
        <label className="field">Break length
          <select value={settings.rest} onChange={(event) => setSettings({ ...settings, rest: Number(event.target.value) })}>
            {[3, 5, 10, 15, 20].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
          </select>
        </label>
      </div>
      <label className="check-field"><input type="checkbox" checked={settings.sound} onChange={(event) => setSettings({ ...settings, sound: event.target.checked })} /> Play a chime when a session ends</label>
    </>
  },
}

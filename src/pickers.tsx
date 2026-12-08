import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays, dateFromDay, dayKey, formatMinutes, shiftDay } from './model'

const monthTitle = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })
const weekdayNarrow = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' })
const buttonDate = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const buttonDateYear = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
const clockFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

/** A popover in a portal, pinned under (or above) its anchor so scrolling containers never clip it. */
export function Popover({ anchor, onClose, children, className = '', width }: {
  anchor: RefObject<HTMLElement | null>; onClose: () => void; children: ReactNode; className?: string; width?: number
}) {
  const panel = useRef<HTMLDivElement>(null)
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' })
  useLayoutEffect(() => {
    function place() {
      const box = anchor.current?.getBoundingClientRect()
      const own = panel.current?.getBoundingClientRect()
      if (!box || !own) return
      const below = box.bottom + 4 + own.height <= window.innerHeight - 8
      const top = below ? box.bottom + 4 : Math.max(8, box.top - 4 - own.height)
      const left = Math.max(8, Math.min(box.left, window.innerWidth - own.width - 8))
      setStyle({ top, left, width })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true) }
  }, [anchor, width])
  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node
      if (!panel.current?.contains(target) && !anchor.current?.contains(target)) onClose()
    }
    const onKey = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose() } }
    document.addEventListener('pointerdown', onPointer, true)
    document.addEventListener('keydown', onKey, true)
    return () => { document.removeEventListener('pointerdown', onPointer, true); document.removeEventListener('keydown', onKey, true) }
  }, [anchor, onClose])
  return createPortal(<div ref={panel} className={`popover ${className}`} style={style}>{children}</div>, document.body)
}

/** A month grid. `value` is highlighted; `marked` days get a dot. */
export function MonthGrid({ value, onPick, today = dayKey(new Date()) }: { value?: string; onPick: (day: string) => void; today?: string }) {
  const [month, setMonth] = useState(() => dateFromDay(value ?? today))
  const [focus, setFocus] = useState(value ?? today)
  const grid = useRef<HTMLDivElement>(null)
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const start = addDays(first, -((first.getDay() + 6) % 7))
  const days = Array.from({ length: 42 }, (_, index) => dayKey(addDays(start, index)))

  useEffect(() => {
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus({ preventScroll: true })
  }, [focus])

  function move(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key]
    if (!step) return
    event.preventDefault()
    const next = shiftDay(focus, step)
    const date = dateFromDay(next)
    if (date.getMonth() !== month.getMonth()) setMonth(new Date(date.getFullYear(), date.getMonth(), 1))
    setFocus(next)
  }

  return (
    <div className="month-grid">
      <div className="month-grid-head">
        <strong>{monthTitle.format(month)}</strong>
        <button type="button" className="icon-button" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={15} /></button>
        <button type="button" className="icon-button" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={15} /></button>
      </div>
      <div className="month-grid-days" role="grid" ref={grid} onKeyDown={move}>
        {days.slice(0, 7).map((day) => <span key={day} className="month-grid-weekday" aria-hidden="true">{weekdayNarrow.format(dateFromDay(day))}</span>)}
        {days.map((day) => {
          const date = dateFromDay(day)
          return (
            <button key={day} type="button" data-day={day} tabIndex={day === focus ? 0 : -1}
              aria-label={buttonDateYear.format(date)} aria-pressed={day === value}
              data-outside={date.getMonth() !== month.getMonth()} data-today={day === today}
              onClick={() => onPick(day)}>{date.getDate()}</button>
          )
        })}
      </div>
    </div>
  )
}

export function dayButtonLabel(day: string, today = dayKey(new Date())) {
  if (day === today) return 'Today'
  if (day === shiftDay(today, 1)) return 'Tomorrow'
  if (day === shiftDay(today, -1)) return 'Yesterday'
  const date = dateFromDay(day)
  return (date.getFullYear() === dateFromDay(today).getFullYear() ? buttonDate : buttonDateYear).format(date)
}

/** A date field: shows the day in words and opens a month grid with shortcuts. */
export function DatePicker({ value, onChange, placeholder = 'Empty', label, clearable = true, className = 'property-input', shortcuts = true, children }: {
  value?: string; onChange: (day: string | undefined) => void; placeholder?: string; label: string
  clearable?: boolean; className?: string; shortcuts?: boolean; children?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const today = dayKey(new Date())
  const pick = (day: string | undefined) => { onChange(day); setOpen(false) }
  const nextMonday = shiftDay(today, ((8 - dateFromDay(today).getDay()) % 7) || 7)
  return <>
    <button ref={trigger} type="button" className={`date-trigger ${className}`} aria-label={value ? `${label}: ${dayButtonLabel(value, today)}` : label}
      aria-haspopup="dialog" aria-expanded={open} data-empty={!value} onClick={() => setOpen(!open)}>
      {children ?? (value ? dayButtonLabel(value, today) : placeholder)}
    </button>
    {open && (
      <Popover anchor={trigger} onClose={() => setOpen(false)} className="date-popover">
        {shortcuts && (
          <div className="date-shortcuts">
            <button type="button" onClick={() => pick(today)}>Today</button>
            <button type="button" onClick={() => pick(shiftDay(today, 1))}>Tomorrow</button>
            <button type="button" onClick={() => pick(nextMonday)}>Next week</button>
          </div>
        )}
        <MonthGrid value={value} today={today} onPick={pick} />
        {clearable && value && <button type="button" className="date-clear" onClick={() => pick(undefined)}>Clear</button>}
      </Popover>
    )}
  </>
}

export function clockLabel(minute: number) {
  return clockFormat.format(new Date(2026, 0, 1, Math.floor(minute / 60), minute % 60))
}

/** Reads "9", "930", "9:30", "9.30pm", "21:30", or "noon" as minutes after midnight. */
export function parseClock(text: string): number | null {
  const value = text.trim().toLowerCase().replace(/\s+/g, '')
  if (value === 'noon') return 720
  if (value === 'midnight') return 0
  const match = value.match(/^(\d{1,2})(?:[:.]?(\d{2}))?(a|am|p|pm)?$/)
  if (!match) return null
  let hours = Number(match[1])
  const minutes = Number(match[2] ?? 0)
  if (minutes > 59 || hours > 24) return null
  if (match[3]?.startsWith('p') && hours < 12) hours += 12
  if (match[3]?.startsWith('a') && hours === 12) hours = 0
  return (hours % 24) * 60 + minutes
}

/** A typed time with a list of quarter hours. `from` shows durations, as an end time does. */
export function TimePicker({ value, onChange, label, from }: { value: number; onChange: (minute: number) => void; label: string; from?: number }) {
  const [text, setText] = useState(clockLabel(value))
  const [open, setOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => setText(clockLabel(value)), [value])
  useEffect(() => {
    if (open) list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'center' })
  }, [open])
  const start = from ?? 0
  const options = Array.from({ length: 96 }, (_, index) => start + (from === undefined ? 0 : 15) + index * 15).filter((minute) => minute <= (from === undefined ? 1425 : start + 1440))

  function commit() {
    const parsed = parseClock(text)
    if (parsed === null) { setText(clockLabel(value)); return }
    const minute = from !== undefined && parsed <= from % 1440 ? parsed + 1440 * Math.ceil((from - parsed + 1) / 1440) : parsed
    onChange(from !== undefined ? minute : parsed)
  }

  return <>
    <input ref={input} className="time-input" aria-label={label} value={text} size={8}
      onFocus={(event) => { event.target.select(); setOpen(true) }}
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); commit(); setOpen(false); input.current?.blur() } }} />
    {open && (
      <Popover anchor={input} onClose={() => setOpen(false)} className="time-popover">
        <div ref={list} role="listbox" aria-label={label}>
          {options.map((minute) => (
            <button key={minute} type="button" role="option" aria-selected={minute === value} className="time-option"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => { setText(clockLabel(minute % 1440)); onChange(minute); setOpen(false) }}>
              {clockLabel(minute % 1440)}{from !== undefined && <span>{formatMinutes(minute - from)}</span>}
            </button>
          ))}
        </div>
      </Popover>
    )}
  </>
}

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'

/** A Notion-style dropdown anchored to its trigger. */
export function Menu({ label, trigger, children, align = 'start', className = 'button' }: {
  label: string; trigger: ReactNode; children: (close: () => void) => ReactNode; align?: 'start' | 'end'; className?: string
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false) }
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div className="menu" ref={root}>
      <button type="button" className={className} aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)}>{trigger}</button>
      {open && <div className={`menu-popover menu-${align}`} role="menu">{children(() => setOpen(false))}</div>}
    </div>
  )
}

export function MenuItem({ children, onClick, active }: { children: ReactNode; onClick: () => void; active?: boolean }) {
  return <button type="button" role="menuitem" className="menu-item" data-active={active} onClick={onClick}>{children}</button>
}

/** A labelled value. In the to-do panel it is a row; in a page header it collapses to an icon and its value. */
export function Property({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return <div className="page-property"><dt title={label}>{icon}<span className="property-label">{label}</span></dt><dd>{children}</dd></div>
}

export const EMOJI = ['📋', '✅', '📌', '🎯', '🚀', '📚', '💼', '🏠', '💡', '🧠', '🌱', '🔥', '⭐', '🎨', '🏃', '🧘', '🍎', '💪', '✍️', '📝', '🧩', '🔧', '🎵', '✈️', '🌙', '☕', '💰', '❤️', '🗂️', '📈', '🐛', '🧹', '🛒', '☀️', '🗓️', '🎓']

export function EmojiGrid({ onPick }: { onPick: (emoji: string) => void }) {
  return <div className="emoji-grid">{EMOJI.map((emoji) => <button type="button" key={emoji} onClick={() => onPick(emoji)}>{emoji}</button>)}</div>
}

/** The title row of a page, with an optional subtitle, actions on the right, and properties below. */
export function PageHeader({ title, titleId, subtitle, actions, children }: {
  title: ReactNode; titleId?: string; subtitle?: ReactNode; actions?: ReactNode; children?: ReactNode
}) {
  return (
    <header className="page-heading">
      <div className="page-title-row">
        <h1 id={titleId}>{title}</h1>
        {subtitle && <span className="page-subtitle">{subtitle}</span>}
        {actions && <div className="page-actions">{actions}</div>}
      </div>
      {children && <dl className="page-meta">{children}</dl>}
    </header>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="toggle" onClick={() => onChange(!checked)}><span /></button>
}

export function SettingsSection({ title, emoji, children }: { title: string; emoji: string; children: ReactNode }) {
  return <section className="settings-section"><h3><span aria-hidden="true">{emoji}</span> {title}</h3>{children}</section>
}

/** A modal dialog on the native <dialog> element, which handles focus and Escape. */
export function Dialog({ title, onClose, children, footer, width = 520 }: {
  title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: number
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    dialog?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => dialog?.close()
  }, [])
  return (
    <dialog ref={ref} className="app-dialog" style={{ width: `min(${width}px, calc(100vw - 32px))` }} aria-labelledby="app-dialog-title"
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === ref.current) onClose() }}>
      <header className="app-dialog-head">
        <h2 id="app-dialog-title">{title}</h2>
        <button type="button" className="icon-button" aria-label="Close" onClick={onClose}><X size={16} /></button>
      </header>
      <div className="app-dialog-body">{children}</div>
      {footer && <footer className="app-dialog-foot">{footer}</footer>}
    </dialog>
  )
}

/** The open RevealProperty, so opening another closes it at once. */
let openReveal: (() => void) | null = null

/**
 * A day property that shows only its icon (and a short value). Hovering or pressing it reveals the
 * details; pressing pins them open until you pick something, press Escape, or click elsewhere.
 * Only one is open at a time.
 */
export function RevealProperty({ label, value, trigger, set, children }: {
  label: string; value?: string; trigger: ReactNode; set?: boolean; children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const timer = useRef(0)
  const closeRef = useRef(() => {})
  closeRef.current = () => { window.clearTimeout(timer.current); setOpen(false); setPinned(false); if (openReveal === closeRef.current) openReveal = null }
  const close = () => closeRef.current()
  function show(pin: boolean) {
    window.clearTimeout(timer.current)
    if (openReveal && openReveal !== closeRef.current) openReveal()
    openReveal = closeRef.current
    setOpen(true)
    if (pin) setPinned(true)
  }
  useEffect(() => {
    if (!pinned) return
    const onPointer = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) close() }
    document.addEventListener('pointerdown', onPointer)
    return () => document.removeEventListener('pointerdown', onPointer)
  }, [pinned])
  useEffect(() => () => { window.clearTimeout(timer.current); if (openReveal === closeRef.current) openReveal = null }, [])
  return (
    <div className="page-property reveal-property" ref={root}
      onMouseEnter={() => { if (!pinned) show(false) }}
      onMouseLeave={() => { if (!pinned) timer.current = window.setTimeout(close, 120) }}
      onKeyDown={(event) => { if (event.key === 'Escape' && open) { event.stopPropagation(); close() } }}>
      <dt><span className="property-label">{label}</span></dt>
      <dd>
        <button type="button" className="reveal-trigger" aria-label={value ? `${label}: ${value}` : label} aria-expanded={open} data-set={set}
          onClick={() => { if (open && pinned) close(); else show(true) }}>{trigger}</button>
        {open && (
          <div className="reveal-panel" role="group" aria-label={label}>
            <span className="reveal-heading">{label}</span>
            <div className="reveal-body">{children(close)}</div>
          </div>
        )}
      </dd>
    </div>
  )
}

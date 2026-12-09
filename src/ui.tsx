import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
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
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    dialog?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => dialog?.close()
  }, [])
  return (
    <dialog ref={ref} className="app-dialog" style={{ width: `min(${width}px, calc(100vw - 32px))` }} aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === ref.current) onClose() }}>
      <header className="app-dialog-head">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="icon-button" aria-label="Close" onClick={onClose}><X size={16} /></button>
      </header>
      <div className="app-dialog-body">{children}</div>
      {footer && <footer className="app-dialog-foot">{footer}</footer>}
    </dialog>
  )
}

/* ——— In-app prompts, in place of the browser's prompt() and confirm() ——— */

type Ask = { kind: 'text' | 'confirm'; title: string; label?: string; body?: ReactNode; value?: string; placeholder?: string; action: string; danger?: boolean; resolve: (value: string | null) => void }
let showAsk: ((ask: Ask) => void) | null = null

/** Ask for a line of text in an app dialog. Resolves to the trimmed text, or null if cancelled or empty. */
export function askText({ title, label, value = '', placeholder, action = 'Save' }: { title: string; label?: string; value?: string; placeholder?: string; action?: string }) {
  return new Promise<string | null>((resolve) => {
    if (!showAsk) return resolve(null)
    showAsk({ kind: 'text', title, label, value, placeholder, action, resolve: (text) => resolve(text?.trim() || null) })
  })
}

/** Ask to confirm an action in an app dialog. */
export function askConfirm({ title, body, action = 'OK', danger }: { title: string; body?: ReactNode; action?: string; danger?: boolean }) {
  return new Promise<boolean>((resolve) => {
    if (!showAsk) return resolve(false)
    showAsk({ kind: 'confirm', title, body, action, danger, resolve: (answer) => resolve(answer !== null) })
  })
}

/** Renders whichever askText or askConfirm is waiting. Mount once, near the app root. */
export function AskHost() {
  const [ask, setAsk] = useState<Ask | null>(null)
  useEffect(() => {
    showAsk = (next) => setAsk((current) => { current?.resolve(null); return next })
    return () => { showAsk = null }
  }, [])
  if (!ask) return null
  return <AskDialog key={ask.title + ask.value} ask={ask} done={(value) => { ask.resolve(value); setAsk(null) }} />
}

function AskDialog({ ask, done }: { ask: Ask; done: (value: string | null) => void }) {
  const [value, setValue] = useState(ask.value ?? '')
  const ready = ask.kind === 'confirm' || value.trim().length > 0
  const submit = () => { if (ready) done(ask.kind === 'text' ? value : '') }
  return (
    <Dialog title={ask.title} width={420} onClose={() => done(null)} footer={<>
      <button type="button" className="button" onClick={() => done(null)} data-autofocus={ask.danger ? true : undefined}>Cancel</button>
      <button type="button" className={ask.danger ? 'button button-danger' : 'button button-primary'} disabled={!ready} onClick={submit}
        data-autofocus={ask.kind === 'confirm' && !ask.danger ? true : undefined}>{ask.action}</button>
    </>}>
      {ask.body && <div className="dialog-lead">{ask.body}</div>}
      {ask.kind === 'text' && (
        <form className="ask-form" onSubmit={(event) => { event.preventDefault(); submit() }}>
          <input data-autofocus aria-label={ask.label ?? ask.title} placeholder={ask.placeholder ?? ask.label} autoComplete="off" value={value}
            onFocus={(event) => event.currentTarget.select()} onChange={(event) => setValue(event.target.value)} />
        </form>
      )}
    </Dialog>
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

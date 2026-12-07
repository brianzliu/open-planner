import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { usePluginData, usePluginOn } from './planner'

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

export function Property({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return <div className="page-property"><dt>{icon} {label}</dt><dd>{children}</dd></div>
}

export const EMOJI = ['☀️', '🗓️', '🕰️', '✅', '📋', '📌', '🎯', '🚀', '📚', '💼', '🏠', '💡', '🧠', '🌱', '🔥', '⭐', '🎨', '🏃', '🧘', '🍎', '💪', '✍️', '📝', '🧩', '🔧', '🎵', '✈️', '🌙', '☕', '💰', '❤️', '🗂️', '📈', '🐛', '🧹', '🛒']
export const COVERS = [
  'linear-gradient(120deg, #f6d365, #fda085)', 'linear-gradient(120deg, #a1c4fd, #c2e9fb)', 'linear-gradient(120deg, #d4fc79, #96e6a1)',
  'linear-gradient(120deg, #fbc2eb, #a6c1ee)', 'linear-gradient(120deg, #e0c3fc, #8ec5fc)', 'linear-gradient(120deg, #fccb90, #d57eeb)',
  'linear-gradient(160deg, #0f2027, #2c5364)', 'linear-gradient(120deg, #e6dada, #274046)', '#e9e5e3', '#d3e5ef', '#dbeddb', '#fadec9',
]

export function EmojiGrid({ onPick }: { onPick: (emoji: string) => void }) {
  return <div className="emoji-grid">{EMOJI.map((emoji) => <button type="button" key={emoji} onClick={() => onPick(emoji)}>{emoji}</button>)}</div>
}

/** The icon, optional cover, title, and properties at the top of every page. */
export function PageHeader({ pageId, emoji, title, titleId, description, children }: {
  pageId: string; emoji: string; title: ReactNode; titleId?: string; description?: ReactNode; children?: ReactNode
}) {
  const themes = usePluginOn('themes')
  const [icons, setIcons] = usePluginData<Record<string, string>>('themes', 'icons', {})
  const [covers, setCovers] = usePluginData<Record<string, string>>('themes', 'covers', {})
  const icon = themes ? icons[pageId] ?? emoji : emoji
  const cover = themes ? covers[pageId] : undefined
  return (
    <header className="page-heading">
      {cover && (
        <div className="page-cover" style={{ background: cover }}>
          <Menu label="Change cover" className="button cover-button" align="end" trigger={<><ImagePlus size={14} /> Change cover</>}>
            {(close) => <div className="cover-grid">
              {COVERS.map((value) => <button type="button" key={value} aria-label="Use this cover" style={{ background: value }} onClick={() => { setCovers({ ...covers, [pageId]: value }); close() }} />)}
              <button type="button" className="menu-item" onClick={() => { const { [pageId]: _, ...rest } = covers; setCovers(rest); close() }}><X size={14} /> Remove cover</button>
            </div>}
          </Menu>
        </div>
      )}
      {themes ? (
        <div className="page-icon-row">
          <Menu label="Change page icon" className="page-icon page-icon-button" trigger={icon}>
            {(close) => <EmojiGrid onPick={(value) => { setIcons({ ...icons, [pageId]: value }); close() }} />}
          </Menu>
          {!cover && <button type="button" className="button add-cover" onClick={() => setCovers({ ...covers, [pageId]: COVERS[Math.floor(Math.random() * COVERS.length)] })}><ImagePlus size={14} /> Add cover</button>}
        </div>
      ) : <div className="page-icon" aria-hidden="true">{icon}</div>}
      <h1 id={titleId}>{title}</h1>
      {description && <p className="page-description">{description}</p>}
      {children && <dl className="page-properties">{children}</dl>}
    </header>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="toggle" onClick={() => onChange(!checked)}><span /></button>
}

export function SettingsSection({ title, emoji, children }: { title: string; emoji: string; children: ReactNode }) {
  return <section className="settings-section"><h3><span aria-hidden="true">{emoji}</span> {title}</h3>{children}</section>
}

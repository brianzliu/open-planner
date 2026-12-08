import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronRight } from 'lucide-react'

export type MenuEntry = {
  label: string
  icon?: ReactNode
  /** A shortcut or current value shown on the right. */
  hint?: string
  active?: boolean
  danger?: boolean
  run?: () => void
  /** A nested menu, opened on hover or with the right arrow key. */
  submenu?: MenuEntry[][]
  /** Custom content in a side panel, such as a date picker. Call `close` when done. */
  panel?: (close: () => void) => ReactNode
}

type Point = { x: number; y: number }

/** Opens a menu at the pointer for right-clicks, or under a button. Render `menu` somewhere in the tree. */
export function useContextMenu(build: () => MenuEntry[][], label: string) {
  const [at, setAt] = useState<Point | null>(null)
  const close = useCallback(() => setAt(null), [])
  return {
    open: at !== null,
    onContextMenu: (event: React.MouseEvent) => {
      if (event.shiftKey) return // Shift-right-click keeps the browser's own menu.
      event.preventDefault()
      setAt({ x: event.clientX, y: event.clientY })
    },
    openAt: (element: HTMLElement) => {
      const box = element.getBoundingClientRect()
      setAt({ x: box.left, y: box.bottom + 4 })
    },
    menu: at && <ContextMenu x={at.x} y={at.y} groups={build()} label={label} onClose={close} />,
  }
}

/** A right-click menu with groups, submenus, and side panels. Arrow keys move; Escape closes. */
export function ContextMenu({ x, y, groups, label, onClose }: { x: number; y: number; groups: MenuEntry[][]; label: string; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      const target = event.target as HTMLElement
      if (!root.current?.contains(target) && !target.closest?.('.popover')) onClose()
    }
    const onScroll = (event: Event) => { if (!root.current?.contains(event.target as Node)) onClose() }
    document.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onClose)
    return () => {
      document.removeEventListener('pointerdown', onPointer, true)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onClose)
    }
  }, [onClose])
  return createPortal(
    <div ref={root} className="context-root" onContextMenu={(event) => event.preventDefault()}>
      <MenuPanel groups={groups} label={label} at={{ x, y }} onClose={onClose} autoFocus />
    </div>,
    document.body,
  )
}

function MenuPanel({ groups, label, at, side, onClose, onBack, autoFocus }: {
  groups?: MenuEntry[][]; label: string; at: Point; side?: { left: number; right: number }
  onClose: () => void; onBack?: () => void; autoFocus?: boolean
}) {
  const panel = useRef<HTMLDivElement>(null)
  const [style, setStyle] = useState<CSSProperties>({ left: at.x, top: at.y, opacity: 0 })
  const [openIndex, setOpenIndex] = useState<string | null>(null)
  const [anchor, setAnchor] = useState<{ left: number; right: number; top: number } | null>(null)
  const timer = useRef(0)

  useLayoutEffect(() => {
    const box = panel.current!.getBoundingClientRect()
    let left = at.x
    if (side) left = side.right + box.width + 4 <= window.innerWidth - 8 ? side.right + 2 : Math.max(8, side.left - box.width - 2)
    else left = Math.max(8, Math.min(at.x, window.innerWidth - box.width - 8))
    const top = Math.max(8, Math.min(at.y, window.innerHeight - box.height - 8))
    setStyle({ left, top, opacity: 1 })
    if (autoFocus) panel.current!.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
  }, [at.x, at.y]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => window.clearTimeout(timer.current), [])

  function openSub(key: string | null, element?: HTMLElement) {
    window.clearTimeout(timer.current)
    setOpenIndex(key)
    if (key && element) {
      const box = element.getBoundingClientRect()
      setAnchor({ left: box.left - 4, right: box.right + 4, top: box.top - 5 })
    }
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const items = [...panel.current!.querySelectorAll<HTMLButtonElement>(':scope > .context-group > .context-item')]
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
    } else if (event.key === 'ArrowRight' && index >= 0 && items[index].dataset.sub) {
      event.preventDefault()
      openSub(items[index].dataset.key!, items[index])
    } else if (event.key === 'ArrowLeft' && onBack) {
      event.preventDefault()
      event.stopPropagation()
      onBack()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onClose()
    }
  }

  const open = openIndex ? groups?.flat().find((_, position) => `${position}` === openIndex) : undefined
  let position = -1
  return <>
    <div ref={panel} className="context-menu" role="menu" aria-label={label} style={style} onKeyDown={onKeyDown}>
      {groups?.map((group, groupIndex) => (
        <div key={groupIndex} className="context-group" role="group">
          {group.map((item) => {
            position++
            const key = `${position}`
            const nested = !!(item.submenu || item.panel)
            return (
              <button key={item.label} type="button" role="menuitem" className="context-item" data-active={item.active} data-danger={item.danger}
                data-key={key} data-sub={nested || undefined} data-open={openIndex === key} aria-haspopup={nested || undefined} aria-expanded={nested ? openIndex === key : undefined}
                onMouseEnter={(event) => {
                  const element = event.currentTarget
                  window.clearTimeout(timer.current)
                  timer.current = window.setTimeout(() => openSub(nested ? key : null, element), nested ? 80 : 150)
                }}
                onClick={(event) => {
                  if (nested) openSub(key, event.currentTarget)
                  else { onClose(); item.run?.() }
                }}>
                <span className="context-icon">{item.icon ?? (item.active ? <Check size={14} /> : null)}</span>
                <span className="context-label">{item.label}</span>
                {item.hint && <span className="context-hint">{item.hint}</span>}
                {nested && <ChevronRight size={14} className="context-chevron" />}
              </button>
            )
          })}
        </div>
      ))}
    </div>
    {open && anchor && (open.submenu
      ? <MenuPanel key={openIndex} groups={open.submenu} label={open.label} at={{ x: anchor.right, y: anchor.top }} side={anchor} onClose={onClose} autoFocus
        onBack={() => { setOpenIndex(null); panel.current?.querySelector<HTMLButtonElement>(`[data-key="${openIndex}"]`)?.focus() }} />
      : <SidePanel key={openIndex} anchor={anchor} label={open.label} onClose={onClose}>{open.panel!(onClose)}</SidePanel>)}
  </>
}

function SidePanel({ anchor, label, onClose, children }: { anchor: { left: number; right: number; top: number }; label: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  const [style, setStyle] = useState<CSSProperties>({ opacity: 0 })
  useLayoutEffect(() => {
    const box = panel.current!.getBoundingClientRect()
    const left = anchor.right + box.width <= window.innerWidth - 8 ? anchor.right + 2 : Math.max(8, anchor.left - box.width - 2)
    setStyle({ left, top: Math.max(8, Math.min(anchor.top, window.innerHeight - box.height - 8)), opacity: 1 })
  }, [anchor])
  return (
    <div ref={panel} className="context-menu context-side" role="dialog" aria-label={label} style={style}
      onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose() } }}>
      {children}
    </div>
  )
}

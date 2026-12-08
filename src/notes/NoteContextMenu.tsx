import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Editor } from '@tiptap/react'
import {
  Bold, ClipboardPaste, Code, Copy, ExternalLink, Heading1, Heading2, Heading3, Italic, Link2, Link2Off, List, ListChecks,
  ListOrdered, Pilcrow, Quote, RemoveFormatting, Scissors, SquareCode, Strikethrough, TextSelect, Underline,
} from 'lucide-react'
import { MOD } from './NoteToolbar'

type Item = { label: string; icon: ReactNode; keys?: string; active?: boolean; run: () => void }

/** A Docs-style right-click menu: clipboard, links, formatting, and turning a block into another kind. */
export function NoteContextMenu({ editor, x, y, onLink, onClose }: {
  editor: Editor; x: number; y: number; onLink: (anchor: DOMRect) => void; onClose: () => void
}) {
  const menu = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState({ left: x, top: y, visibility: 'hidden' as 'hidden' | 'visible' })
  const chain = () => editor.chain().focus()
  const hasSelection = !editor.state.selection.empty
  const onLinkMark = editor.isActive('link')
  const href: string | undefined = editor.getAttributes('link').href
  const anchor = new DOMRect(x, y, 0, 0)

  const groups: Item[][] = [
    [
      ...(hasSelection ? [
        { label: 'Cut', icon: <Scissors size={15} />, keys: `${MOD}X`, run: () => { editor.commands.focus(); document.execCommand('cut') } },
        { label: 'Copy', icon: <Copy size={15} />, keys: `${MOD}C`, run: () => { editor.commands.focus(); document.execCommand('copy') } },
      ] : []),
      ...('clipboard' in navigator && 'readText' in navigator.clipboard ? [{
        label: 'Paste', icon: <ClipboardPaste size={15} />, keys: `${MOD}V`,
        run: () => { void navigator.clipboard.readText().then((text) => { if (text) chain().insertContent(text, { contentType: 'markdown' }).run() }).catch(() => {}) },
      }] : []),
    ],
    [
      { label: onLinkMark ? 'Edit link' : 'Link', icon: <Link2 size={15} />, keys: `${MOD}K`, run: () => onLink(anchor) },
      ...(onLinkMark ? [
        { label: 'Remove link', icon: <Link2Off size={15} />, run: () => chain().extendMarkRange('link').unsetLink().run() },
        ...(href ? [{ label: 'Open link', icon: <ExternalLink size={15} />, run: () => window.open(href, '_blank', 'noopener') }] : []),
      ] : []),
    ],
    [
      { label: 'Bold', icon: <Bold size={15} />, keys: `${MOD}B`, active: editor.isActive('bold'), run: () => chain().toggleBold().run() },
      { label: 'Italic', icon: <Italic size={15} />, keys: `${MOD}I`, active: editor.isActive('italic'), run: () => chain().toggleItalic().run() },
      { label: 'Underline', icon: <Underline size={15} />, keys: `${MOD}U`, active: editor.isActive('underline'), run: () => chain().toggleUnderline().run() },
      { label: 'Strikethrough', icon: <Strikethrough size={15} />, keys: `${MOD}⇧S`, active: editor.isActive('strike'), run: () => chain().toggleStrike().run() },
      { label: 'Inline code', icon: <Code size={15} />, keys: `${MOD}E`, active: editor.isActive('code'), run: () => chain().toggleCode().run() },
      { label: 'Clear formatting', icon: <RemoveFormatting size={15} />, run: () => chain().unsetAllMarks().clearNodes().run() },
    ],
    [
      { label: 'Text', icon: <Pilcrow size={15} />, active: editor.isActive('paragraph') && !editor.isActive('bulletList') && !editor.isActive('orderedList') && !editor.isActive('taskList') && !editor.isActive('blockquote'), run: () => chain().clearNodes().setParagraph().run() },
      { label: 'Heading 1', icon: <Heading1 size={15} />, active: editor.isActive('heading', { level: 1 }), run: () => chain().toggleHeading({ level: 1 }).run() },
      { label: 'Heading 2', icon: <Heading2 size={15} />, active: editor.isActive('heading', { level: 2 }), run: () => chain().toggleHeading({ level: 2 }).run() },
      { label: 'Heading 3', icon: <Heading3 size={15} />, active: editor.isActive('heading', { level: 3 }), run: () => chain().toggleHeading({ level: 3 }).run() },
      { label: 'Bulleted list', icon: <List size={15} />, active: editor.isActive('bulletList'), run: () => chain().toggleBulletList().run() },
      { label: 'Numbered list', icon: <ListOrdered size={15} />, active: editor.isActive('orderedList'), run: () => chain().toggleOrderedList().run() },
      { label: 'Checklist', icon: <ListChecks size={15} />, active: editor.isActive('taskList'), run: () => chain().toggleTaskList().run() },
      { label: 'Quote', icon: <Quote size={15} />, active: editor.isActive('blockquote'), run: () => chain().toggleBlockquote().run() },
      { label: 'Code block', icon: <SquareCode size={15} />, active: editor.isActive('codeBlock'), run: () => chain().toggleCodeBlock().run() },
    ],
    [{ label: 'Select all', icon: <TextSelect size={15} />, keys: `${MOD}A`, run: () => chain().selectAll().run() }],
  ].filter((group) => group.length)

  useLayoutEffect(() => {
    const box = menu.current!.getBoundingClientRect()
    setPosition({
      left: Math.max(8, Math.min(x, window.innerWidth - box.width - 8)),
      top: y + box.height > window.innerHeight - 8 ? Math.max(8, y - box.height) : y,
      visibility: 'visible',
    })
    menu.current!.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
  }, [x, y])

  useEffect(() => {
    const onPointer = (event: PointerEvent) => { if (!menu.current?.contains(event.target as Node)) onClose() }
    const onScroll = () => onClose()
    document.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onScroll)
    return () => {
      document.removeEventListener('pointerdown', onPointer, true)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
    }
  }, [onClose])

  function onKeyDown(event: React.KeyboardEvent) {
    const items = [...menu.current!.querySelectorAll<HTMLButtonElement>('button')]
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onClose()
      editor.commands.focus()
    }
  }

  return createPortal(
    <div ref={menu} className="note-context-menu" role="menu" aria-label="Note actions" style={position} onKeyDown={onKeyDown}
      onContextMenu={(event) => event.preventDefault()}>
      {groups.map((group, index) => (
        <div key={index} className="note-context-group" role="group">
          {group.map((item) => (
            <button key={item.label} type="button" role="menuitem" className="note-context-item" data-active={item.active}
              onClick={() => { onClose(); item.run() }}>
              {item.icon}<span>{item.label}</span>{item.keys && <kbd>{item.keys}</kbd>}
            </button>
          ))}
        </div>
      ))}
    </div>,
    document.body,
  )
}

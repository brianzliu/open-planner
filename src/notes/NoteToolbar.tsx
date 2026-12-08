import { useRef, useState, type ReactNode } from 'react'
import { useEditorState, type Editor } from '@tiptap/react'
import {
  Bold, ChevronUp, Code, Heading1, Heading2, Heading3, Italic, Link2, List, ListChecks, ListOrdered, Quote, Sigma,
  SquareCode, Strikethrough, Type, Underline,
} from 'lucide-react'
import { Popover } from '../pickers'
import { usePluginData } from '../planner'

export const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'

/** Formatting buttons above rich text notes. Shown or hidden as it was last left, in whichever note that was. */
export function NoteToolbar({ editor, math, onLink }: { editor: Editor | null; math: boolean; onLink: (anchor: DOMRect) => void }) {
  const [shown, setShown] = usePluginData('rich-text', 'toolbar', true)
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => current ? {
      bold: current.isActive('bold'), italic: current.isActive('italic'), underline: current.isActive('underline'),
      strike: current.isActive('strike'), code: current.isActive('code'), link: current.isActive('link'),
      h1: current.isActive('heading', { level: 1 }), h2: current.isActive('heading', { level: 2 }), h3: current.isActive('heading', { level: 3 }),
      bullet: current.isActive('bulletList'), ordered: current.isActive('orderedList'), task: current.isActive('taskList'),
      quote: current.isActive('blockquote'), codeBlock: current.isActive('codeBlock'),
    } : null,
  })
  if (!editor || !state) return null
  if (!shown) {
    return <button type="button" className="note-toolbar-show" aria-label="Show formatting toolbar" title="Show formatting toolbar" onClick={() => setShown(true)}><Type size={14} /></button>
  }
  const chain = () => editor.chain().focus()
  return (
    <div className="note-toolbar" role="toolbar" aria-label="Formatting" onMouseDown={(event) => { if ((event.target as HTMLElement).closest('button')) event.preventDefault() }}>
      <Tool label="Bold" keys={`${MOD}B`} active={state.bold} onClick={() => chain().toggleBold().run()}><Bold size={15} /></Tool>
      <Tool label="Italic" keys={`${MOD}I`} active={state.italic} onClick={() => chain().toggleItalic().run()}><Italic size={15} /></Tool>
      <Tool label="Underline" keys={`${MOD}U`} active={state.underline} onClick={() => chain().toggleUnderline().run()}><Underline size={15} /></Tool>
      <Tool label="Strikethrough" keys={`${MOD}⇧S`} active={state.strike} onClick={() => chain().toggleStrike().run()}><Strikethrough size={15} /></Tool>
      <Tool label="Inline code" keys={`${MOD}E`} active={state.code} onClick={() => chain().toggleCode().run()}><Code size={15} /></Tool>
      <Tool label="Link" keys={`${MOD}K`} active={state.link} onClick={(button) => onLink(button.getBoundingClientRect())}><Link2 size={15} /></Tool>
      <span className="note-toolbar-divider" />
      <Tool label="Heading 1" keys="# " active={state.h1} onClick={() => chain().toggleHeading({ level: 1 }).run()}><Heading1 size={15} /></Tool>
      <Tool label="Heading 2" keys="## " active={state.h2} onClick={() => chain().toggleHeading({ level: 2 }).run()}><Heading2 size={15} /></Tool>
      <Tool label="Heading 3" keys="### " active={state.h3} onClick={() => chain().toggleHeading({ level: 3 }).run()}><Heading3 size={15} /></Tool>
      <span className="note-toolbar-divider" />
      <Tool label="Bulleted list" keys="- " active={state.bullet} onClick={() => chain().toggleBulletList().run()}><List size={15} /></Tool>
      <Tool label="Numbered list" keys="1. " active={state.ordered} onClick={() => chain().toggleOrderedList().run()}><ListOrdered size={15} /></Tool>
      <Tool label="Checklist" keys="[ ] " active={state.task} onClick={() => chain().toggleTaskList().run()}><ListChecks size={15} /></Tool>
      <Tool label="Quote" keys="> " active={state.quote} onClick={() => chain().toggleBlockquote().run()}><Quote size={15} /></Tool>
      <Tool label="Code block" keys="``` " active={state.codeBlock} onClick={() => chain().toggleCodeBlock().run()}><SquareCode size={15} /></Tool>
      {math && <Tool label="Equation" keys="$$…$$" onClick={() => chain().insertInlineMath({ latex: 'x^2' }).run()}><Sigma size={15} /></Tool>}
      <span className="note-toolbar-spacer" />
      <button type="button" className="note-tool" aria-label="Hide formatting toolbar" title="Hide toolbar" onClick={() => setShown(false)}><ChevronUp size={15} /></button>
    </div>
  )
}

function Tool({ label, keys, active, onClick, children }: { label: string; keys?: string; active?: boolean; onClick: (button: HTMLButtonElement) => void; children: ReactNode }) {
  return (
    <button type="button" className="note-tool" aria-label={label} aria-pressed={active} title={keys ? `${label} (${keys})` : label} onClick={(event) => onClick(event.currentTarget)}>
      {children}
    </button>
  )
}

/** Add, change, or remove the link on the selection. `anchor` is where to show it. */
export function LinkPopover({ editor, anchor, onClose }: { editor: Editor; anchor: DOMRect; onClose: () => void }) {
  const active = editor.isActive('link')
  // The selection as it was when the box opened; typing in the box must not lose it.
  const [range] = useState(() => ({ from: editor.state.selection.from, to: editor.state.selection.to }))
  const [url, setUrl] = useState<string>(editor.getAttributes('link').href ?? '')
  const target = useRef<HTMLElement | null>(null)
  target.current = { getBoundingClientRect: () => anchor, contains: () => false } as unknown as HTMLElement
  function save() {
    const typed = url.trim()
    const href = /^[a-z]+:/i.test(typed) ? typed : `https://${typed}`
    const chain = editor.chain().focus().setTextSelection(range).extendMarkRange('link')
    if (!typed) chain.unsetLink().run()
    else if (range.from === range.to && !active) chain.insertContent({ type: 'text', text: typed, marks: [{ type: 'link', attrs: { href } }] }).run()
    else chain.setLink({ href }).run()
    onClose()
  }
  return (
    <Popover anchor={target} onClose={onClose} className="link-popover" width={300}>
      <form onSubmit={(event) => { event.preventDefault(); save() }}>
        <input autoFocus className="math-input" placeholder="Paste or type a link" aria-label="Link address" value={url} onChange={(event) => setUrl(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); save() } }} />
        <div className="link-popover-actions">
          <span className="field-help">↵ to save</span>
          {active && <button type="button" className="button" onClick={() => { editor.chain().focus().setTextSelection(range).extendMarkRange('link').unsetLink().run(); onClose() }}>Remove link</button>}
          {active && url && <a className="button" href={url} target="_blank" rel="noreferrer">Open</a>}
        </div>
      </form>
    </Popover>
  )
}

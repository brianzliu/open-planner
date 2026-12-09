import { useEffect, useRef, useState, type ReactNode } from 'react'
import { EditorContent, useEditor, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Placeholder } from '@tiptap/extensions'
import { Mathematics } from '@tiptap/extension-mathematics'
import 'katex/dist/katex.min.css'
import type { NoteCommand } from '../plugins/types'
import { Popover } from '../pickers'
import { NoteContextMenu } from './NoteContextMenu'
import { LinkPopover, NoteToolbar } from './NoteToolbar'

type Slash = { from: number; query: string; left: number; top: number }
type MathEdit = { pos: number; latex: string; block: boolean; anchor: DOMRect }

/** Blocks the editor builds itself. Other commands insert their text. */
const BLOCKS: Record<string, (editor: Editor) => void> = {
  todo: (editor) => editor.chain().focus().toggleTaskList().run(),
  h1: (editor) => editor.chain().focus().toggleHeading({ level: 1 }).run(),
  h2: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run(),
  h3: (editor) => editor.chain().focus().toggleHeading({ level: 3 }).run(),
  bullet: (editor) => editor.chain().focus().toggleBulletList().run(),
  numbered: (editor) => editor.chain().focus().toggleOrderedList().run(),
  quote: (editor) => editor.chain().focus().toggleBlockquote().run(),
  divider: (editor) => editor.chain().focus().setHorizontalRule().run(),
  code: (editor) => editor.chain().focus().toggleCodeBlock().run(),
  math: (editor) => editor.chain().focus().insertInlineMath({ latex: 'x^2' }).run(),
  'math-block': (editor) => editor.chain().focus().insertBlockMath({ latex: '\\sum_{i=1}^{n} i' }).run(),
}

/**
 * Notes written before rich text kept each line on its own. Markdown would join neighbouring
 * lines into one paragraph, so mark plain line breaks as hard breaks before loading.
 */
export function keepLineBreaks(text: string) {
  const lines = text.split('\n')
  const block = /^\s*([-*+] |\d+\. |#{1,6} |> |```|\$\$|---|\|)/
  let fence = false
  return lines.map((line, index) => {
    if (line.trim().startsWith('```')) fence = !fence
    const next = lines[index + 1]
    if (fence || !line.trim() || next === undefined || !next.trim() || block.test(line) || block.test(next) || line.endsWith('  ')) return line
    return `${line}  `
  }).join('\n')
}

/** A Google Docs–style editor: ⌘B, ⌘I, ⌘U, Markdown shortcuts as you type, and "/" for blocks. Stores Markdown. */
export default function RichNoteEditor({ value, onChange, placeholder, labelledBy, commands, math, day, compact, footer }: {
  value: string; onChange: (value: string) => void; placeholder: string; labelledBy?: string
  commands: NoteCommand[]; math: boolean; day?: string; compact?: boolean; footer?: ReactNode
}) {
  const [slash, setSlash] = useState<Slash | null>(null)
  const [active, setActive] = useState(0)
  const [mathEdit, setMathEdit] = useState<MathEdit | null>(null)
  const [linkAt, setLinkAt] = useState<DOMRect | null>(null)
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null)
  const emitted = useRef(value)
  const root = useRef<HTMLDivElement>(null)
  const state = useRef({ slash, active, matches: [] as NoteCommand[] })
  // The editor keeps the handlers it was created with, so they reach the latest render through refs.
  const latest = useRef({ onChange, apply: (_command: NoteCommand) => {}, openMath: (_latex: string, _pos: number, _block: boolean) => {} })

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: { openOnClick: true, autolink: true } }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: compact ? placeholder : `${placeholder} Type “/” for blocks.` }),
      Markdown,
      ...(math ? [Mathematics.configure({
        katexOptions: { throwOnError: false },
        inlineOptions: { onClick: (node, pos) => latest.current.openMath(node.attrs.latex, pos, false) },
        blockOptions: { onClick: (node, pos) => latest.current.openMath(node.attrs.latex, pos, true) },
      })] : []),
    ],
    content: keepLineBreaks(value),
    contentType: 'markdown',
    editorProps: {
      attributes: { class: 'rich-note markdown', role: 'textbox', 'aria-multiline': 'true', ...(labelledBy ? { 'aria-labelledby': labelledBy } : {}) },
      handleKeyDown: (_view, event) => {
        const { slash: open, matches, active: index } = state.current
        if (!open || !matches.length) return false
        if (event.key === 'ArrowDown') { setActive((index + 1) % matches.length); return true }
        if (event.key === 'ArrowUp') { setActive((index - 1 + matches.length) % matches.length); return true }
        if (event.key === 'Enter' || event.key === 'Tab') { latest.current.apply(matches[index]); return true }
        if (event.key === 'Escape') { setSlash(null); return true }
        return false
      },
    },
    onUpdate: ({ editor: current }) => {
      const markdown = current.getMarkdown()
      emitted.current = markdown
      latest.current.onChange(markdown)
      detectSlash(current)
    },
    onSelectionUpdate: ({ editor: current }) => detectSlash(current),
    onBlur: () => setSlash(null),
  }, [math])

  function openMath(latex: string, pos: number, block: boolean) {
    const element = editor?.view.nodeDOM(pos)
    const anchor = element instanceof HTMLElement ? element.getBoundingClientRect() : root.current!.getBoundingClientRect()
    setMathEdit({ pos, latex, block, anchor })
  }

  useEffect(() => {
    if (!editor || value === emitted.current) return
    emitted.current = value
    editor.commands.setContent(keepLineBreaks(value), { contentType: 'markdown', emitUpdate: false })
  }, [editor, value])

  function detectSlash(current: Editor) {
    const { $from, empty } = current.state.selection
    if (!empty || $from.parent.type.name === 'codeBlock') { setSlash(null); return }
    const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼')
    const match = before.match(/(^|\s)\/([\w-]{0,20})$/)
    if (!match) { setSlash(null); return }
    const from = $from.pos - match[2].length - 1
    const coords = current.view.coordsAtPos(from)
    const box = root.current!.getBoundingClientRect()
    setSlash({ from, query: match[2], left: Math.min(coords.left - box.left, box.width - 280), top: coords.bottom - box.top + 4 })
    setActive(0)
  }

  const matches = slash ? commands.filter((command) => `${command.id} ${command.label} ${command.keywords ?? ''}`.toLowerCase().includes(slash.query.toLowerCase())) : []
  state.current = { slash, active, matches }

  function apply(command: NoteCommand) {
    if (!editor || !slash) return
    editor.chain().focus().deleteRange({ from: slash.from, to: editor.state.selection.from }).run()
    const block = BLOCKS[command.id]
    if (block) block(editor)
    else editor.chain().focus().insertContent(command.insert({ day }).replace(/\n$/, ''), { contentType: 'markdown' }).run()
    setSlash(null)
  }

  latest.current = { onChange, apply, openMath }

  function saveMath(latex: string) {
    if (!editor || !mathEdit) return
    const chain = editor.chain().focus()
    if (!latex.trim()) (mathEdit.block ? chain.deleteBlockMath({ pos: mathEdit.pos }) : chain.deleteInlineMath({ pos: mathEdit.pos })).run()
    else (mathEdit.block ? chain.updateBlockMath({ latex, pos: mathEdit.pos }) : chain.updateInlineMath({ latex, pos: mathEdit.pos })).run()
    setMathEdit(null)
  }

  /**
   * Formatting shortcuts double as browser shortcuts (⌘B opens bookmarks in some browsers). Handle them
   * here for the whole editor, toolbar included, so a fast repeat never reaches the browser.
   */
  function onShortcut(event: React.KeyboardEvent) {
    if (!editor || !(event.metaKey || event.ctrlKey) || event.altKey) return
    const key = event.key.toLowerCase()
    if (key === 'k' && !event.shiftKey) {
      event.preventDefault()
      event.stopPropagation()
      setLinkAt(selectionRect(editor))
      return
    }
    const action = event.shiftKey
      ? { s: () => editor.chain().focus().toggleStrike().run(), x: () => editor.chain().focus().toggleStrike().run() }[key]
      : { b: () => editor.chain().focus().toggleBold().run(), i: () => editor.chain().focus().toggleItalic().run(), u: () => editor.chain().focus().toggleUnderline().run(), e: () => editor.chain().focus().toggleCode().run() }[key]
    if (!action) return
    event.preventDefault()
    event.stopPropagation()
    if (!event.repeat) action()
  }

  /** Right-click opens the note menu. Shift-right-click keeps the browser's own menu, for spelling and the like. */
  function openMenu(event: React.MouseEvent) {
    if (!editor || event.shiftKey || !(event.target as HTMLElement).closest('.ProseMirror')) return
    event.preventDefault()
    const at = editor.view.posAtCoords({ left: event.clientX, top: event.clientY })
    const { from, to } = editor.state.selection
    if (at && (at.pos < from || at.pos > to)) editor.chain().focus().setTextSelection(at.pos).run()
    else editor.commands.focus()
    setMenuAt({ x: event.clientX, y: event.clientY })
  }

  const toolbar = <NoteToolbar editor={editor} math={math} onLink={setLinkAt} />
  return (
    <div className="note-editor rich-editor" ref={root} onKeyDownCapture={onShortcut} onContextMenu={openMenu}>
      {!compact && toolbar}
      <EditorContent editor={editor} />
      {compact && <div className="note-editor-footer">{toolbar}{footer}</div>}
      {slash && matches.length > 0 && (
        <div className="slash-menu" role="listbox" aria-label="Blocks" style={{ top: slash.top, left: Math.max(0, slash.left) }} onMouseDown={(event) => event.preventDefault()}>
          <p className="slash-heading">Blocks</p>
          {matches.map((command, index) => (
            <button type="button" role="option" aria-selected={index === active} key={command.id} className="slash-item" data-active={index === active}
              onMouseEnter={() => setActive(index)} onClick={() => apply(command)}>
              <span className="slash-label">{command.label}</span><span className="slash-hint">{command.hint}</span>
            </button>
          ))}
        </div>
      )}
      {menuAt && editor && <NoteContextMenu editor={editor} x={menuAt.x} y={menuAt.y} onLink={setLinkAt} onClose={() => setMenuAt(null)} />}
      {linkAt && editor && <LinkPopover editor={editor} anchor={linkAt} onClose={() => setLinkAt(null)} />}
      {mathEdit && <MathInput edit={mathEdit} onSave={saveMath} onCancel={() => setMathEdit(null)} />}
    </div>
  )
}

function selectionRect(editor: Editor) {
  const { from, to } = editor.state.selection
  const start = editor.view.coordsAtPos(from)
  const end = editor.view.coordsAtPos(to)
  return new DOMRect(start.left, start.top, Math.max(1, end.right - start.left), end.bottom - start.top)
}

function MathInput({ edit, onSave, onCancel }: { edit: MathEdit; onSave: (latex: string) => void; onCancel: () => void }) {
  const [latex, setLatex] = useState(edit.latex)
  const anchor = useRef<HTMLElement | null>(null)
  anchor.current = { getBoundingClientRect: () => edit.anchor, contains: () => false } as unknown as HTMLElement
  return (
    <Popover anchor={anchor} onClose={() => onSave(latex)} className="math-popover" width={320}>
      <form onSubmit={(event) => { event.preventDefault(); onSave(latex) }}>
        <textarea autoFocus className="math-input" rows={edit.block ? 3 : 1} value={latex} aria-label="LaTeX" spellCheck={false}
          onChange={(event) => setLatex(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (!edit.block || event.metaKey || event.ctrlKey)) { event.preventDefault(); onSave(latex) }
            if (event.key === 'Escape') { event.preventDefault(); onCancel() }
          }} />
        <p className="field-help">{edit.block ? '⌘↵ to save' : '↵ to save'} · leave empty to remove</p>
      </form>
    </Popover>
  )
}

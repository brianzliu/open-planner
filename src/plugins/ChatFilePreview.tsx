import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&url'
import { Dialog } from '../ui'
import { getFile, kindOf, type Attachment } from './chat-files'

export function ChatFilePreview({ file, onClose }: { file: Attachment; onClose: () => void }) {
  const kind = kindOf(file)
  const [preview, setPreview] = useState<{ url: string } | { text: string } | { pdf: Blob } | null>()

  useEffect(() => {
    let active = true
    let url: string | undefined
    async function load() {
      const blob = await getFile(file.id)
      if (active && blob && kind === 'image') {
        url = URL.createObjectURL(blob)
        setPreview({ url })
      } else if (blob && kind === 'text') {
        const text = await blob.text()
        if (active) setPreview({ text })
      } else if (active) {
        setPreview(blob && kind === 'pdf' ? { pdf: blob } : null)
      }
    }
    void load().catch(() => { if (active) setPreview(null) })
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [file.id, kind])

  return (
    <Dialog title={<span className="chat-preview-title">{file.name}</span>} onClose={onClose} width={960}>
      {preview === undefined ? <p role="status">Loading attachment…</p>
        : preview === null ? <p role="status">This attachment is unavailable.</p>
        : 'url' in preview ? <img className="chat-preview-image" src={preview.url} alt={file.name} onError={() => setPreview(null)} />
        : 'text' in preview ? <pre className="chat-preview-text">{preview.text || 'This file is empty.'}</pre>
        : <ChatPdfPreview blob={preview.pdf} />}
    </Dialog>
  )
}

function ChatPdfPreview({ blob }: { blob: Blob }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>()
  const [page, setPage] = useState(1)
  const [renderFailed, setRenderFailed] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let active = true
    let task: PDFDocumentLoadingTask | undefined
    async function load() {
      const [pdfjs, data] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), blob.arrayBuffer()])
      if (!active) return
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(pdfWorkerUrl, window.location.href).href
      task = pdfjs.getDocument({ data, useWasm: false, isEvalSupported: false })
      const document = await task.promise
      if (active) setPdf(document)
    }
    void load().catch(() => { if (active) setPdf(null) })
    return () => {
      active = false
      void task?.destroy().catch(() => undefined)
    }
  }, [blob])

  useEffect(() => {
    const target = canvas.current
    if (!pdf || !target) return
    let active = true
    let task: RenderTask | undefined
    async function render(pdf: PDFDocumentProxy, target: HTMLCanvasElement) {
      const pdfPage = await pdf.getPage(page)
      if (!active) return
      const original = pdfPage.getViewport({ scale: 1 })
      const viewport = pdfPage.getViewport({ scale: 1500 / Math.max(original.width, original.height) })
      target.width = Math.ceil(viewport.width)
      target.height = Math.ceil(viewport.height)
      task = pdfPage.render({ canvas: target, viewport })
      await task.promise
    }
    void render(pdf, target).catch(() => { if (active) setRenderFailed(true) })
    return () => {
      active = false
      task?.cancel()
    }
  }, [pdf, page])

  if (pdf === undefined) return <p role="status">Loading PDF…</p>
  if (pdf === null) return <p role="status">This PDF couldn’t be opened.</p>
  function goToPage(next: number) {
    setRenderFailed(false)
    setPage(next)
  }
  return (
    <div className="chat-preview-pdf">
      {pdf.numPages > 1 && <div className="chat-preview-pages">
        <button type="button" className="button" disabled={page === 1} onClick={() => goToPage(page - 1)}>Previous</button>
        <span aria-live="polite">Page {page} of {pdf.numPages}</span>
        <button type="button" className="button" disabled={page === pdf.numPages} onClick={() => goToPage(page + 1)}>Next</button>
      </div>}
      {renderFailed ? <p role="status">This page couldn’t be displayed.</p>
        : <canvas key={page} ref={canvas} role="img" aria-label={`PDF page ${page}`} />}
    </div>
  )
}

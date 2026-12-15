import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

export interface PdfDocOption {
  id: string
  name: string
  url: string
}

export interface PdfPosterPickerModalProps {
  open: boolean
  courseTitle: string
  pdfDocs: PdfDocOption[]
  onClose: () => void
  onSelectPoster: (file: File) => void
}

function PdfThumbCard({
  pdf,
  pageNumber,
  picking,
  onPick
}: {
  pdf: PDFDocumentProxy
  pageNumber: number
  picking: boolean
  onPick: (pageNumber: number) => void
}) {
  const holderRef = useRef<HTMLButtonElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [visible, setVisible] = useState(pageNumber <= 6)
  const [rendered, setRendered] = useState(false)

  useEffect(() => {
    const el = holderRef.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '240px 0px', threshold: 0.01 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!visible) return
    const canvas = canvasRef.current
    if (!canvas) return

    let cancelled = false
    let renderTask: RenderTask | null = null

    void (async () => {
      try {
        const page = await pdf.getPage(pageNumber)
        if (cancelled) return
        const base = page.getViewport({ scale: 1 })
        const scale = 360 / Math.max(base.width, 1)
        const vp = page.getViewport({ scale })
        canvas.width = Math.max(1, Math.floor(vp.width))
        canvas.height = Math.max(1, Math.floor(vp.height))
        const ctx = canvas.getContext('2d')
        if (!ctx || cancelled) return
        renderTask = page.render({ canvas, canvasContext: ctx, viewport: vp })
        await renderTask.promise
        if (!cancelled) setRendered(true)
      } catch {
        /* 忽略取消渲染 */
      }
    })()

    return () => {
      cancelled = true
      if (renderTask) {
        try {
          renderTask.cancel()
        } catch {
          /* ignore */
        }
      }
    }
  }, [pdf, pageNumber, visible])

  return (
    <button
      ref={holderRef}
      type="button"
      disabled={picking}
      onClick={() => onPick(pageNumber)}
      className="group relative flex flex-col overflow-hidden rounded-xl bg-[var(--min-pod)] p-2 text-left transition-all hover:-translate-y-0.5 hover:ring-2 hover:ring-[var(--min-blue)]/50 active:scale-[0.985] disabled:opacity-60"
    >
      <div className="relative flex aspect-[16/10] w-full items-center justify-center overflow-hidden rounded-lg bg-white">
        <canvas ref={canvasRef} className="max-h-full max-w-full object-contain" />
        {!rendered ? (
          <span className="absolute text-[10.5px] text-slate-400">渲染中…</span>
        ) : null}
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[var(--min-blue)]/0 text-[11.5px] font-semibold text-white opacity-0 transition-all group-hover:bg-[var(--min-blue)]/35 group-hover:opacity-100">
          设为海报
        </span>
      </div>
      <span className="mt-1.5 text-center text-[11px] font-medium text-[var(--min-ink-2)]">
        第 {pageNumber} 页
      </span>
    </button>
  )
}

export default function PdfPosterPickerModal({
  open,
  courseTitle,
  pdfDocs,
  onClose,
  onSelectPoster
}: PdfPosterPickerModalProps) {
  const [localDoc, setLocalDoc] = useState<PdfDocOption | null>(null)
  const [selectedDocId, setSelectedDocId] = useState<string>(pdfDocs[0]?.id ?? '')
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null)
  const [numPages, setNumPages] = useState(0)
  const [loading, setLoading] = useState(false)
  const [pickingPage, setPickingPage] = useState<number | null>(null)
  const [errorMsg, setErrorMsg] = useState('')

  const allDocs = localDoc ? [localDoc, ...pdfDocs] : pdfDocs

  useEffect(() => {
    if (!open) return
    if (!allDocs.some((d) => d.id === selectedDocId)) {
      setSelectedDocId(allDocs[0]?.id ?? '')
    }
  }, [open, allDocs, selectedDocId])

  /* 关闭弹窗或替换本地 PDF 时释放临时 ObjectURL */
  useEffect(() => {
    return () => {
      if (localDoc?.url.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(localDoc.url)
        } catch {
          /* ignore */
        }
      }
    }
  }, [localDoc])

  function handleSelectLocalPdf(files: FileList | null): void {
    const file = files?.[0]
    if (!file) return
    const nextUrl = URL.createObjectURL(file)
    const nextId = `local-pdf-${Date.now()}`
    const nextDoc: PdfDocOption = {
      id: nextId,
      name: `${file.name.replace(/\.pdf$/i, '')}（本地）`,
      url: nextUrl
    }
    setLocalDoc(nextDoc)
    setSelectedDocId(nextId)
  }

  const activeDoc = allDocs.find((d) => d.id === selectedDocId) ?? allDocs[0] ?? null

  useEffect(() => {
    if (!open || !activeDoc?.url) {
      setPdfDoc(null)
      setNumPages(0)
      setLoading(false)
      setErrorMsg('')
      return
    }

    let cancelled = false
    let activeTask: { destroy: () => Promise<void> } | null = null
    setLoading(true)
    setErrorMsg('')

    void (async () => {
      try {
        const pdfjs = await import('pdfjs-dist')
        if (pdfjs.GlobalWorkerOptions.workerSrc !== pdfWorkerUrl) {
          pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
        }
        const task = pdfjs.getDocument({ url: activeDoc.url, withCredentials: false })
        activeTask = task
        const doc = await task.promise
        if (cancelled) {
          void task.destroy()
          return
        }
        setPdfDoc(doc)
        setNumPages(doc.numPages)
        setLoading(false)
      } catch (err) {
        if (!cancelled) {
          setLoading(false)
          setPdfDoc(null)
          setNumPages(0)
          setErrorMsg(err instanceof Error ? `文档加载失败：${err.message}` : '文档加载失败')
        }
      }
    })()

    return () => {
      cancelled = true
      if (activeTask) {
        void activeTask.destroy().catch(() => undefined)
      }
    }
  }, [open, activeDoc?.url])

  async function handlePickPage(pageNumber: number): Promise<void> {
    if (!pdfDoc || pickingPage !== null) return
    setPickingPage(pageNumber)
    try {
      const page = await pdfDoc.getPage(pageNumber)
      const base = page.getViewport({ scale: 1 })
      const targetWidth = 1280
      const scale = targetWidth / Math.max(base.width, 1)
      const vp = page.getViewport({ scale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.floor(vp.width))
      canvas.height = Math.max(1, Math.floor(vp.height))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('浏览器画布初始化失败')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9)
      )
      if (!blob) throw new Error('生成海报图片失败')
      const safeTitle = (activeDoc?.name || courseTitle || 'poster')
        .replace(/[^\w\u4e00-\u9fa5-]+/g, '')
        .slice(0, 24)
      const file = new File([blob], `${safeTitle}-p${pageNumber}.jpg`, {
        type: 'image/jpeg'
      })
      onSelectPoster(file)
      onClose()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '截取页面失败，请重试')
    } finally {
      setPickingPage(null)
    }
  }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-[760px] flex-col overflow-hidden rounded-2xl bg-[var(--min-flow-surface,var(--surface))] shadow-[0_24px_60px_-12px_rgba(15,23,42,0.32)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <div className="min-w-0">
            <h3 className="truncate text-[14.5px] font-bold text-[var(--min-ink)]">
              从文档选取主题海报 · {courseTitle}
            </h3>
            <p className="mt-0.5 text-[11.5px] text-[var(--min-ink-3)]">
              点击任意一页即可高清截取并自动上传为该品类的主题海报
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[var(--min-pod)] text-[var(--min-ink-2)] transition hover:text-[var(--min-ink)] active:scale-95"
            aria-label="关闭"
          >
            <span className="text-[14px] leading-none">✕</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {allDocs.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => setSelectedDocId(doc.id)}
                className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition active:scale-95 ${
                  activeDoc?.id === doc.id
                    ? 'bg-[var(--min-blue)] text-white'
                    : 'bg-[var(--min-pod)] text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                }`}
              >
                {doc.name}
              </button>
            ))}
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--min-mint-soft)] px-3 py-1 text-[11.5px] font-semibold text-[var(--min-mint-ink)] transition-opacity hover:opacity-85 active:scale-95">
            + 选择本地 PDF
            <input
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => {
                handleSelectLocalPdf(e.target.files)
                e.target.value = ''
              }}
            />
          </label>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-5">
          {loading ? (
            <div className="flex min-h-[220px] flex-col items-center justify-center gap-2 text-[12px] text-[var(--min-ink-3)]">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-[var(--min-blue)]" />
              <span>正在解析文档页面…</span>
            </div>
          ) : errorMsg ? (
            <div className="flex min-h-[220px] items-center justify-center text-center text-[12px] text-[var(--min-coral-ink)]">
              {errorMsg}
            </div>
          ) : pdfDoc && numPages > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {Array.from({ length: numPages }, (_, idx) => (
                <PdfThumbCard
                  key={`${activeDoc?.id}-${idx + 1}`}
                  pdf={pdfDoc}
                  pageNumber={idx + 1}
                  picking={pickingPage !== null}
                  onPick={(p) => void handlePickPage(p)}
                />
              ))}
            </div>
          ) : (
            <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 text-center text-[12px] text-[var(--min-ink-3)]">
              <span>当前分类暂未上传 PDF 文档，可直接从电脑选择本地 PDF 截取页面作为海报</span>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[var(--min-blue)] px-4 py-2 text-[12px] font-semibold text-white shadow-sm transition-opacity hover:opacity-90 active:scale-95">
                选择本地 PDF 文档
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    handleSelectLocalPdf(e.target.files)
                    e.target.value = ''
                  }}
                />
              </label>
            </div>
          )}
        </div>

        {pickingPage !== null ? (
          <div className="flex items-center justify-center gap-2 bg-[var(--min-pod)] py-2 text-[11.5px] font-semibold text-[var(--min-blue-ink)]">
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--min-blue)]/30 border-t-[var(--min-blue)]" />
            正在高清截取第 {pickingPage} 页并上传为海报…
          </div>
        ) : null}
      </div>
    </div>
  )
}

import { useCallback, useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

export interface MobileDocumentViewerProps {
  url?: string
  type: 'pdf' | 'doc' | 'video'
  title: string
  /** 是否以紧凑内嵌高度显示（默认占满父容器高度） */
  compact?: boolean
  /** 可选：点击全屏展开回调（紧凑模式下展示按钮） */
  onRequestFullscreen?: () => void
  /** 可选：机密水印文字 */
  watermarkText?: string
  /** 可选：无文件时的补充说明 */
  fallbackSummary?: string
}

interface PdfPageCanvasProps {
  pdf: PDFDocumentProxy
  pageNumber: number
  targetWidth: number
  zoom: number
  aspectRatio: number
  scrollRoot: HTMLDivElement | null
}

function PdfPageCanvas({
  pdf,
  pageNumber,
  targetWidth,
  zoom,
  aspectRatio,
  scrollRoot
}: PdfPageCanvasProps) {
  const holderRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [shouldRender, setShouldRender] = useState(pageNumber <= 2)
  const [rendered, setRendered] = useState(false)

  useEffect(() => {
    const el = holderRef.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setShouldRender(true)
          }
        }
      },
      {
        root: scrollRoot,
        rootMargin: '420px 0px',
        threshold: 0.01
      }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [pageNumber, scrollRoot])

  useEffect(() => {
    if (!shouldRender || targetWidth <= 0) return
    const canvas = canvasRef.current
    if (!canvas) return

    let cancelled = false
    let renderTask: RenderTask | null = null

    void (async () => {
      try {
        const page = await pdf.getPage(pageNumber)
        if (cancelled) return
        const baseViewport = page.getViewport({ scale: 1 })
        const cssScale = targetWidth / baseViewport.width
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
        const viewport = page.getViewport({ scale: cssScale * dpr })

        canvas.width = Math.max(1, Math.floor(viewport.width))
        canvas.height = Math.max(1, Math.floor(viewport.height))
        canvas.style.width = `${Math.floor(targetWidth)}px`
        canvas.style.height = `${Math.floor(baseViewport.height * cssScale)}px`

        const ctx = canvas.getContext('2d')
        if (!ctx || cancelled) return

        renderTask = page.render({
          canvas,
          canvasContext: ctx,
          viewport
        })
        await renderTask.promise
        if (!cancelled) setRendered(true)
      } catch (err) {
        const name = err instanceof Error ? err.name : ''
        if (name !== 'RenderingCancelledException') {
          /* 单页渲染异常忽略，避免中断其余页面 */
        }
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
  }, [pdf, pageNumber, targetWidth, shouldRender])

  const estHeight = Math.max(120, Math.round(targetWidth * aspectRatio))

  return (
    <div
      ref={holderRef}
      data-pdf-page={pageNumber}
      style={{
        width: `${Math.floor(targetWidth)}px`,
        maxWidth: zoom <= 1 ? '100%' : undefined,
        minHeight: rendered ? undefined : `${estHeight}px`
      }}
      className="relative mx-auto overflow-hidden rounded-[10px] bg-white shadow-[0_2px_12px_rgba(15,23,42,0.12)]"
    >
      <canvas
        ref={canvasRef}
        className="block"
        style={zoom <= 1 ? { maxWidth: '100%', height: 'auto' } : undefined}
      />
      {!rendered ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] text-slate-400">
          第 {pageNumber} 页渲染中…
        </div>
      ) : null}
    </div>
  )
}

function isRemoteHttpUrl(url: string | undefined): url is string {
  return Boolean(url && /^https?:\/\//i.test(url))
}

function isPdfUrl(url: string | undefined, type: 'pdf' | 'doc' | 'video'): boolean {
  if (type === 'pdf') return true
  if (!url) return false
  return /\.pdf(?:$|\?|#)/i.test(url)
}

export default function MobileDocumentViewer({
  url,
  type,
  title,
  compact = false,
  onRequestFullscreen,
  watermarkText,
  fallbackSummary
}: MobileDocumentViewerProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [containerWidth, setContainerWidth] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null)
  const [numPages, setNumPages] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)
  const [aspectRatio, setAspectRatio] = useState(1.414)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [reloadSeq, setReloadSeq] = useState(0)

  const treatAsPdf = isPdfUrl(url, type)

  /* 监听容器宽度变化，实时自适应不同手机屏幕宽度 / 旋转横竖屏 */
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const updateWidth = () => {
      const next = Math.max(220, Math.floor(el.clientWidth - 16))
      setContainerWidth((prev) => (Math.abs(prev - next) >= 2 ? next : prev))
    }
    updateWidth()
    const ro = new ResizeObserver(updateWidth)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  /* 加载 PDF 文档 */
  useEffect(() => {
    if (!url || !treatAsPdf) {
      setPdfDoc(null)
      setNumPages(0)
      setErrorMsg('')
      setLoading(false)
      return
    }

    let cancelled = false
    let activeTask: { destroy: () => Promise<void> } | null = null
    setLoading(true)
    setErrorMsg('')
    setCurrentPage(1)

    void (async () => {
      try {
        const pdfjs = await import('pdfjs-dist')
        if (pdfjs.GlobalWorkerOptions.workerSrc !== pdfWorkerUrl) {
          pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
        }

        const loadingTask = pdfjs.getDocument({
          url,
          withCredentials: false
        })
        activeTask = loadingTask
        const doc = await loadingTask.promise
        if (cancelled) {
          void loadingTask.destroy()
          return
        }
        const firstPage = await doc.getPage(1)
        const vp = firstPage.getViewport({ scale: 1 })
        if (!cancelled) {
          setAspectRatio(vp.width > 0 ? vp.height / vp.width : 1.414)
          setPdfDoc(doc)
          setNumPages(doc.numPages)
          setLoading(false)
        }
      } catch (err) {
        if (!cancelled) {
          setLoading(false)
          setPdfDoc(null)
          setNumPages(0)
          const msg = err instanceof Error ? err.message : ''
          setErrorMsg(msg ? `文档加载失败（${msg}）` : '文档加载失败，请检查网络后重试')
        }
      }
    })()

    return () => {
      cancelled = true
      if (activeTask) {
        void activeTask.destroy().catch(() => undefined)
      }
    }
  }, [url, treatAsPdf, reloadSeq])

  const handleScroll = useCallback(() => {
    const container = scrollRef.current
    if (!container || numPages <= 0) return
    const containerTop = container.getBoundingClientRect().top
    const pages = container.querySelectorAll<HTMLElement>('[data-pdf-page]')
    let active = 1
    for (const pageEl of pages) {
      const rect = pageEl.getBoundingClientRect()
      if (rect.bottom > containerTop + 40) {
        const num = Number(pageEl.dataset.pdfPage)
        if (Number.isFinite(num) && num >= 1) active = num
        break
      }
    }
    setCurrentPage((prev) => (prev === active ? prev : active))
  }, [numPages])

  const targetPageWidth = Math.max(200, Math.round((containerWidth || 320) * zoom))
  const heightClass = compact ? 'h-[360px]' : 'h-full flex-1'

  /* 无文档地址 */
  if (!url) {
    return (
      <div
        onContextMenu={(e) => e.preventDefault()}
        className={`relative flex ${heightClass} flex-col items-center justify-center gap-2 overflow-hidden p-5 text-center select-none`}
      >
        <p className="text-[13px] font-semibold text-[var(--ios-ink)]">{title}</p>
        <p className="text-[11.5px] leading-relaxed text-[var(--ios-ink-2)]">
          {fallbackSummary || '文档尚未上传至云端，请在电脑端后台重新上传。'}
        </p>
      </div>
    )
  }

  /* 非 PDF 文档（Word / PPT）：云端公网地址走 Office 在线自适应预览 */
  if (!treatAsPdf) {
    if (isRemoteHttpUrl(url)) {
      const officeViewerUrl = `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`
      return (
        <div
          onContextMenu={(e) => e.preventDefault()}
          className={`relative flex ${heightClass} w-full flex-col overflow-hidden bg-[var(--surface)] select-none dark:bg-[#141418]`}
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--line-soft)] bg-[var(--neutral-2)] px-3 py-1.5 text-[11px] text-[var(--ink-2)] dark:bg-[#1A1A1D]">
            <span className="truncate font-medium">在线文档自适应预览</span>
            {onRequestFullscreen ? (
              <button
                type="button"
                onClick={onRequestFullscreen}
                className="shrink-0 rounded-full bg-[var(--primary)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--primary-foreground)] active:scale-95"
              >
                全屏查看
              </button>
            ) : null}
          </div>
          <div className="relative flex-1 overflow-hidden">
            <iframe
              src={officeViewerUrl}
              title={title}
              className="h-full w-full border-0"
              allowFullScreen
            />
          </div>
        </div>
      )
    }

    return (
      <div
        onContextMenu={(e) => e.preventDefault()}
        className={`relative flex ${heightClass} flex-col items-center justify-center gap-2 overflow-hidden p-5 text-center select-none`}
      >
        <p className="text-[13.5px] font-bold text-[var(--ios-ink)]">{title}</p>
        <p className="text-[11.5px] leading-relaxed text-[var(--ios-ink-2)]">
          当前 Word/PPT 文档正在上传或仅存于本地，上传至云端后即可在线自适应预览；建议优先上传 PDF 格式，手机端翻页体验最佳。
        </p>
      </div>
    )
  }

  /* PDF 手机自适应 Canvas 渲染 */
  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className={`relative flex ${heightClass} w-full flex-col overflow-hidden bg-[var(--neutral-1)] select-none dark:bg-[#09090B]`}
    >
      {/* 顶部自适应缩放 & 页码工具条 */}
      <div className="z-20 flex shrink-0 items-center justify-between gap-2 border-b border-[var(--line-soft)] bg-[var(--surface)]/95 px-3 py-1.5 text-[11px] text-[var(--ink-2)] backdrop-blur dark:bg-[#141418]/95">
        <span className="font-semibold tabular-nums">
          {numPages > 0 ? `第 ${currentPage} / ${numPages} 页` : '文档预览'}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={zoom <= 0.75}
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
            className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--neutral-3)] font-bold text-[var(--ink)] disabled:opacity-35 active:scale-95"
            aria-label="缩小"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="rounded-md bg-[var(--neutral-3)] px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-[var(--ink)] active:scale-95"
            title="点击恢复手机屏幕自适应宽度"
          >
            {zoom === 1 ? '自适应' : `${Math.round(zoom * 100)}%`}
          </button>
          <button
            type="button"
            disabled={zoom >= 2.5}
            onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
            className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--neutral-3)] font-bold text-[var(--ink)] disabled:opacity-35 active:scale-95"
            aria-label="放大"
          >
            +
          </button>
          {onRequestFullscreen ? (
            <button
              type="button"
              onClick={onRequestFullscreen}
              className="ml-1 rounded-md bg-[var(--primary)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--primary-foreground)] active:scale-95"
            >
              全屏
            </button>
          ) : null}
        </div>
      </div>

      {/* 可滚动 PDF 页面容器 */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="relative flex-1 overflow-auto overscroll-contain px-2 py-2.5"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        {loading ? (
          <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-2 text-[12px] text-[var(--ink-3)]">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--neutral-5)] border-t-[var(--primary)]" />
            <span>正在加载并适配手机屏幕…</span>
          </div>
        ) : errorMsg ? (
          <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-2.5 px-4 text-center">
            <p className="text-[12px] text-rose-600">{errorMsg}</p>
            <button
              type="button"
              onClick={() => setReloadSeq((n) => n + 1)}
              className="rounded-full bg-slate-900 px-3.5 py-1 text-[11.5px] font-semibold text-white active:scale-95"
            >
              重新加载
            </button>
          </div>
        ) : pdfDoc && numPages > 0 ? (
          <div className="space-y-2.5 pb-4">
            {Array.from({ length: numPages }, (_, idx) => (
              <PdfPageCanvas
                key={`${url}-${idx + 1}`}
                pdf={pdfDoc}
                pageNumber={idx + 1}
                targetWidth={targetPageWidth}
                zoom={zoom}
                aspectRatio={aspectRatio}
                scrollRoot={scrollRef.current}
              />
            ))}
          </div>
        ) : null}
      </div>

      {/* 可选水印层（不阻挡触摸滚动与缩放） */}
      {watermarkText ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 overflow-hidden opacity-[0.14]"
        >
          <div className="grid h-full w-full -rotate-12 grid-cols-2 place-items-center gap-y-12 p-4">
            {Array.from({ length: 8 }, (_, i) => (
              <span
                key={i}
                className="whitespace-nowrap text-[11px] font-semibold tracking-wider text-slate-800"
              >
                {watermarkText}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}

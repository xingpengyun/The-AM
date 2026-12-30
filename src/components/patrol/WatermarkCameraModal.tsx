import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { apiUrl } from '@/api/client'
import Ico from '@/components/Ico'

export interface WatermarkMeta {
  brandName: string
  storeName: string
  timestamp: string
}

export function formatWatermarkTimestamp(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

/** 在图片右下角绘制「品牌名称 + 门店名称 + 拍摄日期时间」水印 */
export function drawCornerWatermark(
  source: HTMLVideoElement | HTMLImageElement,
  srcWidth: number,
  srcHeight: number,
  meta: WatermarkMeta,
  maxEdge = 1080
): string {
  const ratio = Math.min(1, maxEdge / Math.max(srcWidth, srcHeight, 1))
  const w = Math.max(1, Math.round(srcWidth * ratio))
  const h = Math.max(1, Math.round(srcHeight * ratio))

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  ctx.drawImage(source, 0, 0, w, h)

  const lines = [meta.brandName, meta.storeName, meta.timestamp].filter(Boolean)
  const fontSize = Math.max(14, Math.round(Math.min(w, h) * 0.028))
  const lineHeight = Math.round(fontSize * 1.42)
  const padX = Math.round(fontSize * 0.85)
  const padY = Math.round(fontSize * 0.65)
  const margin = Math.round(Math.min(w, h) * 0.03)

  ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`
  let maxTextWidth = 0
  for (const line of lines) {
    maxTextWidth = Math.max(maxTextWidth, ctx.measureText(line).width)
  }

  const boxW = Math.min(w - margin * 2, Math.ceil(maxTextWidth + padX * 2))
  const boxH = lines.length * lineHeight + padY * 2
  const boxX = w - margin - boxW
  const boxY = h - margin - boxH

  /* 右下角半透明深色底框 */
  const radius = Math.round(fontSize * 0.55)
  ctx.save()
  ctx.fillStyle = 'rgba(12, 12, 16, 0.62)'
  ctx.beginPath()
  ctx.moveTo(boxX + radius, boxY)
  ctx.lineTo(boxX + boxW - radius, boxY)
  ctx.quadraticCurveTo(boxX + boxW, boxY, boxX + boxW, boxY + radius)
  ctx.lineTo(boxX + boxW, boxY + boxH - radius)
  ctx.quadraticCurveTo(boxX + boxW, boxY + boxH, boxX + boxW - radius, boxY + boxH)
  ctx.lineTo(boxX + radius, boxY + boxH)
  ctx.quadraticCurveTo(boxX, boxY + boxH, boxX, boxY + boxH - radius)
  ctx.lineTo(boxX, boxY + radius)
  ctx.quadraticCurveTo(boxX, boxY, boxX + radius, boxY)
  ctx.closePath()
  ctx.fill()

  ctx.textAlign = 'right'
  ctx.textBaseline = 'top'
  lines.forEach((line, idx) => {
    ctx.fillStyle = idx === 0 ? '#FFFFFF' : 'rgba(255, 255, 255, 0.92)'
    ctx.font =
      idx === 0
        ? `700 ${Math.round(fontSize * 1.05)}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`
        : `500 ${fontSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`
    ctx.fillText(line, boxX + boxW - padX, boxY + padY + idx * lineHeight, boxW - padX * 2)
  })
  ctx.restore()

  try {
    return canvas.toDataURL('image/jpeg', 0.78)
  } catch {
    return ''
  }
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const commaIdx = dataUrl.indexOf(',')
    if (commaIdx <= 0) return null
    const header = dataUrl.slice(0, commaIdx)
    const base64 = dataUrl.slice(commaIdx + 1)
    const mimeMatch = header.match(/data:([^;]+);base64/)
    const mime = mimeMatch?.[1] || 'image/jpeg'
    const bin = atob(base64)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i)
    }
    return new Blob([bytes], { type: mime })
  } catch {
    return null
  }
}

/** 将水印图片上传到后端文件存储并返回短 URL（失败时自动回落为压缩后的 dataUrl） */
export async function uploadWatermarkDataUrl(dataUrl: string): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return dataUrl
  const blob = dataUrlToBlob(dataUrl)
  if (!blob) return dataUrl
  try {
    const signRes = await fetch(apiUrl('/api/cos-upload'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        folder: 'patrol',
        filename: 'patrol-photo.jpg',
        contentType: blob.type || 'image/jpeg',
        size: blob.size
      })
    })
    if (!signRes.ok) return dataUrl
    const sign = (await signRes.json()) as {
      ok?: boolean
      uploadUrl?: string
      publicUrl?: string
    }
    if (!sign.ok || !sign.uploadUrl || !sign.publicUrl) return dataUrl

    const putRes = await fetch(
      sign.uploadUrl.startsWith('http') ? sign.uploadUrl : apiUrl(sign.uploadUrl),
      {
        method: 'PUT',
        headers: { 'Content-Type': blob.type || 'image/jpeg' },
        body: blob
      }
    )
    if (!putRes.ok) return dataUrl
    return sign.publicUrl
  } catch {
    return dataUrl
  }
}

export function stampImageFileWithWatermark(file: File, meta: WatermarkMeta): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('read_failed'))
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : ''
      if (!src) {
        reject(new Error('empty_result'))
        return
      }
      const img = new Image()
      img.onload = () => {
        const stamped = drawCornerWatermark(img, img.naturalWidth || img.width, img.naturalHeight || img.height, meta)
        void uploadWatermarkDataUrl(stamped || src).then(resolve, () => resolve(stamped || src))
      }
      img.onerror = () => reject(new Error('image_load_failed'))
      img.src = src
    }
    reader.readAsDataURL(file)
  })
}

export interface WatermarkCameraModalProps {
  open: boolean
  brandName: string
  storeName: string
  onCapture: (dataUrl: string) => void
  onClose: () => void
}

/** 现场实时相机取景弹窗（优先后置摄像头，杜绝从相册读取；设备不支持时回落系统相机 capture="environment"） */
export function WatermarkCameraModal({
  open,
  brandName,
  storeName,
  onCapture,
  onClose
}: WatermarkCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const fallbackInputRef = useRef<HTMLInputElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [cameraReady, setCameraReady] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const [liveTime, setLiveTime] = useState(() => formatWatermarkTimestamp())

  useEffect(() => {
    if (!open) return
    const timer = window.setInterval(() => setLiveTime(formatWatermarkTimestamp()), 1000)
    return () => window.clearInterval(timer)
  }, [open])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setCameraReady(false)
    setCameraError(null)

    const stopCurrent = () => {
      streamRef.current?.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('当前设备不支持内置相机预览，请点击下方按钮调用系统相机拍摄')
      return
    }

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          void videoRef.current.play().catch(() => {})
        }
        setCameraReady(true)
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError('未能开启实时相机，请允许相机权限或点击下方调用系统相机拍照')
        }
      })

    return () => {
      cancelled = true
      stopCurrent()
    }
  }, [open, facing])

  if (!open || typeof document === 'undefined') return null

  const handleSnap = async () => {
    if (uploading) return
    const video = videoRef.current
    if (!video || !video.videoWidth || !video.videoHeight) return
    const dataUrl = drawCornerWatermark(video, video.videoWidth, video.videoHeight, {
      brandName,
      storeName,
      timestamp: formatWatermarkTimestamp()
    })
    if (!dataUrl) return
    setUploading(true)
    try {
      const finalUrl = await uploadWatermarkDataUrl(dataUrl)
      onCapture(finalUrl)
      onClose()
    } finally {
      setUploading(false)
    }
  }

  const handleFallbackCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const dataUrl = await stampImageFileWithWatermark(file, {
        brandName,
        storeName,
        timestamp: formatWatermarkTimestamp()
      })
      if (dataUrl) {
        onCapture(dataUrl)
        onClose()
      }
    } catch {
      setCameraError('照片处理失败，请重新拍摄')
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[160] flex flex-col bg-black text-white"
      role="dialog"
      aria-modal="true"
      aria-label="现场拍照"
    >
      {/* 顶栏 */}
      <div
        className="flex items-center justify-between px-4 pb-3"
        style={{ paddingTop: 'max(16px, env(safe-area-inset-top, 16px))' }}
      >
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-9 items-center rounded-full bg-white/15 px-3.5 text-[13px] font-semibold text-white active:scale-95"
        >
          取消
        </button>
        <span className="text-[14px] font-semibold">现场拍照</span>
        <button
          type="button"
          onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
          className="inline-flex h-9 items-center rounded-full bg-white/15 px-3.5 text-[12.5px] font-semibold text-white active:scale-95"
        >
          切换镜头
        </button>
      </div>

      {/* 取景画面 */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-black">
        {cameraError ? (
          <div className="mx-6 space-y-4 text-center">
            <p className="text-[13.5px] leading-relaxed text-white/80">{cameraError}</p>
            <button
              type="button"
              onClick={() => fallbackInputRef.current?.click()}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[var(--primary,#4f46e5)] px-6 text-[13.5px] font-semibold text-white active:scale-95"
            >
              <Ico name="camera" size={16} />
              <span>调用系统相机拍照</span>
            </button>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
            />
            {/* 右下角实时水印预览 */}
            <div className="pointer-events-none absolute right-4 bottom-4 rounded-xl bg-black/60 px-3 py-2 text-right backdrop-blur-xs">
              <p className="text-[12px] font-bold text-white">{brandName}</p>
              <p className="text-[11px] text-white/90">{storeName}</p>
              <p className="font-mono text-[10.5px] tabular-nums text-white/85">{liveTime}</p>
            </div>
          </>
        )}
      </div>

      {/* 底部快门区 */}
      <div
        className="flex items-center justify-center gap-6 bg-black/90 pt-5"
        style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom, 24px))' }}
      >
        <button
          type="button"
          disabled={!cameraReady || uploading}
          onClick={() => void handleSnap()}
          aria-label="拍照"
          className="grid h-18 w-18 place-items-center rounded-full border-4 border-white/80 p-1 transition active:scale-90 disabled:opacity-35"
        >
          <span className="h-full w-full rounded-full bg-white" />
        </button>
      </div>

      {/* 系统相机回落：强制 capture="environment"，禁止多选相册 */}
      <input
        ref={fallbackInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFallbackCapture}
        className="hidden"
      />
    </div>,
    document.body
  )
}

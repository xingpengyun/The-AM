import Hls from 'hls.js'
import { useEffect, useMemo, useRef, useState } from 'react'

export interface SecureStreamVideoPlayerProps {
  src: string
  className?: string
  /** 首次观看禁止拖动进度条（看完一遍达标后可传入 false 解除限制） */
  preventSeek?: boolean
  onSeekBlocked?: () => void
  onError?: () => void
  onLoadedMetadata?: (video: HTMLVideoElement) => void
  onPlay?: (video: HTMLVideoElement) => void
  onPause?: () => void
  onTimeUpdate?: (video: HTMLVideoElement) => void
  onEnded?: () => void
}

const SPEED_OPTIONS = [1, 1.25, 1.5, 2] as const
const HLS_POLL_INTERVAL_MS = 5000
const HLS_POLL_MAX_ATTEMPTS = 36

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00'
  const total = Math.floor(sec)
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

/**
 * 根据腾讯云 COS 原始视频 URL 推导自动转码生成的 HLS 流媒体候选地址：
 * 兼容工作流输出文件名为 index 或 index.m3u8（腾讯云会自动补 .m3u8 后缀生成 index.m3u8.m3u8）。
 */
function deriveCosHlsCandidates(rawSrc: string): string[] {
  if (!rawSrc || rawSrc.startsWith('blob:')) return []
  if (/\.m3u8(\?|$)/i.test(rawSrc)) return [rawSrc]
  try {
    const parsed = new URL(rawSrc)
    const match = parsed.pathname.match(/^(.*\/)?training\/videos\/(?:.+\/)?([^/]+)\.[^./]+$/i)
    if (!match) return []
    const prefix = match[1] ?? '/'
    const inputName = match[2]
    const base = `${parsed.origin}${prefix}training/hls/${inputName}`
    return [`${base}/index.m3u8.m3u8`, `${base}/index.m3u8`]
  } catch {
    return []
  }
}

async function probeFirstExistingUrl(urls: string[], signal?: AbortSignal): Promise<string | null> {
  for (const url of urls) {
    try {
      const res = await fetch(url, { method: 'HEAD', cache: 'no-store', signal })
      if (res.ok) return url
    } catch {
      /* continue */
    }
  }
  return null
}

/**
 * 防下载、防手机浏览器劫持（禁止弹出夸克/UC/网盘流畅播与原生下载菜单）的流媒体播放器。
 * 优先使用腾讯云数据万象自动转码的 HLS (.m3u8) 切片流媒体播放（iOS 原生 / 安卓与桌面走 hls.js），
 * 转码尚未完成时自动轮询并在就绪后无缝切换。
 */
export default function SecureStreamVideoPlayer({
  src,
  className = 'aspect-video w-full object-contain',
  preventSeek = false,
  onSeekBlocked,
  onError,
  onLoadedMetadata,
  onPlay,
  onPause,
  onTimeUpdate,
  onEnded
}: SecureStreamVideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const hlsRef = useRef<Hls | null>(null)
  const hideTimerRef = useRef<number | null>(null)
  const maxWatchedRef = useRef<number>(0)
  const lastSeekBlockToastRef = useRef<number>(0)
  const onErrorRef = useRef(onError)
  onErrorRef.current = onError

  const hlsCandidates = useMemo(() => deriveCosHlsCandidates(src), [src])
  const hasHlsCandidates = hlsCandidates.length > 0

  const [activeHlsUrl, setActiveHlsUrl] = useState<string | null>(() =>
    hlsCandidates.length === 1 && hlsCandidates[0] === src ? src : null
  )
  const [resolvedMode, setResolvedMode] = useState<'checking' | 'hls' | 'direct'>(() =>
    hlsCandidates.length === 1 && hlsCandidates[0] === src
      ? 'hls'
      : hasHlsCandidates
        ? 'checking'
        : 'direct'
  )
  const [transcodingWait, setTranscodingWait] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [buffering, setBuffering] = useState(false)
  const [muted, setMuted] = useState(false)
  const [speedIdx, setSpeedIdx] = useState(0)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [bufferedPct, setBufferedPct] = useState(0)
  const [showControls, setShowControls] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)

  /* 探测云端 HLS (.m3u8) 是否已转码就绪；若尚未完成则在后台轮询等待切换 */
  useEffect(() => {
    setPlaying(false)
    setBuffering(false)
    setCurrentTime(0)
    setDuration(0)
    setBufferedPct(0)
    setTranscodingWait(false)
    maxWatchedRef.current = 0

    if (!hasHlsCandidates) {
      setActiveHlsUrl(null)
      setResolvedMode('direct')
      return
    }
    if (hlsCandidates.length === 1 && hlsCandidates[0] === src) {
      setActiveHlsUrl(src)
      setResolvedMode('hls')
      return
    }

    const controller = new AbortController()
    let pollTimer: number | null = null
    let attempts = 0
    setActiveHlsUrl(null)
    setResolvedMode('checking')

    async function checkHls(isInitial: boolean): Promise<void> {
      if (controller.signal.aborted) return
      const foundUrl = await probeFirstExistingUrl(hlsCandidates, controller.signal)
      if (controller.signal.aborted) return

      if (foundUrl) {
        setActiveHlsUrl(foundUrl)
        setTranscodingWait(false)
        setResolvedMode('hls')
        return
      }

      if (isInitial) {
        setResolvedMode('direct')
      }

      attempts += 1
      if (attempts < HLS_POLL_MAX_ATTEMPTS) {
        pollTimer = window.setTimeout(() => {
          void checkHls(false)
        }, HLS_POLL_INTERVAL_MS)
      }
    }

    void checkHls(true)

    return () => {
      controller.abort()
      if (pollTimer !== null) window.clearTimeout(pollTimer)
    }
  }, [src, hlsCandidates, hasHlsCandidates])

  /* 写入主流手机浏览器（微信 X5 / 夸克 / UC / Safari / 百度）防劫持内联播放属性 */
  useEffect(() => {
    const el = videoRef.current
    if (!el) return
    el.setAttribute('webkit-playsinline', 'true')
    el.setAttribute('playsinline', 'true')
    el.setAttribute('x5-playsinline', 'true')
    el.setAttribute('x5-video-player-type', 'h5-page')
    el.setAttribute('x5-video-player-fullscreen', 'false')
    el.setAttribute('x5-video-orientation', 'portrait')
    el.setAttribute('x-webkit-airplay', 'deny')
    el.setAttribute('t7-video-player-type', 'inline')
  }, [src, resolvedMode])

  /* 挂载播放源：HLS 优先走 hls.js（iOS Safari 走原生 HLS），否则走直连流式播放 */
  useEffect(() => {
    const el = videoRef.current
    if (!el || resolvedMode === 'checking') return

    if (hlsRef.current) {
      hlsRef.current.destroy()
      hlsRef.current = null
    }

    if (resolvedMode === 'hls' && activeHlsUrl) {
      if (Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          maxBufferLength: 20,
          maxMaxBufferLength: 40
        })
        hlsRef.current = hls
        hls.loadSource(activeHlsUrl)
        hls.attachMedia(el)
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal) {
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              hls.startLoad()
            } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
              hls.recoverMediaError()
            } else {
              hls.destroy()
              hlsRef.current = null
              onErrorRef.current?.()
            }
          }
        })
      } else if (el.canPlayType('application/vnd.apple.mpegurl')) {
        el.src = activeHlsUrl
      } else {
        el.src = src
      }
    } else {
      el.src = src
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy()
        hlsRef.current = null
      }
    }
  }, [resolvedMode, activeHlsUrl, src])

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', onFsChange)
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange)
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current)
    }
  }, [])

  function scheduleHideControls(): void {
    if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current)
    hideTimerRef.current = window.setTimeout(() => {
      setShowControls(false)
    }, 3000)
  }

  function revealControls(autoHide = true): void {
    setShowControls(true)
    if (autoHide && playing) {
      scheduleHideControls()
    } else if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current)
    }
  }

  function togglePlay(): void {
    const el = videoRef.current
    if (!el || transcodingWait) return
    if (el.paused) {
      void el.play().catch(() => {
        /* 浏览器自动播放策略拦截时保持暂停态 */
      })
    } else {
      el.pause()
    }
  }

  function notifySeekBlocked(): void {
    const now = Date.now()
    if (now - lastSeekBlockToastRef.current < 1500) return
    lastSeekBlockToastRef.current = now
    onSeekBlocked?.()
  }

  function handleSeek(nextSec: number): void {
    const el = videoRef.current
    if (!el || !Number.isFinite(nextSec)) return
    if (preventSeek) {
      notifySeekBlocked()
      revealControls(true)
      return
    }
    el.currentTime = Math.max(0, Math.min(duration || 0, nextSec))
    setCurrentTime(el.currentTime)
    revealControls(true)
  }

  function toggleMute(): void {
    const el = videoRef.current
    if (!el) return
    el.muted = !el.muted
    setMuted(el.muted)
    revealControls(true)
  }

  function cycleSpeed(): void {
    const el = videoRef.current
    if (!el) return
    const nextIdx = (speedIdx + 1) % SPEED_OPTIONS.length
    el.playbackRate = SPEED_OPTIONS[nextIdx]
    setSpeedIdx(nextIdx)
    revealControls(true)
  }

  function toggleContainerFullscreen(): void {
    const box = containerRef.current
    if (!box) return
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {
        /* ignore */
      })
    } else if (typeof box.requestFullscreen === 'function') {
      void box.requestFullscreen().catch(() => {
        /* 部分 iOS Safari 不支持容器全屏，保持内联播放防劫持 */
      })
    }
    revealControls(true)
  }

  function syncBuffered(el: HTMLVideoElement): void {
    if (el.duration > 0 && el.buffered.length > 0) {
      const end = el.buffered.end(el.buffered.length - 1)
      setBufferedPct(Math.min(100, (end / el.duration) * 100))
    }
  }

  const playedPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => e.preventDefault()}
      onMouseMove={() => revealControls(true)}
      className="relative w-full overflow-hidden rounded-[inherit] bg-black select-none"
      style={{
        WebkitTouchCallout: 'none',
        isolation: 'isolate',
        transform: 'translateZ(0)'
      }}
    >
      <video
        ref={videoRef}
        crossOrigin="anonymous"
        preload="metadata"
        playsInline
        controls={false}
        controlsList="nodownload nofullscreen noremoteplayback"
        disablePictureInPicture
        disableRemotePlayback
        onContextMenu={(e) => e.preventDefault()}
        onError={() => {
          setBuffering(false)
          setPlaying(false)
          if (resolvedMode === 'direct' && hasHlsCandidates) {
            setTranscodingWait(true)
            return
          }
          onError?.()
        }}
        onWaiting={() => setBuffering(true)}
        onCanPlay={() => setBuffering(false)}
        onPlaying={() => {
          setBuffering(false)
          setPlaying(true)
          setTranscodingWait(false)
          scheduleHideControls()
        }}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget
          if (resolvedMode === 'direct' && hasHlsCandidates && el.videoWidth === 0 && el.videoHeight === 0) {
            setTranscodingWait(true)
            return
          }
          setDuration(Number.isFinite(el.duration) ? el.duration : 0)
          syncBuffered(el)
          onLoadedMetadata?.(el)
        }}
        onProgress={(e) => syncBuffered(e.currentTarget)}
        onPlay={(e) => {
          const el = e.currentTarget
          if (
            resolvedMode === 'direct' &&
            hasHlsCandidates &&
            el.readyState >= 1 &&
            el.videoWidth === 0 &&
            el.videoHeight === 0
          ) {
            el.pause()
            setTranscodingWait(true)
            return
          }
          setPlaying(true)
          scheduleHideControls()
          onPlay?.(el)
        }}
        onPause={() => {
          setPlaying(false)
          setShowControls(true)
          if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current)
          onPause?.()
        }}
        onSeeking={(e) => {
          if (!preventSeek) return
          const el = e.currentTarget
          if (Math.abs(el.currentTime - maxWatchedRef.current) > 1.5) {
            el.currentTime = maxWatchedRef.current
            setCurrentTime(maxWatchedRef.current)
            notifySeekBlocked()
          }
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget
          if (!preventSeek || el.currentTime <= maxWatchedRef.current + 1.5) {
            maxWatchedRef.current = Math.max(maxWatchedRef.current, el.currentTime)
          }
          setCurrentTime(el.currentTime)
          if (el.duration > 0 && duration === 0) setDuration(el.duration)
          syncBuffered(el)
          onTimeUpdate?.(el)
        }}
        onEnded={() => {
          setPlaying(false)
          setShowControls(true)
          onEnded?.()
        }}
        className={`${className} pointer-events-none block rounded-[inherit] bg-black`}
      />

      {/* 云端转码等待遮罩（刚上传 H.265 等不兼容视频时自动轮询等待 HLS 切片就绪） */}
      {transcodingWait ? (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-black/80 px-5 text-center text-white">
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-white/25 border-t-white" />
          <span className="text-[12px] font-semibold">视频正在云端转码为流媒体…</span>
          <span className="text-[10.5px] leading-relaxed text-white/70">
            通常需要 15～40 秒，转码完成后会自动开始流媒体播放
          </span>
        </div>
      ) : null}

      {/* 透明交互保护层：拦截长按保存/右键菜单与浏览器视频劫持浮层，点击控制播放 */}
      <button
        type="button"
        aria-label={playing ? '暂停视频' : '播放视频'}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (!playing) {
            togglePlay()
          } else if (showControls) {
            togglePlay()
          } else {
            revealControls(true)
          }
        }}
        className="absolute inset-0 z-10 flex items-center justify-center bg-transparent focus:outline-none"
      >
        {resolvedMode === 'checking' || buffering ? (
          <span className="h-10 w-10 animate-spin rounded-full border-2 border-white/30 border-t-white" />
        ) : !playing && !transcodingWait ? (
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-transform active:scale-95">
            <svg viewBox="0 0 24 24" className="ml-0.5 h-6 w-6 fill-current" aria-hidden="true">
              <path d="M8 5.14v14l11-7-11-7z" />
            </svg>
          </span>
        ) : null}
      </button>

      {/* 自定义极简流媒体控制条（无下载入口） */}
      <div
        className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-3 pb-2.5 pt-6 text-white transition-opacity duration-200 ${
          (showControls || !playing) && !transcodingWait
            ? 'opacity-100'
            : 'pointer-events-none opacity-0'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 进度条（含已缓冲进度） */}
        <div className="relative mb-2 flex h-3 items-center">
          <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/25">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-white/45"
              style={{ width: `${bufferedPct}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-white"
              style={{ width: `${playedPct}%` }}
            />
          </div>
          <input
            type="range"
            aria-label={preventSeek ? '首次观看暂不可拖动' : '播放进度'}
            min={0}
            max={duration || 100}
            step={0.1}
            value={Math.min(currentTime, duration || 100)}
            onChange={(e) => handleSeek(Number(e.target.value))}
            className={`absolute inset-0 h-full w-full opacity-0 ${
              preventSeek ? 'cursor-not-allowed' : 'cursor-pointer'
            }`}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? '暂停' : '播放'}
              className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 active:scale-95"
            >
              {playing ? (
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                  <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="ml-0.5 h-3.5 w-3.5 fill-current" aria-hidden="true">
                  <path d="M8 5.14v14l11-7-11-7z" />
                </svg>
              )}
            </button>
            <span className="font-mono text-[10.5px] tabular-nums text-white/90">
              {formatClock(currentTime)} / {formatClock(duration)}
            </span>
            {resolvedMode === 'hls' ? (
              <span className="rounded bg-white/15 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-emerald-300">
                HLS
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={cycleSpeed}
              className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-white/90 hover:bg-white/15"
            >
              {SPEED_OPTIONS[speedIdx]}x
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? '取消静音' : '静音'}
              className="flex h-6 w-6 items-center justify-center rounded hover:bg-white/15"
            >
              {muted ? (
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                  <path d="M16.5 12A4.5 4.5 0 0 0 14 7.97v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.8 8.8 0 0 0 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3 3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a8.99 8.99 0 0 0 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4 9.91 6.09 12 8.18V4z" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                  <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" />
                </svg>
              )}
            </button>
            <button
              type="button"
              onClick={toggleContainerFullscreen}
              aria-label={isFullscreen ? '退出全屏' : '全屏'}
              className="flex h-6 w-6 items-center justify-center rounded hover:bg-white/15"
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                {isFullscreen ? (
                  <path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z" />
                ) : (
                  <path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" />
                )}
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

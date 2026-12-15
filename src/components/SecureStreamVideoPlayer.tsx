import { useEffect, useRef, useState } from 'react'

export interface SecureStreamVideoPlayerProps {
  src: string
  className?: string
  onError?: () => void
  onLoadedMetadata?: (video: HTMLVideoElement) => void
  onPlay?: (video: HTMLVideoElement) => void
  onPause?: () => void
  onTimeUpdate?: (video: HTMLVideoElement) => void
  onEnded?: () => void
}

const SPEED_OPTIONS = [1, 1.25, 1.5, 2] as const

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00'
  const total = Math.floor(sec)
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

/**
 * 防下载、防手机浏览器劫持（禁止弹出夸克/UC/网盘流畅播与原生下载菜单）的流媒体播放器。
 * 依赖对象存储 HTTP Range（206 Partial Content）实现边下边播与拖动秒跳。
 */
export default function SecureStreamVideoPlayer({
  src,
  className = 'aspect-video w-full object-contain',
  onError,
  onLoadedMetadata,
  onPlay,
  onPause,
  onTimeUpdate,
  onEnded
}: SecureStreamVideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const hideTimerRef = useRef<number | null>(null)

  const [playing, setPlaying] = useState(false)
  const [buffering, setBuffering] = useState(false)
  const [muted, setMuted] = useState(false)
  const [speedIdx, setSpeedIdx] = useState(0)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [bufferedPct, setBufferedPct] = useState(0)
  const [showControls, setShowControls] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)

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
  }, [src])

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
    if (!el) return
    if (el.paused) {
      void el.play().catch(() => {
        /* 浏览器自动播放策略拦截时保持暂停态 */
      })
    } else {
      el.pause()
    }
  }

  function handleSeek(nextSec: number): void {
    const el = videoRef.current
    if (!el || !Number.isFinite(nextSec)) return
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
      className="relative w-full overflow-hidden bg-black select-none"
      style={{ WebkitTouchCallout: 'none' }}
    >
      <video
        ref={videoRef}
        src={src}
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
          onError?.()
        }}
        onWaiting={() => setBuffering(true)}
        onCanPlay={() => setBuffering(false)}
        onPlaying={() => {
          setBuffering(false)
          setPlaying(true)
          scheduleHideControls()
        }}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget
          setDuration(Number.isFinite(el.duration) ? el.duration : 0)
          syncBuffered(el)
          onLoadedMetadata?.(el)
        }}
        onProgress={(e) => syncBuffered(e.currentTarget)}
        onPlay={(e) => {
          setPlaying(true)
          scheduleHideControls()
          onPlay?.(e.currentTarget)
        }}
        onPause={() => {
          setPlaying(false)
          setShowControls(true)
          if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current)
          onPause?.()
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget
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
        className={`${className} pointer-events-none block`}
      />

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
        {buffering ? (
          <span className="h-10 w-10 animate-spin rounded-full border-2 border-white/30 border-t-white" />
        ) : !playing ? (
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
          showControls || !playing ? 'opacity-100' : 'pointer-events-none opacity-0'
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
            aria-label="播放进度"
            min={0}
            max={duration || 100}
            step={0.1}
            value={Math.min(currentTime, duration || 100)}
            onChange={(e) => handleSeek(Number(e.target.value))}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2.5">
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

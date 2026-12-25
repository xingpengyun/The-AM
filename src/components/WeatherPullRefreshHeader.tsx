export type WeatherPullState = 'idle' | 'pulling' | 'ready' | 'refreshing' | 'done'

export interface WeatherPullRefreshHeaderProps {
  pullY: number
  state: WeatherPullState
  /** 触发刷新的阈值高度（px） */
  threshold?: number
  /** 是否正在手指/鼠标拖拽中（拖拽期间关闭回弹过渡避免延迟） */
  dragging?: boolean
}

function getWeatherMeta(): { label: string; temp: string; isNight: boolean } {
  const hour = new Date().getHours()
  if (hour >= 19 || hour < 6) {
    return { label: '晴夜', temp: '18°C', isNight: true }
  }
  if (hour >= 6 && hour < 10) {
    return { label: '晨晴', temp: '20°C', isNight: false }
  }
  return { label: '晴朗', temp: '24°C', isNight: false }
}

/**
 * 商业级极简天气下拉刷新头部：
 * - 下拉阶段：太阳/新月随拉动进度从云后升起并轻微旋转，云朵柔滑移开
 * - 刷新阶段：光晕呼吸、云层轻漂、星光/日光流转
 * - 完成阶段：短暂展示「刷新完成」后丝滑回弹收起
 */
export default function WeatherPullRefreshHeader({
  pullY,
  state,
  threshold = 64,
  dragging = false
}: WeatherPullRefreshHeaderProps) {
  if (pullY <= 0 && state === 'idle') return null

  const progress = Math.max(0, Math.min(1, pullY / threshold))
  const weather = getWeatherMeta()
  const isRefreshing = state === 'refreshing'
  const isDone = state === 'done'
  const isReady = state === 'ready'

  const statusText = isRefreshing
    ? '正在更新'
    : isDone
      ? '刷新完成'
      : isReady
        ? '松开刷新'
        : '下拉刷新'

  return (
    <div
      aria-live="polite"
      style={{
        height: Math.max(0, pullY),
        opacity: isRefreshing || isDone ? 1 : Math.min(1, progress * 1.25),
        transition: dragging
          ? 'none'
          : 'height 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease'
      }}
      className="pointer-events-none relative flex w-full shrink-0 items-center justify-center overflow-hidden select-none"
    >
      <style>{`
        @keyframes weatherSunSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes weatherCloudDrift {
          0%, 100% { transform: translateX(0px); }
          50% { transform: translateX(4px); }
        }
        @keyframes weatherCloudDriftRev {
          0%, 100% { transform: translateX(0px); }
          50% { transform: translateX(-3.5px); }
        }
        @keyframes weatherStarTwinkle {
          0%, 100% { opacity: 0.35; transform: scale(0.85); }
          50% { opacity: 1; transform: scale(1.15); }
        }
      `}</style>

      <div
        style={{
          transform: `translateY(${(1 - progress) * 10}px) scale(${0.86 + progress * 0.14})`,
          transition: dragging ? 'none' : 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className="flex items-center gap-3 px-4"
      >
        {/* 动态矢量天气小景（太阳/弯月 + 双层轻云） */}
        <div className="relative h-9 w-11 shrink-0">
          <svg
            viewBox="0 0 44 36"
            className="h-full w-full overflow-visible"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="amanWeatherSunGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={weather.isNight ? '#a5b4fc' : '#fde68a'} stopOpacity="0.6" />
                <stop offset="100%" stopColor={weather.isNight ? '#6366f1' : '#f59e0b'} stopOpacity="0" />
              </radialGradient>
              <linearGradient id="amanWeatherSunCore" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={weather.isNight ? '#e0e7ff' : '#fde047'} />
                <stop offset="100%" stopColor={weather.isNight ? '#818cf8' : '#f59e0b'} />
              </linearGradient>
            </defs>

            {/* 柔和光晕 */}
            <circle
              cx="23"
              cy="15"
              r={isReady || isRefreshing ? 15 : 11 + progress * 3}
              fill="url(#amanWeatherSunGlow)"
              style={{
                opacity: 0.35 + progress * 0.65,
                transition: 'r 260ms ease, opacity 220ms ease'
              }}
            />

            {/* 升起的太阳 / 晴夜弯月 */}
            <g
              style={{
                transformOrigin: '23px 15px',
                transform: `translateY(${(1 - progress) * 7}px) scale(${isReady ? 1.08 : 1})`,
                transition: dragging ? 'none' : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)'
              }}
            >
              {weather.isNight ? (
                <g>
                  <path
                    d="M25.6 9.2a6.4 6.4 0 1 0 3.7 10.7 5.2 5.2 0 0 1-3.7-10.7Z"
                    fill="url(#amanWeatherSunCore)"
                  />
                  <circle
                    cx="32"
                    cy="9.5"
                    r="1.15"
                    fill="#c7d2fe"
                    style={{
                      transformOrigin: '32px 9.5px',
                      animation: isRefreshing ? 'weatherStarTwinkle 1.2s ease-in-out infinite' : 'none'
                    }}
                  />
                  <circle
                    cx="14"
                    cy="10.5"
                    r="0.9"
                    fill="#e0e7ff"
                    style={{
                      transformOrigin: '14px 10.5px',
                      animation: isRefreshing ? 'weatherStarTwinkle 1.5s ease-in-out 0.35s infinite' : 'none'
                    }}
                  />
                </g>
              ) : (
                <g
                  style={{
                    transformOrigin: '23px 15px',
                    transform: isRefreshing ? undefined : `rotate(${progress * 75}deg)`,
                    animation: isRefreshing ? 'weatherSunSpin 3.6s linear infinite' : 'none'
                  }}
                >
                  <circle cx="23" cy="15" r="5.6" fill="url(#amanWeatherSunCore)" />
                  {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                    <line
                      key={deg}
                      x1="23"
                      y1="6.2"
                      x2="23"
                      y2="7.9"
                      stroke="#f59e0b"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      transform={`rotate(${deg} 23 15)`}
                      opacity={0.45 + progress * 0.55}
                    />
                  ))}
                </g>
              )}
            </g>

            {/* 后层轻云 */}
            <path
              d="M27 25.5h9.5a3.5 3.5 0 0 0 .4-6.98 4.8 4.8 0 0 0-9.1-1.32 3.3 3.3 0 0 0-.8 8.3Z"
              className="fill-slate-300/75 dark:fill-white/20"
              style={{
                transform: isRefreshing ? undefined : `translateX(${(1 - progress) * -3}px)`,
                animation: isRefreshing ? 'weatherCloudDriftRev 2.2s ease-in-out infinite' : 'none'
              }}
            />

            {/* 前层主云 */}
            <path
              d="M11.5 27.5h15.2a4.3 4.3 0 0 0 .5-8.56 6.2 6.2 0 0 0-11.8-1.64 4.1 4.1 0 0 0-3.9 10.2Z"
              className="fill-white/95 dark:fill-white/85"
              style={{
                filter: 'drop-shadow(0 2px 6px rgba(15,23,42,0.12))',
                transform: isRefreshing ? undefined : `translateX(${(1 - progress) * 3}px)`,
                animation: isRefreshing ? 'weatherCloudDrift 1.9s ease-in-out infinite' : 'none'
              }}
            />
          </svg>
        </div>

        {/* 文案与实时天气温度 */}
        <div className="flex flex-col leading-tight">
          <div className="flex items-center gap-1.5">
            <span className="text-[12px] font-semibold tracking-tight text-[var(--ios-ink,var(--ink,#18181b))]">
              {statusText}
            </span>
            {isDone ? (
              <svg
                viewBox="0 0 16 16"
                width="13"
                height="13"
                fill="none"
                aria-hidden="true"
                className="shrink-0 text-[#5F33E1] dark:text-[#a78bfa]"
              >
                <path
                  d="M3.5 8.5 6.6 11.4 12.6 4.8"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : null}
          </div>
          <span className="mt-0.5 font-mono text-[10.5px] tabular-nums text-[var(--ios-ink-3,var(--ink-3,#71717a))]">
            {weather.label} · {weather.temp}
          </span>
        </div>
      </div>
    </div>
  )
}

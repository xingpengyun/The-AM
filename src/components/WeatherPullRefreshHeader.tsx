export type WeatherPullState = 'idle' | 'pulling' | 'ready' | 'refreshing' | 'done'

export interface WeatherPullRefreshHeaderProps {
  pullY: number
  state: WeatherPullState
  /** 触发刷新的阈值高度（px） */
  threshold?: number
  /** 是否正在手指/鼠标拖拽中（拖拽期间关闭回弹过渡避免延迟） */
  dragging?: boolean
  /** 是否在顶部叠加 iOS 安全区高度（置于吸顶标题栏上方时传 true） */
  safeAreaTop?: boolean
}

function nowTimeLabel(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/**
 * 旗舰级下拉刷新头（Elastic Liquid Canopy × Kinetic Orbit Pill）：
 * - 背景：随拉动弹性下弯的液体弧幕，松手回弹，刷新态带柔和光晕呼吸
 * - 前景：高透磨砂胶囊，内置双轨能量环（下拉按进度描边 + 4 瓣收敛旋转；松开声呐脉冲；刷新双向反向轨道；完成描边对勾 + 放射粒子）
 * - 严格复用 PC / 移动同源 SnowUI 浅色 & OLED 深色令牌
 */
export default function WeatherPullRefreshHeader({
  pullY,
  state,
  threshold = 72,
  dragging = false,
  safeAreaTop = false
}: WeatherPullRefreshHeaderProps) {
  if (pullY <= 0 && state === 'idle') return null

  const progress = Math.max(0, Math.min(1, pullY / threshold))
  const overPull = Math.max(0, Math.min(1, (pullY - threshold) / 56))
  const isRefreshing = state === 'refreshing'
  const isDone = state === 'done'
  const isReady = state === 'ready'

  const statusText = isRefreshing
    ? '正在同步数据'
    : isDone
      ? '已更新至最新'
      : isReady
        ? '松手立即刷新'
        : '下拉刷新'

  const subText = isDone
    ? `刚刚同步 · ${nowTimeLabel()}`
    : isRefreshing
      ? '云阿蛮 · 实时同步'
      : `${Math.round(progress * 100)}%`

  /* 顶部弹性弧幕：底边随拉动幅度呈二次贝塞尔下弯 */
  const edgeY = Math.max(36, Math.round(70 + progress * 16))
  const dipY = Math.max(edgeY, Math.round(edgeY + 26 + progress * 24 + overPull * 18))

  /* 进度环参数 */
  const ringR = 12
  const ringCirc = 2 * Math.PI * ringR
  const ringOffset = ringCirc * (1 - progress)
  const tipAngleRad = (progress * 360 - 90) * (Math.PI / 180)
  const tipX = 16 + ringR * Math.cos(tipAngleRad)
  const tipY = 16 + ringR * Math.sin(tipAngleRad)

  const outerHeight = safeAreaTop
    ? `calc(${Math.max(0, pullY)}px + env(safe-area-inset-top, 0px))`
    : `${Math.max(0, pullY)}px`

  const capsuleScale = isReady
    ? 1.04
    : isRefreshing || isDone
      ? 1
      : 0.82 + progress * 0.18

  return (
    <div
      aria-live="polite"
      style={{
        height: outerHeight,
        paddingTop: safeAreaTop ? 'env(safe-area-inset-top, 0px)' : undefined,
        opacity: isRefreshing || isDone ? 1 : Math.min(1, progress * 1.45),
        transition: dragging
          ? 'none'
          : 'height 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease'
      }}
      className="pointer-events-none relative flex w-full shrink-0 items-center justify-center overflow-hidden select-none"
    >
      <style>{`
        @keyframes ptrOrbitCw {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes ptrOrbitCcw {
          from { transform: rotate(360deg); }
          to { transform: rotate(0deg); }
        }
        @keyframes ptrSonarRing {
          0% { transform: scale(0.85); opacity: 0.65; }
          100% { transform: scale(1.48); opacity: 0; }
        }
        @keyframes ptrCheckDraw {
          from { stroke-dashoffset: 20; }
          to { stroke-dashoffset: 0; }
        }
        @keyframes ptrBurstTick {
          0% { opacity: 0; transform: scale(0.6); }
          45% { opacity: 1; transform: scale(1); }
          100% { opacity: 0; transform: scale(1.22); }
        }
        @keyframes ptrShimmer {
          0% { transform: translateX(-120%); }
          100% { transform: translateX(220%); }
        }
        @keyframes ptrCorePulse {
          0%, 100% { transform: scale(0.88); opacity: 0.8; }
          50% { transform: scale(1.16); opacity: 1; }
        }
        @keyframes ptrDotBlink {
          0%, 80%, 100% { opacity: 0.25; transform: translateY(0px); }
          40% { opacity: 1; transform: translateY(-1.5px); }
        }
        @media (prefers-reduced-motion: reduce) {
          .ptr-anim {
            animation: none !important;
          }
        }
      `}</style>

      {/* 背景弹性液体弧幕 */}
      <svg
        viewBox="0 0 400 130"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id="amanPtrCanopyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop
              offset="0%"
              stopColor={isDone ? '#10B981' : '#4F46E5'}
              stopOpacity={isDone ? 0.14 : isReady || isRefreshing ? 0.16 : 0.08 + progress * 0.07}
            />
            <stop
              offset="100%"
              stopColor={isDone ? '#34D399' : '#8B5CF6'}
              stopOpacity="0"
            />
          </linearGradient>
        </defs>
        <path
          d={`M0 0 H400 V${edgeY} Q200 ${dipY} 0 ${edgeY} Z`}
          fill="url(#amanPtrCanopyGrad)"
        />
      </svg>

      {/* 中央环境光晕 */}
      <div
        aria-hidden="true"
        style={{
          opacity: isRefreshing ? 0.72 : isDone ? 0.58 : progress * 0.45,
          transition: dragging ? 'none' : 'opacity 260ms ease'
        }}
        className={`ptr-anim absolute h-16 w-48 rounded-full blur-2xl ${
          isDone
            ? 'bg-emerald-400/35'
            : 'bg-indigo-500/30 dark:bg-indigo-400/28'
        }`}
      />

      {/* 高透磨砂动态胶囊 */}
      <div
        style={{
          transform: `translateY(${(1 - progress) * -6}px) scale(${capsuleScale})`,
          transition: dragging
            ? 'none'
            : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className="relative flex items-center gap-2.5 overflow-hidden rounded-full bg-white/92 py-1.5 pr-4 pl-2 shadow-[0_2px_6px_rgba(15,23,42,0.06),0_12px_28px_-10px_rgba(79,70,229,0.28)] backdrop-blur-xl backdrop-saturate-[180%] dark:bg-[#18181d]/92 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_12px_30px_-8px_rgba(0,0,0,0.8)]"
      >
        {/* 刷新态扫光层 */}
        {isRefreshing ? (
          <span
            aria-hidden="true"
            style={{ animation: 'ptrShimmer 1.6s ease-in-out infinite' }}
            className="ptr-anim pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-indigo-500/12 to-transparent dark:via-white/10"
          />
        ) : null}

        {/* 左侧 32×32 动态轨道徽章 */}
        <div className="relative h-8 w-8 shrink-0">
          {isReady ? (
            <span
              aria-hidden="true"
              style={{ animation: 'ptrSonarRing 1.15s cubic-bezier(0.22, 1, 0.36, 1) infinite' }}
              className="ptr-anim absolute inset-0 rounded-full border border-[#4F46E5]/55 dark:border-[#637BFF]/65"
            />
          ) : null}

          <svg viewBox="0 0 32 32" className="h-full w-full overflow-visible" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id="amanPtrArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#4F46E5" />
                <stop offset="52%" stopColor="#8B5CF6" />
                <stop offset="100%" stopColor="#38BDF8" />
              </linearGradient>
            </defs>

            {isDone ? (
              <>
                <circle
                  cx="16"
                  cy="16"
                  r={ringR}
                  stroke="#10B981"
                  strokeWidth="2.2"
                  fill="rgba(16,185,129,0.12)"
                />
                <path
                  d="M11 16.4 14.5 19.7 21.3 12.6"
                  stroke="#10B981"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="20"
                  style={{ animation: 'ptrCheckDraw 340ms cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
                  className="ptr-anim"
                />
                {[0, 60, 120, 180, 240, 300].map((deg) => (
                  <line
                    key={deg}
                    x1="16"
                    y1="0.2"
                    x2="16"
                    y2="2.6"
                    stroke="#10B981"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    transform={`rotate(${deg} 16 16)`}
                    style={{
                      transformOrigin: '16px 16px',
                      animation: 'ptrBurstTick 520ms ease-out forwards'
                    }}
                    className="ptr-anim"
                  />
                ))}
              </>
            ) : isRefreshing ? (
              <>
                <circle
                  cx="16"
                  cy="16"
                  r={ringR}
                  className="stroke-indigo-500/15 dark:stroke-white/10"
                  strokeWidth="2.2"
                />
                {/* 外环顺时针彗星轨道 */}
                <g
                  style={{
                    transformOrigin: '16px 16px',
                    animation: 'ptrOrbitCw 0.9s linear infinite'
                  }}
                  className="ptr-anim"
                >
                  <circle
                    cx="16"
                    cy="16"
                    r={ringR}
                    stroke="url(#amanPtrArcGrad)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeDasharray={`${ringCirc * 0.42} ${ringCirc}`}
                  />
                </g>
                {/* 内环逆时针虚线轨道 */}
                <g
                  style={{
                    transformOrigin: '16px 16px',
                    animation: 'ptrOrbitCcw 1.5s linear infinite'
                  }}
                  className="ptr-anim"
                >
                  <circle
                    cx="16"
                    cy="16"
                    r="7.4"
                    stroke="#8B5CF6"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeDasharray="6 6"
                    opacity="0.72"
                  />
                </g>
                {/* 呼吸核心菱星 */}
                <g
                  style={{
                    transformOrigin: '16px 16px',
                    animation: 'ptrCorePulse 1.1s ease-in-out infinite'
                  }}
                  className="ptr-anim"
                >
                  <path
                    d="M16 11.8 17.5 14.5 20.2 16 17.5 17.5 16 20.2 14.5 17.5 11.8 16 14.5 14.5Z"
                    fill="#4F46E5"
                    className="dark:fill-[#818cf8]"
                  />
                </g>
              </>
            ) : (
              <>
                <circle
                  cx="16"
                  cy="16"
                  r={ringR}
                  className="stroke-slate-300/65 dark:stroke-white/12"
                  strokeWidth="2.2"
                />
                {/* 进度描边弧 */}
                <circle
                  cx="16"
                  cy="16"
                  r={ringR}
                  stroke="url(#amanPtrArcGrad)"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                  transform="rotate(-90 16 16)"
                />
                {/* 弧端亮点 */}
                {progress > 0.04 ? (
                  <circle
                    cx={tipX}
                    cy={tipY}
                    r={isReady ? 2.6 : 2.1}
                    fill="#38BDF8"
                  />
                ) : null}
                {/* 中心 4 瓣几何星随下拉进度旋转汇聚 */}
                <g
                  style={{
                    transformOrigin: '16px 16px',
                    transform: `rotate(${progress * 180}deg) scale(${0.72 + progress * 0.34})`,
                    transition: dragging ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)'
                  }}
                >
                  {[0, 90, 180, 270].map((deg) => (
                    <circle
                      key={deg}
                      cx="16"
                      cy={16 - (5.6 - progress * 2.1)}
                      r={1.6}
                      fill={isReady ? '#4F46E5' : '#8B5CF6'}
                      opacity={0.45 + progress * 0.55}
                      transform={`rotate(${deg} 16 16)`}
                    />
                  ))}
                  <circle
                    cx="16"
                    cy="16"
                    r={1.8}
                    fill="#4F46E5"
                    className="dark:fill-[#818cf8]"
                    opacity={0.5 + progress * 0.5}
                  />
                </g>
              </>
            )}
          </svg>
        </div>

        {/* 右侧状态文案 */}
        <div className="flex min-w-[78px] flex-col leading-tight">
          <div className="flex items-center gap-1">
            <span
              className={`whitespace-nowrap text-[12.5px] font-semibold tracking-tight ${
                isDone
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : isReady
                    ? 'text-[var(--primary,#4f46e5)]'
                    : 'text-[var(--ios-ink,var(--ink,#18181b))]'
              }`}
            >
              {statusText}
            </span>
            {isRefreshing ? (
              <span className="inline-flex items-center gap-[2px] pt-0.5" aria-hidden="true">
                {[0, 160, 320].map((delay) => (
                  <span
                    key={delay}
                    style={{ animation: `ptrDotBlink 1.1s ease-in-out ${delay}ms infinite` }}
                    className="ptr-anim h-[3px] w-[3px] rounded-full bg-[var(--primary,#4f46e5)]"
                  />
                ))}
              </span>
            ) : null}
          </div>
          <span className="mt-0.5 whitespace-nowrap font-mono text-[10px] tabular-nums text-[var(--ios-ink-3,var(--ink-3,#71717a))]">
            {subText}
          </span>
        </div>
      </div>
    </div>
  )
}

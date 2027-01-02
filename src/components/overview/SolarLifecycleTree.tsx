import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import {
  SOLAR_NODE_BY_ID,
  type SolarLifecycleModel,
  type SolarNodeId,
  type SolarStoreEntry
} from '@/components/overview/solar-lifecycle-data'
import {
  BRANCH_EDGES,
  BRANCH_LABELS,
  BRANCH_PALETTES,
  HUB_X,
  HUB_Y,
  NODE_PLACEMENTS,
  POS_BY_ID,
  VIEW_H,
  VIEW_W,
  curveBetween
} from '@/components/overview/solar-galaxy-config'
import { useTheme } from '@/lib/theme'

export interface SolarLifecycleTreeProps {
  model: SolarLifecycleModel
  selectedNodeId: SolarNodeId
  onSelectNode: (id: SolarNodeId) => void
  tracedStoreId: string | null
  onTraceStore: (storeId: string | null) => void
}

const PAGE_SIZE = 24

export function SolarLifecycleTree({
  model,
  selectedNodeId,
  onSelectNode,
  tracedStoreId,
  onTraceStore
}: SolarLifecycleTreeProps) {
  const navigate = useNavigate()
  const theme = useTheme()
  const isDark = theme === 'dark'

  const [onlyOverdue, setOnlyOverdue] = useState(false)
  const [selectedRegion, setSelectedRegion] = useState<string | null>(null)
  const [panelFilter, setPanelFilter] = useState<'all' | 'overdue'>('all')
  const [panelGroup, setPanelGroup] = useState<'region' | 'list'>('list')
  const [panelQuery, setPanelQuery] = useState('')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [openRegions, setOpenRegions] = useState<Record<string, boolean>>({})
  const [panelExpanded, setPanelExpanded] = useState(true)

  const stageHostRef = useRef<HTMLDivElement | null>(null)
  const [stageScale, setStageScale] = useState(0.86)

  useEffect(() => {
    const el = stageHostRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const update = () => {
      const rect = el.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      const padX = 20
      const padY = 16
      const next = Math.min((rect.width - padX) / VIEW_W, (rect.height - padY) / VIEW_H)
      setStageScale(Math.max(0.45, Math.min(1.45, next)))
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [panelExpanded])

  const regions = useMemo(() => {
    const map = new Map<string, number>()
    for (const s of model.stores) {
      const k = s.region?.trim() || '未分组'
      map.set(k, (map.get(k) ?? 0) + 1)
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
  }, [model.stores])

  const tracedStore = useMemo<SolarStoreEntry | null>(
    () => (tracedStoreId ? model.stores.find((s) => s.id === tracedStoreId) ?? null : null),
    [model.stores, tracedStoreId]
  )

  const nodeView = useMemo(() => {
    const out = {} as Record<SolarNodeId, { items: SolarStoreEntry[]; count: number; overdueCount: number }>
    for (const [id, node] of Object.entries(model.nodes) as Array<[SolarNodeId, (typeof model.nodes)[SolarNodeId]]>) {
      const items = node.items.filter((st) => {
        if (selectedRegion && (st.region?.trim() || '未分组') !== selectedRegion) return false
        if (onlyOverdue && !st.overdue) return false
        return true
      })
      out[id] = {
        items,
        count: items.length,
        overdueCount: items.filter((s) => s.overdue).length
      }
    }
    return out
  }, [model.nodes, selectedRegion, onlyOverdue])

  const activeNodeDef = SOLAR_NODE_BY_ID[selectedNodeId] ?? SOLAR_NODE_BY_ID['kf-filing']
  const activeBucket = nodeView[activeNodeDef.id] ?? { items: [], count: 0, overdueCount: 0 }

  useEffect(() => {
    setPanelFilter('all')
    setPanelQuery('')
    setVisibleCount(PAGE_SIZE)
    setPanelGroup(activeBucket.items.length > 14 ? 'region' : 'list')
    setOpenRegions({})
  }, [activeNodeDef.id, activeBucket.items.length])

  const filteredItems = useMemo(() => {
    const q = panelQuery.trim().toLowerCase()
    return activeBucket.items.filter((st) => {
      if (panelFilter === 'overdue' && !st.overdue) return false
      if (!q) return true
      return (
        st.name.toLowerCase().includes(q) ||
        st.region.toLowerCase().includes(q) ||
        st.owner.toLowerCase().includes(q)
      )
    })
  }, [activeBucket.items, panelFilter, panelQuery])

  const groupedByRegion = useMemo(() => {
    const map = new Map<string, SolarStoreEntry[]>()
    for (const st of filteredItems) {
      const k = st.region?.trim() || '未分组'
      const arr = map.get(k)
      if (arr) arr.push(st)
      else map.set(k, [st])
    }
    return Array.from(map.entries())
      .map(([region, items]) => ({
        region,
        items,
        overdue: items.filter((s) => s.overdue).length
      }))
      .sort((a, b) => b.overdue - a.overdue || b.items.length - a.items.length)
  }, [filteredItems])

  const uid = useId().replace(/:/g, '')
  const reducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
    []
  )

  const reachedSet = useMemo(() => {
    if (!tracedStore) return null
    return new Set<SolarNodeId>([...tracedStore.doneNodes, ...tracedStore.activeNodes])
  }, [tracedStore])

  const edgeStateOf = (from: SolarNodeId, to: SolarNodeId): 'normal' | 'active' | 'overdue' => {
    if (tracedStore) {
      const hitFrom = from === 'hub' || Boolean(reachedSet?.has(from))
      const hitTo = to === 'hub' || Boolean(reachedSet?.has(to))
      if (hitFrom && hitTo) {
        return tracedStore.overdueNodes.includes(to) ? 'overdue' : 'active'
      }
      return 'normal'
    }
    if ((nodeView[to]?.overdueCount ?? 0) > 0) return 'overdue'
    if (
      selectedNodeId === from ||
      selectedNodeId === to ||
      (nodeView[to]?.count ?? 0) > 0 ||
      (from !== 'hub' && (nodeView[from]?.count ?? 0) > 0)
    ) {
      return 'active'
    }
    return 'normal'
  }

  return (
    <div
      className={`grid min-h-[680px] grid-cols-1 gap-4 xl:h-[calc(100dvh-124px)] xl:min-h-[680px] ${
        panelExpanded ? 'xl:grid-cols-[minmax(0,1fr)_300px]' : 'xl:grid-cols-1'
      }`}
    >
      {/* 左侧：深邃星系神经网络主画布 */}
      <section className="relative flex min-w-0 flex-col overflow-hidden rounded-[22px] bg-[#060912] text-slate-100 shadow-[0_24px_60px_-24px_rgba(2,6,23,0.65)]">
        {/* 顶部极简大区筛选 + 仅看超期 + 宽屏展开 */}
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0A101E]/85 px-4 py-2.5 backdrop-blur-md">
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button
              type="button"
              onClick={() => setSelectedRegion(null)}
              className={`shrink-0 cursor-pointer rounded-lg border-0 px-2.5 py-1 font-mono text-[11.5px] font-semibold outline-none transition ${
                selectedRegion === null
                  ? 'bg-cyan-400/20 text-cyan-200 shadow-[inset_0_0_0_1px_rgba(34,211,238,0.45)]'
                  : 'bg-transparent text-slate-400 hover:bg-white/[0.06] hover:text-slate-100'
              }`}
            >
              全部 {model.stores.length}
            </button>
            {regions.map((reg) => {
              const active = selectedRegion === reg.name
              const shortName = reg.name.replace(/大区$/, '')
              return (
                <button
                  key={reg.name}
                  type="button"
                  onClick={() => setSelectedRegion(active ? null : reg.name)}
                  className={`shrink-0 cursor-pointer rounded-lg border-0 px-2.5 py-1 font-mono text-[11.5px] font-medium outline-none transition ${
                    active
                      ? 'bg-cyan-400/20 font-semibold text-cyan-200 shadow-[inset_0_0_0_1px_rgba(34,211,238,0.45)]'
                      : 'bg-transparent text-slate-400 hover:bg-white/[0.06] hover:text-slate-100'
                  }`}
                >
                  {shortName} {reg.count}
                </button>
              )
            })}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyOverdue((v) => !v)}
              className={`shrink-0 cursor-pointer rounded-lg px-2.5 py-1 font-mono text-[11.5px] font-semibold outline-none transition ${
                onlyOverdue
                  ? 'border-0 bg-amber-500 text-slate-950 shadow-[0_0_16px_rgba(245,158,11,0.45)]'
                  : 'border border-white/12 bg-white/[0.03] text-slate-300 hover:border-white/30 hover:text-white'
              }`}
            >
              仅看超期 {model.blockedCount}
            </button>

            <button
              type="button"
              onClick={() => setPanelExpanded((v) => !v)}
              className="hidden shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-white/12 bg-white/[0.03] px-2.5 py-1 text-[11.5px] font-medium text-slate-300 outline-none transition hover:border-cyan-400/40 hover:text-cyan-200 xl:inline-flex"
            >
              <Ico name={panelExpanded ? 'maximize' : 'layers'} size={12} />
              <span>{panelExpanded ? '宽幅星图' : '显示清单'}</span>
            </button>
          </div>
        </div>

        {/* 单店追踪轻提示 */}
        {tracedStore ? (
          <div className="relative z-20 flex items-center justify-between border-b border-cyan-400/20 bg-cyan-950/40 px-4 py-1.5 font-mono text-[11.5px] text-cyan-100">
            <span>
              单店路径：{tracedStore.name}（{tracedStore.region} · {tracedStore.statusLabel}）
            </span>
            <button
              type="button"
              onClick={() => onTraceStore(null)}
              className="cursor-pointer border-0 bg-transparent font-semibold text-cyan-300 underline underline-offset-2 outline-none hover:text-white"
            >
              退出
            </button>
          </div>
        ) : null}

        {/* 星系神经主舞台：等比精确缩放容器，彻底杜绝任何分辨率下的胶囊重叠 */}
        <div
          ref={stageHostRef}
          className="relative flex min-h-[560px] flex-1 items-center justify-center overflow-hidden"
          style={{
            background:
              'radial-gradient(960px 640px at 30% 50%, rgba(28, 56, 114, 0.36) 0%, rgba(11, 18, 36, 0.94) 55%, #060912 100%)'
          }}
        >
          {/* 深空微星云叠加氛围 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(520px 360px at 78% 28%, rgba(34, 211, 238, 0.08), transparent 72%), radial-gradient(480px 340px at 76% 74%, rgba(168, 85, 247, 0.08), transparent 72%)'
            }}
          />

          {/* 固定 1360×720 逻辑舞台，由 ResizeObserver 动态等比缩放 */}
          <div
            style={{
              width: `${VIEW_W}px`,
              height: `${VIEW_H}px`,
              transform: `scale(${stageScale})`,
              transformOrigin: 'center center'
            }}
            className="relative shrink-0"
          >
            {/* 1. 底层 SVG：宇宙星环 + 中心量子旋涡 + 多股彩色发光神经通路 + 光子脉冲 */}
            <svg
              viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
              width={VIEW_W}
              height={VIEW_H}
              className="pointer-events-none absolute inset-0 overflow-visible select-none"
              aria-hidden="true"
            >
              <defs>
                <filter id={`glow-soft-${uid}`} x="-80%" y="-80%" width="260%" height="260%">
                  <feGaussianBlur stdDeviation="4.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>

                <filter id={`spark-glow-${uid}`} x="-160%" y="-160%" width="420%" height="420%">
                  <feGaussianBlur stdDeviation="2.8" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>

                <radialGradient id={`hub-aura-${uid}`} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.22" />
                  <stop offset="55%" stopColor="#38BDF8" stopOpacity="0.06" />
                  <stop offset="100%" stopColor="#0B1224" stopOpacity="0" />
                </radialGradient>

                {/* 注册每条神经通路主线 */}
                {BRANCH_EDGES.map((edge, idx) => {
                  const a = POS_BY_ID[edge.from]
                  const b = POS_BY_ID[edge.to]
                  return <path key={`def-${idx}`} id={`npath-${uid}-${idx}`} d={curveBetween(a, b, 0)} />
                })}
                <path id={`patrol-arc-1-${uid}`} d="M 1244 238 Q 1276 296 1266 336" />
                <path id={`patrol-arc-2-${uid}`} d="M 1266 384 Q 1276 442 1244 482" />
              </defs>

              {/* 精密同心星环虚线轨道 + 右侧营业外环弧 */}
              <g fill="none">
                <circle
                  cx={HUB_X}
                  cy={HUB_Y}
                  r={148}
                  stroke="rgba(148, 197, 255, 0.1)"
                  strokeDasharray="2 6"
                  strokeWidth={1}
                />
                <circle
                  cx={HUB_X}
                  cy={HUB_Y}
                  r={294}
                  stroke="rgba(148, 197, 255, 0.08)"
                  strokeDasharray="2 7"
                  strokeWidth={1}
                />
                <circle
                  cx={HUB_X}
                  cy={HUB_Y}
                  r={456}
                  stroke="rgba(148, 197, 255, 0.06)"
                  strokeDasharray="2 8"
                  strokeWidth={1}
                />

                {/* 右侧大圆弧边界（营业中常态巡检弧） */}
                <path
                  d="M 1118 28 A 610 610 0 0 1 1118 692"
                  stroke="rgba(148, 197, 255, 0.16)"
                  strokeWidth={1.1}
                  strokeDasharray="3 6"
                />
              </g>

              {/* 筹备枢纽周围克制精密双环 */}
              <g>
                <circle cx={HUB_X} cy={HUB_Y} r={140} fill={`url(#hub-aura-${uid})`} />
                <circle
                  cx={HUB_X}
                  cy={HUB_Y}
                  r={66}
                  fill="none"
                  stroke="rgba(148, 197, 255, 0.24)"
                  strokeWidth={1}
                  strokeDasharray="2 6"
                >
                  {!reducedMotion ? (
                    <animateTransform
                      attributeName="transform"
                      type="rotate"
                      from={`0 ${HUB_X} ${HUB_Y}`}
                      to={`360 ${HUB_X} ${HUB_Y}`}
                      dur="48s"
                      repeatCount="indefinite"
                    />
                  ) : null}
                </circle>
                <circle
                  cx={HUB_X}
                  cy={HUB_Y}
                  r={84}
                  fill="none"
                  stroke="rgba(56, 189, 248, 0.14)"
                  strokeWidth={1}
                />
              </g>

              {/* 极简分色发光神经通路 + 单粒子微脉冲 */}
              <g fill="none">
                {BRANCH_EDGES.map((edge, idx) => {
                  const pathId = `npath-${uid}-${idx}`
                  const palette = BRANCH_PALETTES[edge.tone]
                  const state = edgeStateOf(edge.from, edge.to)
                  const isActive = state === 'active'
                  const isOverdue = state === 'overdue'

                  const mainStroke = isOverdue ? '#FB923C' : palette.line
                  const sparkColor = isOverdue ? '#FDE68A' : palette.particle
                  const baseOpacity = isActive || isOverdue ? 0.68 : 0.28

                  return (
                    <g key={pathId}>
                      {/* 极轻底晕（仅活跃/超期） */}
                      {isActive || isOverdue ? (
                        <use
                          href={`#${pathId}`}
                          stroke={isOverdue ? 'rgba(251, 146, 60, 0.32)' : palette.glow}
                          strokeWidth={4}
                          strokeLinecap="round"
                          opacity={0.32}
                        />
                      ) : null}

                      {/* 干净利落的核心细线（跨部门对接用虚线区分） */}
                      <use
                        href={`#${pathId}`}
                        stroke={mainStroke}
                        strokeWidth={isActive || isOverdue ? 1.6 : 1.15}
                        strokeDasharray={edge.crossDept ? '4 4' : undefined}
                        strokeLinecap="round"
                        opacity={baseOpacity}
                      />

                      {/* 克制单粒光子脉冲 */}
                      {!reducedMotion ? (
                        <g opacity={isActive || isOverdue ? 0.92 : 0.42}>
                          <circle
                            r={isActive || isOverdue ? 2.3 : 1.7}
                            fill={sparkColor}
                            filter={`url(#spark-glow-${uid})`}
                          >
                            <animateMotion
                              dur={`${edge.duration}s`}
                              begin={`${edge.delay}s`}
                              repeatCount="indefinite"
                              keyPoints="0;1"
                              keyTimes="0;1"
                              calcMode="spline"
                              keySplines="0.38 0 0.22 1"
                            >
                              <mpath href={`#${pathId}`} />
                            </animateMotion>
                          </circle>
                        </g>
                      ) : null}
                    </g>
                  )
                })}

                {/* 营业中合规外环内部连线 */}
                {[
                  { id: `patrol-arc-1-${uid}`, dur: '2.8s', begin: '0s', color: '#67E8F9' },
                  { id: `patrol-arc-2-${uid}`, dur: '2.8s', begin: '1.2s', color: '#FBBF24' }
                ].map((arc) => (
                  <g key={arc.id}>
                    <use
                      href={`#${arc.id}`}
                      stroke={arc.color}
                      strokeWidth={1.35}
                      opacity={0.38}
                      strokeDasharray="3 5"
                    />
                    {!reducedMotion ? (
                      <circle
                        r={2.1}
                        fill={arc.color}
                        opacity={0.85}
                        filter={`url(#spark-glow-${uid})`}
                      >
                        <animateMotion dur={arc.dur} begin={arc.begin} repeatCount="indefinite">
                          <mpath href={`#${arc.id}`} />
                        </animateMotion>
                      </circle>
                    ) : null}
                  </g>
                ))}
              </g>
            </svg>

            {/* 2. 部门支路标题（清晰克制） */}
            {BRANCH_LABELS.map((lbl) => {
              const palette = BRANCH_PALETTES[lbl.tone]
              return (
                <div
                  key={lbl.text}
                  style={{
                    left: `${lbl.x}px`,
                    top: `${lbl.y}px`,
                    color: palette.labelColor
                  }}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-[12.5px] font-semibold tracking-[0.08em] whitespace-nowrap select-none"
                >
                  {lbl.text}
                </div>
              )
            })}

            {/* 右侧营业外环标题 */}
            <div
              style={{
                left: '1244px',
                top: '132px'
              }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-center whitespace-nowrap select-none"
            >
              <div className="font-mono text-[14.5px] font-bold tracking-[0.04em] text-slate-100">
                营业中 · {model.operatingCount} 店
              </div>
              <div className="mt-0.5 text-[11px] tracking-[0.08em] text-slate-400">
                合规常态巡检
              </div>
            </div>

            {/* 3. 中心星核（筹备枢纽） */}
            <div
              style={{
                left: `${HUB_X}px`,
                top: `${HUB_Y}px`
              }}
              className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 select-none"
            >
              <div
                className="flex h-[106px] w-[106px] flex-col items-center justify-center rounded-full text-white"
                style={{
                  background:
                    'radial-gradient(circle at 35% 28%, #283550 0%, #151E32 58%, #0D1322 100%)',
                  boxShadow:
                    '0 0 36px rgba(56, 189, 248, 0.35), 0 0 0 1.5px rgba(148, 197, 255, 0.42), inset 0 2px 6px rgba(255, 255, 255, 0.22)'
                }}
              >
                <span className="font-mono text-[28px] leading-none font-bold tabular-nums text-white drop-shadow-[0_0_10px_rgba(186,230,253,0.45)]">
                  {model.totalActiveCount}
                </span>
                <span className="mt-1.5 text-[11px] font-medium tracking-[0.1em] text-slate-300">
                  筹备枢纽
                </span>
              </div>
            </div>

            {/* 4. 18 个深空发光胶囊节点（固定逻辑尺寸 + 充足间距，永不重叠） */}
            {NODE_PLACEMENTS.map((node) => {
              const stats = nodeView[node.id] ?? { items: [], count: 0, overdueCount: 0 }
              const palette = BRANCH_PALETTES[node.tone]
              const isSelected = !tracedStore && selectedNodeId === node.id
              const isDoneTrace = Boolean(tracedStore && tracedStore.doneNodes.includes(node.id))
              const isActiveTrace = Boolean(tracedStore && tracedStore.activeNodes.includes(node.id))
              const isOverdueTrace = Boolean(tracedStore && tracedStore.overdueNodes.includes(node.id))
              const dimmed = Boolean(
                (tracedStore && !isDoneTrace && !isActiveTrace) || (onlyOverdue && stats.count === 0)
              )
              const isHighlighted = isSelected || isActiveTrace
              const hasOverdue = isOverdueTrace || stats.overdueCount > 0

              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => {
                    onTraceStore(null)
                    onSelectNode(node.id)
                  }}
                  style={{
                    left: `${node.x}px`,
                    top: `${node.y}px`,
                    opacity: dimmed ? 0.24 : 1,
                    background: isHighlighted ? palette.pillBgActive : palette.pillBg,
                    boxShadow: isHighlighted
                      ? `${palette.pillShadowActive}, 0 0 0 1.25px ${palette.pillBorderActive}`
                      : `${palette.pillShadow}, 0 0 0 1px ${palette.pillBorder}`
                  }}
                  aria-label={`${node.label}，${stats.count} 家门店`}
                  className="group absolute z-10 inline-flex h-[42px] -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center gap-2 rounded-full border-0 px-3.5 whitespace-nowrap text-slate-100 backdrop-blur-md outline-none transition-all duration-150 hover:z-20 hover:-translate-y-[calc(50%+1.5px)] hover:brightness-110 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-cyan-400/50"
                >
                  <span
                    style={{
                      backgroundColor: isHighlighted ? palette.line : palette.iconBg,
                      color: isHighlighted ? '#080D18' : palette.iconColor
                    }}
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-full transition-colors duration-150"
                  >
                    <Ico name={node.icon} size={13} />
                  </span>

                  <span
                    className={`text-[13px] font-semibold tracking-[0.01em] transition-colors ${
                      isHighlighted ? 'text-white' : 'text-slate-200 group-hover:text-white'
                    }`}
                  >
                    {node.label}
                  </span>

                  <span
                    style={
                      hasOverdue
                        ? { backgroundColor: 'rgba(245, 158, 11, 0.24)', color: '#FDE68A' }
                        : {
                            backgroundColor: isHighlighted
                              ? 'rgba(255, 255, 255, 0.16)'
                              : palette.badgeBg,
                            color: isHighlighted ? '#FFFFFF' : palette.badgeText
                          }
                    }
                    className="inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[11px] leading-none font-bold tabular-nums"
                  >
                    {isDoneTrace ? '✓' : stats.count}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* 右侧极简详情面板（支持 500–600 店大区分组、超期筛选与分页） */}
      {panelExpanded ? (
        <aside
          className={`flex min-h-[420px] min-w-0 flex-col overflow-hidden rounded-[20px] ${
            isDark
              ? 'bg-[#0F1014] text-zinc-100'
              : 'bg-white text-zinc-900 shadow-[0_12px_36px_-22px_rgba(15,23,42,0.12)]'
          }`}
        >
        {tracedStore ? (
          <>
            <div
              className={`border-b px-4 py-3.5 ${
                isDark ? 'border-white/[0.08]' : 'border-zinc-900/[0.07]'
              }`}
            >
              <div className={`font-mono text-[10px] uppercase ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                SINGLE STORE
              </div>
              <h2 className="mt-0.5 truncate text-[15px] font-bold">{tracedStore.name}</h2>
              <div className={`mt-0.5 font-mono text-[11px] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                {tracedStore.region} · {tracedStore.statusLabel} · {tracedStore.progress}%
              </div>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-3.5">
              {tracedStore.activeDetails.length === 0 ? (
                <div className={`py-12 text-center text-[12px] ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                  该门店全部流程已闭环完成
                </div>
              ) : (
                tracedStore.activeDetails.map((detail) => {
                  const def = SOLAR_NODE_BY_ID[detail.nodeId]
                  return (
                    <button
                      key={detail.nodeId}
                      type="button"
                      onClick={() => {
                        onTraceStore(null)
                        onSelectNode(detail.nodeId)
                      }}
                      className={`w-full rounded-xl p-3 text-left transition ${
                        isDark
                          ? 'bg-white/[0.04] hover:bg-white/[0.08]'
                          : 'bg-zinc-100/80 hover:bg-zinc-200/70'
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono text-[10.5px]">
                        <span className={isDark ? 'text-zinc-400' : 'text-zinc-500'}>{def.deptLabel}</span>
                        <span
                          className={
                            detail.overdue
                              ? isDark
                                ? 'font-semibold text-[#FF6B4A]'
                                : 'font-semibold text-rose-600'
                              : isDark
                                ? 'text-zinc-400'
                                : 'text-zinc-500'
                          }
                        >
                          {detail.overdue ? `超期 ${detail.stayDays} 天` : `停留 ${detail.stayDays} 天`}
                        </span>
                      </div>
                      <div className="mt-1 text-[13px] font-bold">{def.title}</div>
                      <div className={`mt-0.5 text-[11.5px] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                        {detail.note}
                      </div>
                    </button>
                  )
                })
              )}
            </div>

            <div
              className={`flex items-center gap-2 border-t p-3.5 ${
                isDark ? 'border-white/[0.08]' : 'border-zinc-900/[0.07]'
              }`}
            >
              <button
                type="button"
                onClick={() => onTraceStore(null)}
                className={`flex-1 rounded-xl py-2 text-[12px] font-semibold transition ${
                  isDark ? 'bg-white/[0.08] hover:bg-white/[0.12]' : 'bg-zinc-100 hover:bg-zinc-200'
                }`}
              >
                退出
              </button>
              <button
                type="button"
                onClick={() => navigate(tracedStore.deptPath)}
                className={`flex-1 rounded-xl py-2 text-[12px] font-semibold transition ${
                  isDark
                    ? 'bg-white text-zinc-950 hover:opacity-90'
                    : 'bg-zinc-900 text-white hover:opacity-90'
                }`}
              >
                前往处理
              </button>
            </div>
          </>
        ) : (
          <>
            <div
              className={`border-b px-4 py-3.5 ${
                isDark ? 'border-white/[0.08]' : 'border-zinc-900/[0.07]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`font-mono text-[10.5px] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                  {activeNodeDef.deptLabel}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectNode(model.topBottleneckNodeId)}
                  className={`font-mono text-[10.5px] transition ${
                    isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-500 hover:text-zinc-900'
                  }`}
                >
                  聚焦拥堵
                </button>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <h2 className="truncate text-[16px] font-bold">{activeNodeDef.title}</h2>
                <span className="font-mono text-[12px] font-semibold tabular-nums">
                  {activeBucket.count} 店
                </span>
              </div>

              {activeBucket.items.length > 0 ? (
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPanelFilter('all')}
                      className={`rounded-md px-2 py-0.5 font-mono text-[10.5px] font-semibold transition ${
                        panelFilter === 'all'
                          ? isDark
                            ? 'bg-white text-zinc-950'
                            : 'bg-zinc-900 text-white'
                          : isDark
                            ? 'text-zinc-400 hover:text-zinc-100'
                            : 'text-zinc-500 hover:text-zinc-900'
                      }`}
                    >
                      全部
                    </button>
                    <button
                      type="button"
                      onClick={() => setPanelFilter('overdue')}
                      className={`rounded-md px-2 py-0.5 font-mono text-[10.5px] font-semibold transition ${
                        panelFilter === 'overdue'
                          ? isDark
                            ? 'bg-[#FF6B4A] text-white'
                            : 'bg-rose-600 text-white'
                          : isDark
                            ? 'text-zinc-400 hover:text-zinc-100'
                            : 'text-zinc-500 hover:text-zinc-900'
                      }`}
                    >
                      超期 {activeBucket.overdueCount}
                    </button>
                  </div>

                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPanelGroup('region')}
                      className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition ${
                        panelGroup === 'region'
                          ? isDark
                            ? 'bg-white/[0.14] text-white'
                            : 'bg-zinc-200 text-zinc-900'
                          : isDark
                            ? 'text-zinc-500 hover:text-zinc-200'
                            : 'text-zinc-400 hover:text-zinc-800'
                      }`}
                    >
                      大区
                    </button>
                    <button
                      type="button"
                      onClick={() => setPanelGroup('list')}
                      className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition ${
                        panelGroup === 'list'
                          ? isDark
                            ? 'bg-white/[0.14] text-white'
                            : 'bg-zinc-200 text-zinc-900'
                          : isDark
                            ? 'text-zinc-500 hover:text-zinc-200'
                            : 'text-zinc-400 hover:text-zinc-800'
                      }`}
                    >
                      明细
                    </button>
                  </div>
                </div>
              ) : null}

              {activeBucket.items.length > 6 ? (
                <div className="relative mt-2">
                  <Ico
                    name="search"
                    size={11}
                    className={`pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 ${
                      isDark ? 'text-zinc-500' : 'text-zinc-400'
                    }`}
                  />
                  <input
                    type="text"
                    value={panelQuery}
                    onChange={(e) => setPanelQuery(e.target.value)}
                    placeholder={`筛选 ${activeBucket.count} 店…`}
                    className={`h-7 w-full rounded-lg border-0 pr-6 pl-7 text-[11px] focus:outline-none ${
                      isDark
                        ? 'bg-white/[0.06] text-zinc-100 placeholder:text-zinc-500'
                        : 'bg-zinc-100 text-zinc-900 placeholder:text-zinc-400'
                    }`}
                  />
                </div>
              ) : null}
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-2">
              {filteredItems.length === 0 ? (
                <div className={`py-14 text-center text-[12px] ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                  当前节点暂无门店
                </div>
              ) : panelGroup === 'region' ? (
                <div className="space-y-1.5">
                  {groupedByRegion.map((grp, idx) => {
                    const isOpen = openRegions[grp.region] ?? idx === 0
                    return (
                      <div
                        key={grp.region}
                        className={`overflow-hidden rounded-xl ${
                          isDark ? 'bg-white/[0.03]' : 'bg-zinc-100/70'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setOpenRegions((p) => ({ ...p, [grp.region]: !isOpen }))
                          }
                          className="flex w-full items-center justify-between px-3 py-2 text-left text-[12px] font-semibold"
                        >
                          <span>{grp.region}</span>
                          <span className="font-mono text-[11px] tabular-nums">
                            {grp.overdue > 0 ? (
                              <span className={isDark ? 'mr-1.5 text-[#FF6B4A]' : 'mr-1.5 text-rose-600'}>
                                超{grp.overdue}
                              </span>
                            ) : null}
                            {grp.items.length} 店
                          </span>
                        </button>
                        {isOpen ? (
                          <div
                            className={`space-y-0.5 border-t px-1.5 py-1.5 ${
                              isDark ? 'border-white/[0.06]' : 'border-zinc-200/80'
                            }`}
                          >
                            {grp.items.slice(0, 20).map((st) => (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => onTraceStore(st.id)}
                                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition ${
                                  isDark ? 'hover:bg-white/[0.06]' : 'hover:bg-white'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="truncate text-[12px] font-semibold">{st.name}</div>
                                  <div className={`truncate font-mono text-[10px] ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                                    {st.owner} · {st.progress}%
                                  </div>
                                </div>
                                <span
                                  className={`shrink-0 font-mono text-[10.5px] tabular-nums ${
                                    st.overdue
                                      ? isDark
                                        ? 'font-semibold text-[#FF6B4A]'
                                        : 'font-semibold text-rose-600'
                                      : isDark
                                        ? 'text-zinc-400'
                                        : 'text-zinc-500'
                                  }`}
                                >
                                  {st.overdue ? `超期${st.stayDays}天` : `${st.stayDays}天`}
                                </span>
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="space-y-0.5">
                  {filteredItems.slice(0, visibleCount).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onTraceStore(st.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition ${
                        isDark ? 'hover:bg-white/[0.06]' : 'hover:bg-zinc-100'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[12.5px] font-semibold">{st.name}</div>
                        <div className={`mt-0.5 truncate font-mono text-[10.5px] ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                          {st.region} · {st.owner} · {st.progress}%
                        </div>
                      </div>
                      <span
                        className={`shrink-0 font-mono text-[11px] tabular-nums ${
                          st.overdue
                            ? isDark
                              ? 'font-semibold text-[#FF6B4A]'
                              : 'font-semibold text-rose-600'
                            : isDark
                              ? 'text-zinc-400'
                              : 'text-zinc-500'
                        }`}
                      >
                        {st.overdue ? `超期${st.stayDays}天` : `${st.stayDays}天`}
                      </span>
                    </button>
                  ))}
                  {filteredItems.length > visibleCount ? (
                    <button
                      type="button"
                      onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                      className={`mt-1 w-full rounded-xl py-2 text-center font-mono text-[11px] font-semibold ${
                        isDark ? 'bg-white/[0.05] text-zinc-300' : 'bg-zinc-100 text-zinc-700'
                      }`}
                    >
                      加载更多（剩余 {filteredItems.length - visibleCount} 店）
                    </button>
                  ) : null}
                </div>
              )}
            </div>

            <div
              className={`flex items-center gap-2 border-t p-3.5 ${
                isDark ? 'border-white/[0.08]' : 'border-zinc-900/[0.07]'
              }`}
            >
              <button
                type="button"
                disabled={filteredItems.length === 0}
                onClick={() => {
                  const first = filteredItems[0]
                  if (first) onTraceStore(first.id)
                }}
                className={`flex-1 rounded-xl py-2 text-[12px] font-semibold transition disabled:opacity-40 ${
                  isDark ? 'bg-white/[0.08] hover:bg-white/[0.12]' : 'bg-zinc-100 hover:bg-zinc-200'
                }`}
              >
                高亮单店
              </button>
              <button
                type="button"
                onClick={() => navigate(activeNodeDef.deptPath)}
                className={`flex-1 rounded-xl py-2 text-[12px] font-semibold transition ${
                  isDark
                    ? 'bg-white text-zinc-950 hover:opacity-90'
                    : 'bg-zinc-900 text-white hover:opacity-90'
                }`}
              >
                前往处理
              </button>
            </div>
          </>
        )}
        </aside>
      ) : null}
    </div>
  )
}

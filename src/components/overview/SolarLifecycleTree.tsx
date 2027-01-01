import { useEffect, useId, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import type { IconName } from '@/data/icons'
import {
  SOLAR_NODE_BY_ID,
  type SolarLifecycleModel,
  type SolarNodeId,
  type SolarStoreEntry
} from '@/components/overview/solar-lifecycle-data'
import { useTheme } from '@/lib/theme'

export interface SolarLifecycleTreeProps {
  model: SolarLifecycleModel
  selectedNodeId: SolarNodeId
  onSelectNode: (id: SolarNodeId) => void
  tracedStoreId: string | null
  onTraceStore: (storeId: string | null) => void
}

const VIEW_W = 1060
const VIEW_H = 610
const HUB_X = 294
const HUB_Y = 305

interface SolarPillPlacement {
  id: SolarNodeId
  x: number
  y: number
  label: string
  icon: IconName
}

const NODE_PLACEMENTS: SolarPillPlacement[] = [
  /* 入口主干：招商中心 */
  { id: 'zs-site', x: 74, y: 305, label: '点位踏勘', icon: 'pin' },
  { id: 'zs-handover', x: 184, y: 305, label: '签约移交', icon: 'briefcase' },

  /* 分支 1：营建设计 */
  { id: 'yj-draw', x: 516, y: 98, label: '图纸抄送', icon: 'ruler' },

  /* 分支 2：客服中心 */
  { id: 'kf-design', x: 448, y: 196, label: '设计确认', icon: 'layers' },
  { id: 'kf-first', x: 560, y: 196, label: '首批下单', icon: 'box' },
  { id: 'kf-filing', x: 672, y: 196, label: '建档资料', icon: 'file' },
  { id: 'kf-ship', x: 784, y: 196, label: '发货物料', icon: 'clipboard' },

  /* 分支 3：培训部 */
  { id: 'px-uni', x: 484, y: 305, label: '训前准备', icon: 'users' },
  { id: 'px-sched', x: 616, y: 305, label: '排期培训', icon: 'book' },
  { id: 'px-exam', x: 748, y: 305, label: '考核通关', icon: 'graduation' },

  /* 分支 4：区域运营 */
  { id: 'qy-assign', x: 470, y: 414, label: '指派督导', icon: 'compass' },
  { id: 'qy-review', x: 588, y: 414, label: '图纸审核', icon: 'search' },
  { id: 'qy-open', x: 706, y: 414, label: '开业带教', icon: 'store' },

  /* 分支 5：云南线上 */
  { id: 'yn-meituan', x: 500, y: 516, label: '美团建档', icon: 'globe' },
  { id: 'yn-ads', x: 644, y: 516, label: '开业投流', icon: 'megaphone' },

  /* 独立外环：营业中 · 合规管理 */
  { id: 'cp-offline', x: 938, y: 184, label: '线下巡检', icon: 'camera' },
  { id: 'cp-rectify', x: 962, y: 305, label: '待整改', icon: 'shield' },
  { id: 'cp-online', x: 938, y: 426, label: '线上复检', icon: 'pulse' }
]

const POS_BY_ID: Record<SolarNodeId, { x: number; y: number }> = {
  hub: { x: HUB_X, y: HUB_Y },
  ...Object.fromEntries(NODE_PLACEMENTS.map((p) => [p.id, { x: p.x, y: p.y }]))
} as Record<SolarNodeId, { x: number; y: number }>

const BRANCH_EDGES: Array<{ from: SolarNodeId; to: SolarNodeId; delay: number; duration: number }> = [
  /* 入口 */
  { from: 'zs-site', to: 'zs-handover', delay: 0.0, duration: 2.1 },
  { from: 'zs-handover', to: 'hub', delay: 0.35, duration: 2.1 },

  /* 5 条从中心枢纽辐射的神经支路 */
  { from: 'hub', to: 'yj-draw', delay: 0.2, duration: 2.6 },

  { from: 'hub', to: 'kf-design', delay: 0.45, duration: 2.5 },
  { from: 'kf-design', to: 'kf-first', delay: 0.75, duration: 2.0 },
  { from: 'kf-first', to: 'kf-filing', delay: 1.05, duration: 2.0 },
  { from: 'kf-filing', to: 'kf-ship', delay: 1.35, duration: 2.0 },

  { from: 'hub', to: 'px-uni', delay: 0.15, duration: 2.4 },
  { from: 'px-uni', to: 'px-sched', delay: 0.65, duration: 2.1 },
  { from: 'px-sched', to: 'px-exam', delay: 1.15, duration: 2.1 },

  { from: 'hub', to: 'qy-assign', delay: 0.55, duration: 2.5 },
  { from: 'qy-assign', to: 'qy-review', delay: 0.95, duration: 2.1 },
  { from: 'qy-review', to: 'qy-open', delay: 1.35, duration: 2.1 },

  { from: 'hub', to: 'yn-meituan', delay: 0.3, duration: 2.7 },
  { from: 'yn-meituan', to: 'yn-ads', delay: 0.9, duration: 2.2 }
]

const BRANCH_LABELS: Array<{ x: number; y: number; text: string }> = [
  { x: 74, y: 268, text: '招商中心' },
  { x: 516, y: 72, text: '营建设计' },
  { x: 446, y: 164, text: '客服中心' },
  { x: 486, y: 272, text: '培训部' },
  { x: 472, y: 380, text: '区域运营' },
  { x: 500, y: 480, text: '云南线上' }
]

function curveBetween(a: { x: number; y: number }, b: { x: number; y: number }): string {
  if (Math.abs(a.y - b.y) < 4) {
    return `M ${a.x} ${a.y} L ${b.x} ${b.y}`
  }
  const dx = (b.x - a.x) * 0.54
  return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`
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

  const dotGridStyle = {
    backgroundImage: isDark
      ? 'radial-gradient(rgba(255,255,255,0.12) 1px, transparent 1px)'
      : 'radial-gradient(rgba(24,24,27,0.11) 1px, transparent 1px)',
    backgroundSize: '20px 20px'
  }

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

  const edgeToneOf = (from: SolarNodeId, to: SolarNodeId): 'normal' | 'active' | 'overdue' => {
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
    <div className="grid min-h-[560px] grid-cols-1 gap-4 xl:h-[calc(100dvh-146px)] xl:grid-cols-[minmax(0,1fr)_328px]">
      {/* 左侧：克制黑白星系枢纽 + 神经元脉冲传导画布 */}
      <section
        className={`relative flex min-w-0 flex-col overflow-hidden rounded-[20px] ${
          isDark
            ? 'bg-[#0B0C0F] text-zinc-100'
            : 'bg-[#F8F9FA] text-zinc-900 shadow-[0_12px_36px_-22px_rgba(15,23,42,0.12)]'
        }`}
      >
        {/* 顶部极简工具条（大区筛选 + 仅看超期） */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 ${
            isDark ? 'border-white/[0.08] bg-[#0F1014]' : 'border-zinc-900/[0.07] bg-white'
          }`}
        >
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button
              type="button"
              onClick={() => setSelectedRegion(null)}
              className={`shrink-0 cursor-pointer rounded-lg border-0 px-2.5 py-1 font-mono text-[11px] font-semibold outline-none transition ${
                selectedRegion === null
                  ? isDark
                    ? 'bg-white text-zinc-950'
                    : 'bg-zinc-900 text-white'
                  : isDark
                    ? 'bg-transparent text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100'
                    : 'bg-transparent text-zinc-500 hover:bg-zinc-900/[0.05] hover:text-zinc-900'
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
                  className={`shrink-0 cursor-pointer rounded-lg border-0 px-2.5 py-1 font-mono text-[11px] font-medium outline-none transition ${
                    active
                      ? isDark
                        ? 'bg-white text-zinc-950 font-semibold'
                        : 'bg-zinc-900 text-white font-semibold'
                      : isDark
                        ? 'bg-transparent text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100'
                        : 'bg-transparent text-zinc-500 hover:bg-zinc-900/[0.05] hover:text-zinc-900'
                  }`}
                >
                  {shortName} {reg.count}
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => setOnlyOverdue((v) => !v)}
            className={`shrink-0 cursor-pointer rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold outline-none transition ${
              onlyOverdue
                ? isDark
                  ? 'border-0 bg-[#FF6B4A] text-white'
                  : 'border-0 bg-rose-600 text-white'
                : isDark
                  ? 'border border-white/12 bg-transparent text-zinc-300 hover:border-white/30'
                  : 'border border-zinc-900/12 bg-transparent text-zinc-700 hover:border-zinc-900/35'
            }`}
          >
            仅看超期 {model.blockedCount}
          </button>
        </div>

        {/* 单店追踪轻提示 */}
        {tracedStore ? (
          <div
            className={`flex items-center justify-between border-b px-4 py-1.5 font-mono text-[11px] ${
              isDark
                ? 'border-white/[0.08] bg-white/[0.04] text-zinc-200'
                : 'border-zinc-900/[0.07] bg-zinc-900/[0.04] text-zinc-800'
            }`}
          >
            <span>
              单店路径：{tracedStore.name}（{tracedStore.region} · {tracedStore.statusLabel}）
            </span>
            <button
              type="button"
              onClick={() => onTraceStore(null)}
              className="cursor-pointer border-0 bg-transparent font-semibold underline underline-offset-2 outline-none hover:opacity-75"
            >
              退出
            </button>
          </div>
        ) : null}

        {/* 星系神经主画布：底层精确 SVG 轨道 + 光子脉冲，顶层高精度 HTML 实体节点 */}
        <div
          style={{
            ...dotGridStyle,
            backgroundColor: isDark ? '#090A0D' : '#F5F6F8'
          }}
          className="relative flex flex-1 items-center justify-center overflow-hidden p-3 sm:p-5"
        >
          {/* 中心柔和舞台聚光（极轻中性光晕，提升空间层次） */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: isDark
                ? 'radial-gradient(520px 380px at 30% 50%, rgba(255,255,255,0.045), transparent 70%)'
                : 'radial-gradient(520px 380px at 30% 50%, rgba(255,255,255,0.92), transparent 72%)'
            }}
          />

          {/* 固定 1060:610 比例的响应式舞台容器，保证 SVG 曲线与 HTML 节点像素级对齐 */}
          <div
            className="relative w-full max-w-[1060px]"
            style={{ aspectRatio: `${VIEW_W} / ${VIEW_H}`, maxHeight: '100%' }}
          >
            {/* 1. 底层 SVG：星环刻度轨 + 贝塞尔神经通路 + 真实沿曲线滑行的光子突触脉冲 */}
            <svg
              viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
              className="pointer-events-none absolute inset-0 h-full w-full overflow-visible select-none"
              aria-hidden="true"
            >
              <defs>
                <filter id={`spark-glow-${uid}`} x="-120%" y="-120%" width="340%" height="340%">
                  <feGaussianBlur stdDeviation="2.6" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>

                {/* 注册每条神经通路用于 animateMotion 精准贴合曲线 */}
                {BRANCH_EDGES.map((edge, idx) => {
                  const a = POS_BY_ID[edge.from]
                  const b = POS_BY_ID[edge.to]
                  return (
                    <path
                      key={`def-${idx}`}
                      id={`npath-${uid}-${idx}`}
                      d={curveBetween(a, b)}
                    />
                  )
                })}
                <path id={`patrol-arc-1-${uid}`} d="M 938 202 Q 966 245 962 287" />
                <path id={`patrol-arc-2-${uid}`} d="M 962 323 Q 966 368 938 408" />
              </defs>

              {/* 精密同心星环轨道 */}
              <g fill="none">
                <circle
                  cx={HUB_X}
                  cy={HUB_Y}
                  r={118}
                  stroke={isDark ? 'rgba(255,255,255,0.065)' : 'rgba(24,24,27,0.065)'}
                  strokeWidth={1}
                />
                <circle
                  cx={HUB_X}
                  cy={HUB_Y}
                  r={236}
                  stroke={isDark ? 'rgba(255,255,255,0.055)' : 'rgba(24,24,27,0.055)'}
                  strokeDasharray="2 6"
                  strokeWidth={1}
                />
                <circle
                  cx={HUB_X}
                  cy={HUB_Y}
                  r={362}
                  stroke={isDark ? 'rgba(255,255,255,0.045)' : 'rgba(24,24,27,0.045)'}
                  strokeDasharray="1.5 7"
                  strokeWidth={1}
                />
                {/* 中心枢纽外围精密刻度环 */}
                <circle
                  cx={HUB_X}
                  cy={HUB_Y}
                  r={49}
                  stroke={isDark ? 'rgba(255,255,255,0.16)' : 'rgba(24,24,27,0.16)'}
                  strokeDasharray="1.5 6.5"
                  strokeWidth={1.2}
                >
                  {!reducedMotion ? (
                    <animateTransform
                      attributeName="transform"
                      type="rotate"
                      from={`0 ${HUB_X} ${HUB_Y}`}
                      to={`360 ${HUB_X} ${HUB_Y}`}
                      dur="42s"
                      repeatCount="indefinite"
                    />
                  ) : null}
                </circle>

                {/* 右侧独立「营业中 · 合规常态巡检」外弧 */}
                <path
                  d="M 866 72 A 472 472 0 0 1 866 538"
                  stroke={isDark ? 'rgba(255,255,255,0.15)' : 'rgba(24,24,27,0.14)'}
                  strokeWidth={1.15}
                  strokeDasharray="3 5"
                />
              </g>

              {/* 神经元支路底线 + 实时沿曲线奔跑的光子脉冲 */}
              <g fill="none">
                {BRANCH_EDGES.map((edge, idx) => {
                  const pathId = `npath-${uid}-${idx}`
                  const tone = edgeToneOf(edge.from, edge.to)
                  const isActive = tone === 'active'
                  const isOverdue = tone === 'overdue'

                  const baseStroke = isOverdue
                    ? isDark
                      ? 'rgba(255,107,74,0.34)'
                      : 'rgba(225,29,72,0.28)'
                    : isActive
                      ? isDark
                        ? 'rgba(255,255,255,0.24)'
                        : 'rgba(24,24,27,0.22)'
                      : isDark
                        ? 'rgba(255,255,255,0.09)'
                        : 'rgba(24,24,27,0.09)'

                  const sparkColor = isOverdue
                    ? isDark
                      ? '#FF7E62'
                      : '#E11D48'
                    : isDark
                      ? '#FFFFFF'
                      : '#18181B'

                  return (
                    <g key={pathId}>
                      {/* 柔和底层发光轨（仅活跃/超期路径） */}
                      {isActive || isOverdue ? (
                        <use
                          href={`#${pathId}`}
                          stroke={isOverdue ? 'rgba(255,107,74,0.12)' : isDark ? 'rgba(255,255,255,0.06)' : 'rgba(24,24,27,0.05)'}
                          strokeWidth={4.5}
                          strokeLinecap="round"
                        />
                      ) : null}

                      {/* 精准主神经线 */}
                      <use
                        href={`#${pathId}`}
                        stroke={baseStroke}
                        strokeWidth={isActive || isOverdue ? 1.35 : 1}
                        strokeLinecap="round"
                      />

                      {/* 沿贝塞尔曲线实时传导的神经元光子脉冲 */}
                      {!reducedMotion ? (
                        <g opacity={isActive || isOverdue ? 0.95 : 0.42}>
                          <circle
                            r={isActive || isOverdue ? 2.5 : 1.8}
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

                {/* 营业中合规外弧内部连线 + 微脉冲 */}
                {[
                  { id: `patrol-arc-1-${uid}`, dur: '2.6s', begin: '0s' },
                  { id: `patrol-arc-2-${uid}`, dur: '2.6s', begin: '1.1s' }
                ].map((arc) => (
                  <g key={arc.id}>
                    <use
                      href={`#${arc.id}`}
                      stroke={isDark ? 'rgba(255,255,255,0.18)' : 'rgba(24,24,27,0.16)'}
                      strokeWidth={1.15}
                      strokeDasharray="3 4"
                    />
                    {!reducedMotion ? (
                      <circle
                        r={1.9}
                        fill={isDark ? '#E4E4E7' : '#27272A'}
                        opacity={0.75}
                        filter={`url(#spark-glow-${uid})`}
                      >
                        <animateMotion
                          dur={arc.dur}
                          begin={arc.begin}
                          repeatCount="indefinite"
                        >
                          <mpath href={`#${arc.id}`} />
                        </animateMotion>
                      </circle>
                    ) : null}
                  </g>
                ))}
              </g>
            </svg>

            {/* 2. 部门支路微标题（高清 HTML 字体） */}
            {BRANCH_LABELS.map((lbl) => (
              <div
                key={lbl.text}
                style={{
                  left: `${(lbl.x / VIEW_W) * 100}%`,
                  top: `${(lbl.y / VIEW_H) * 100}%`
                }}
                className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-[10.5px] font-semibold tracking-[0.06em] whitespace-nowrap select-none ${
                  isDark ? 'text-zinc-500' : 'text-zinc-400'
                }`}
              >
                {lbl.text}
              </div>
            ))}

            {/* 右侧营业外环标题 */}
            <div
              style={{
                left: `${(938 / VIEW_W) * 100}%`,
                top: `${(134 / VIEW_H) * 100}%`
              }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-center whitespace-nowrap select-none"
            >
              <div
                className={`font-mono text-[10.5px] font-semibold tracking-[0.06em] ${
                  isDark ? 'text-zinc-300' : 'text-zinc-700'
                }`}
              >
                营业中 · {model.operatingCount} 店
              </div>
              <div className={`text-[9.5px] ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                合规常态巡检
              </div>
            </div>

            {/* 3. 中心星核（高精度 HTML 质感枢纽） */}
            <div
              style={{
                left: `${(HUB_X / VIEW_W) * 100}%`,
                top: `${(HUB_Y / VIEW_H) * 100}%`
              }}
              className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 select-none"
            >
              <div
                className={`flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full ${
                  isDark
                    ? 'bg-gradient-to-b from-white to-zinc-200 text-zinc-950 shadow-[0_12px_34px_-8px_rgba(255,255,255,0.34),inset_0_1px_0_rgba(255,255,255,0.9)]'
                    : 'bg-gradient-to-b from-zinc-800 to-zinc-950 text-white shadow-[0_14px_32px_-10px_rgba(24,24,27,0.45),inset_0_1px_0_rgba(255,255,255,0.18)]'
                }`}
              >
                <span className="font-mono text-[19px] leading-none font-bold tabular-nums">
                  {model.totalActiveCount}
                </span>
                <span
                  className={`mt-1 text-[9px] font-medium tracking-[0.08em] ${
                    isDark ? 'text-zinc-600' : 'text-zinc-300'
                  }`}
                >
                  筹备枢纽
                </span>
              </div>
            </div>

            {/* 4. 18 个高精度实体触感节点（真 HTML + 图标 + 抗锯齿字体 + 立体微阴影） */}
            {NODE_PLACEMENTS.map((node) => {
              const stats = nodeView[node.id] ?? { items: [], count: 0, overdueCount: 0 }
              const isSelected = !tracedStore && selectedNodeId === node.id
              const isDoneTrace = Boolean(tracedStore && tracedStore.doneNodes.includes(node.id))
              const isActiveTrace = Boolean(tracedStore && tracedStore.activeNodes.includes(node.id))
              const isOverdueTrace = Boolean(tracedStore && tracedStore.overdueNodes.includes(node.id))
              const dimmed = Boolean(
                (tracedStore && !isDoneTrace && !isActiveTrace) || (onlyOverdue && stats.count === 0)
              )
              const isInverted = isSelected || isActiveTrace
              const hasStores = stats.count > 0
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
                    left: `${(node.x / VIEW_W) * 100}%`,
                    top: `${(node.y / VIEW_H) * 100}%`,
                    opacity: dimmed ? 0.24 : 1
                  }}
                  aria-label={`${node.label}，${stats.count} 家门店`}
                  className={`group absolute z-10 inline-flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center gap-1.5 rounded-full border-0 px-2.5 py-1.5 whitespace-nowrap outline-none transition-all duration-150 hover:-translate-y-[calc(50%+2px)] active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-[var(--primary)]/35 ${
                    isInverted
                      ? isDark
                        ? 'bg-white text-zinc-950 shadow-[0_10px_28px_-8px_rgba(255,255,255,0.34)]'
                        : 'bg-zinc-900 text-white shadow-[0_10px_24px_-8px_rgba(24,24,27,0.38)]'
                      : hasStores
                        ? isDark
                          ? 'bg-[#16181F]/95 text-zinc-100 shadow-[0_6px_18px_-8px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.1)] backdrop-blur-md hover:bg-[#1D202A]'
                          : 'bg-white/95 text-zinc-900 shadow-[0_6px_18px_-8px_rgba(15,23,42,0.14),0_1px_2px_rgba(15,23,42,0.06)] backdrop-blur-md hover:bg-white'
                        : isDark
                          ? 'bg-[#111217]/80 text-zinc-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-sm hover:bg-[#171921] hover:text-zinc-200'
                          : 'bg-white/72 text-zinc-500 shadow-[0_1px_3px_rgba(15,23,42,0.05)] backdrop-blur-sm hover:bg-white hover:text-zinc-800'
                  }`}
                >
                  <span
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${
                      isInverted
                        ? isDark
                          ? 'bg-zinc-900/10 text-zinc-950'
                          : 'bg-white/15 text-white'
                        : hasStores
                          ? isDark
                            ? 'bg-white/[0.08] text-zinc-200'
                            : 'bg-zinc-900/[0.06] text-zinc-800'
                          : isDark
                            ? 'bg-white/[0.04] text-zinc-500'
                            : 'bg-zinc-900/[0.04] text-zinc-400'
                    }`}
                  >
                    <Ico name={node.icon} size={11} />
                  </span>

                  <span className="text-[11.5px] font-semibold tracking-[-0.01em]">
                    {node.label}
                  </span>

                  <span
                    className={`inline-flex min-w-[18px] items-center justify-center rounded-full px-1 py-0.5 font-mono text-[10px] leading-none font-bold tabular-nums ${
                      isInverted
                        ? isDark
                          ? 'bg-zinc-900/12 text-zinc-950'
                          : 'bg-white/18 text-white'
                        : hasOverdue
                          ? isDark
                            ? 'bg-[#FF6B4A]/20 text-[#FF8569]'
                            : 'bg-rose-500/12 text-rose-600'
                          : hasStores
                            ? isDark
                              ? 'bg-white/[0.1] text-zinc-100'
                              : 'bg-zinc-900/[0.07] text-zinc-900'
                            : isDark
                              ? 'text-zinc-600'
                              : 'text-zinc-400'
                    }`}
                  >
                    {isDoneTrace ? '✓' : stats.count}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* 右侧极简黑白详情面板（支持 500–600 店大区分组、超期筛选与分页） */}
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
    </div>
  )
}

import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  SOLAR_BRANCH_META,
  SOLAR_NODE_BY_ID,
  type SolarBranchKey,
  type SolarLifecycleModel,
  type SolarNodeId,
  type SolarStoreEntry
} from '@/components/overview/solar-lifecycle-data'
import { useTheme } from '@/lib/theme'
import { SPRING_PANEL } from '@/lib/motion'

export interface SolarLifecycleTreeProps {
  model: SolarLifecycleModel
  selectedNodeId: SolarNodeId
  onSelectNode: (id: SolarNodeId) => void
  tracedStoreId: string | null
  onTraceStore: (storeId: string | null) => void
}

const HUB_X = 310
const HUB_Y = 318

interface PillPlacement {
  id: SolarNodeId
  x: number
  y: number
  align?: 'center' | 'right'
}

const NODE_PLACEMENTS: PillPlacement[] = [
  { id: 'zs-site', x: 74, y: 318 },
  { id: 'zs-handover', x: 184, y: 318 },

  { id: 'yj-draw', x: 520, y: 112 },

  { id: 'kf-design', x: 452, y: 204 },
  { id: 'kf-first', x: 556, y: 204 },
  { id: 'kf-filing', x: 668, y: 204 },
  { id: 'kf-ship', x: 786, y: 204 },

  { id: 'px-uni', x: 492, y: 318 },
  { id: 'px-sched', x: 626, y: 318 },
  { id: 'px-exam', x: 758, y: 318 },

  { id: 'qy-assign', x: 478, y: 432 },
  { id: 'qy-review', x: 586, y: 432 },
  { id: 'qy-open', x: 702, y: 432 },

  { id: 'yn-meituan', x: 506, y: 534 },
  { id: 'yn-ads', x: 650, y: 534 },

  { id: 'cp-offline', x: 926, y: 190 },
  { id: 'cp-rectify', x: 952, y: 318 },
  { id: 'cp-online', x: 926, y: 446 }
]

const POS_BY_ID: Record<SolarNodeId, { x: number; y: number }> = {
  hub: { x: HUB_X, y: HUB_Y },
  ...Object.fromEntries(NODE_PLACEMENTS.map((p) => [p.id, { x: p.x, y: p.y }]))
} as Record<SolarNodeId, { x: number; y: number }>

const BRANCH_EDGES: Array<[SolarNodeId, SolarNodeId, SolarBranchKey]> = [
  ['zs-site', 'zs-handover', 'entry'],
  ['zs-handover', 'hub', 'entry'],

  ['hub', 'yj-draw', 'yingjian'],
  ['hub', 'kf-design', 'kefu'],
  ['kf-design', 'kf-first', 'kefu'],
  ['kf-first', 'kf-filing', 'kefu'],
  ['kf-filing', 'kf-ship', 'kefu'],

  ['hub', 'px-uni', 'peixun'],
  ['px-uni', 'px-sched', 'peixun'],
  ['px-sched', 'px-exam', 'peixun'],

  ['hub', 'qy-assign', 'quyu'],
  ['qy-assign', 'qy-review', 'quyu'],
  ['qy-review', 'qy-open', 'quyu'],

  ['hub', 'yn-meituan', 'yunnan'],
  ['yn-meituan', 'yn-ads', 'yunnan']
]

const BRANCH_LABELS: Array<{ key: SolarBranchKey; x: number; y: number; text: string }> = [
  { key: 'entry', x: 74, y: 274, text: '招商中心' },
  { key: 'yingjian', x: 520, y: 74, text: '营建设计' },
  { key: 'kefu', x: 452, y: 162, text: '客服中心' },
  { key: 'peixun', x: 492, y: 276, text: '培训部' },
  { key: 'quyu', x: 478, y: 390, text: '区域运营' },
  { key: 'yunnan', x: 506, y: 492, text: '云南线上' }
]

function curveBetween(a: { x: number; y: number }, b: { x: number; y: number }): string {
  if (Math.abs(a.y - b.y) < 4) {
    return `M ${a.x} ${a.y} L ${b.x} ${b.y}`
  }
  const dx = (b.x - a.x) * 0.54
  return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`
}

function MiniProgressRing({
  pct,
  color,
  size = 38,
  showLabel = true
}: {
  pct: number
  color: string
  size?: number
  showLabel?: boolean
}) {
  const r = size / 2 - 3.2
  const c = 2 * Math.PI * r
  const clamped = Math.max(0, Math.min(100, pct))
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0" aria-hidden="true">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.1}
        strokeWidth={2.8}
        className="text-[var(--min-ink)]"
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={2.8}
        strokeLinecap="round"
        strokeDasharray={`${(clamped / 100) * c} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      {showLabel ? (
        <text
          x={size / 2}
          y={size / 2 + 3.5}
          textAnchor="middle"
          fontSize="10.5"
          fontWeight={700}
          className="fill-[var(--min-ink)] font-mono tabular-nums"
        >
          {clamped}%
        </text>
      ) : null}
    </svg>
  )
}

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

  const tracedStore = useMemo<SolarStoreEntry | null>(
    () => (tracedStoreId ? model.stores.find((s) => s.id === tracedStoreId) ?? null : null),
    [model.stores, tracedStoreId]
  )

  const activeNode = model.nodes[selectedNodeId] ?? model.nodes['kf-filing']

  const branchColor = (branch: SolarBranchKey) =>
    isDark ? SOLAR_BRANCH_META[branch].colorDark : SOLAR_BRANCH_META[branch].colorLight

  const canvasBgStyle = isDark
    ? {
        background:
          'radial-gradient(640px 440px at 31% 50%, rgba(99, 123, 255, 0.14), transparent 70%), radial-gradient(460px 560px at 96% 48%, rgba(217, 164, 78, 0.12), transparent 68%), #0E1015'
      }
    : {
        background:
          'radial-gradient(620px 440px at 31% 50%, rgba(255, 255, 255, 0.96), rgba(242, 244, 250, 0.52) 64%, rgba(235, 238, 245, 0.35) 100%), radial-gradient(460px 540px at 96% 50%, rgba(234, 198, 134, 0.22), transparent 66%), #F4F5F9'
      }

  const reachedSet = useMemo(() => {
    if (!tracedStore) return null
    return new Set<SolarNodeId>([
      ...tracedStore.doneNodes,
      ...tracedStore.activeNodes
    ])
  }, [tracedStore])

  const pillFill = isDark ? '#181A22' : '#FFFFFF'
  const pillStroke = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(24,24,27,0.05)'
  const ringStroke = isDark ? 'rgba(148,163,184,0.16)' : 'rgba(100,116,139,0.2)'
  const goldStroke = isDark ? 'rgba(234,179,8,0.48)' : 'rgba(202,152,62,0.52)'
  const goldAura = isDark ? 'rgba(234,179,8,0.09)' : 'rgba(220,174,90,0.14)'
  const textInk = isDark ? '#F4F4F5' : '#18181B'
  const mutedInk = isDark ? 'rgba(244,244,245,0.5)' : '#71717A'

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_344px]">
      {/* 左侧太阳系星环主画布（无边框柔和画廊纸面渐变） */}
      <section
        className="relative min-w-0 overflow-hidden rounded-[24px] shadow-[0_18px_46px_-26px_rgba(15,23,42,0.14)] dark:shadow-[0_24px_60px_-24px_rgba(0,0,0,0.85)]"
        style={canvasBgStyle}
      >
        {/* 正在高亮单店时的右上轻量提示 */}
        <AnimatePresence>
          {tracedStore ? (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={SPRING_PANEL}
              className="absolute top-3.5 left-4 z-10 flex items-center gap-2 rounded-full bg-[var(--surface)]/92 px-3.5 py-1.5 text-[12px] shadow-[0_10px_28px_-14px_rgba(15,23,42,0.18)] backdrop-blur-md dark:bg-[#1a1c24]/92"
            >
              <span className="font-semibold text-[var(--min-ink)]">
                单店星环：{tracedStore.name}
              </span>
              <button
                type="button"
                onClick={() => onTraceStore(null)}
                className="font-semibold text-[var(--primary)] transition hover:opacity-80"
              >
                退出
              </button>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <div className="overflow-x-auto">
          <svg
            viewBox="0 0 1050 620"
            className="block h-auto w-full min-w-[780px] select-none"
            aria-label="全周期太阳系星环节点树"
          >
            <defs>
              <linearGradient id="solarHubGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={isDark ? '#707DFC' : '#6366F1'} />
                <stop offset="100%" stopColor={isDark ? '#4F56E8' : '#4F46E5'} />
              </linearGradient>
              <filter id="solarPillShadow" x="-20%" y="-40%" width="140%" height="200%">
                <feDropShadow
                  dx="0"
                  dy="6"
                  stdDeviation="8"
                  floodColor={isDark ? '#000000' : '#0f172a'}
                  floodOpacity={isDark ? '0.45' : '0.075'}
                />
              </filter>
              <path id="solarRing1Arc" d="M 192 200 A 168 168 0 0 1 428 200" />
              <path id="solarRing2Arc" d="M 136 104 A 278 278 0 0 1 510 112" />
              <path id="solarRing3Arc" d="M 412 18 A 398 398 0 0 1 678 140" />
              <path id="solarGoldArc" d="M 790 66 A 480 480 0 0 1 886 300" />
            </defs>

            {/* 1. 三道超大同心太阳系细虚线星轨（自然延伸出画布上下边界） */}
            {[168, 278, 398].map((r) => (
              <circle
                key={r}
                cx={HUB_X}
                cy={HUB_Y}
                r={r}
                fill="none"
                stroke={ringStroke}
                strokeWidth={1.15}
                strokeDasharray="4 6"
              />
            ))}

            {/* 沿弧星环阶段名 */}
            <text fill={mutedInk} fontSize={12} fontWeight={500} letterSpacing={0.6}>
              <textPath href="#solarRing1Arc" startOffset="50%" textAnchor="middle">
                Ring 1 · 筹备启动
              </textPath>
            </text>
            <text fill={mutedInk} fontSize={12} fontWeight={500} letterSpacing={0.6}>
              <textPath href="#solarRing2Arc" startOffset="50%" textAnchor="middle">
                Ring 2 · 交付推进
              </textPath>
            </text>
            <text fill={mutedInk} fontSize={12} fontWeight={500} letterSpacing={0.6}>
              <textPath href="#solarRing3Arc" startOffset="54%" textAnchor="middle">
                Ring 3 · 开业巡检
              </textPath>
            </text>

            {/* 2. 右侧香槟金外环（开业首营 · 合规常态巡检） */}
            <path
              d="M 800 -24 A 525 525 0 0 1 800 644"
              fill="none"
              stroke={goldAura}
              strokeWidth={22}
              strokeLinecap="round"
            />
            <path
              d="M 800 -24 A 525 525 0 0 1 800 644"
              fill="none"
              stroke={goldStroke}
              strokeWidth={1.6}
              strokeLinecap="round"
            />
            <text
              fill={isDark ? '#EAB308' : '#A67C2D'}
              fontSize={12}
              fontWeight={600}
              letterSpacing={0.8}
            >
              <textPath href="#solarGoldArc" startOffset="56%" textAnchor="middle">
                开业首营 · 合规常态巡检
              </textPath>
            </text>

            {/* 3. 部门曲弧分支连线 */}
            {BRANCH_EDGES.map(([u, v, branch]) => {
              const a = POS_BY_ID[u]
              const b = POS_BY_ID[v]
              const d = curveBetween(a, b)
              const onTrace = Boolean(reachedSet && reachedSet.has(u) && reachedSet.has(v))
              const activeLeg = Boolean(tracedStore && tracedStore.activeNodes.includes(v))
              const dimmed = Boolean(tracedStore && !onTrace)
              const baseCol = branchColor(branch)
              const strokeCol = onTrace
                ? activeLeg
                  ? isDark
                    ? '#818cf8'
                    : '#4f46e5'
                  : isDark
                    ? '#34d399'
                    : '#16a34a'
                : baseCol

              return (
                <path
                  key={`${u}-${v}`}
                  d={d}
                  fill="none"
                  stroke={strokeCol}
                  strokeWidth={onTrace ? 2.6 : 1.75}
                  strokeOpacity={dimmed ? 0.14 : onTrace ? 0.95 : isDark ? 0.62 : 0.7}
                  strokeLinecap="round"
                />
              )
            })}

            {/* 4. 部门名称（干净无圆点） */}
            {BRANCH_LABELS.map((bl) => (
              <text
                key={bl.key}
                x={bl.x}
                y={bl.y}
                textAnchor="middle"
                fill={textInk}
                fontSize={12.5}
                fontWeight={700}
                opacity={tracedStore ? 0.6 : 0.9}
              >
                {bl.text}
              </text>
            ))}

            {/* 5. 中心扁平克制靛蓝圆核（门店孵化枢纽） */}
            <g
              transform={`translate(${HUB_X}, ${HUB_Y})`}
              style={{ cursor: 'pointer' }}
              onClick={() => {
                onTraceStore(null)
                onSelectNode(model.topBottleneckNodeId)
              }}
            >
              <circle
                r={76}
                fill={isDark ? 'rgba(99, 123, 255, 0.10)' : 'rgba(99, 102, 241, 0.085)'}
              />
              <circle
                r={60}
                fill={isDark ? 'rgba(99, 123, 255, 0.18)' : 'rgba(99, 102, 241, 0.14)'}
              />
              <circle r={48} fill="url(#solarHubGrad)" />
              <text
                y={-5}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={12.5}
                fontWeight={700}
              >
                门店孵化枢纽
              </text>
              <text
                y={14}
                textAnchor="middle"
                fill="rgba(255,255,255,0.88)"
                fontSize={11.5}
                fontWeight={500}
                className="font-mono tabular-nums"
              >
                {model.totalActiveCount} 店推进中
              </text>
            </g>

            {/* 6. 横向极简纯白胶囊任务节点 */}
            {NODE_PLACEMENTS.map((pl) => {
              const node = model.nodes[pl.id]
              const isSelected = !tracedStore && selectedNodeId === pl.id
              const isDoneOnTrace = Boolean(tracedStore && tracedStore.doneNodes.includes(pl.id))
              const isActiveOnTrace = Boolean(
                tracedStore && tracedStore.activeNodes.includes(pl.id)
              )
              const isOverdueOnTrace = Boolean(
                tracedStore && tracedStore.overdueNodes.includes(pl.id)
              )
              const dimmed = Boolean(tracedStore && !isDoneOnTrace && !isActiveOnTrace)

              const isRectifyAlert =
                (pl.id === 'cp-rectify' && node.count > 0) ||
                isOverdueOnTrace ||
                node.overdueCount > 0
              const useRosePill =
                (pl.id === 'cp-rectify' && node.count > 0 && !isDoneOnTrace) || isOverdueOnTrace

              const accentCol = isDoneOnTrace
                ? '#16a34a'
                : isOverdueOnTrace || isRectifyAlert
                  ? '#e11d48'
                  : isActiveOnTrace
                    ? '#4f46e5'
                    : branchColor(node.branch)

              // 展开的选中焦点卡片
              if (isSelected) {
                const previewStores = node.items.slice(0, 2)
                const cardW = 148
                const cardH = previewStores.length > 0 ? 34 + previewStores.length * 22 : 52
                return (
                  <g
                    key={pl.id}
                    transform={`translate(${pl.x}, ${pl.y})`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => onSelectNode(pl.id)}
                  >
                    <rect
                      x={-cardW / 2}
                      y={-cardH / 2}
                      width={cardW}
                      height={cardH}
                      rx={14}
                      fill={pillFill}
                      stroke={isRectifyAlert ? '#e11d48' : isDark ? '#7C93FF' : '#4F46E5'}
                      strokeWidth={1.35}
                      filter="url(#solarPillShadow)"
                    />
                    <text
                      x={0}
                      y={-cardH / 2 + 19}
                      textAnchor="middle"
                      fill={isRectifyAlert ? (isDark ? '#fb7185' : '#e11d48') : textInk}
                      fontSize={12}
                      fontWeight={700}
                    >
                      {node.short} · {node.count}店
                    </text>
                    {previewStores.length > 0 ? (
                      previewStores.map((st, idx) => (
                        <g key={st.id} transform={`translate(${-cardW / 2 + 12}, ${-cardH / 2 + 30 + idx * 22})`}>
                          <rect
                            x={0}
                            y={0}
                            width={cardW - 24}
                            height={18}
                            rx={9}
                            fill={isDark ? 'rgba(255,255,255,0.06)' : '#F4F5F9'}
                          />
                          <text
                            x={(cardW - 24) / 2}
                            y={12.5}
                            textAnchor="middle"
                            fill={mutedInk}
                            fontSize={11}
                            fontWeight={500}
                          >
                            {st.name.length > 8 ? `${st.name.slice(0, 8)}…` : st.name}
                          </text>
                        </g>
                      ))
                    ) : (
                      <text
                        x={0}
                        y={-cardH / 2 + 39}
                        textAnchor="middle"
                        fill={mutedInk}
                        fontSize={11}
                      >
                        暂无停留门店
                      </text>
                    )}
                  </g>
                )
              }

              // 常规纯白胶囊节点
              const labelText = isDoneOnTrace ? `${node.short} ✓` : `${node.short} ${node.count}`
              const pillW = Math.max(82, labelText.length * 11 + 36)
              const pillH = 30
              const pct = isDoneOnTrace ? 100 : node.completionPct
              const ringR = 6.5
              const ringC = 2 * Math.PI * ringR

              return (
                <g
                  key={pl.id}
                  transform={`translate(${pl.x}, ${pl.y})`}
                  opacity={dimmed ? 0.24 : 1}
                  style={{ cursor: 'pointer', transition: 'opacity 0.2s ease' }}
                  onClick={() => {
                    onTraceStore(null)
                    onSelectNode(pl.id)
                  }}
                >
                  <rect
                    x={-pillW / 2}
                    y={-pillH / 2}
                    width={pillW}
                    height={pillH}
                    rx={pillH / 2}
                    fill={
                      useRosePill
                        ? isDark
                          ? 'rgba(225,29,72,0.22)'
                          : '#FEECEE'
                        : pillFill
                    }
                    stroke={
                      useRosePill
                        ? isDark
                          ? 'rgba(251,113,133,0.45)'
                          : 'rgba(225,29,72,0.22)'
                        : isActiveOnTrace
                          ? '#4F46E5'
                          : isDoneOnTrace
                            ? 'rgba(22,163,74,0.35)'
                            : pillStroke
                    }
                    strokeWidth={isActiveOnTrace || isDoneOnTrace ? 1.3 : 1}
                    filter={useRosePill ? undefined : 'url(#solarPillShadow)'}
                  />
                  {/* 左侧微型进度环 */}
                  <g transform={`translate(${-pillW / 2 + 15}, 0)`}>
                    <circle
                      r={ringR}
                      fill="none"
                      stroke={useRosePill ? 'rgba(225,29,72,0.2)' : ringStroke}
                      strokeWidth={2}
                    />
                    <circle
                      r={ringR}
                      fill="none"
                      stroke={accentCol}
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeDasharray={`${(pct / 100) * ringC} ${ringC}`}
                      transform="rotate(-90)"
                    />
                  </g>
                  <text
                    x={9}
                    y={4}
                    textAnchor="middle"
                    fill={
                      useRosePill
                        ? isDark
                          ? '#fb7185'
                          : '#e11d48'
                        : isDoneOnTrace
                          ? isDark
                            ? '#34d399'
                            : '#15803d'
                          : textInk
                    }
                    fontSize={12}
                    fontWeight={useRosePill || isActiveOnTrace ? 700 : 600}
                  >
                    {labelText}
                  </text>
                </g>
              )
            })}
          </svg>
        </div>
      </section>

      {/* 右侧无边框悬浮详情卡 */}
      <aside className="flex max-h-[680px] min-w-0 flex-col overflow-hidden rounded-[24px] bg-[var(--surface)] shadow-[0_18px_46px_-26px_rgba(15,23,42,0.16)] dark:bg-[#1a1a1d] dark:shadow-[0_24px_60px_-24px_rgba(0,0,0,0.85)]">
        {tracedStore ? (
          <>
            <div className="flex items-start justify-between gap-3 border-b border-[var(--line-soft)] px-5 py-4">
              <div className="min-w-0">
                <div className="text-[11.5px] font-semibold text-[var(--min-ink-3)]">
                  单店全路径追踪
                </div>
                <h2 className="mt-0.5 truncate text-[16px] font-bold text-[var(--min-ink)]">
                  {tracedStore.name}
                </h2>
                <div className="mt-0.5 text-[12px] text-[var(--min-ink-3)]">
                  {tracedStore.region} · {tracedStore.statusLabel}
                </div>
              </div>
              <MiniProgressRing
                pct={tracedStore.progress}
                color={isDark ? '#7C93FF' : '#4F46E5'}
                size={44}
              />
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto px-5 py-3.5">
              {tracedStore.activeDetails.length === 0 ? (
                <div className="rounded-2xl bg-[var(--neutral-1)] py-10 text-center text-[12.5px] text-[var(--min-ink-3)] dark:bg-white/[0.04]">
                  该门店全部流程已闭环完成
                </div>
              ) : (
                tracedStore.activeDetails.map((detail) => {
                  const def = SOLAR_NODE_BY_ID[detail.nodeId]
                  const meta = SOLAR_BRANCH_META[def.branch]
                  return (
                    <button
                      key={detail.nodeId}
                      type="button"
                      onClick={() => {
                        onTraceStore(null)
                        onSelectNode(detail.nodeId)
                      }}
                      className="w-full rounded-2xl bg-[var(--neutral-1)] p-3 text-left transition hover:bg-[var(--neutral-3)]/70 active:scale-[0.99] dark:bg-white/[0.04] dark:hover:bg-white/[0.08]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${meta.softClass} ${meta.textClass}`}
                        >
                          {def.deptLabel}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                            detail.overdue
                              ? 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                              : 'bg-[var(--neutral-3)] text-[var(--min-ink-2)] dark:bg-white/[0.08]'
                          }`}
                        >
                          {detail.overdue ? `超期 ${detail.stayDays} 天` : `停留 ${detail.stayDays} 天`}
                        </span>
                      </div>
                      <div className="mt-1.5 text-[13.5px] font-bold text-[var(--min-ink)]">
                        {def.title}
                      </div>
                      <div className="mt-0.5 text-[12px] text-[var(--min-ink-2)]">
                        {detail.note}
                      </div>
                    </button>
                  )
                })
              )}
            </div>

            <div className="flex items-center gap-2 border-t border-[var(--line-soft)] px-5 py-3.5">
              <button
                type="button"
                onClick={() => onTraceStore(null)}
                className="flex-1 rounded-xl bg-[var(--neutral-3)] py-2 text-[12.5px] font-semibold text-[var(--min-ink)] transition hover:opacity-85 active:scale-[0.985] dark:bg-white/[0.08]"
              >
                退出高亮
              </button>
              <button
                type="button"
                onClick={() => navigate(tracedStore.deptPath)}
                className="flex-1 rounded-xl bg-[var(--primary)] py-2 text-[12.5px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-90 active:scale-[0.985]"
              >
                前往处理
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 border-b border-[var(--line-soft)] px-5 py-4">
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="truncate text-[15px] font-bold text-[var(--min-ink)]">
                  {activeNode.deptLabel} · {activeNode.title}
                </h2>
                <span className="shrink-0 rounded-full bg-[var(--neutral-3)] px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--min-ink-2)] dark:bg-white/[0.08]">
                  {activeNode.count} 店
                </span>
              </div>
              <button
                type="button"
                onClick={() => onSelectNode(model.topBottleneckNodeId)}
                className="shrink-0 text-[12px] font-medium text-[var(--min-ink-3)] transition hover:text-[var(--min-ink)]"
                title="定位最多停留节点"
              >
                聚焦拥堵
              </button>
            </div>

            <div className="flex-1 divide-y divide-[var(--line-soft)] overflow-y-auto px-5 py-1">
              {activeNode.items.length === 0 ? (
                <div className="py-16 text-center text-[12.5px] text-[var(--min-ink-3)]">
                  当前节点暂无停留门店
                </div>
              ) : (
                activeNode.items.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onTraceStore(st.id)}
                    className="flex w-full items-center gap-3 py-3 text-left transition hover:opacity-85 active:scale-[0.99]"
                  >
                    <MiniProgressRing
                      pct={st.progress}
                      color={
                        st.overdue
                          ? isDark
                            ? '#fb7185'
                            : '#e11d48'
                          : isDark
                            ? '#7C93FF'
                            : '#4F46E5'
                      }
                      size={40}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-bold text-[var(--min-ink)]">
                        {st.name}
                      </div>
                      <div className="mt-0.5 truncate text-[11.5px] text-[var(--min-ink-3)]">
                        {st.region} · {st.owner}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      {st.overdue ? (
                        <span className="inline-block rounded-full bg-[var(--min-coral-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--min-coral-ink)]">
                          超期提醒
                        </span>
                      ) : (
                        <span className="font-mono text-[11.5px] tabular-nums text-[var(--min-ink-3)]">
                          停留 {st.stayDays} 天
                        </span>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>

            <div className="flex items-center gap-2 border-t border-[var(--line-soft)] px-5 py-3.5">
              <button
                type="button"
                disabled={activeNode.items.length === 0}
                onClick={() => {
                  const first = activeNode.items[0]
                  if (first) onTraceStore(first.id)
                }}
                className="flex-1 rounded-xl bg-[var(--neutral-3)] py-2 text-[12.5px] font-semibold text-[var(--min-ink)] transition hover:opacity-85 active:scale-[0.985] disabled:pointer-events-none disabled:opacity-45 dark:bg-white/[0.08]"
              >
                高亮单店星环
              </button>
              <button
                type="button"
                onClick={() => navigate(activeNode.deptPath)}
                className="flex-1 rounded-xl bg-[var(--primary)] py-2 text-[12.5px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-90 active:scale-[0.985]"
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

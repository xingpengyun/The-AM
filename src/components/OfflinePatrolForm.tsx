import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  QSC_CATEGORIES,
  QSC_CHECK_ITEMS,
  type QscCategoryKey
} from '@/data/offline-qsc-items'
import { SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'

export type OfflinePatrolTab = 'opportunities' | 'special' | 'qsc' | 'issues'

interface OpportunityOption {
  id: string
  group: string
  title: string
  desc: string
}

const OPPORTUNITY_GROUPS: Array<{
  key: string
  num: string
  title: string
  badge: string
  bar: string
  items: OpportunityOption[]
}> = [
  {
    key: 'cost',
    num: '01',
    title: '成本机会点',
    badge: 'bg-[#E3F2FF] text-[#0087FF] dark:bg-[#0087FF]/18 dark:text-[#7cc4ff]',
    bar: 'bg-[#0087FF]',
    items: [
      { id: 'opp-c1', group: '成本机会点', title: '人效', desc: '高峰时段人手堆在前厅、后厨单岗超负荷，人均出餐效率偏低；低峰期人员闲置' },
      { id: 'opp-c2', group: '成本机会点', title: '租金坪效', desc: '单位面积营业额偏低，前厅可用面积未充分利用，坪效不达标' },
      { id: 'opp-c3', group: '成本机会点', title: '能耗', desc: '空调/照明/排风全天候开启，燃气与电费偏高，无能耗台账' },
      { id: 'opp-c4', group: '成本机会点', title: '食材成本率', desc: '食材成本率偏高，出成率低，边角料与损耗未统计' },
      { id: 'opp-c5', group: '成本机会点', title: '物料损耗', desc: '一次性耗材、包材、小料浪费明显，领用无记录' },
      { id: 'opp-c6', group: '成本机会点', title: '采购价格', desc: '部分食材采购价高于市场价，未做比价' }
    ]
  },
  {
    key: 'decline',
    num: '02',
    title: '环比下滑机会点',
    badge: 'bg-[#FFE6D4] text-[#FF9142] dark:bg-[#FF9142]/18 dark:text-[#ffb884]',
    bar: 'bg-[#FF9142]',
    items: [
      { id: 'opp-d1', group: '环比下滑机会点', title: '营业额环比', desc: '营业额较上一周期下滑，未定位下滑来源（客流/客单/时段）' },
      { id: 'opp-d2', group: '环比下滑机会点', title: '客流环比', desc: '进店客流下滑，周边商圈或竞品分流未跟踪' },
      { id: 'opp-d3', group: '环比下滑机会点', title: '客单价环比', desc: '客单价下滑，套餐搭配与加购推荐未执行' },
      { id: 'opp-d4', group: '环比下滑机会点', title: '复购/会员环比', desc: '老客复购下滑，无会员沉淀与回访动作' },
      { id: 'opp-d5', group: '环比下滑机会点', title: '外卖单量环比', desc: '外卖单量下滑，评分或出餐时长影响曝光' },
      { id: 'opp-d6', group: '环比下滑机会点', title: '时段环比', desc: '某时段（早餐/下午茶/夜宵）营业额明显下滑或空白' }
    ]
  },
  {
    key: 'dish',
    num: '03',
    title: '菜品售卖机会点',
    badge: 'bg-[#E5F7F0] text-[#10B981] dark:bg-[#10B981]/18 dark:text-[#6ee7b7]',
    bar: 'bg-[#10B981]',
    items: [
      { id: 'opp-s1', group: '菜品售卖机会点', title: '爆品集中度', desc: '销量过度集中在少数菜品，其余菜品动销低、备料浪费' },
      { id: 'opp-s2', group: '菜品售卖机会点', title: '滞销菜品', desc: '存在长期滞销菜品，占菜单位置且拉低出餐效率' },
      { id: 'opp-s3', group: '菜品售卖机会点', title: '毛利结构', desc: '高毛利菜品推荐不足，整体毛利被低毛利菜品拉低' },
      { id: 'opp-s4', group: '菜品售卖机会点', title: '套餐转化', desc: '套餐核销与转化偏低，顾客不清楚套餐内容' },
      { id: 'opp-s5', group: '菜品售卖机会点', title: '新品上市', desc: '新品未上市或上市后无推广，顾客不知道' },
      { id: 'opp-s6', group: '菜品售卖机会点', title: '沽清与缺货', desc: '高峰期出现沽清，影响顾客体验与营业额' }
    ]
  },
  {
    key: 'marketing',
    num: '04',
    title: '营销机会点',
    badge: 'bg-[#EDE4FF] text-[#9260F4] dark:bg-[#9260F4]/18 dark:text-[#c4b5fd]',
    bar: 'bg-[#5F33E1]',
    items: [
      { id: 'opp-m1', group: '营销机会点', title: '线上平台运营', desc: '美团/抖音店铺信息不完整，图片老旧，活动未更新' },
      { id: 'opp-m2', group: '营销机会点', title: '团购与套餐', desc: '团购套餐结构不合理，核销低或亏损' },
      { id: 'opp-m3', group: '营销机会点', title: '评价与口碑', desc: '差评未及时回复，评分偏低影响进店转化' },
      { id: 'opp-m4', group: '营销机会点', title: '达人探店', desc: '本地达人未对接，缺乏本地曝光' },
      { id: 'opp-m5', group: '营销机会点', title: '私域社群', desc: '未建顾客社群，活动无法直达老客' },
      { id: 'opp-m6', group: '营销机会点', title: '门店活动', desc: '无常态化门店活动，缺乏到店理由' }
    ]
  }
]

const ALL_OPPORTUNITIES: OpportunityOption[] = OPPORTUNITY_GROUPS.flatMap((g) => g.items)

const SPECIAL_FOCUS_DISHES: Array<{ id: string; name: string }> = [
  { id: 'sf-1', name: '薄荷炸排骨' },
  { id: 'sf-2', name: '版纳薄荷洋芋' },
  { id: 'sf-3', name: '鸡枞菌香肠' },
  { id: 'sf-4', name: '米线（口味未指明）' },
  { id: 'sf-5', name: '肉酱' },
  { id: 'sf-6', name: '柠檬蘸水' },
  { id: 'sf-7', name: '小酥肉' },
  { id: 'sf-8', name: '黄辣蘸' },
  { id: 'sf-9', name: '牛骨汤' },
  { id: 'sf-10', name: '生烫牛肉' }
]

interface SpecialFocusEntry {
  photos: string[]
  reason: string
}

interface IssueOverride {
  problemText?: string
  rectifyText?: string
  siteNote?: string
  owner?: string
}

const OFFLINE_TABS: Array<{ key: OfflinePatrolTab; label: string }> = [
  { key: 'opportunities', label: '经营机会点' },
  { key: 'special', label: '专项重点' },
  { key: 'qsc', label: 'QSC检查' },
  { key: 'issues', label: '问题清单' }
]

export interface OfflinePatrolSnapshot {
  selectedOppIds: string[]
  opportunitiesText: string
  specialFocus: string
  issuesText: string
  summaryText: string
  photos: string[]
}

export interface OfflinePatrolFormProps {
  storeName: string
  patrolDate: string
  onSnapshotChange: (snapshot: OfflinePatrolSnapshot) => void
}

export function OfflinePatrolForm({
  storeName,
  patrolDate,
  onSnapshotChange
}: OfflinePatrolFormProps) {
  const [activeTab, setActiveTab] = useState<OfflinePatrolTab>('opportunities')
  const [selectedOppIds, setSelectedOppIds] = useState<Set<string>>(() => new Set())
  const [expandedOppGroups, setExpandedOppGroups] = useState<Set<string>>(
    () => new Set(['cost'])
  )
  const [specialEntries, setSpecialEntries] = useState<Record<string, SpecialFocusEntry>>(() =>
    Object.fromEntries(SPECIAL_FOCUS_DISHES.map((d) => [d.id, { photos: [], reason: '' }]))
  )
  const [expandedSpecialId, setExpandedSpecialId] = useState<string | null>('sf-1')
  const [qscCategory, setQscCategory] = useState<QscCategoryKey>('redline')
  const [qscSearch, setQscSearch] = useState('')
  const [selectedQscIds, setSelectedQscIds] = useState<Set<string>>(() => new Set())
  const [expiryOpen, setExpiryOpen] = useState(false)
  const [expiryItems, setExpiryItems] = useState<Array<{ name: string; date: string }>>([])
  const [expiryDraftName, setExpiryDraftName] = useState('')
  const [expiryDraftDate, setExpiryDraftDate] = useState('')
  const [selfBuyOpen, setSelfBuyOpen] = useState(false)
  const [selfBuyItems, setSelfBuyItems] = useState<Array<{ name: string; qty: string }>>([])
  const [selfBuyDraftName, setSelfBuyDraftName] = useState('')
  const [selfBuyDraftQty, setSelfBuyDraftQty] = useState('')
  const [extraNote, setExtraNote] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [issueOverrides, setIssueOverrides] = useState<Record<string, IssueOverride>>({})
  const [expandedIssueId, setExpandedIssueId] = useState<string | null>(null)
  const [rectificationPlan, setRectificationPlan] = useState('')
  const [groupMessage, setGroupMessage] = useState('')
  const photoInputRef = useRef<HTMLInputElement | null>(null)
  const specialCameraRef = useRef<HTMLInputElement | null>(null)
  const specialAlbumRef = useRef<HTMLInputElement | null>(null)
  const activeUploadDishIdRef = useRef<string | null>(null)

  const completedSpecialCount = useMemo(
    () =>
      SPECIAL_FOCUS_DISHES.filter((d) => {
        const entry = specialEntries[d.id]
        return Boolean(entry && (entry.photos.length > 0 || entry.reason.trim().length > 0))
      }).length,
    [specialEntries]
  )

  const selectedOpps = useMemo(
    () => ALL_OPPORTUNITIES.filter((o) => selectedOppIds.has(o.id)),
    [selectedOppIds]
  )
  const selectedQscItems = useMemo(
    () => QSC_CHECK_ITEMS.filter((q) => selectedQscIds.has(q.id)),
    [selectedQscIds]
  )
  const filteredQscItems = useMemo(() => {
    const kw = qscSearch.trim().toLowerCase()
    return QSC_CHECK_ITEMS.filter((item) => {
      if (kw) {
        return (
          item.title.toLowerCase().includes(kw) ||
          item.categoryLabel.toLowerCase().includes(kw)
        )
      }
      return item.category === qscCategory
    })
  }, [qscCategory, qscSearch])

  const issueList = useMemo(() => {
    const qscEntries = [...selectedQscItems]
      .sort((a, b) =>
        a.category === 'redline' && b.category !== 'redline'
          ? -1
          : b.category === 'redline' && a.category !== 'redline'
            ? 1
            : 0
      )
      .map((item) => ({
        id: item.id,
        source: 'qsc' as const,
        title: `【${item.categoryLabel}】${item.title}`,
        categoryLabel: item.categoryLabel,
        severity: item.severity,
        deadline: item.deadline,
        needPhoto: item.needPhoto,
        defaultProblem: `${item.title}未达到门店标准，现场需核查整改`,
        defaultRectify: `按「${item.title}」标准落实整改，${item.deadline}完成并拍照复查`
      }))

    const oppEntries = selectedOpps.map((opp) => ({
      id: opp.id,
      source: 'opp' as const,
      title: `【${opp.group}】${opp.title}`,
      categoryLabel: opp.group,
      severity: '重要' as const,
      deadline: '48小时内',
      needPhoto: false,
      defaultProblem: opp.desc,
      defaultRectify: `针对「${opp.title}」制定专项改进动作，48小时内由店长落实并反馈结果`
    }))

    return [...qscEntries, ...oppEntries]
  }, [selectedQscItems, selectedOpps])

  const issueCounts = useMemo(() => {
    const urgent = issueList.filter((i) => i.severity === '紧急').length
    const important = issueList.filter((i) => i.severity === '重要').length
    const normal = issueList.filter((i) => i.severity === '一般').length
    return { urgent, important, normal, total: issueList.length }
  }, [issueList])

  const buildPlanText = () => {
    if (issueList.length === 0) {
      return `本次巡店暂未勾选问题项。请先在「经营机会点」至少选择 2 项或在「QSC检查」勾选问题项后点击「按清单重写」。`
    }
    const lines: string[] = [
      `本次巡店共发现 ${issueCounts.total} 个改进项，其中紧急 ${issueCounts.urgent} 项、重要 ${issueCounts.important} 项最需优先处理。`,
      `${patrolDate} 当天完成整改：由店长牵头、当班落实，拍照留证，改完一项销一项、督导按图核对。`,
      '',
      '【逐条改法】'
    ]
    issueList.forEach((item, index) => {
      const ov = issueOverrides[item.id]
      const rectify = ov?.rectifyText?.trim() || item.defaultRectify
      const extraParts: string[] = [`${item.severity} · ${item.deadline}`]
      if (ov?.owner?.trim()) extraParts.push(`责任人：${ov.owner.trim()}`)
      if (ov?.siteNote?.trim()) extraParts.push(`现场：${ov.siteNote.trim()}`)
      lines.push(`${index + 1}. ${rectify}（${extraParts.join('；')}）`)
    })
    if (expiryItems.length > 0) {
      lines.push(`· 临期物料填报（${expiryItems.length} 项）：${expiryItems.map((e) => `${e.name}(${e.date})`).join('、')}`)
    }
    if (selfBuyItems.length > 0) {
      lines.push(`· 食材自采填报（${selfBuyItems.length} 项）：${selfBuyItems.map((e) => `${e.name}×${e.qty}`).join('、')}`)
    }
    if (extraNote.trim()) {
      lines.push('')
      lines.push(`现场补充：${extraNote.trim()}`)
    }
    return lines.join('\n')
  }

  const buildGroupMsgText = () => {
    return `${storeName} 巡店查出 ${issueCounts.total} 个问题（${issueCounts.urgent}急/${issueCounts.important}重/${issueCounts.normal}般），按单子一条条改，现场立即整改，改完拍照发我，回头复查。`
  }

  useEffect(() => {
    const oppLines = selectedOpps.map((o) => `[${o.group}] ${o.title}：${o.desc}`).join('\n')
    const specialLines = SPECIAL_FOCUS_DISHES.map((d) => {
      const entry = specialEntries[d.id]
      if (!entry || (entry.photos.length === 0 && !entry.reason.trim())) return ''
      const parts: string[] = []
      if (entry.photos.length > 0) parts.push(`已传 ${entry.photos.length} 张整改图`)
      if (entry.reason.trim()) parts.push(`说明：${entry.reason.trim()}`)
      return `· ${d.name}（${parts.join('，')}）`
    })
      .filter(Boolean)
      .join('\n')

    const specialPhotos = SPECIAL_FOCUS_DISHES.flatMap((d) => specialEntries[d.id]?.photos ?? [])
    const combinedOpp = [
      oppLines ? `【经营机会点】\n${oppLines}` : '',
      specialLines ? `【专项重点 · 新人训菜品】\n${specialLines}` : ''
    ]
      .filter(Boolean)
      .join('\n\n')

    const issueText = rectificationPlan.trim() || buildPlanText()
    const summaryText = groupMessage.trim() || buildGroupMsgText()

    onSnapshotChange({
      selectedOppIds: Array.from(selectedOppIds),
      opportunitiesText: combinedOpp,
      specialFocus: specialLines,
      issuesText: issueText,
      summaryText,
      photos: [...photos, ...specialPhotos].slice(0, 30)
    })
  }, [selectedOppIds, selectedOpps, selectedQscIds, selectedQscItems, expiryItems, selfBuyItems, specialEntries, extraNote, rectificationPlan, groupMessage, photos])

  const toggleQsc = (id: string) => {
    setSelectedQscIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleSpecialPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const dishId = activeUploadDishIdRef.current
    const files = Array.from(e.target.files ?? [])
    if (!dishId || files.length === 0) return
    files.slice(0, 6).forEach((file) => {
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setSpecialEntries((prev) => {
            const cur = prev[dishId] ?? { photos: [], reason: '' }
            if (cur.photos.length >= 6) return prev
            return {
              ...prev,
              [dishId]: { ...cur, photos: [...cur.photos, reader.result as string] }
            }
          })
        }
      }
      reader.readAsDataURL(file)
    })
    e.target.value = ''
  }

  const toggleOpp = (id: string) => {
    setSelectedOppIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleOppGroup = (key: string) => {
    setExpandedOppGroups((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    if (files.length === 0) return
    files.slice(0, 18).forEach((file) => {
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPhotos((prev) => (prev.length >= 30 ? prev : [...prev, reader.result as string]))
        }
      }
      reader.readAsDataURL(file)
    })
    e.target.value = ''
  }

  return (
    <div className="space-y-4">
      {/* 顶部 4 板块分段导航：经营机会点 | 专项重点 | QSC检查 | 问题清单 */}
      <div className="grid grid-cols-4 gap-1 rounded-[14px] bg-[#EDE8FF] p-1 dark:bg-[#1A1A1D]">
        {OFFLINE_TABS.map((t) => {
          const active = activeTab === t.key
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`relative rounded-[10px] py-2 text-[11.5px] font-semibold transition-colors ${
                active ? 'text-white' : 'text-[#5F33E1] dark:text-white/65'
              }`}
            >
              {active ? (
                <motion.span
                  layoutId="offline-patrol-tab-pill"
                  transition={SPRING_PILL}
                  className="absolute inset-0 rounded-[10px] bg-[#5F33E1] shadow-[0_4px_12px_-2px_rgba(95,51,225,0.5)]"
                />
              ) : null}
              <span className="relative z-10">{t.label}</span>
            </button>
          )
        })}
      </div>

      {/* 板块 1：经营机会点（4 大组 × 6 项，至少选 2 条） */}
      {activeTab === 'opportunities' ? (
        <div className="space-y-3.5">
          {selectedOppIds.size < 2 ? (
            <div className="flex items-center justify-between gap-2 rounded-[16px] bg-rose-500/12 px-4 py-2.5 text-[12px] font-semibold text-rose-500 dark:bg-rose-500/18 dark:text-rose-300">
              <span>请至少选择 2 条经营机会点</span>
              <span className="rounded-full bg-rose-500 px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-white">
                {selectedOppIds.size} / 2
              </span>
            </div>
          ) : null}

          {OPPORTUNITY_GROUPS.map((group) => {
            const isOpen = expandedOppGroups.has(group.key)
            const pickedInGroup = group.items.filter((i) => selectedOppIds.has(i.id)).length
            const allPicked = pickedInGroup === group.items.length
            const pct = Math.round((pickedInGroup / group.items.length) * 100)

            return (
              <section
                key={group.key}
                className="overflow-hidden rounded-[20px] bg-white shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggleOppGroup(group.key)}
                  className="flex min-h-[66px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-opacity active:opacity-80"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-[12px] font-mono text-[13px] font-bold tabular-nums ${group.badge}`}
                    >
                      {group.num}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h4 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#24252C] dark:text-white">
                        {group.title}
                      </h4>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-[5px] flex-1 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
                          <div
                            style={{ width: `${pct}%` }}
                            className={`h-full rounded-full transition-all duration-300 ${group.bar}`}
                          />
                        </div>
                        <span className="shrink-0 font-mono text-[10.5px] font-semibold tabular-nums text-[#6E6A7C] dark:text-white/50">
                          {pickedInGroup}/{group.items.length}
                        </span>
                      </div>
                    </div>
                  </div>

                  <motion.span
                    animate={{ rotate: isOpen ? 180 : 0 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#F4F3FA] text-[#6E6A7C] dark:bg-white/[0.06] dark:text-white/60"
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m4 6 4 4 4-4" />
                    </svg>
                  </motion.span>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen ? (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden border-t border-black/[0.05] dark:border-white/[0.06]"
                    >
                      <div className="flex items-center justify-between bg-black/[0.015] px-4 py-2 dark:bg-white/[0.02]">
                        <span className="text-[11px] font-medium tabular-nums text-[#6E6A7C] dark:text-white/55">
                          已选 {pickedInGroup} / {group.items.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOppIds((prev) => {
                              const next = new Set(prev)
                              group.items.forEach((it) => {
                                if (allPicked) next.delete(it.id)
                                else next.add(it.id)
                              })
                              return next
                            })
                          }}
                          className="text-[12px] font-semibold text-[#5F33E1] active:opacity-60 dark:text-[#c4b5fd]"
                        >
                          {allPicked ? '清空本组' : '全选本组'}
                        </button>
                      </div>

                      <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                        {group.items.map((item) => {
                          const checked = selectedOppIds.has(item.id)
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => toggleOpp(item.id)}
                              className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors active:bg-black/[0.02] dark:active:bg-white/[0.03]"
                            >
                              <span
                                className={`mt-0.5 grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full transition-all ${
                                  checked
                                    ? 'bg-[#5F33E1] text-white shadow-[0_4px_10px_-2px_rgba(95,51,225,0.55)]'
                                    : 'bg-black/[0.06] dark:bg-white/[0.1]'
                                }`}
                              >
                                {checked ? (
                                  <svg viewBox="0 0 14 14" width={12} height={12} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d="M2.8 7.3 5.7 10.2 11.4 4.2" />
                                  </svg>
                                ) : null}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="text-[14px] font-semibold text-[#24252C] dark:text-white">
                                  {item.title}
                                </p>
                                <p className="mt-0.5 text-[12px] leading-relaxed text-[#6E6A7C] dark:text-white/55">
                                  {item.desc}
                                </p>
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </section>
            )
          })}
        </div>
      ) : activeTab === 'special' ? (
        /* 板块 2：专项重点（产品内容 · 新人训菜品 10 项，每项支持拍照/相册上传或无需拍照说明原因） */
        <div className="space-y-3">
          {/* 顶部门店与进度汇总卡 */}
          <section className="flex items-center justify-between gap-3 rounded-[20px] bg-white px-4 py-3.5 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-[#EDE4FF] font-mono text-[13px] font-bold text-[#9260F4] dark:bg-[#9260F4]/18 dark:text-[#c4b5fd]">
                10
              </span>
              <div className="min-w-0">
                <h4 className="truncate text-[15px] font-semibold text-[#24252C] dark:text-white">
                  产品内容 · 新人训菜品
                </h4>
                <p className="mt-0.5 truncate text-[11.5px] text-[#6E6A7C] dark:text-white/50">
                  {storeName} · 已完成{' '}
                  <span className="font-mono font-semibold tabular-nums text-[#5F33E1] dark:text-[#c4b5fd]">
                    {completedSpecialCount}/{SPECIAL_FOCUS_DISHES.length}
                  </span>{' '}
                  项
                </p>
              </div>
            </div>
          </section>

          {/* 隐藏的拍照与相册文件选择器 */}
          <input
            ref={specialCameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleSpecialPhotoUpload}
          />
          <input
            ref={specialAlbumRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={handleSpecialPhotoUpload}
          />

          {/* 10 项重点菜品可折叠卡片列表 */}
          <div className="space-y-2.5">
            {SPECIAL_FOCUS_DISHES.map((dish, idx) => {
              const entry = specialEntries[dish.id] ?? { photos: [], reason: '' }
              const isOpen = expandedSpecialId === dish.id
              const hasPhoto = entry.photos.length > 0
              const hasReason = entry.reason.trim().length > 0
              const statusBadge = hasPhoto
                ? {
                    text: `已传 ${entry.photos.length} 张`,
                    cls: 'bg-[#E5F7F0] text-[#10B981] dark:bg-emerald-500/16 dark:text-emerald-300'
                  }
                : hasReason
                  ? {
                      text: '已填说明',
                      cls: 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/22 dark:text-[#c4b5fd]'
                    }
                  : {
                      text: '未传照片',
                      cls: 'bg-[#FFE9E1] text-[#FF7D53] dark:bg-[#FF7D53]/18 dark:text-[#ffb499]'
                    }

              return (
                <section
                  key={dish.id}
                  className="overflow-hidden rounded-[18px] bg-white shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setExpandedSpecialId((cur) => (cur === dish.id ? null : dish.id))}
                    className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-opacity active:opacity-80"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[9px] bg-[#FEF3C7] font-mono text-[11px] font-bold tabular-nums text-[#D97706] dark:bg-amber-500/18 dark:text-amber-300">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="truncate text-[14.5px] font-semibold text-[#24252C] dark:text-white">
                        {dish.name}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${statusBadge.cls}`}>
                        {statusBadge.text}
                      </span>
                      <motion.svg
                        animate={{ rotate: isOpen ? 180 : 0 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        viewBox="0 0 16 16"
                        width={14}
                        height={14}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="text-[#6E6A7C]/70 dark:text-white/45"
                        aria-hidden="true"
                      >
                        <path d="m4 6 4 4 4-4" />
                      </motion.svg>
                    </div>
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen ? (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden border-t border-black/[0.05] dark:border-white/[0.06]"
                      >
                        <div className="space-y-3 p-4">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                activeUploadDishIdRef.current = dish.id
                                specialCameraRef.current?.click()
                              }}
                              className="flex-1 rounded-[12px] bg-[#5F33E1] py-2 text-[12.5px] font-semibold text-white shadow-[0_6px_14px_-4px_rgba(95,51,225,0.45)] active:scale-[0.98]"
                            >
                              拍照
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                activeUploadDishIdRef.current = dish.id
                                specialAlbumRef.current?.click()
                              }}
                              className="flex-1 rounded-[12px] bg-[#EDE8FF] py-2 text-[12.5px] font-semibold text-[#5F33E1] active:scale-[0.98] dark:bg-[#5F33E1]/22 dark:text-[#c4b5fd]"
                            >
                              相册上传
                            </button>
                          </div>

                          {entry.photos.length > 0 ? (
                            <div className="grid grid-cols-3 gap-2">
                              {entry.photos.map((src, pIdx) => (
                                <div key={pIdx} className="relative aspect-square overflow-hidden rounded-xl">
                                  <img
                                    src={src}
                                    alt={`${dish.name} 照片 ${pIdx + 1}`}
                                    className="h-full w-full object-cover"
                                  />
                                  <button
                                    type="button"
                                    aria-label="删除照片"
                                    onClick={() =>
                                      setSpecialEntries((prev) => {
                                        const cur = prev[dish.id] ?? { photos: [], reason: '' }
                                        return {
                                          ...prev,
                                          [dish.id]: {
                                            ...cur,
                                            photos: cur.photos.filter((_, i) => i !== pIdx)
                                          }
                                        }
                                      })
                                    }
                                    className="absolute top-1 right-1 grid h-5 w-5 place-items-center rounded-full bg-black/65 text-[11px] text-white"
                                  >
                                    ×
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : null}

                          <input
                            type="text"
                            value={entry.reason}
                            onChange={(e) =>
                              setSpecialEntries((prev) => {
                                const cur = prev[dish.id] ?? { photos: [], reason: '' }
                                return {
                                  ...prev,
                                  [dish.id]: { ...cur, reason: e.target.value }
                                }
                              })
                            }
                            placeholder="无需拍照请说明原因"
                            className="h-10 w-full rounded-[12px] bg-[#FFF5F5] px-3.5 text-[12.5px] text-[#24252C] placeholder:text-rose-400 focus:outline-none dark:bg-rose-500/[0.08] dark:text-white dark:placeholder:text-rose-300/70"
                          />
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </section>
              )
            })}
          </div>
        </div>
      ) : activeTab === 'qsc' ? (
        /* 板块 3：QSC检查（搜索 + 红线/Q/S/C/其他 5 类切换 + 临期物料/食材自采内嵌填报） */
        <div className="space-y-3.5">
          {/* 搜索与 5 类胶囊切换卡 */}
          <section className="space-y-3 rounded-[20px] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-[15px] font-semibold text-[#24252C] dark:text-white">
                QSC检查项
              </h4>
              <span className="rounded-full bg-[#EDE8FF] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums text-[#5F33E1] dark:bg-[#5F33E1]/22 dark:text-[#c4b5fd]">
                已勾选 {selectedQscIds.size} 项
              </span>
            </div>

            <input
              type="search"
              value={qscSearch}
              onChange={(e) => setQscSearch(e.target.value)}
              placeholder="搜索：健康证 / 消毒水 / 冰箱 / 头套 / 抹布…"
              className="h-10 w-full rounded-[12px] bg-[#F5F4FA] px-3.5 text-[13px] text-[#24252C] placeholder:text-[#6E6A7C]/65 focus:outline-none dark:bg-[#242428] dark:text-white dark:placeholder:text-white/35"
            />

            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 no-scrollbar">
              {QSC_CATEGORIES.map((cat) => {
                const count = QSC_CHECK_ITEMS.filter((i) => i.category === cat.key).length
                const active = !qscSearch.trim() && qscCategory === cat.key
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      setQscSearch('')
                      setQscCategory(cat.key)
                    }}
                    className={`flex shrink-0 flex-col items-center rounded-[12px] px-3.5 py-2 transition-all active:scale-95 ${
                      active
                        ? 'bg-[#24252C] text-white shadow-sm dark:bg-[#5F33E1]'
                        : 'bg-[#F5F4FA] text-[#24252C] dark:bg-[#242428] dark:text-white/75'
                    }`}
                  >
                    <span className="text-[12px] font-semibold">{cat.label}</span>
                    <span className={`mt-0.5 font-mono text-[10px] tabular-nums ${active ? 'text-white/75' : 'text-[#6E6A7C] dark:text-white/45'}`}>
                      {count}项
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* QSC 条目卡片列表 */}
          <div className="space-y-2.5">
            {filteredQscItems.map((item) => {
              const checked = selectedQscIds.has(item.id)
              const isRedline = item.category === 'redline'
              return (
                <section
                  key={item.id}
                  className={`overflow-hidden rounded-[18px] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] transition-all dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)] ${
                    checked ? 'ring-2 ring-[#5F33E1]/40' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleQsc(item.id)}
                    className="flex w-full items-start gap-3 text-left"
                  >
                    <span
                      className={`mt-0.5 grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full transition-all ${
                        checked
                          ? isRedline
                            ? 'bg-rose-500 text-white'
                            : 'bg-[#5F33E1] text-white'
                          : 'bg-black/[0.06] dark:bg-white/[0.1]'
                      }`}
                    >
                      {checked ? (
                        <svg viewBox="0 0 14 14" width={12} height={12} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M2.8 7.3 5.7 10.2 11.4 4.2" />
                        </svg>
                      ) : null}
                    </span>

                    <div className="min-w-0 flex-1 space-y-2">
                      <p className="text-[14.5px] font-semibold leading-snug text-[#24252C] dark:text-white">
                        {item.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold ${
                            item.severity === '紧急'
                              ? 'bg-rose-500/12 text-rose-500 dark:bg-rose-500/20 dark:text-rose-300'
                              : item.severity === '重要'
                                ? 'bg-amber-500/12 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300'
                                : 'bg-slate-500/12 text-slate-600 dark:bg-white/10 dark:text-white/65'
                          }`}
                        >
                          {item.severity}
                        </span>
                        <span className="rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[10.5px] font-medium text-[#475569] dark:bg-white/[0.08] dark:text-white/65">
                          {item.categoryLabel}
                        </span>
                        <span className="rounded-md bg-[#EDE8FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#5F33E1] dark:bg-[#5F33E1]/22 dark:text-[#c4b5fd]">
                          {item.deadline}
                        </span>
                        {item.needPhoto ? (
                          <span className="rounded-md bg-black/[0.05] px-2 py-0.5 text-[10.5px] font-medium text-[#6E6A7C] dark:bg-white/[0.08] dark:text-white/55">
                            需拍照
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </button>

                  {/* 临期物料填报内嵌卡片 */}
                  {item.specialAction === 'expiry' ? (
                    <div className="mt-3 rounded-[14px] bg-[#FFF7ED] p-3.5 dark:bg-amber-500/12">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12.5px] font-bold text-[#C2410C] dark:text-amber-300">
                          临期物料填报
                        </span>
                        <span className="rounded-full bg-[#EA580C] px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-white">
                          {expiryItems.length} 项
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpiryOpen((v) => !v)}
                        className="mt-2.5 w-full rounded-[10px] bg-[#EA580C] py-2 text-[12.5px] font-bold text-white active:scale-[0.98]"
                      >
                        {expiryOpen ? '收起临期填报' : '+ 打开临期填报'}
                      </button>
                      {expiryOpen ? (
                        <div className="mt-2.5 space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={expiryDraftName}
                              onChange={(e) => setExpiryDraftName(e.target.value)}
                              placeholder="物料名称"
                              className="h-9 rounded-[10px] bg-white px-3 text-[12px] text-[#24252C] focus:outline-none dark:bg-[#1A1A1D] dark:text-white"
                            />
                            <input
                              type="text"
                              value={expiryDraftDate}
                              onChange={(e) => setExpiryDraftDate(e.target.value)}
                              placeholder="到期日如 01-15"
                              className="h-9 rounded-[10px] bg-white px-3 text-[12px] text-[#24252C] focus:outline-none dark:bg-[#1A1A1D] dark:text-white"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (!expiryDraftName.trim()) return
                              setExpiryItems((prev) => [
                                ...prev,
                                { name: expiryDraftName.trim(), date: expiryDraftDate.trim() || '临期' }
                              ])
                              setExpiryDraftName('')
                              setExpiryDraftDate('')
                              if (!selectedQscIds.has(item.id)) toggleQsc(item.id)
                            }}
                            className="w-full rounded-[10px] bg-[#24252C] py-1.5 text-[12px] font-semibold text-white dark:bg-white dark:text-[#18181b]"
                          >
                            添加一条临期物料
                          </button>
                          {expiryItems.map((e, i) => (
                            <div key={i} className="flex items-center justify-between rounded-lg bg-white/80 px-3 py-1.5 text-[12px] dark:bg-black/25">
                              <span>{e.name} · {e.date}</span>
                              <button
                                type="button"
                                onClick={() => setExpiryItems((prev) => prev.filter((_, idx) => idx !== i))}
                                className="text-rose-500"
                              >
                                删除
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {/* 食材自采填报内嵌卡片 */}
                  {item.specialAction === 'self_purchase' ? (
                    <div className="mt-3 rounded-[14px] bg-[#FEF2F2] p-3.5 dark:bg-rose-500/12">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12.5px] font-bold text-[#DC2626] dark:text-rose-300">
                          食材自采填报
                        </span>
                        <span className="rounded-full bg-[#DC2626] px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-white">
                          {selfBuyItems.length} 项
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelfBuyOpen((v) => !v)}
                        className="mt-2.5 w-full rounded-[10px] bg-[#DC2626] py-2 text-[12.5px] font-bold text-white active:scale-[0.98]"
                      >
                        {selfBuyOpen ? '收起自采填报' : '+ 打开食材自采填报'}
                      </button>
                      {selfBuyOpen ? (
                        <div className="mt-2.5 space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={selfBuyDraftName}
                              onChange={(e) => setSelfBuyDraftName(e.target.value)}
                              placeholder="自采物料名称"
                              className="h-9 rounded-[10px] bg-white px-3 text-[12px] text-[#24252C] focus:outline-none dark:bg-[#1A1A1D] dark:text-white"
                            />
                            <input
                              type="text"
                              value={selfBuyDraftQty}
                              onChange={(e) => setSelfBuyDraftQty(e.target.value)}
                              placeholder="数量/规格"
                              className="h-9 rounded-[10px] bg-white px-3 text-[12px] text-[#24252C] focus:outline-none dark:bg-[#1A1A1D] dark:text-white"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (!selfBuyDraftName.trim()) return
                              setSelfBuyItems((prev) => [
                                ...prev,
                                { name: selfBuyDraftName.trim(), qty: selfBuyDraftQty.trim() || '1份' }
                              ])
                              setSelfBuyDraftName('')
                              setSelfBuyDraftQty('')
                              if (!selectedQscIds.has(item.id)) toggleQsc(item.id)
                            }}
                            className="w-full rounded-[10px] bg-[#24252C] py-1.5 text-[12px] font-semibold text-white dark:bg-white dark:text-[#18181b]"
                          >
                            添加一条自采记录
                          </button>
                          {selfBuyItems.map((e, i) => (
                            <div key={i} className="flex items-center justify-between rounded-lg bg-white/80 px-3 py-1.5 text-[12px] dark:bg-black/25">
                              <span>{e.name} × {e.qty}</span>
                              <button
                                type="button"
                                onClick={() => setSelfBuyItems((prev) => prev.filter((_, idx) => idx !== i))}
                                className="text-rose-500"
                              >
                                删除
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </section>
              )
            })}
          </div>
        </div>
      ) : (
        /* 板块 4：问题清单（急/重/般统计 + 逐条可编辑问题话术/整改要求/现场情况/责任人 + 图片 + 整改方案 + 发群话术） */
        <div className="space-y-3.5">
          {/* 顶部 3 格统计：紧急 / 重要 / 一般 */}
          <section className="space-y-3 rounded-[20px] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
            <div className="flex items-center justify-between">
              <h4 className="text-[15px] font-semibold text-[#24252C] dark:text-white">
                本次问题清单
              </h4>
              <span className="font-mono text-[11.5px] font-semibold tabular-nums text-[#6E6A7C] dark:text-white/55">
                {issueCounts.total} 项
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-[14px] bg-rose-500/[0.08] py-3 text-center dark:bg-rose-500/14">
                <div className="font-mono text-[20px] font-bold leading-none tabular-nums text-rose-500 dark:text-rose-300">
                  {issueCounts.urgent}
                </div>
                <div className="mt-1 text-[11px] font-medium text-[#6E6A7C] dark:text-white/55">紧急</div>
              </div>
              <div className="rounded-[14px] bg-amber-500/[0.08] py-3 text-center dark:bg-amber-500/14">
                <div className="font-mono text-[20px] font-bold leading-none tabular-nums text-amber-600 dark:text-amber-300">
                  {issueCounts.important}
                </div>
                <div className="mt-1 text-[11px] font-medium text-[#6E6A7C] dark:text-white/55">重要</div>
              </div>
              <div className="rounded-[14px] bg-emerald-500/[0.08] py-3 text-center dark:bg-emerald-500/14">
                <div className="font-mono text-[20px] font-bold leading-none tabular-nums text-emerald-600 dark:text-emerald-300">
                  {issueCounts.normal}
                </div>
                <div className="mt-1 text-[11px] font-medium text-[#6E6A7C] dark:text-white/55">一般</div>
              </div>
            </div>

            {issueList.length === 0 ? (
              <p className="py-3 text-center text-[12px] text-[#6E6A7C] dark:text-white/50">
                在「经营机会点」或「QSC检查」勾选条目后会自动汇总至此
              </p>
            ) : (
              <div className="space-y-2.5 pt-1">
                {issueList.map((item) => {
                  const ov = issueOverrides[item.id] ?? {}
                  const problemVal = ov.problemText ?? item.defaultProblem
                  const rectifyVal = ov.rectifyText ?? item.defaultRectify
                  const isOpen = expandedIssueId === item.id || issueList.length <= 2
                  return (
                    <div
                      key={item.id}
                      className="overflow-hidden rounded-[16px] bg-[#F5F4FA] dark:bg-[#242428]"
                    >
                      <div className="flex items-start justify-between gap-2 px-3.5 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedIssueId((cur) => (cur === item.id ? null : item.id))
                          }
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="text-[13.5px] font-semibold leading-snug text-[#5F33E1] dark:text-[#c4b5fd]">
                            {item.title}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                item.severity === '紧急'
                                  ? 'bg-rose-500/15 text-rose-500 dark:text-rose-300'
                                  : item.severity === '重要'
                                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                    : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                              }`}
                            >
                              {item.severity}
                            </span>
                            <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-medium text-[#6E6A7C] dark:bg-white/10 dark:text-white/65">
                              {item.categoryLabel}
                            </span>
                            <span className="rounded-md bg-[#EDE8FF] px-2 py-0.5 text-[10px] font-semibold text-[#5F33E1] dark:bg-[#5F33E1]/25 dark:text-[#c4b5fd]">
                              {item.deadline}
                            </span>
                            {item.needPhoto ? (
                              <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-medium text-[#6E6A7C] dark:bg-white/10 dark:text-white/65">
                                需拍照
                              </span>
                            ) : null}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (item.source === 'qsc') toggleQsc(item.id)
                            else toggleOpp(item.id)
                          }}
                          className="shrink-0 px-1.5 py-0.5 text-[12px] font-semibold text-rose-500 active:opacity-60"
                        >
                          删除
                        </button>
                      </div>

                      <AnimatePresence initial={false}>
                        {isOpen ? (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden border-t border-black/[0.05] dark:border-white/[0.06]"
                          >
                            <div className="space-y-2.5 p-3.5">
                              <div className="space-y-1">
                                <label className="block text-[11px] font-medium text-[#6E6A7C] dark:text-white/55">
                                  问题话术
                                </label>
                                <textarea
                                  rows={2}
                                  value={problemVal}
                                  onChange={(e) =>
                                    setIssueOverrides((prev) => ({
                                      ...prev,
                                      [item.id]: { ...prev[item.id], problemText: e.target.value }
                                    }))
                                  }
                                  className="w-full resize-none rounded-[10px] bg-white px-3 py-2 text-[12.5px] leading-relaxed text-[#24252C] focus:outline-none dark:bg-[#1A1A1D] dark:text-white/90"
                                />
                              </div>

                              <div className="space-y-1">
                                <label className="block text-[11px] font-medium text-[#6E6A7C] dark:text-white/55">
                                  整改要求 / 话术
                                </label>
                                <textarea
                                  rows={2}
                                  value={rectifyVal}
                                  onChange={(e) =>
                                    setIssueOverrides((prev) => ({
                                      ...prev,
                                      [item.id]: { ...prev[item.id], rectifyText: e.target.value }
                                    }))
                                  }
                                  className="w-full resize-none rounded-[10px] bg-white px-3 py-2 text-[12.5px] leading-relaxed text-[#24252C] focus:outline-none dark:bg-[#1A1A1D] dark:text-white/90"
                                />
                              </div>

                              <div className="grid grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={ov.siteNote ?? ''}
                                  onChange={(e) =>
                                    setIssueOverrides((prev) => ({
                                      ...prev,
                                      [item.id]: { ...prev[item.id], siteNote: e.target.value }
                                    }))
                                  }
                                  placeholder="现场情况（可选）"
                                  className="h-9 rounded-[10px] bg-white px-3 text-[12px] text-[#24252C] placeholder:text-[#6E6A7C]/60 focus:outline-none dark:bg-[#1A1A1D] dark:text-white dark:placeholder:text-white/35"
                                />
                                <input
                                  type="text"
                                  value={ov.owner ?? ''}
                                  onChange={(e) =>
                                    setIssueOverrides((prev) => ({
                                      ...prev,
                                      [item.id]: { ...prev[item.id], owner: e.target.value }
                                    }))
                                  }
                                  placeholder="责任人（可选）"
                                  className="h-9 rounded-[10px] bg-white px-3 text-[12px] text-[#24252C] placeholder:text-[#6E6A7C]/60 focus:outline-none dark:bg-[#1A1A1D] dark:text-white dark:placeholder:text-white/35"
                                />
                              </div>

                              <div className="grid grid-cols-2 gap-2 pt-0.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setIssueOverrides((prev) => ({
                                      ...prev,
                                      [item.id]: { ...prev[item.id], problemText: item.defaultProblem }
                                    }))
                                  }
                                  className="rounded-[10px] bg-white py-1.5 text-[11.5px] font-medium text-[#6E6A7C] active:scale-[0.98] dark:bg-[#1A1A1D] dark:text-white/65"
                                >
                                  恢复默认问题
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setIssueOverrides((prev) => ({
                                      ...prev,
                                      [item.id]: { ...prev[item.id], rectifyText: item.defaultRectify }
                                    }))
                                  }
                                  className="rounded-[10px] bg-white py-1.5 text-[11.5px] font-medium text-[#6E6A7C] active:scale-[0.98] dark:bg-[#1A1A1D] dark:text-white/65"
                                >
                                  恢复默认整改
                                </button>
                              </div>
                            </div>
                          </motion.div>
                        ) : null}
                      </AnimatePresence>
                    </div>
                  )
                })}

                <button
                  type="button"
                  onClick={() => {
                    setSelectedQscIds(new Set())
                    setSelectedOppIds(new Set())
                    setIssueOverrides({})
                  }}
                  className="w-full rounded-[12px] bg-[#F5F4FA] py-2 text-[12px] font-semibold text-[#6E6A7C] active:scale-[0.98] dark:bg-[#242428] dark:text-white/60"
                >
                  仅清空问题清单
                </button>
              </div>
            )}
          </section>

          {/* 问题图片与补充说明 */}
          <section className="space-y-3 rounded-[20px] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
            <div className="flex items-center justify-between">
              <h4 className="text-[14.5px] font-semibold text-[#24252C] dark:text-white">
                上传问题图片
              </h4>
              {photos.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setPhotos([])}
                  className="text-[12px] font-semibold text-rose-500 active:opacity-60"
                >
                  清空照片
                </button>
              ) : null}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl bg-[#F5F4FA] text-[11.5px] font-medium text-[#5F33E1] active:scale-[0.97] dark:bg-[#242428] dark:text-[#c4b5fd]"
              >
                <span className="text-[20px] leading-none">+</span>
                <span>上传图片</span>
              </button>
              {photos.map((src, idx) => (
                <div key={idx} className="relative aspect-square overflow-hidden rounded-2xl">
                  <img src={src} alt={`问题图片 ${idx + 1}`} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    aria-label="删除图片"
                    onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute top-1.5 right-1.5 grid h-5 w-5 place-items-center rounded-full bg-black/65 text-[11px] text-white"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handlePhotoUpload}
            />

            <div className="space-y-1.5 pt-1">
              <label className="block text-[12px] font-medium text-[#6E6A7C] dark:text-white/55">
                现场补充说明
              </label>
              <textarea
                rows={2}
                value={extraNote}
                onChange={(e) => setExtraNote(e.target.value)}
                placeholder="如：3 号冰箱温度计显示 12℃，冷藏食材已回温…"
                className="w-full resize-none rounded-[12px] bg-[#F5F4FA] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#24252C] placeholder:text-[#6E6A7C]/60 focus:outline-none dark:bg-[#242428] dark:text-white/90 dark:placeholder:text-white/35"
              />
            </div>
          </section>

          {/* 整改方案 */}
          <section className="space-y-3 rounded-[20px] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-[14.5px] font-semibold text-[#24252C] dark:text-white">
                整改方案
              </h4>
              <button
                type="button"
                onClick={() => setRectificationPlan(buildPlanText())}
                className="rounded-full bg-[#5F33E1] px-3 py-1 text-[11.5px] font-semibold text-white active:scale-95"
              >
                按清单重写
              </button>
            </div>
            <textarea
              rows={7}
              value={rectificationPlan || buildPlanText()}
              onChange={(e) => setRectificationPlan(e.target.value)}
              className="w-full resize-none rounded-[14px] bg-[#F5F4FA] px-3.5 py-3 text-[12.5px] leading-[1.68] text-[#24252C] focus:outline-none dark:bg-[#242428] dark:text-white/90"
            />
          </section>

          {/* 发群话术 */}
          <section className="space-y-3 rounded-[20px] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-[14.5px] font-semibold text-[#24252C] dark:text-white">
                发群话术
              </h4>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setGroupMessage(buildGroupMsgText())}
                  className="rounded-full bg-[#EDE8FF] px-3 py-1 text-[11.5px] font-semibold text-[#5F33E1] active:scale-95 dark:bg-[#5F33E1]/22 dark:text-[#c4b5fd]"
                >
                  重写
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const text = groupMessage || buildGroupMsgText()
                    void navigator.clipboard?.writeText(text).then(() => {
                      toast('发群话术已复制', 'success')
                    })
                  }}
                  className="rounded-full bg-[#5F33E1] px-3 py-1 text-[11.5px] font-semibold text-white active:scale-95"
                >
                  复制
                </button>
              </div>
            </div>
            <textarea
              rows={3}
              value={groupMessage || buildGroupMsgText()}
              onChange={(e) => setGroupMessage(e.target.value)}
              className="w-full resize-none rounded-[14px] bg-[#F5F4FA] px-3.5 py-2.5 text-[12.5px] leading-[1.65] text-[#24252C] focus:outline-none dark:bg-[#242428] dark:text-white/90"
            />
          </section>
        </div>
      )}
    </div>
  )
}

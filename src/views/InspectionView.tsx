import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { HandoverSelect } from '@/components/HandoverPickers'
import Ico from '@/components/Ico'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  dispatchRetrainFromOrder,
  qscCategoryMeta,
  qscTemplateItems,
  resetInspectionTrainingDemo,
  reviewRectification,
  submitInspection,
  submitStoreRectification,
  useInspectionTrainingStore
} from '@/data/inspection-training'
import { toast } from '@/lib/toast'
import { getSession } from '@/utils/auth'
import type { InspectionItemResult, RectificationOrder, StoreSpot } from '@/types/domain'

type InspectionTab = 'board' | 'map' | 'conduct' | 'rectify'
type ViewMode = 'supervisor' | 'store'

function storeStatusBadge(status: StoreSpot['status']): {
  label: string
  variant: 'mint' | 'lemon' | 'sakura'
} {
  if (status === 'normal') return { label: '运营正常', variant: 'mint' }
  if (status === 'rectifying') return { label: '整改跟进中', variant: 'lemon' }
  return { label: '红线预警', variant: 'sakura' }
}

function rectifyStatusBadge(status: RectificationOrder['status']): {
  label: string
  variant: 'sakura' | 'lemon' | 'mint' | 'sky'
} {
  if (status === 'pending_store') return { label: '待门店整改', variant: 'sakura' }
  if (status === 'pending_review') return { label: '待督导复核', variant: 'lemon' }
  if (status === 'approved') return { label: '已验收闭环', variant: 'mint' }
  return { label: '复核驳回', variant: 'sky' }
}

export default function InspectionView() {
  const navigate = useNavigate()
  const session = getSession()
  const { stores, inspections, rectifications } = useInspectionTrainingStore()

  const [tab, setTab] = useState<InspectionTab>('board')
  const [viewMode, setViewMode] = useState<ViewMode>('supervisor')
  const [selectedStoreId, setSelectedStoreId] = useState<string>(stores[0]?.id ?? 'st-km-01')

  const [checkInInfo, setCheckInInfo] = useState<{
    mode: 'gps' | 'manual'
    lat: number
    lng: number
    address: string
    locating: boolean
  }>({
    mode: 'manual',
    lat: stores[0]?.lat ?? 25.0389,
    lng: stores[0]?.lng ?? 102.7146,
    address: stores[0]?.address ?? '昆明市五华区南屏街88号1层',
    locating: false
  })

  const [draftItems, setDraftItems] = useState<InspectionItemResult[]>(() =>
    qscTemplateItems.map((it) => ({
      itemId: it.id,
      category: it.category,
      title: it.title,
      weight: it.weight,
      score: it.weight,
      passed: true,
      note: '',
      photoName: '',
      linkedCourseId: it.linkedCourseId
    }))
  )
  const [insSummary, setInsSummary] = useState('')

  const [rectFilter, setRectFilter] = useState<'all' | RectificationOrder['status']>('all')
  const [storeReplies, setStoreReplies] = useState<Record<string, string>>({})
  const [storeEvidences, setStoreEvidences] = useState<Record<string, string>>({})
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({})

  const selectedStore = useMemo(
    () => stores.find((s) => s.id === selectedStoreId) ?? stores[0],
    [stores, selectedStoreId]
  )

  const sortedStores = useMemo(
    () => [...stores].sort((a, b) => b.lastScore - a.lastScore),
    [stores]
  )

  const stats = useMemo(() => {
    const avgScore =
      stores.length > 0
        ? Math.round(stores.reduce((acc, s) => acc + s.lastScore, 0) / stores.length)
        : 0
    const openRects = rectifications.filter((r) => r.status !== 'approved').length
    const passCount = stores.filter((s) => s.lastScore >= 85).length
    const passRate = stores.length > 0 ? Math.round((passCount / stores.length) * 100) : 0
    return {
      avgScore,
      totalInspections: inspections.length,
      openRects,
      passRate
    }
  }, [stores, inspections.length, rectifications])

  const categoryIssues = useMemo(() => {
    const map: Record<'Q' | 'S' | 'C' | 'F', number> = { Q: 0, S: 0, C: 0, F: 0 }
    rectifications.forEach((r) => {
      map[r.category] = (map[r.category] ?? 0) + 1
    })
    return (['F', 'Q', 'C', 'S'] as const).map((cat) => ({
      category: cat,
      label: qscCategoryMeta[cat].label,
      count: map[cat]
    }))
  }, [rectifications])

  const filteredRects = useMemo(() => {
    if (rectFilter === 'all') return rectifications
    return rectifications.filter((r) => r.status === rectFilter)
  }, [rectifications, rectFilter])

  const draftTotalScore = useMemo(
    () => draftItems.reduce((sum, it) => sum + it.score, 0),
    [draftItems]
  )

  function handleSelectStore(store: StoreSpot): void {
    setSelectedStoreId(store.id)
    setCheckInInfo({
      mode: 'manual',
      lat: store.lat,
      lng: store.lng,
      address: `${store.address}（门店预设坐标）`,
      locating: false
    })
  }

  function handleGpsLocate(): void {
    const store = selectedStore
    if (!store) return
    if (!navigator.geolocation) {
      setCheckInInfo({
        mode: 'manual',
        lat: store.lat,
        lng: store.lng,
        address: `${store.address}（浏览器不支持定位，已使用门店预设坐标）`,
        locating: false
      })
      toast('当前环境不支持原生定位，已使用门店预设坐标签到', 'warning')
      return
    }
    setCheckInInfo((prev) => ({ ...prev, locating: true }))
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4))
        const lng = Number(pos.coords.longitude.toFixed(4))
        setCheckInInfo({
          mode: 'gps',
          lat,
          lng,
          address: `${store.address}（浏览器实时定位 ${lat}, ${lng}）`,
          locating: false
        })
        toast('实时定位签到成功', 'success')
      },
      () => {
        setCheckInInfo({
          mode: 'manual',
          lat: Number((store.lat + 0.0002).toFixed(4)),
          lng: Number((store.lng - 0.0001).toFixed(4)),
          address: `${store.address}（定位权限未开启，已降级为演示签到）`,
          locating: false
        })
        toast('定位权限未授予，已切换为演示坐标签到', 'info')
      },
      { timeout: 4000 }
    )
  }

  function updateDraftItem(
    itemId: string,
    patch: Partial<Pick<InspectionItemResult, 'score' | 'passed' | 'note' | 'photoName'>>
  ): void {
    setDraftItems((prev) =>
      prev.map((it) => {
        if (it.itemId !== itemId) return it
        const nextScore =
          patch.score !== undefined ? Math.max(0, Math.min(it.weight, patch.score)) : it.score
        const nextPassed =
          patch.passed !== undefined ? patch.passed : nextScore >= Math.ceil(it.weight * 0.7)
        return { ...it, ...patch, score: nextScore, passed: nextPassed }
      })
    )
  }

  function handleSubmitInspection(): void {
    if (!selectedStore) return
    const res = submitInspection({
      storeId: selectedStore.id,
      inspectorName: session?.displayName ?? '督导员',
      checkInMode: checkInInfo.mode,
      checkInLat: checkInInfo.lat,
      checkInLng: checkInInfo.lng,
      checkInAddress: checkInInfo.address,
      summary: insSummary,
      items: draftItems
    })
    toast(
      res.createdRectifications > 0
        ? `巡店报告已提交（${res.inspection.totalScore} 分），自动生成 ${res.createdRectifications} 条整改工单`
        : `巡店报告已提交（${res.inspection.totalScore} 分），全项合格！`,
      'success'
    )
    setInsSummary('')
    setDraftItems(
      qscTemplateItems.map((it) => ({
        itemId: it.id,
        category: it.category,
        title: it.title,
        weight: it.weight,
        score: it.weight,
        passed: true,
        note: '',
        photoName: '',
        linkedCourseId: it.linkedCourseId
      }))
    )
    setTab(res.createdRectifications > 0 ? 'rectify' : 'board')
  }

  function handleStoreSubmitRect(order: RectificationOrder): void {
    const reply = (storeReplies[order.id] ?? '').trim()
    if (!reply) {
      toast('请先填写整改说明', 'warning')
      return
    }
    submitStoreRectification(order.id, reply, storeEvidences[order.id])
    toast('整改凭证已提交，等待督导复核', 'success')
  }

  function handleReviewRect(order: RectificationOrder, approved: boolean): void {
    reviewRectification(order.id, approved, reviewNotes[order.id] ?? '')
    toast(
      approved ? '整改验收通过，工单已闭环' : '已驳回整改，退回门店重新处理',
      approved ? 'success' : 'warning'
    )
  }

  function handleDispatchRetrain(order: RectificationOrder): void {
    const task = dispatchRetrainFromOrder(order.id)
    if (!task) return
    toast(`已为「${order.storeName}」下发定向补训：${task.courseTitle}`, 'success')
  }

  const mapBounds = useMemo(() => {
    const lats = stores.map((s) => s.lat)
    const lngs = stores.map((s) => s.lng)
    const minLat = Math.min(...lats) - 1.5
    const maxLat = Math.max(...lats) + 1.5
    const minLng = Math.min(...lngs) - 2
    const maxLng = Math.max(...lngs) + 2
    return { minLat, maxLat, minLng, maxLng }
  }, [stores])

  function projectPoint(lat: number, lng: number): { x: number; y: number } {
    const x = ((lng - mapBounds.minLng) / Math.max(0.1, mapBounds.maxLng - mapBounds.minLng)) * 84 + 8
    const y = 90 - ((lat - mapBounds.minLat) / Math.max(0.1, mapBounds.maxLat - mapBounds.minLat)) * 80
    return { x, y }
  }

  return (
    <div className="space-y-5">
      {/* 与全周期总览对齐的页头与视角分段控件 */}
      <header className="flex flex-col items-start gap-3 px-1 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-4">
        <div>
          <h1 className="text-[28px] font-bold tracking-[-0.03em] text-[var(--min-ink)]">
            督导巡店管理台
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-frosted)] p-1">
            <button
              type="button"
              onClick={() => setViewMode('supervisor')}
              className={`rounded-[6px] px-3.5 py-1.5 text-[12px] font-semibold transition-all ${
                viewMode === 'supervisor'
                  ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                  : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
              }`}
            >
              督导 / 总部视角
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('store')
                setTab('rectify')
              }}
              className={`rounded-[6px] px-3.5 py-1.5 text-[12px] font-semibold transition-all ${
                viewMode === 'store'
                  ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                  : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
              }`}
            >
              外部门店整改视角
            </button>
          </div>

          <button
            type="button"
            className="min-pill-btn inline-flex items-center gap-1.5"
            onClick={() => {
              resetInspectionTrainingDemo()
              toast('已恢复默认巡店与培训演示数据', 'info')
            }}
          >
            <Ico name="refresh" size={13} />
            重置演示数据
          </button>
        </div>
      </header>

      {/* 核心悬浮磨砂指标卡 + Tab 导航 */}
      <section className="min-frosted-card p-6">
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <div className="min-pod p-4">
            <span className="text-[11px] font-semibold text-[var(--min-ink-3)]">在管门店平均分</span>
            <div className="mt-2 flex items-baseline gap-2">
              <b className="text-[28px] font-bold tracking-tight tabular-nums text-[var(--min-ink)]">
                {stats.avgScore}
              </b>
              <span className="rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-blue-ink)]">
                满分 100
              </span>
            </div>
          </div>

          <div className="min-pod p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[var(--min-ink-3)]">门店优良率（≥85分）</span>
              <span className="text-[12px] font-bold tabular-nums text-[var(--min-mint-ink)]">
                {stats.passRate}%
              </span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <b className="text-[28px] font-bold tracking-tight tabular-nums text-[var(--min-ink)]">
                {stores.filter((s) => s.lastScore >= 85).length}
              </b>
              <span className="text-[12px] text-[var(--min-ink-3)]">/ {stores.length} 家</span>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--min-pod-soft)]">
              <div
                className="h-full rounded-full bg-[var(--min-mint)] transition-all duration-300"
                style={{ width: `${stats.passRate}%` }}
              />
            </div>
          </div>

          <div className="min-pod p-4">
            <span className="text-[11px] font-semibold text-[var(--min-ink-3)]">待闭环整改工单</span>
            <div className="mt-2 flex items-baseline gap-2">
              <b className="text-[28px] font-bold tracking-tight tabular-nums text-[var(--min-ink)]">
                {stats.openRects}
              </b>
              <span className="rounded-full bg-[var(--min-coral-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-coral-ink)]">
                需跟踪验收
              </span>
            </div>
          </div>

          <div className="min-pod p-4">
            <span className="text-[11px] font-semibold text-[var(--min-ink-3)]">累计巡店报告</span>
            <div className="mt-2 flex items-baseline gap-2">
              <b className="text-[28px] font-bold tracking-tight tabular-nums text-[var(--min-ink)]">
                {stats.totalInspections}
              </b>
              <span className="rounded-full bg-[var(--min-lavender-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-lavender-ink)]">
                QSC 档案
              </span>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-1.5 border-t border-[var(--min-frosted-border)] pt-4">
          {(
            [
              { key: 'board', label: '巡店看板与红黑榜', icon: 'trophy' },
              { key: 'map', label: '地图定位与签到', icon: 'pin' },
              { key: 'conduct', label: '现场 QSC 评分录入', icon: 'clipboard' },
              { key: 'rectify', label: `整改闭环与补训 (${stats.openRects})`, icon: 'shield' }
            ] as const
          ).map((item) => {
            const active = tab === item.key
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`inline-flex items-center gap-1.5 rounded-[8px] px-3.5 py-2 text-[12px] font-semibold transition-all ${
                  active
                    ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                    : 'bg-[var(--min-pod)] text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                }`}
              >
                <Ico name={item.icon} size={14} />
                {item.label}
              </button>
            )
          })}
        </div>
      </section>

      {/* Tab 1: 巡店看板与红黑榜 */}
      {tab === 'board' ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <section className="min-frosted-card p-6 xl:col-span-2">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[15.5px] font-bold text-[var(--min-ink)]">门店巡店红黑榜</h2>
                <p className="mt-0.5 text-[11.5px] text-[var(--min-ink-3)]">
                  按最近一次 QSC 巡店综合得分排序，点击右侧按钮快速发起现场巡店
                </p>
              </div>
              <Button size="sm" onClick={() => setTab('conduct')}>
                发起现场巡店
              </Button>
            </div>

            {/* 移动端卡片式红黑榜 */}
            <div className="space-y-2.5 md:hidden">
              {sortedStores.map((st, idx) => {
                const stBadge = storeStatusBadge(st.status)
                return (
                  <article key={st.id} className="min-pod rounded-2xl p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--min-pod-soft)] text-[11.5px] font-bold text-[var(--min-ink)]">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-[14px] font-bold text-[var(--min-ink)]">{st.name}</div>
                          <div className="text-[11.5px] text-[var(--min-ink-3)]">
                            {st.city} · 店长 {st.managerName}
                          </div>
                        </div>
                      </div>
                      <Badge variant={stBadge.variant}>{stBadge.label}</Badge>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[var(--min-pod-soft)] px-3 py-2 text-[12px]">
                      <span className="text-[var(--min-ink-2)]">督导 {st.supervisor}</span>
                      <span className="tabular-nums text-[var(--min-ink-2)]">
                        持证 {st.certifiedCount}/{st.staffCount}
                      </span>
                      <span className="tabular-nums font-bold text-[var(--min-ink)]">{st.lastScore} 分</span>
                    </div>
                    <button
                      type="button"
                      className="min-pill-btn mt-3 w-full justify-center"
                      onClick={() => {
                        handleSelectStore(st)
                        setTab('conduct')
                      }}
                    >
                      去巡店
                    </button>
                  </article>
                )
              })}
            </div>

            <div className="min-pod hidden overflow-x-auto p-3 md:block">
              <table className="w-full text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[11px] font-semibold text-[var(--min-ink-3)]">
                    <th className="py-2.5 pr-3">排名 / 门店</th>
                    <th className="py-2.5 px-3">区域督导</th>
                    <th className="py-2.5 px-3">培训持证</th>
                    <th className="py-2.5 px-3">最近得分</th>
                    <th className="py-2.5 px-3">状态</th>
                    <th className="py-2.5 pl-3 text-right">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedStores.map((st, idx) => {
                    const stBadge = storeStatusBadge(st.status)
                    return (
                      <tr key={st.id} className="border-b border-[var(--line)] last:border-0">
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-2.5">
                            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--min-pod-soft)] text-[11px] font-bold text-[var(--min-ink)]">
                              {idx + 1}
                            </span>
                            <div>
                              <div className="font-semibold text-[var(--min-ink)]">{st.name}</div>
                              <div className="text-[11px] text-[var(--min-ink-3)]">
                                {st.city} · 店长 {st.managerName}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[12px] text-[var(--min-ink-2)]">{st.supervisor}</td>
                        <td className="py-3 px-3 text-[12px] tabular-nums text-[var(--min-ink-2)]">
                          {st.certifiedCount}/{st.staffCount} 人
                        </td>
                        <td className="py-3 px-3">
                          <b className="text-[16px] font-bold tabular-nums text-[var(--min-ink)]">
                            {st.lastScore}
                          </b>
                          <span className="ml-1 text-[11px] text-[var(--min-ink-3)]">分</span>
                        </td>
                        <td className="py-3 px-3">
                          <Badge variant={stBadge.variant}>{stBadge.label}</Badge>
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            className="min-pill-btn"
                            onClick={() => {
                              handleSelectStore(st)
                              setTab('conduct')
                            }}
                          >
                            去巡店
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <div className="space-y-5">
            <section className="min-frosted-card p-6">
              <h2 className="text-[15.5px] font-bold text-[var(--min-ink)]">QSC 高频问题分布</h2>
              <p className="mt-0.5 text-[11.5px] text-[var(--min-ink-3)]">按巡店不合格维度统计</p>
              <div className="mt-4 space-y-3">
                {categoryIssues.map((c) => {
                  const pct = Math.min(100, c.count * 25)
                  return (
                    <div key={c.category} className="min-pod p-3.5">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="font-semibold text-[var(--min-ink)]">{c.label}</span>
                        <span className="tabular-nums text-[var(--min-ink-3)]">{c.count} 项异常</span>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--min-pod-soft)]">
                        <div
                          className="h-full rounded-full bg-[var(--min-black)] transition-all"
                          style={{ width: `${Math.max(8, pct)}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>

            <section className="min-frosted-card p-6">
              <h2 className="text-[15.5px] font-bold text-[var(--min-ink)]">近期巡店报告</h2>
              <div className="mt-3 space-y-2.5">
                {inspections.slice(0, 3).map((ins) => (
                  <div key={ins.id} className="min-pod p-3.5 text-[12px]">
                    <div className="flex items-center justify-between font-semibold text-[var(--min-ink)]">
                      <span>{ins.storeName}</span>
                      <span className="tabular-nums">{ins.totalScore} 分</span>
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--min-ink-3)]">
                      督导：{ins.inspectorName} · {ins.inspectedAt}
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[11.5px] text-[var(--min-ink-2)]">
                      {ins.summary}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      ) : null}

      {/* Tab 2: 地图定位与签到 */}
      {tab === 'map' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <section className="min-frosted-card p-6">
            <h2 className="text-[15.5px] font-bold text-[var(--min-ink)]">选择签到门店</h2>
            <p className="mt-0.5 text-[11.5px] text-[var(--min-ink-3)]">
              支持浏览器原生定位签到（商业上线后可无缝切换高德 / 腾讯 SDK）
            </p>
            <div className="mt-4 space-y-2.5">
              {stores.map((st) => {
                const active = st.id === selectedStore?.id
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => handleSelectStore(st)}
                    className={`min-pod w-full p-3.5 text-left transition-all ${
                      active ? 'ring-2 ring-[var(--min-black)]' : 'hover:opacity-90'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[13px] font-semibold text-[var(--min-ink)]">
                      <span>{st.name}</span>
                      <span className="text-[11px] font-normal text-[var(--min-ink-3)]">{st.city}</span>
                    </div>
                    <div className="mt-1 text-[11.5px] text-[var(--min-ink-2)]">{st.address}</div>
                    <div className="mt-1.5 text-[11px] tabular-nums text-[var(--min-ink-3)]">
                      坐标：{st.lat.toFixed(4)}, {st.lng.toFixed(4)}
                    </div>
                  </button>
                )
              })}
            </div>
          </section>

          <section className="min-frosted-card p-6 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15.5px] font-bold text-[var(--min-ink)]">门店点位与到店打卡预览</h2>
                <p className="mt-0.5 text-[11.5px] text-[var(--min-ink-3)]">
                  当前选中：{selectedStore?.name}（{selectedStore?.address}）
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={checkInInfo.locating}
                  onClick={handleGpsLocate}
                >
                  <Ico name="pin" size={14} />
                  {checkInInfo.locating ? '定位中…' : '获取实时定位签到'}
                </Button>
                <Button size="sm" onClick={() => setTab('conduct')}>
                  带定位去打分
                </Button>
              </div>
            </div>

            <div className="min-pod relative mt-4 h-72 overflow-hidden">
              <svg viewBox="0 0 100 100" className="h-full w-full" preserveAspectRatio="none">
                {[20, 40, 60, 80].map((g) => (
                  <g key={g} stroke="var(--line)" strokeWidth="0.3" strokeDasharray="1.5 1.5">
                    <line x1={g} y1="0" x2={g} y2="100" />
                    <line x1="0" y1={g} x2="100" y2={g} />
                  </g>
                ))}
              </svg>

              {stores.map((st) => {
                const pt = projectPoint(st.lat, st.lng)
                const isSelected = st.id === selectedStore?.id
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => handleSelectStore(st)}
                    style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                    className="group absolute -translate-x-1/2 -translate-y-1/2 text-left"
                  >
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded-full border-2 border-[var(--surface)] shadow-sm transition-transform ${
                        isSelected
                          ? 'scale-125 bg-[var(--min-black)]'
                          : 'bg-[var(--min-ink-3)] group-hover:scale-110'
                      }`}
                    />
                    <span className="mt-1 block whitespace-nowrap rounded-md border border-[var(--min-card-border)] bg-[var(--min-card)] px-2 py-0.5 text-[11px] font-semibold text-[var(--min-ink)] shadow-xs">
                      {st.name} · {st.lastScore}分
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="min-pod mt-4 p-4 text-[12px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[var(--min-ink)]">
                  当前签到状态：{checkInInfo.mode === 'gps' ? 'GPS 实时定位已采集' : '门店预设坐标就绪'}
                </span>
                <Badge variant={checkInInfo.mode === 'gps' ? 'mint' : 'default'}>
                  {checkInInfo.lat.toFixed(4)}, {checkInInfo.lng.toFixed(4)}
                </Badge>
              </div>
              <p className="mt-1 text-[11.5px] text-[var(--min-ink-2)]">{checkInInfo.address}</p>
            </div>
          </section>
        </div>
      ) : null}

      {/* Tab 3: 现场 QSC 评分录入 */}
      {tab === 'conduct' ? (
        <section className="min-frosted-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--min-frosted-border)] pb-4">
            <div className="space-y-1.5">
              <h2 className="text-[15.5px] font-bold text-[var(--min-ink)]">现场 QSC 巡店评分表</h2>
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--min-ink-2)]">
                <span>巡检门店：</span>
                <HandoverSelect
                  size="sm"
                  className="min-w-[200px]"
                  ariaLabel="选择巡检门店"
                  value={selectedStore?.id ?? ''}
                  options={stores.map((s) => ({
                    value: s.id,
                    label: `${s.name}（${s.city}）`
                  }))}
                  onChange={(val) => {
                    const found = stores.find((s) => s.id === val)
                    if (found) handleSelectStore(found)
                  }}
                />
                <button type="button" className="min-pill-btn inline-flex items-center gap-1" onClick={handleGpsLocate}>
                  <Ico name="pin" size={12} />
                  {checkInInfo.mode === 'gps' ? '已实时定位' : '定位签到'}
                </button>
              </div>
            </div>

            <div className="min-pod px-4 py-2 text-right">
              <div className="text-[11px] font-semibold text-[var(--min-ink-3)]">实时总分</div>
              <div className="text-[24px] font-bold tabular-nums text-[var(--min-ink)]">
                {draftTotalScore} <span className="text-[13px] font-normal text-[var(--min-ink-3)]">/ 100</span>
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {draftItems.map((it) => {
              const tpl = qscTemplateItems.find((t) => t.id === it.itemId)
              return (
                <div key={it.itemId} className="min-pod p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="default">{qscCategoryMeta[it.category].badge}</Badge>
                        <span className="text-[13.5px] font-semibold text-[var(--min-ink)]">{it.title}</span>
                      </div>
                      <p className="text-[11.5px] text-[var(--min-ink-2)]">{tpl?.standard}</p>
                    </div>

                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1.5 text-[12px] text-[var(--min-ink-2)]">
                        <span>得分</span>
                        <input
                          type="number"
                          min={0}
                          max={it.weight}
                          value={it.score}
                          onChange={(e) =>
                            updateDraftItem(it.itemId, { score: Number(e.target.value) || 0 })
                          }
                          className="w-16 rounded-md border border-[var(--line)] bg-[var(--min-pod-soft)] px-2 py-1 text-center text-[13px] font-bold tabular-nums text-[var(--min-ink)]"
                        />
                        <span className="text-[var(--min-ink-3)]">/ {it.weight}</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => updateDraftItem(it.itemId, { passed: !it.passed })}
                        className="cursor-pointer"
                      >
                        <Badge variant={it.passed ? 'mint' : 'sakura'}>
                          {it.passed ? '合格' : '不合格（生成整改）'}
                        </Badge>
                      </button>
                    </div>
                  </div>

                  {!it.passed ? (
                    <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[var(--line)] pt-3 md:grid-cols-2">
                      <input
                        type="text"
                        value={it.note ?? ''}
                        onChange={(e) => updateDraftItem(it.itemId, { note: e.target.value })}
                        placeholder="填写现场扣分问题描述（将同步给门店整改单）…"
                        className="rounded-lg border border-[var(--line)] bg-[var(--min-pod-soft)] px-3 py-1.5 text-[12px] text-[var(--min-ink)]"
                      />
                      <label className="flex cursor-pointer items-center justify-between rounded-lg border border-dashed border-[var(--line)] bg-[var(--min-pod-soft)] px-3 py-1.5 text-[12px] text-[var(--min-ink-2)]">
                        <span className="flex items-center gap-1.5">
                          <Ico name="camera" size={14} />
                          {it.photoName ? `已附现场照片：${it.photoName}` : '上传现场问题照片（演示选择文件）'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const fileName = e.target.files?.[0]?.name
                            if (fileName) updateDraftItem(it.itemId, { photoName: fileName })
                          }}
                        />
                      </label>
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>

          <div className="mt-4 flex flex-col gap-3 border-t border-[var(--min-frosted-border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <input
              type="text"
              value={insSummary}
              onChange={(e) => setInsSummary(e.target.value)}
              placeholder="填写本次巡店综合评语（选填）…"
              className="flex-1 rounded-lg border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3.5 py-2 text-[13px] text-[var(--min-ink)]"
            />
            <Button onClick={handleSubmitInspection}>提交巡店报告</Button>
          </div>
        </section>
      ) : null}

      {/* Tab 4: 整改闭环与培训联动 */}
      {tab === 'rectify' ? (
        <section className="min-frosted-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[15.5px] font-bold text-[var(--min-ink)]">
                {viewMode === 'store' ? '外部门店整改待办（门店端视角）' : '整改工单闭环与定向补训'}
              </h2>
              <p className="mt-0.5 text-[11.5px] text-[var(--min-ink-3)]">
                {viewMode === 'store'
                  ? '门店上传整改说明与凭证照片后，流转至督导复核验收'
                  : '督导可验收门店整改凭证，或一键下发「微未培训易」定向补训任务'}
              </p>
            </div>

            <div className="inline-flex flex-wrap items-center gap-1 rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-frosted)] p-1">
              {(
                [
                  { key: 'all', label: '全部' },
                  { key: 'pending_store', label: '待门店整改' },
                  { key: 'pending_review', label: '待督导复核' },
                  { key: 'approved', label: '已闭环' }
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setRectFilter(f.key)}
                  className={`rounded-[6px] px-3 py-1 text-[11.5px] font-semibold transition-all ${
                    rectFilter === f.key
                      ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                      : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {filteredRects.length === 0 ? (
              <div className="min-pod p-8 text-center text-[13px] text-[var(--min-ink-3)]">
                当前筛选条件下暂无整改工单
              </div>
            ) : (
              filteredRects.map((order) => {
                const badge = rectifyStatusBadge(order.status)
                const canStoreSubmit = order.status === 'pending_store' || order.status === 'rejected'
                return (
                  <div key={order.id} className="min-pod p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                          <Badge variant="default">{qscCategoryMeta[order.category].badge}</Badge>
                          <span className="text-[13.5px] font-semibold text-[var(--min-ink)]">
                            {order.storeName}
                          </span>
                          <span className="text-[12px] text-[var(--min-ink-3)]">· {order.itemTitle}</span>
                        </div>
                        <p className="text-[13px] text-[var(--min-ink)]">{order.issueDesc}</p>
                        <div className="text-[11px] text-[var(--min-ink-3)]">
                          下发时间：{order.createdAt} · 整改截止：{order.deadline}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {order.linkedTrainingTaskId ? (
                          <button
                            type="button"
                            className="min-pill-btn inline-flex items-center gap-1.5"
                            onClick={() => navigate('/training')}
                          >
                            <Ico name="book" size={13} />
                            查看关联补训任务
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="min-pill-btn inline-flex items-center gap-1.5"
                            onClick={() => handleDispatchRetrain(order)}
                          >
                            <Ico name="book" size={13} />
                            下发定向补训
                          </button>
                        )}
                      </div>
                    </div>

                    {order.storeReply ? (
                      <div className="mt-3 rounded-lg border border-[var(--line)] bg-[var(--min-pod-soft)] p-3 text-[12px]">
                        <div className="font-semibold text-[var(--min-ink)]">门店整改反馈：</div>
                        <p className="mt-1 text-[var(--min-ink-2)]">{order.storeReply}</p>
                        {order.storeEvidenceName ? (
                          <div className="mt-1 text-[11px] text-[var(--min-ink-3)]">
                            附整改凭证：{order.storeEvidenceName}
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {order.reviewerNote ? (
                      <div className="mt-2 rounded-lg border border-[var(--line)] bg-[var(--min-pod-soft)] p-2.5 text-[11.5px] text-[var(--min-ink-2)]">
                        督导验收意见：{order.reviewerNote}
                      </div>
                    ) : null}

                    {viewMode === 'store' && canStoreSubmit ? (
                      <div className="mt-3 flex flex-col gap-2 border-t border-[var(--line)] pt-3 sm:flex-row sm:items-center">
                        <input
                          type="text"
                          value={storeReplies[order.id] ?? ''}
                          onChange={(e) =>
                            setStoreReplies((prev) => ({ ...prev, [order.id]: e.target.value }))
                          }
                          placeholder="填写已完成整改的具体措施…"
                          className="flex-1 rounded-lg border border-[var(--line)] bg-[var(--min-pod-soft)] px-3 py-1.5 text-[12px] text-[var(--min-ink)]"
                        />
                        <label className="cursor-pointer rounded-lg border border-dashed border-[var(--line)] bg-[var(--min-pod-soft)] px-3 py-1.5 text-[12px] text-[var(--min-ink-2)]">
                          {storeEvidences[order.id] ?? '上传整改后照片'}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const name = e.target.files?.[0]?.name
                              if (name) setStoreEvidences((prev) => ({ ...prev, [order.id]: name }))
                            }}
                          />
                        </label>
                        <Button size="sm" onClick={() => handleStoreSubmitRect(order)}>
                          提交复核
                        </Button>
                      </div>
                    ) : null}

                    {viewMode === 'supervisor' && order.status === 'pending_review' ? (
                      <div className="mt-3 flex flex-col gap-2 border-t border-[var(--line)] pt-3 sm:flex-row sm:items-center">
                        <input
                          type="text"
                          value={reviewNotes[order.id] ?? ''}
                          onChange={(e) =>
                            setReviewNotes((prev) => ({ ...prev, [order.id]: e.target.value }))
                          }
                          placeholder="填写复核验收意见（选填）…"
                          className="flex-1 rounded-lg border border-[var(--line)] bg-[var(--min-pod-soft)] px-3 py-1.5 text-[12px] text-[var(--min-ink)]"
                        />
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleReviewRect(order, false)}
                          >
                            驳回重改
                          </Button>
                          <Button size="sm" onClick={() => handleReviewRect(order, true)}>
                            验收通过
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                )
              })
            )}
          </div>
        </section>
      ) : null}
    </div>
  )
}

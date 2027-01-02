import { useEffect, useMemo, useRef, useState } from 'react'
import { openGlobalImageLightbox } from '@/components/GlobalImageLightbox'
import Ico from '@/components/Ico'
import { BudgetDonut, type BudgetDonutCategory } from '@/components/BudgetDonut'
import type { RadarAxisItem } from '@/components/patrol/PatrolDimensionRadar'
import { WatermarkCameraModal } from '@/components/patrol/WatermarkCameraModal'
import {
  formatDeadlineCountdown,
  formatRectifyHoursSummary,
  getEffectiveRectifyStatus,
  submitStoreItemRectify,
  submitStoreRectifyPhotos,
  usePatrolRectifyTasks,
  type PatrolRectifyItemEntry,
  type PatrolRectifyItemStatus,
  type PatrolRectifyTask
} from '@/data/patrol-rectify'
import { SupervisorRatingBadge } from '@/components/patrol/SupervisorRatingModal'
import type {
  PatrolChecklistItem,
  PatrolReportRecord,
  PendingBossRatingItem
} from '@/data/patrol-reports'
import { toast } from '@/lib/toast'
import { getSession } from '@/utils/auth'

const BRAND_WATERMARK_NAME = '云阿蛮'

function formatRectifyHours(hours?: number): string {
  if (typeof hours !== 'number' || !Number.isFinite(hours)) return '限 48 小时内'
  if (hours <= 0) return '立即整改'
  return `限 ${hours} 小时内`
}

function formatDeadlineTime(iso: string): string {
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return ''
  const d = new Date(ms)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function deriveDeadlineMeta(rep: PatrolReportRecord, wf?: PatrolRectifyTask) {
  const failedItems = (rep.checklist ?? []).filter(
    (c) => !c.notApplicable && (!c.passed || (c.selectedScore !== undefined && c.selectedScore < 0))
  )
  const itemHours = failedItems
    .map((c) => c.rectifyHours)
    .filter((h): h is number => typeof h === 'number' && Number.isFinite(h) && h >= 0)
  const wfHours = (wf?.itemRectifications ?? [])
    .map((e) => e.rectifyHours)
    .filter((h): h is number => typeof h === 'number' && Number.isFinite(h) && h >= 0)
  const allHours = wfHours.length > 0 ? wfHours : itemHours
  const uniqueHours = Array.from(new Set(allHours)).sort((a, b) => a - b)
  const hasMixedHours = uniqueHours.length > 1
  const hoursSummary = formatRectifyHoursSummary(allHours)
  const minHours =
    uniqueHours.length > 0
      ? uniqueHours[0]!
      : typeof wf?.rectifyHours === 'number'
        ? wf.rectifyHours
        : 48
  const baseMs = Date.parse((rep.submittedAt || rep.patrolDate).replace(' ', 'T'))
  const fallbackMs = Number.isFinite(baseMs) ? baseMs : Date.now()
  const effectiveHours = minHours <= 0 ? 2 : minHours
  const deadlineAt = wf?.deadlineAt || new Date(fallbackMs + effectiveHours * 3600 * 1000).toISOString()
  const countdown = formatDeadlineCountdown(deadlineAt)
  const effStatus = wf ? getEffectiveRectifyStatus(wf) : 'pending'
  return { minHours, hoursSummary, hasMixedHours, deadlineAt, countdown, effStatus }
}

function rectifyStatusBadge(effStatus: string, countdownLabel: string): {
  text: string
  cls: string
} {
  if (effStatus === 'approved') {
    return {
      text: '已整改完成',
      cls: 'bg-emerald-500/14 text-emerald-600 dark:text-emerald-300'
    }
  }
  if (effStatus === 'submitted') {
    return {
      text: '待督导确认',
      cls: 'bg-[var(--primary,#4f46e5)]/14 text-[var(--primary,#4f46e5)]'
    }
  }
  if (effStatus === 'escalated_special') {
    return {
      text: '已转专项整改',
      cls: 'bg-rose-500/14 text-rose-600 dark:text-rose-300'
    }
  }
  if (effStatus === 'overdue_pending_audit') {
    return {
      text: `${countdownLabel} · 待稽核`,
      cls: 'bg-rose-500/14 text-rose-600 dark:text-rose-300'
    }
  }
  return {
    text: countdownLabel,
    cls: 'bg-amber-500/14 text-amber-700 dark:text-amber-300'
  }
}

export interface StorePatrolReportViewProps {
  reports: PatrolReportRecord[]
  initialReportId?: string | null
  pendingBossRatings?: PendingBossRatingItem[]
  onOpenBossRating?: (item: PendingBossRatingItem) => void
  onBack: () => void
}

function calcBucketRatio(items: PatrolChecklistItem[]): {
  earned: number
  max: number
  percent: number
} {
  if (items.length === 0) return { earned: 0, max: 0, percent: 100 }
  let earned = 0
  let max = 0
  for (const item of items) {
    if (item.notApplicable) continue
    const maxPos =
      item.scoreOptions && item.scoreOptions.length > 0
        ? Math.max(0, ...item.scoreOptions.filter((v) => v > 0))
        : 1
    if (maxPos > 0) {
      max += maxPos
      if (item.selectedScore !== undefined) {
        earned += Math.max(0, item.selectedScore)
      } else {
        earned += item.passed ? maxPos : 0
      }
    }
  }
  const percent = max > 0 ? Math.round((earned / max) * 100) : 100
  return { earned, max, percent }
}

function computeReportDimensions(rep: PatrolReportRecord): {
  overallAxes: [RadarAxisItem, RadarAxisItem, RadarAxisItem, RadarAxisItem]
  qscSubAxes: [RadarAxisItem, RadarAxisItem, RadarAxisItem, RadarAxisItem]
  failedItems: PatrolChecklistItem[]
} {
  const list = rep.checklist ?? []
  const failedItems = list.filter((c) => !c.passed && !c.notApplicable)

  const qscItems = list.filter((c) => c.group.startsWith('QSC管控'))
  const storageItems = list.filter((c) => c.group.startsWith('储存规范'))
  const foodItems = list.filter((c) => c.group.startsWith('食安管理'))
  const redlineItems = list.filter((c) => c.group.startsWith('企业红线'))

  const fallbackPct = rep.score !== undefined ? Math.max(0, Math.min(100, rep.score)) : 100

  const qscStat =
    qscItems.length > 0
      ? calcBucketRatio(qscItems)
      : { earned: Math.round((fallbackPct / 100) * 46), max: 46, percent: fallbackPct }
  const storageStat =
    storageItems.length > 0
      ? calcBucketRatio(storageItems)
      : { earned: Math.round((fallbackPct / 100) * 18), max: 18, percent: fallbackPct }
  const foodStat =
    foodItems.length > 0
      ? calcBucketRatio(foodItems)
      : { earned: Math.round((fallbackPct / 100) * 36), max: 36, percent: fallbackPct }
  const redlineFailedCount = redlineItems.filter((c) => !c.passed && !c.notApplicable).length
  const redlineViolated = redlineFailedCount > 0 || rep.score === 0

  const overallAxes: [RadarAxisItem, RadarAxisItem, RadarAxisItem, RadarAxisItem] = [
    {
      label: 'QSC管控',
      percent: qscStat.percent,
      valueText: `${qscStat.earned}/${qscStat.max}`
    },
    {
      label: '储存规范',
      percent: storageStat.percent,
      valueText: `${storageStat.earned}/${storageStat.max}`
    },
    {
      label: '食安管理',
      percent: foodStat.percent,
      valueText: `${foodStat.earned}/${foodStat.max}`
    },
    {
      label: '企业红线',
      percent: redlineViolated ? 0 : 100,
      valueText: redlineViolated ? `违规 ${Math.max(1, redlineFailedCount)} 项` : '合规',
      danger: redlineViolated
    }
  ]

  const matchSub = (keywords: string[]) =>
    qscItems.filter((c) => keywords.some((kw) => c.group.includes(kw)))

  const subDefs: Array<{ label: string; keys: string[]; defaultMax: number }> = [
    { label: '品牌形象', keys: ['品牌形象'], defaultMax: 7 },
    { label: '菜品制作标准', keys: ['菜品制作标准', 'Q 品质'], defaultMax: 20 },
    { label: '服务规范', keys: ['服务规范', 'S 服务'], defaultMax: 9 },
    { label: '卫生', keys: ['卫生', 'C 卫生'], defaultMax: 10 }
  ]

  const qscSubAxes = subDefs.map((def) => {
    const subItems = matchSub(def.keys)
    const stat =
      subItems.length > 0
        ? calcBucketRatio(subItems)
        : {
            earned: Math.round((qscStat.percent / 100) * def.defaultMax),
            max: def.defaultMax,
            percent: qscStat.percent
          }
    return {
      label: def.label,
      percent: stat.percent,
      valueText: `${stat.earned}/${stat.max}`
    }
  }) as [RadarAxisItem, RadarAxisItem, RadarAxisItem, RadarAxisItem]

  return { overallAxes, qscSubAxes, failedItems }
}

function itemStatusPill(
  status: PatrolRectifyItemStatus,
  hours: number | undefined,
  countdownLabel: string,
  overdue: boolean
): { text: string; cls: string } {
  if (status === 'approved') {
    return {
      text: '已整改完成',
      cls: 'bg-emerald-500/14 text-emerald-600 dark:text-emerald-300'
    }
  }
  if (status === 'submitted') {
    return {
      text: '待督导确认',
      cls: 'bg-[var(--primary,#4f46e5)]/14 text-[var(--primary,#4f46e5)]'
    }
  }
  if (status === 'rejected') {
    return {
      text: '已退回重改',
      cls: 'bg-rose-500/14 text-rose-600 dark:text-rose-300'
    }
  }
  return {
    text: `${formatRectifyHours(hours)} · ${countdownLabel}`,
    cls: overdue
      ? 'bg-rose-500/14 text-rose-600 dark:text-rose-300'
      : 'bg-amber-500/14 text-amber-700 dark:text-amber-300'
  }
}

export function StorePatrolReportView({
  reports,
  initialReportId,
  pendingBossRatings = [],
  onOpenBossRating,
  onBack
}: StorePatrolReportViewProps) {
  const session = getSession()
  const workflowTasks = usePatrolRectifyTasks()
  const rectifyByReportId = useMemo(
    () => new Map<string, PatrolRectifyTask>(workflowTasks.map((t) => [t.reportId, t])),
    [workflowTasks]
  )

  const [selectedId, setSelectedId] = useState<string | null>(initialReportId ?? null)

  useEffect(() => {
    if (initialReportId) setSelectedId(initialReportId)
  }, [initialReportId])
  const setLightboxPhoto = (src: string | null) => {
    if (src) openGlobalImageLightbox([{ src, alt: '现场照片大图' }], 0)
  }
  const [rectifyPhotos, setRectifyPhotos] = useState<string[]>([])
  const [itemDrafts, setItemDrafts] = useState<Record<string, { note: string; photos: string[] }>>({})
  const [cameraTargetItemId, setCameraTargetItemId] = useState<string | null>(null)
  const [uploadTargetItemId, setUploadTargetItemId] = useState<string | null>(null)
  const [cameraOpen, setCameraOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const selectedReport = useMemo(
    () => reports.find((r) => r.id === selectedId) ?? null,
    [reports, selectedId]
  )
  const selectedWf = selectedReport ? rectifyByReportId.get(selectedReport.id) : undefined

  useEffect(() => {
    if (!selectedReport) {
      setRectifyPhotos([])
      setItemDrafts({})
      return
    }
    setRectifyPhotos(selectedWf?.storePhotos ? [...selectedWf.storePhotos] : [])
    const nextDrafts: Record<string, { note: string; photos: string[] }> = {}
    for (const entry of selectedWf?.itemRectifications ?? []) {
      nextDrafts[entry.itemId] = {
        note: entry.storeNote ?? '',
        photos: entry.storePhotos ? [...entry.storePhotos] : []
      }
    }
    setItemDrafts(nextDrafts)
  }, [selectedReport?.id, selectedWf?.updatedAt])

  function handlePickPhotos(files: FileList | null): void {
    if (!files || files.length === 0) return
    const targetItem = uploadTargetItemId
    if (targetItem) {
      const currentLen = itemDrafts[targetItem]?.photos.length ?? 0
      const list = Array.from(files).slice(0, Math.max(0, 4 - currentLen))
      for (const file of list) {
        const reader = new FileReader()
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            setItemDrafts((prev) => {
              const cur = prev[targetItem] ?? { note: '', photos: [] }
              if (cur.photos.length >= 4) return prev
              return {
                ...prev,
                [targetItem]: { ...cur, photos: [...cur.photos, reader.result as string] }
              }
            })
          }
        }
        reader.readAsDataURL(file)
      }
      setUploadTargetItemId(null)
      return
    }
    const list = Array.from(files).slice(0, Math.max(0, 4 - rectifyPhotos.length))
    for (const file of list) {
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setRectifyPhotos((prev) =>
            prev.length >= 4 ? prev : [...prev, reader.result as string]
          )
        }
      }
      reader.readAsDataURL(file)
    }
  }

  const canSubmitStoreRectify = Boolean(
    session &&
      (!session.isExternal ||
        session.role === 'admin' ||
        /店长|老板|加盟|管理|主管|负责人/.test(session.externalRole || ''))
  )

  function handleSubmitItemRectify(item: PatrolChecklistItem): void {
    if (!selectedReport) return
    if (!canSubmitStoreRectify) {
      toast('仅店长或加盟商可提交门店整改凭证', 'warning')
      return
    }
    const draft = itemDrafts[item.id] ?? { note: '', photos: [] }
    if (draft.photos.length === 0) {
      toast(`请先为「${item.title}」拍摄或上传整改照片`, 'warning')
      return
    }
    const updated = submitStoreItemRectify(
      selectedReport.id,
      item.id,
      {
        photos: draft.photos,
        note: '',
        submittedBy: session?.displayName || session?.username || '门店店长'
      },
      selectedReport
    )
    if (updated && (updated.status === 'escalated_special' || updated.status === 'audit_dismissed')) {
      toast('该整改单已进入稽核专项流程，暂不支持门店覆盖上传', 'warning')
      return
    }
    toast(`「${item.title}」整改已提交`, 'success')
  }

  function handleSubmitRectify(): void {
    if (!selectedReport) return
    if (!canSubmitStoreRectify) {
      toast('仅店长或加盟商可提交门店整改凭证', 'warning')
      return
    }
    if (rectifyPhotos.length === 0) {
      toast('请至少拍摄或上传 1 张整改凭证照片', 'warning')
      return
    }
    const updated = submitStoreRectifyPhotos(
      selectedReport.id,
      {
        photos: rectifyPhotos,
        note: '',
        submittedBy: session?.displayName || session?.username || '门店店长'
      },
      selectedReport
    )
    if (updated && (updated.status === 'escalated_special' || updated.status === 'audit_dismissed')) {
      toast('该整改单已进入稽核专项流程，暂不支持门店覆盖上传', 'warning')
      return
    }
    toast('整改已提交，等待督导确认', 'success')
  }

  if (selectedReport) {
    const { overallAxes, qscSubAxes, failedItems } = computeReportDimensions(selectedReport)
    const score = selectedReport.score ?? 0
    const needsRectify =
      failedItems.length > 0 || Boolean(selectedReport.issues?.trim()) || Boolean(selectedWf)
    const deadlineMeta = needsRectify
      ? deriveDeadlineMeta(selectedReport, selectedWf)
      : null
    const statusPill = deadlineMeta
      ? rectifyStatusBadge(deadlineMeta.effStatus, deadlineMeta.countdown.label)
      : {
          text: '全项达标',
          cls: 'bg-emerald-500/14 text-emerald-600 dark:text-emerald-300'
        }

    return (
      <div className="space-y-3.5 pt-1 pb-4">
        {/* 详情顶栏 */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => (initialReportId ? onBack() : setSelectedId(null))}
            className="inline-flex h-9 items-center gap-1 rounded-full bg-[var(--ios-surface)] px-3 text-[12.5px] font-semibold text-[var(--ios-ink)] transition active:scale-95"
          >
            <Ico name="chevron-left" size={14} />
            <span>{initialReportId ? '返回' : '返回列表'}</span>
          </button>
          <span className="truncate text-[14.5px] font-bold text-[var(--ios-ink)]">巡检报告详情</span>
          <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums ${statusPill.cls}`}>
            {statusPill.text}
          </span>
        </div>

        {/* 报告总览头卡 */}
        <div className="ios-card rounded-[20px] p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-[15.5px] font-bold text-[var(--ios-ink)]">
                {selectedReport.storeName}
              </p>
              <p className="mt-1 text-[11.5px] tabular-nums text-[var(--ios-ink-3)]">
                督导：{selectedReport.inspectorName} · {selectedReport.patrolDate}
              </p>
            </div>
            <span
              className={`shrink-0 rounded-full px-3 py-1 font-mono text-[14px] font-bold tabular-nums ${
                score >= 90
                  ? 'bg-emerald-500/14 text-emerald-500'
                  : score >= 80
                    ? 'bg-amber-500/14 text-amber-500'
                    : 'bg-rose-500/14 text-rose-500'
              }`}
            >
              {score} 分
            </span>
          </div>
          {selectedReport.summary ? (
            <p className="mt-2.5 text-[12.5px] leading-relaxed text-[var(--ios-ink-2)]">
              {selectedReport.summary}
            </p>
          ) : null}
        </div>

        {/* 整体维度评分 + QSC 管控四分级：紧凑双列并排，节省首屏高度 */}
        <div className="grid grid-cols-2 gap-2.5">
          <BudgetDonut
            compact
            depth={18}
            title="整体维度评分"
            totalText={`${score}分`}
            items={
              [
                {
                  name: overallAxes[0].label,
                  amount: Math.max(4, Number(overallAxes[0].valueText.split('/')[0]) || 44),
                  hue: '#3d7bff',
                  displayValue: overallAxes[0].valueText,
                  badgeText: overallAxes[0].valueText
                },
                {
                  name: overallAxes[1].label,
                  amount: Math.max(4, Number(overallAxes[1].valueText.split('/')[0]) || 17),
                  hue: '#c86ff0',
                  displayValue: overallAxes[1].valueText,
                  badgeText: overallAxes[1].valueText
                },
                {
                  name: overallAxes[2].label,
                  amount: Math.max(4, Number(overallAxes[2].valueText.split('/')[0]) || 34),
                  hue: '#ffb224',
                  displayValue: overallAxes[2].valueText,
                  badgeText: overallAxes[2].valueText
                },
                {
                  name: overallAxes[3].label,
                  amount: overallAxes[3].danger ? 14 : 12,
                  hue: overallAxes[3].danger ? '#e5484d' : '#38bdf8',
                  displayValue: overallAxes[3].valueText,
                  badgeText: overallAxes[3].valueText
                }
              ] satisfies BudgetDonutCategory[]
            }
          />

          <BudgetDonut
            compact
            depth={18}
            title="QSC 管控四分级"
            totalText={overallAxes[0].valueText}
            items={
              [
                {
                  name: qscSubAxes[1].label,
                  amount: Math.max(3, Number(qscSubAxes[1].valueText.split('/')[0]) || 19),
                  hue: '#3d7bff',
                  displayValue: qscSubAxes[1].valueText,
                  badgeText: qscSubAxes[1].valueText
                },
                {
                  name: qscSubAxes[3].label,
                  amount: Math.max(3, Number(qscSubAxes[3].valueText.split('/')[0]) || 9),
                  hue: '#c86ff0',
                  displayValue: qscSubAxes[3].valueText,
                  badgeText: qscSubAxes[3].valueText
                },
                {
                  name: qscSubAxes[2].label,
                  amount: Math.max(3, Number(qscSubAxes[2].valueText.split('/')[0]) || 8),
                  hue: '#ffb224',
                  displayValue: qscSubAxes[2].valueText,
                  badgeText: qscSubAxes[2].valueText
                },
                {
                  name: qscSubAxes[0].label,
                  amount: Math.max(3, Number(qscSubAxes[0].valueText.split('/')[0]) || 6),
                  hue: '#38bdf8',
                  displayValue: qscSubAxes[0].valueText,
                  badgeText: qscSubAxes[0].valueText
                }
              ] satisfies BudgetDonutCategory[]
            }
          />
        </div>

        {/* 需要整改的地方（逐项独立整改与提交） */}
        {(() => {
          const entryByItemId = new Map<string, PatrolRectifyItemEntry>(
            (selectedWf?.itemRectifications ?? []).map((e) => [e.itemId, e])
          )
          const submittedCount = failedItems.filter((it) => {
            const st = entryByItemId.get(it.id)?.status
            return st === 'submitted' || st === 'approved'
          }).length
          const approvedCount = failedItems.filter(
            (it) => entryByItemId.get(it.id)?.status === 'approved'
          ).length
          const baseSubmitMs = Date.parse(
            (selectedReport.submittedAt || selectedReport.patrolDate).replace(' ', 'T')
          )
          const anchorMs = Number.isFinite(baseSubmitMs) ? baseSubmitMs : Date.now()

          return (
            <div className="ios-card space-y-3 rounded-[20px] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-[13.5px] font-bold text-[var(--ios-ink)]">待整改事项</h4>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                    failedItems.length > 0 && approvedCount === failedItems.length
                      ? 'bg-emerald-500/14 text-emerald-600 dark:text-emerald-300'
                      : failedItems.length > 0 || selectedReport.issues
                        ? 'bg-rose-500/14 text-rose-500'
                        : 'bg-emerald-500/14 text-emerald-500'
                  }`}
                >
                  {failedItems.length > 0
                    ? `已提交 ${submittedCount}/${failedItems.length}`
                    : '无扣分项'}
                </span>
              </div>

              {deadlineMeta ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-[var(--ios-surface-2)] px-3 py-2 text-[11.5px]">
                  <span className="font-medium tabular-nums text-[var(--ios-ink-2)]">
                    整改时限：{deadlineMeta.hoursSummary}
                    {!deadlineMeta.hasMixedHours && formatDeadlineTime(deadlineMeta.deadlineAt)
                      ? `（截止 ${formatDeadlineTime(deadlineMeta.deadlineAt)}）`
                      : ''}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-semibold tabular-nums ${statusPill.cls}`}
                  >
                    {deadlineMeta.hasMixedHours
                      ? `最近截止 · ${deadlineMeta.countdown.label}`
                      : deadlineMeta.countdown.label}
                  </span>
                </div>
              ) : null}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  handlePickPhotos(e.target.files)
                  e.target.value = ''
                }}
              />

              {failedItems.length > 0 ? (
                <div className="space-y-3">
                  {failedItems.map((item, idx) => {
                    const entry = entryByItemId.get(item.id)
                    const itemStatus: PatrolRectifyItemStatus = entry?.status ?? 'pending'
                    const itemHours =
                      typeof item.rectifyHours === 'number' ? item.rectifyHours : 48
                    const itemDeadlineIso =
                      entry?.deadlineAt ||
                      new Date(anchorMs + (itemHours <= 0 ? 2 : itemHours) * 3600 * 1000).toISOString()
                    const itemCountdown = formatDeadlineCountdown(itemDeadlineIso)
                    const pill = itemStatusPill(
                      itemStatus,
                      itemHours,
                      itemCountdown.label,
                      itemCountdown.overdue
                    )
                    const draft = itemDrafts[item.id] ?? { note: '', photos: [] }

                    return (
                      <div
                        key={item.id}
                        className="space-y-2.5 rounded-[16px] bg-[var(--ios-surface-2)]/70 p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[var(--ios-ink-3)]">
                            {String(idx + 1).padStart(2, '0')} · {item.group}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${pill.cls}`}>
                              {pill.text}
                            </span>
                            <span className="rounded-full bg-rose-500/14 px-2 py-0.5 font-mono text-[10.5px] font-bold tabular-nums text-rose-500">
                              {item.group.includes('企业红线')
                                ? '红线违规'
                                : item.selectedScore !== undefined
                                  ? `${item.selectedScore}分`
                                  : '异常'}
                            </span>
                          </div>
                        </div>

                        <p className="text-[13.5px] font-semibold text-[var(--ios-ink)]">
                          {item.title}
                        </p>

                        {item.note ? (
                          <p className="text-[12px] leading-relaxed text-rose-500/90 dark:text-rose-300">
                            巡检问题：{item.note}
                          </p>
                        ) : null}

                        {item.rectifyPhotoGuide?.trim() ? (
                          <p className="rounded-xl bg-[var(--primary,#4f46e5)]/10 px-2.5 py-1.5 text-[11.5px] leading-relaxed text-[var(--primary,#4f46e5)]">
                            拍照指引：{item.rectifyPhotoGuide.trim()}
                          </p>
                        ) : null}

                        {item.photos && item.photos.length > 0 ? (
                          <div className="space-y-1">
                            <div className="text-[10.5px] font-semibold text-[var(--ios-ink-3)]">
                              督导现场照
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {item.photos.map((src, pIdx) => (
                                <button
                                  key={pIdx}
                                  type="button"
                                  onClick={() => setLightboxPhoto(src)}
                                  className="h-14 w-14 overflow-hidden rounded-[10px] bg-[var(--ios-surface)]"
                                >
                                  <img
                                    src={src}
                                    alt={`督导现场照 ${pIdx + 1}`}
                                    className="h-full w-full object-cover"
                                  />
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : null}

                        {itemStatus === 'rejected' && entry?.reviewNote ? (
                          <div className="rounded-[12px] bg-rose-500/12 px-3 py-2 text-[11.5px] leading-relaxed text-rose-600 dark:text-rose-300">
                            督导退回：{entry.reviewNote}
                          </div>
                        ) : null}

                        {itemStatus === 'approved' ? (
                          <div className="space-y-2 rounded-[12px] bg-emerald-500/10 p-2.5">
                            <div className="text-[11.5px] font-semibold text-emerald-600 dark:text-emerald-300">
                              已由 {entry?.reviewedBy ?? '督导'} 确认通过
                            </div>
                            {entry?.storeNote ? (
                              <p className="whitespace-pre-wrap text-[12px] leading-relaxed text-[var(--ios-ink-2)]">
                                {entry.storeNote}
                              </p>
                            ) : null}
                            {entry?.storePhotos && entry.storePhotos.length > 0 ? (
                              <div className="grid grid-cols-4 gap-1.5">
                                {entry.storePhotos.map((src, pIdx) => (
                                  <button
                                    key={pIdx}
                                    type="button"
                                    onClick={() => setLightboxPhoto(src)}
                                    className="aspect-square overflow-hidden rounded-[10px] bg-[var(--ios-surface)]"
                                  >
                                    <img src={src} alt={`整改凭证 ${pIdx + 1}`} className="h-full w-full object-cover" />
                                  </button>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <div className="space-y-2 border-t border-[var(--ios-border)] pt-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-[var(--ios-ink-3)]">
                                整改照片（{draft.photos.length}/4）
                              </span>
                              {draft.photos.length < 4 ? (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCameraTargetItemId(item.id)
                                      setCameraOpen(true)
                                    }}
                                    className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--primary,#4f46e5)]/14 px-2.5 text-[11px] font-semibold text-[var(--primary,#4f46e5)] active:scale-95"
                                  >
                                    <Ico name="camera" size={11} />
                                    <span>现场拍照</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setUploadTargetItemId(item.id)
                                      fileInputRef.current?.click()
                                    }}
                                    className="inline-flex h-7 items-center rounded-full bg-[var(--ios-surface)] px-2.5 text-[11px] font-semibold text-[var(--ios-ink)] active:scale-95"
                                  >
                                    相册上传
                                  </button>
                                </div>
                              ) : null}
                            </div>

                            {draft.photos.length > 0 ? (
                              <div className="grid grid-cols-4 gap-1.5">
                                {draft.photos.map((src, pIdx) => (
                                  <div
                                    key={pIdx}
                                    className="relative aspect-square overflow-hidden rounded-[10px] bg-[var(--ios-surface)]"
                                  >
                                    <img
                                      src={src}
                                      alt={`整改凭证 ${pIdx + 1}`}
                                      onClick={() => setLightboxPhoto(src)}
                                      className="h-full w-full object-cover"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setItemDrafts((prev) => ({
                                          ...prev,
                                          [item.id]: {
                                            note: prev[item.id]?.note ?? '',
                                            photos: (prev[item.id]?.photos ?? []).filter(
                                              (_, i) => i !== pIdx
                                            )
                                          }
                                        }))
                                      }
                                      aria-label="删除照片"
                                      className="absolute right-1 top-1 grid h-4.5 w-4.5 place-items-center rounded-full bg-black/65 text-[10px] text-white"
                                    >
                                      ×
                                    </button>
                                  </div>
                                ))}
                              </div>
                            ) : null}

                            <button
                              type="button"
                              onClick={() => handleSubmitItemRectify(item)}
                              className="h-9 w-full rounded-[12px] bg-[var(--primary,#4f46e5)] text-[12.5px] font-bold text-white transition active:scale-[0.985]"
                            >
                              {itemStatus === 'submitted' ? '更新本项整改' : '提交本项整改'}
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              ) : selectedReport.issues?.trim() ? (
                <div className="space-y-1.5">
                  {selectedReport.issues
                    .split(/\r?\n/)
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .map((line, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2 text-[12.5px] leading-relaxed text-rose-500/90 dark:text-rose-300"
                      >
                        <span className="mt-[2px] shrink-0 font-mono text-[11px] font-semibold tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="min-w-0 flex-1 whitespace-pre-line">{line}</span>
                      </div>
                    ))}
                </div>
              ) : (
                <p className="py-2 text-[12.5px] text-[var(--ios-ink-3)]">
                  本次巡检各项均达标，无需整改。
                </p>
              )}
            </div>
          )
        })()}

        {/* 兜底：无明细项仅有文字问题清单时保留整单提交 */}
        {failedItems.length === 0 && needsRectify && deadlineMeta ? (
          <div className="ios-card space-y-3 rounded-[20px] p-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-[13.5px] font-bold text-[var(--ios-ink)]">整改回传与提交</h4>
              <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${statusPill.cls}`}>
                {statusPill.text}
              </span>
            </div>
            {deadlineMeta.effStatus === 'approved' ? (
              <div className="rounded-[14px] bg-emerald-500/12 px-3 py-2 text-[12px] font-semibold text-emerald-600 dark:text-emerald-300">
                已由 {selectedWf?.reviewedBy ?? '督导'} 确认整改完成
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[var(--ios-ink)]">
                    整改凭证照片（{rectifyPhotos.length}/4）
                  </span>
                  {rectifyPhotos.length < 4 ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCameraTargetItemId(null)
                          setCameraOpen(true)
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--primary,#4f46e5)]/14 px-3 text-[11.5px] font-semibold text-[var(--primary,#4f46e5)] active:scale-95"
                      >
                        <Ico name="camera" size={12} />
                        <span>现场拍照</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUploadTargetItemId(null)
                          fileInputRef.current?.click()
                        }}
                        className="inline-flex h-8 items-center rounded-full bg-[var(--ios-surface-2)] px-3 text-[11.5px] font-semibold text-[var(--ios-ink)] active:scale-95"
                      >
                        相册上传
                      </button>
                    </div>
                  ) : null}
                </div>
                {rectifyPhotos.length > 0 ? (
                  <div className="grid grid-cols-4 gap-2">
                    {rectifyPhotos.map((src, idx) => (
                      <div key={idx} className="relative aspect-square overflow-hidden rounded-[12px] bg-[var(--ios-surface-2)]">
                        <img
                          src={src}
                          alt={`整改凭证 ${idx + 1}`}
                          onClick={() => setLightboxPhoto(src)}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setRectifyPhotos((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="删除照片"
                          className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/65 text-[11px] text-white"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={handleSubmitRectify}
                  className="h-11 w-full rounded-[14px] bg-[var(--primary,#4f46e5)] text-[13.5px] font-bold text-white transition active:scale-[0.985]"
                >
                  {deadlineMeta.effStatus === 'submitted' ? '更新整改提交' : '提交整改'}
                </button>
              </>
            )}
          </div>
        ) : null}

        {/* 现场照片（仅展示未在待整改项内出现过的合规项照片与独立附件，并标注所属检查项） */}
        {(() => {
          const failedIdSet = new Set(failedItems.map((c) => c.id))
          const passingItemPhotos = (selectedReport.checklist ?? [])
            .filter((c) => !failedIdSet.has(c.id))
            .flatMap((c) =>
              (c.photos ?? []).map((src) => ({
                src,
                label: c.title
              }))
            )
          const allItemPhotoSet = new Set(
            (selectedReport.checklist ?? []).flatMap((c) => c.photos ?? [])
          )
          const standalonePhotos = selectedReport.photos.filter(
            (src) => !allItemPhotoSet.has(src)
          )
          const totalCount = passingItemPhotos.length + standalonePhotos.length
          if (totalCount === 0) return null

          return (
            <div className="ios-card space-y-2.5 rounded-[20px] p-4">
              <div className="flex items-center justify-between">
                <h4 className="text-[13.5px] font-bold text-[var(--ios-ink)]">巡检现场照片</h4>
                <span className="font-mono text-[11px] tabular-nums text-[var(--ios-ink-3)]">
                  {totalCount} 张
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {passingItemPhotos.map((entry, idx) => (
                  <button
                    key={`pass-${idx}`}
                    type="button"
                    onClick={() => setLightboxPhoto(entry.src)}
                    className="space-y-1 text-left"
                  >
                    <div className="aspect-square overflow-hidden rounded-[12px] bg-[var(--ios-surface-2)]">
                      <img
                        src={entry.src}
                        alt={entry.label}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <p className="truncate text-[10.5px] text-[var(--ios-ink-3)]">
                      {entry.label}
                    </p>
                  </button>
                ))}
                {standalonePhotos.map((src, idx) => (
                  <button
                    key={`extra-${idx}`}
                    type="button"
                    onClick={() => setLightboxPhoto(src)}
                    className="aspect-square overflow-hidden rounded-[12px] bg-[var(--ios-surface-2)]"
                  >
                    <img
                      src={src}
                      alt={`现场附件 ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          )
        })()}

        <WatermarkCameraModal
          open={cameraOpen}
          brandName={BRAND_WATERMARK_NAME}
          storeName={selectedReport.storeName}
          onCapture={(dataUrl) => {
            if (cameraTargetItemId) {
              setItemDrafts((prev) => {
                const cur = prev[cameraTargetItemId] ?? { note: '', photos: [] }
                if (cur.photos.length >= 4) return prev
                return {
                  ...prev,
                  [cameraTargetItemId]: { ...cur, photos: [...cur.photos, dataUrl] }
                }
              })
            } else {
              setRectifyPhotos((prev) => (prev.length >= 4 ? prev : [...prev, dataUrl]))
            }
            setCameraOpen(false)
            setCameraTargetItemId(null)
          }}
          onClose={() => {
            setCameraOpen(false)
            setCameraTargetItemId(null)
          }}
        />
      </div>
    )
  }

  return (
    <div className="space-y-3.5 pt-1 pb-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-9 items-center gap-1 rounded-full bg-[var(--ios-surface)] px-3 text-[12.5px] font-semibold text-[var(--ios-ink)] transition active:scale-95"
        >
          <Ico name="chevron-left" size={14} />
          <span>返回</span>
        </button>
        <span className="truncate text-[14.5px] font-bold text-[var(--ios-ink)]">巡检报告</span>
        <span className="font-mono text-[11.5px] tabular-nums text-[var(--ios-ink-3)]">
          {reports.length} 份
        </span>
      </div>

      {pendingBossRatings.length > 0 && onOpenBossRating ? (
        <div className="space-y-2">
          {pendingBossRatings.map((item) => (
            <button
              key={item.reportId}
              type="button"
              onClick={() => onOpenBossRating(item)}
              className="ios-card flex w-full items-center justify-between gap-3 rounded-[18px] bg-amber-500/10 px-4 py-3 text-left transition active:scale-[0.985]"
            >
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-bold text-[var(--ios-ink)]">
                  待评督导：{item.inspectorName}
                </p>
                <p className="mt-0.5 truncate text-[11.5px] text-[var(--ios-ink-2)]">
                  {item.kind === 'opening' ? '开业指导 · 5份报告已签字' : '线下巡检 · 已签字'} · {item.patrolDate}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-amber-500 px-3 py-1 text-[11.5px] font-semibold text-white">
                去评分
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {reports.length === 0 ? (
        <div className="ios-card rounded-[20px] px-5 py-12 text-center text-[13px] text-[var(--ios-ink-3)]">
          暂无督导提交的线下巡检报告
        </div>
      ) : (
        <div className="space-y-2.5">
          {reports.map((rep) => {
            const failedCount = (rep.checklist ?? []).filter(
              (c) => !c.passed && !c.notApplicable
            ).length
            const score = rep.score ?? 0
            const wf = rectifyByReportId.get(rep.id)
            const hasRectify = failedCount > 0 || Boolean(rep.issues?.trim()) || Boolean(wf)
            const meta = hasRectify ? deriveDeadlineMeta(rep, wf) : null
            const badge = meta ? rectifyStatusBadge(meta.effStatus, meta.countdown.label) : null
            const submittedItemCnt = (wf?.itemRectifications ?? []).filter(
              (e) => e.status === 'submitted' || e.status === 'approved'
            ).length
            const canAct = meta && (meta.effStatus === 'pending' || meta.effStatus === 'overdue_pending_audit')
            return (
              <button
                key={rep.id}
                type="button"
                onClick={() => setSelectedId(rep.id)}
                className="ios-card block w-full space-y-2 rounded-[20px] p-4 text-left transition active:scale-[0.985]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-[14.5px] font-bold text-[var(--ios-ink)]">
                        {rep.storeName}
                      </p>
                      <SupervisorRatingBadge
                        rating={rep.supervisorRating}
                        comment={rep.supervisorRatingComment}
                        ratedBy={rep.supervisorRatedBy}
                        ratedAt={rep.supervisorRatedAt}
                        inspectorName={rep.inspectorName}
                        compact
                      />
                    </div>
                    <p className="mt-0.5 text-[11.5px] tabular-nums text-[var(--ios-ink-3)]">
                      督导：{rep.inspectorName} · {rep.patrolDate}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[12.5px] font-bold tabular-nums ${
                      score >= 90
                        ? 'bg-emerald-500/14 text-emerald-500'
                        : score >= 80
                          ? 'bg-amber-500/14 text-amber-500'
                          : 'bg-rose-500/14 text-rose-500'
                    }`}
                  >
                    {score} 分
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--ios-ink-2)]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span>
                      {failedCount > 0
                        ? submittedItemCnt > 0
                          ? `已改 ${submittedItemCnt}/${failedCount} 项`
                          : `待整改 ${failedCount} 项`
                        : '全项达标'}
                    </span>
                    {badge ? (
                      <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${badge.cls}`}>
                        {badge.text}
                      </span>
                    ) : null}
                  </div>
                  <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--primary,#4f46e5)]">
                    <span>{canAct ? '去整改' : '查看整改与详情'}</span>
                    <Ico name="chevron-right" size={13} />
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

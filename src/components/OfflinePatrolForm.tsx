import { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import {
  formatWatermarkTimestamp,
  WatermarkCameraModal
} from '@/components/patrol/WatermarkCameraModal'
import { QSC_CATEGORIES, type QscCategoryKey } from '@/data/offline-qsc-items'
import { isSpecialDishVisibleForStore, usePatrolConfig } from '@/data/patrol-config'
import type { PatrolChecklistItem } from '@/data/patrol-reports'
import { SPRING_PILL } from '@/lib/motion'

export type OfflinePatrolTab =
  | 'qsc'
  | 'storage'
  | 'food_safety'
  | 'redline'
  | 'ledger'
  | 'food_safety_risk'
  | 'special'

export interface OfflinePatrolSnapshot {
  selectedOppIds: string[]
  opportunitiesText: string
  specialFocus: string
  issuesText: string
  summaryText: string
  score: number
  checklist: PatrolChecklistItem[]
  photos: string[]
}

export interface OfflinePatrolFormProps {
  storeId?: string
  storeName: string
  patrolDate: string
  quickFillSeed?: number
  onSnapshotChange: (snapshot: OfflinePatrolSnapshot) => void
}

interface UnifiedCheckItem {
  id: string
  section: OfflinePatrolTab
  sectionLabel: string
  subCategory?: QscCategoryKey
  subCategoryLabel?: string
  name: string
  standard: string
  requirePhoto: boolean
  photoCount: number
  scoreOptions: number[]
  allowNotApplicable: boolean
  rectifyHours: number
  rectifyPhotoGuide?: string
}

interface ItemEntryState {
  selectedScore?: number
  notApplicable?: boolean
  /** 企业红线专用：是否触发违规（任意一项违规整份巡检总分归零） */
  redlineViolated?: boolean
  /** 纯对错不计分项（scoreOptions 全为 0）专用：是否判定为错 */
  pureFailed?: boolean
  note: string
  photos: string[]
}

const BRAND_WATERMARK_NAME = '云阿蛮'

function defaultScoreOf(options: number[]): number | undefined {
  if (options.length === 0) return undefined
  const positives = options.filter((v) => v > 0)
  if (positives.length > 0) return Math.max(...positives)
  if (options.includes(0)) return 0
  return options[0]
}

function formatScoreBtn(v: number): string {
  return v > 0 ? `+${v}分` : `${v}分`
}

function selectedScoreBtnClass(v: number): string {
  if (v < 0) return 'bg-rose-500 text-white'
  if (v === 0) return 'bg-rose-500 text-white'
  if (v >= 3) return 'bg-violet-500 text-white'
  if (v >= 2) return 'bg-amber-500 text-white'
  return 'bg-emerald-500 text-white'
}

function makeDemoWatermarkPhoto(storeName: string, label: string): string {
  if (typeof document === 'undefined') return ''
  const canvas = document.createElement('canvas')
  canvas.width = 720
  canvas.height = 540
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  const grad = ctx.createLinearGradient(0, 0, 720, 540)
  grad.addColorStop(0, '#1e293b')
  grad.addColorStop(1, '#334155')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 720, 540)

  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  ctx.font = '700 28px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(label, 360, 240)
  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif'
  ctx.fillText('现场巡检演示照片', 360, 282)

  /* 右下角品牌 + 门店 + 时间水印 */
  const ts = formatWatermarkTimestamp()
  const boxW = 310
  const boxH = 92
  const boxX = 720 - 20 - boxW
  const boxY = 540 - 20 - boxH
  ctx.fillStyle = 'rgba(12, 12, 16, 0.66)'
  ctx.beginPath()
  ctx.roundRect(boxX, boxY, boxW, boxH, 12)
  ctx.fill()

  ctx.textAlign = 'right'
  ctx.fillStyle = '#FFFFFF'
  ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif'
  ctx.fillText(BRAND_WATERMARK_NAME, boxX + boxW - 14, boxY + 28)
  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  ctx.font = '500 15px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif'
  ctx.fillText(storeName, boxX + boxW - 14, boxY + 54)
  ctx.fillStyle = 'rgba(255,255,255,0.82)'
  ctx.font = '500 14px monospace'
  ctx.fillText(ts, boxX + boxW - 14, boxY + 78)

  try {
    return canvas.toDataURL('image/jpeg', 0.8)
  } catch {
    return ''
  }
}

export function OfflinePatrolForm({
  storeId,
  storeName,
  patrolDate,
  quickFillSeed = 0,
  onSnapshotChange
}: OfflinePatrolFormProps) {
  const patrolConfig = usePatrolConfig()
  const showSpecialTab = isSpecialDishVisibleForStore(patrolConfig, storeId, storeName)

  const [activeTab, setActiveTab] = useState<OfflinePatrolTab>('qsc')
  const [qscCategory, setQscCategory] = useState<QscCategoryKey>('brand')
  const [keyword, setKeyword] = useState('')
  const [entries, setEntries] = useState<Record<string, ItemEntryState>>({})
  const [cameraTarget, setCameraTarget] = useState<{
    itemId: string
    replaceIndex?: number
  } | null>(null)

  useEffect(() => {
    if (!showSpecialTab && activeTab === 'special') {
      setActiveTab('qsc')
    }
  }, [showSpecialTab, activeTab])

  const qscCategories = useMemo(
    () =>
      patrolConfig.offlineQscCategories.length > 0
        ? patrolConfig.offlineQscCategories
        : QSC_CATEGORIES,
    [patrolConfig.offlineQscCategories]
  )

  useEffect(() => {
    if (!qscCategories.some((c) => c.key === qscCategory) && qscCategories[0]) {
      setQscCategory(qscCategories[0].key)
    }
  }, [qscCategories, qscCategory])

  const tabs = useMemo<Array<{ key: OfflinePatrolTab; label: string }>>(() => {
    const base: Array<{ key: OfflinePatrolTab; label: string }> = [
      { key: 'qsc', label: 'QSC管控' },
      { key: 'storage', label: '储存规范' },
      { key: 'food_safety', label: '食安管理' },
      { key: 'redline', label: '企业红线' },
      { key: 'ledger', label: '台账' },
      { key: 'food_safety_risk', label: '食安风险' }
    ]
    if (showSpecialTab) {
      base.push({ key: 'special', label: '专项重点' })
    }
    return base
  }, [showSpecialTab])

  /* 统一汇总所有板块检查项（与巡店后台配置实时同步） */
  const allItems = useMemo<UnifiedCheckItem[]>(() => {
    const list: UnifiedCheckItem[] = []
    const catLabelMap = new Map(qscCategories.map((c) => [c.key, c.label]))

    for (const item of patrolConfig.offlineQscItems) {
      const scores = item.scoreOptions && item.scoreOptions.length > 0 ? item.scoreOptions : [1, 0]
      list.push({
        id: item.id,
        section: 'qsc',
        sectionLabel: 'QSC管控',
        subCategory: item.category,
        subCategoryLabel: catLabelMap.get(item.category) ?? item.categoryLabel,
        name: item.title,
        standard: item.standard || item.title,
        requirePhoto: Boolean(item.requirePhoto ?? item.needPhoto),
        photoCount: item.photoCount ?? 1,
        scoreOptions: scores,
        allowNotApplicable: item.allowNotApplicable ?? true,
        rectifyHours: item.rectifyHours ?? 48
      })
    }

    for (const item of patrolConfig.offlineStorage) {
      const scores = item.scoreOptions && item.scoreOptions.length > 0 ? item.scoreOptions : [1, 0]
      list.push({
        id: item.id,
        section: 'storage',
        sectionLabel: '储存规范',
        name: item.group,
        standard: item.title,
        requirePhoto: Boolean(item.requirePhoto),
        photoCount: item.photoCount ?? 1,
        scoreOptions: scores,
        allowNotApplicable: item.allowNotApplicable ?? true,
        rectifyHours: item.rectifyHours ?? 48
      })
    }

    for (const item of patrolConfig.offlineFoodSafety) {
      const scores = item.scoreOptions && item.scoreOptions.length > 0 ? item.scoreOptions : [1, 0]
      list.push({
        id: item.id,
        section: 'food_safety',
        sectionLabel: '食安管理',
        name: item.group,
        standard: item.title,
        requirePhoto: Boolean(item.requirePhoto),
        photoCount: item.photoCount ?? 1,
        scoreOptions: scores,
        allowNotApplicable: item.allowNotApplicable ?? true,
        rectifyHours: item.rectifyHours ?? 48
      })
    }

    for (const item of patrolConfig.offlineRedline) {
      const scores = item.scoreOptions && item.scoreOptions.length > 0 ? item.scoreOptions : [0]
      list.push({
        id: item.id,
        section: 'redline',
        sectionLabel: '企业红线',
        name: item.group,
        standard: item.title,
        requirePhoto: Boolean(item.requirePhoto),
        photoCount: item.photoCount ?? 1,
        scoreOptions: scores,
        allowNotApplicable: item.allowNotApplicable ?? true,
        rectifyHours: item.rectifyHours ?? 24,
        rectifyPhotoGuide: item.rectifyPhotoGuide
      })
    }

    for (const item of patrolConfig.offlineLedger) {
      const scores = item.scoreOptions && item.scoreOptions.length > 0 ? item.scoreOptions : [1, 0]
      list.push({
        id: item.id,
        section: 'ledger',
        sectionLabel: '台账',
        name: item.group,
        standard: item.title,
        requirePhoto: Boolean(item.requirePhoto),
        photoCount: item.photoCount ?? 1,
        scoreOptions: scores,
        allowNotApplicable: item.allowNotApplicable ?? true,
        rectifyHours: item.rectifyHours ?? 48
      })
    }

    for (const item of patrolConfig.offlineFoodSafetyRisk) {
      const scores = item.scoreOptions && item.scoreOptions.length > 0 ? item.scoreOptions : [1, 0]
      list.push({
        id: item.id,
        section: 'food_safety_risk',
        sectionLabel: '食安风险',
        name: item.group,
        standard: item.title,
        requirePhoto: Boolean(item.requirePhoto),
        photoCount: item.photoCount ?? 1,
        scoreOptions: scores,
        allowNotApplicable: item.allowNotApplicable ?? true,
        rectifyHours: item.rectifyHours ?? 24
      })
    }

    if (showSpecialTab) {
      for (const dish of patrolConfig.offlineSpecialDishes) {
        const scores =
          dish.scoreOptions && dish.scoreOptions.length > 0 ? dish.scoreOptions : [0, -1, -2]
        list.push({
          id: dish.id,
          section: 'special',
          sectionLabel: '专项重点',
          name: dish.name,
          standard: `核查「${dish.name}」出品标准、口味及现场说明`,
          requirePhoto: Boolean(dish.requirePhoto ?? true),
          photoCount: dish.photoCount ?? 1,
          scoreOptions: scores,
          allowNotApplicable: dish.allowNotApplicable ?? true,
          rectifyHours: 48
        })
      }
    }

    return list
  }, [
    patrolConfig.offlineQscItems,
    patrolConfig.offlineStorage,
    patrolConfig.offlineFoodSafety,
    patrolConfig.offlineRedline,
    patrolConfig.offlineLedger,
    patrolConfig.offlineFoodSafetyRisk,
    patrolConfig.offlineSpecialDishes,
    qscCategories,
    showSpecialTab
  ])

  /* 顶栏「一键填写」触发：自动模拟全表打分、现场异常备注及右下角水印演示照片 */
  useEffect(() => {
    if (!quickFillSeed) return
    const next: Record<string, ItemEntryState> = {}
    let photoBudget = 0
    const issueSamples = [
      '现场核查发现台面边缘有轻微水渍，已通知当班店长现场清理复检。',
      '冷藏区个别物料效期标签字迹模糊，已现场更换新效期贴。',
      '高峰期备料摆盘略慢，已沟通调整动线。'
    ]
    let issueIdx = 0

    for (let i = 0; i < allItems.length; i++) {
      const item = allItems[i]!
      if (item.section === 'redline') {
        next[item.id] = {
          selectedScore: 0,
          notApplicable: false,
          redlineViolated: false,
          note: '',
          photos: []
        }
        continue
      }

      const maxPos = defaultScoreOf(item.scoreOptions)
      const isMockIssue = issueIdx < issueSamples.length && (i === 1 || i === 10 || i === 45)
      const isMockNA = i === 2 && item.allowNotApplicable
      const demoPhotos: string[] = []
      if (item.requirePhoto && !isMockNA && (isMockIssue || photoBudget < 3)) {
        const photo = makeDemoWatermarkPhoto(storeName, item.name)
        if (photo) {
          demoPhotos.push(photo)
          photoBudget += 1
        }
      }

      if (isMockNA) {
        next[item.id] = {
          selectedScore: undefined,
          notApplicable: true,
          redlineViolated: false,
          note: '',
          photos: []
        }
      } else if (isMockIssue) {
        next[item.id] = {
          selectedScore: 0,
          notApplicable: false,
          redlineViolated: false,
          note: issueSamples[issueIdx++]!,
          photos: demoPhotos
        }
      } else {
        next[item.id] = {
          selectedScore: maxPos,
          notApplicable: false,
          redlineViolated: false,
          note: '',
          photos: demoPhotos
        }
      }
    }
    setEntries(next)
  }, [quickFillSeed, allItems, storeName])

  const getEntry = (item: UnifiedCheckItem): ItemEntryState => {
    const existing = entries[item.id]
    if (existing) return existing
    return {
      selectedScore: defaultScoreOf(item.scoreOptions),
      notApplicable: false,
      redlineViolated: false,
      note: '',
      photos: []
    }
  }

  const updateEntry = (item: UnifiedCheckItem, patch: Partial<ItemEntryState>) => {
    setEntries((prev) => {
      const curr = prev[item.id] ?? {
        selectedScore: defaultScoreOf(item.scoreOptions),
        notApplicable: false,
        redlineViolated: false,
        note: '',
        photos: []
      }
      return { ...prev, [item.id]: { ...curr, ...patch } }
    })
  }

  const redlineViolationCount = useMemo(() => {
    let count = 0
    for (const item of allItems) {
      if (item.section !== 'redline') continue
      const st = entries[item.id]
      if (!st || st.notApplicable) continue
      if (st.redlineViolated || (st.selectedScore !== undefined && st.selectedScore < 0)) {
        count += 1
      }
    }
    return count
  }, [allItems, entries])

  /* 实时计算总分、问题清单与快照并同步给提交弹窗（企业红线任意一项违规则总分直接归零） */
  useEffect(() => {
    let rawScore = 0
    let violatedRedlineCount = 0
    const issueLines: string[] = []
    const specialLines: string[] = []
    const allPhotos: string[] = []
    const checklist: PatrolChecklistItem[] = []

    for (const item of allItems) {
      const st = entries[item.id] ?? {
        selectedScore: defaultScoreOf(item.scoreOptions),
        notApplicable: false,
        redlineViolated: false,
        note: '',
        photos: []
      }
      const maxPos = Math.max(0, ...item.scoreOptions.filter((v) => v > 0))
      const scoreVal = st.notApplicable ? 0 : (st.selectedScore ?? 0)
      if (item.section !== 'special' && item.section !== 'redline') {
        rawScore += scoreVal
      }
      const isRedlineHit =
        item.section === 'redline' &&
        !st.notApplicable &&
        (Boolean(st.redlineViolated) || scoreVal < 0)
      if (isRedlineHit) {
        violatedRedlineCount += 1
      }

      const isPurePassFail =
        item.section !== 'redline' &&
        item.scoreOptions.length > 0 &&
        item.scoreOptions.every((v) => v === 0)

      const isFailed =
        isRedlineHit ||
        (!st.notApplicable &&
          item.section !== 'redline' &&
          (isPurePassFail
            ? Boolean(st.pureFailed)
            : (maxPos > 0 && scoreVal < maxPos) || scoreVal < 0))

      if (isRedlineHit) {
        issueLines.push(
          `[企业红线 · 违规归零] ${item.name}${st.note.trim() ? `：${st.note.trim()}` : ''}`
        )
      } else if (isFailed) {
        issueLines.push(
          `[${item.sectionLabel}] ${item.name}（${scoreVal}分）${st.note.trim() ? `：${st.note.trim()}` : ''}`
        )
      }
      if (item.section === 'special' && (st.note.trim() || st.photos.length > 0 || isFailed)) {
        specialLines.push(
          `${item.name}（${st.notApplicable ? '不适用' : `${scoreVal}分`}）${st.note.trim() ? `：${st.note.trim()}` : ''}`
        )
      }
      if (st.photos.length > 0) {
        allPhotos.push(...st.photos)
      }

      checklist.push({
        id: item.id,
        group: item.subCategoryLabel ? `${item.sectionLabel} · ${item.subCategoryLabel}` : item.sectionLabel,
        title: item.name,
        passed: !isFailed,
        note: st.note.trim() || (isRedlineHit ? '触发企业红线违规' : undefined),
        requirePhoto: item.requirePhoto,
        photoCount: item.photoCount,
        rectifyHours: item.rectifyHours,
        ...(item.rectifyPhotoGuide ? { rectifyPhotoGuide: item.rectifyPhotoGuide } : {}),
        scoreOptions: item.scoreOptions,
        selectedScore: st.notApplicable ? undefined : scoreVal,
        allowNotApplicable: item.allowNotApplicable,
        notApplicable: st.notApplicable,
        photos: st.photos.length > 0 ? [...st.photos] : undefined
      })
    }

    const totalScore = violatedRedlineCount > 0 ? 0 : rawScore

    const summaryText =
      violatedRedlineCount > 0
        ? `${storeName} 线下巡检触发 ${violatedRedlineCount} 项企业红线违规，综合得分已归零（0 分）。`
        : issueLines.length === 0
          ? `${storeName} 线下巡检完成（${patrolDate}），综合得分 ${totalScore} 分，全项达标。`
          : `${storeName} 线下巡检完成（${patrolDate}），综合得分 ${totalScore} 分，发现 ${issueLines.length} 项待整改。`

    onSnapshotChange({
      selectedOppIds: [],
      opportunitiesText: '',
      specialFocus: specialLines.join('\n'),
      issuesText: issueLines.join('\n'),
      summaryText,
      score: totalScore,
      checklist,
      photos: allPhotos
    })
  }, [allItems, entries, storeName, patrolDate, onSnapshotChange])

  const visibleItems = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return allItems.filter((item) => {
      if (item.section !== activeTab) return false
      if (activeTab === 'qsc' && item.subCategory !== qscCategory) return false
      if (!q) return true
      return (
        item.name.toLowerCase().includes(q) ||
        item.standard.toLowerCase().includes(q)
      )
    })
  }, [allItems, activeTab, qscCategory, keyword])

  const handlePhotoCaptured = (dataUrl: string) => {
    if (!cameraTarget) return
    const item = allItems.find((i) => i.id === cameraTarget.itemId)
    if (!item) return
    const st = getEntry(item)
    const nextPhotos = [...st.photos]
    if (
      cameraTarget.replaceIndex !== undefined &&
      cameraTarget.replaceIndex >= 0 &&
      cameraTarget.replaceIndex < nextPhotos.length
    ) {
      nextPhotos[cameraTarget.replaceIndex] = dataUrl
    } else if (nextPhotos.length < item.photoCount) {
      nextPhotos.push(dataUrl)
    }
    updateEntry(item, { photos: nextPhotos })
  }

  return (
    <div className="space-y-3.5">
      {/* 顶部 4 大板块分段导航（与巡店后台 100% 同源，命中指定下发门店时追加专项重点） */}
      <div
        role="tablist"
        aria-label="线下巡检板块"
        className={`grid gap-1 rounded-[15px] bg-[var(--ios-surface-2,var(--neutral-3))] p-1 ${
          tabs.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
        }`}
      >
        {tabs.map((t) => {
          const active = activeTab === t.key
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveTab(t.key)
                setKeyword('')
              }}
              className={`relative rounded-[11px] py-2 text-[12px] font-semibold transition-colors ${
                active
                  ? 'text-white'
                  : 'text-[var(--ios-ink-2,var(--min-ink-2))]'
              }`}
            >
              {active ? (
                <motion.span
                  layoutId="mobile-offline-section-pill"
                  transition={SPRING_PILL}
                  className="absolute inset-0 rounded-[11px] bg-[var(--primary,#4f46e5)]"
                />
              ) : null}
              <span className="relative z-10">{t.label}</span>
            </button>
          )
        })}
      </div>

      {/* 子分类切换（与巡检后台配置的 QSC 二级分类实时同步） */}
      {activeTab === 'qsc' ? (
        <div className="flex flex-wrap gap-1.5">
          {qscCategories.map((cat) => {
            const active = qscCategory === cat.key
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setQscCategory(cat.key)}
                className={`rounded-[12px] px-3 py-2 text-center text-[12px] font-semibold transition active:scale-95 ${
                  active
                    ? 'bg-[var(--primary,#4f46e5)]/14 text-[var(--primary,#4f46e5)]'
                    : 'bg-[var(--ios-surface,var(--surface))] text-[var(--ios-ink-2,var(--min-ink-2))]'
                }`}
              >
                {cat.label}
              </button>
            )
          })}
        </div>
      ) : null}

      {/* 轻量搜索框 */}
      <div className="relative">
        <Ico
          name="search"
          size={14}
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[var(--ios-ink-3,var(--min-ink-3))]"
        />
        <input
          type="text"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="搜索检查项或标准细则…"
          className="h-9.5 w-full rounded-[13px] bg-[var(--ios-surface,var(--surface))] pr-8 pl-9 text-[12.5px] text-[var(--ios-ink,var(--min-ink))] placeholder:text-[var(--ios-ink-3,var(--min-ink-3))] focus:outline-none focus:ring-2 focus:ring-[var(--primary,#4f46e5)]/25"
        />
        {keyword ? (
          <button
            type="button"
            onClick={() => setKeyword('')}
            className="absolute top-1/2 right-3 -translate-y-1/2 text-[14px] text-[var(--ios-ink-3,var(--min-ink-3))]"
          >
            ×
          </button>
        ) : null}
      </div>

      {/* 触发企业红线时的总分归零告警条（仅真正触发违规时展示） */}
      {redlineViolationCount > 0 ? (
        <div className="flex items-center justify-between gap-2 rounded-[14px] bg-rose-500/14 px-3.5 py-2.5 text-[12px] font-semibold text-rose-500 dark:text-rose-300">
          <span>已触发 {redlineViolationCount} 项企业红线违规，本次巡检总分已归零</span>
          <span className="shrink-0 rounded-full bg-rose-500 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-white">
            0 分
          </span>
        </div>
      ) : null}

      {/* 检查项卡片列表：检查项名称 + 评分按钮 + 默认淡色显示细则的输入框 + 现场水印拍照 */}
      <div className="space-y-3">
        {visibleItems.length === 0 ? (
          <div className="ios-card rounded-[20px] py-10 text-center text-[12.5px] text-[var(--ios-ink-3,var(--min-ink-3))]">
            暂无匹配的检查项
          </div>
        ) : (
          visibleItems.map((item, idx) => {
            const st = getEntry(item)
            return (
              <div
                key={item.id}
                className="ios-card space-y-3 rounded-[20px] p-4"
              >
                {/* 第一行：序号 + 检查项名称 + 拍照进度 */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-baseline gap-2">
                    <span className="shrink-0 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ios-ink-3,var(--min-ink-3))]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <h4 className="text-[14.5px] leading-[1.45] font-bold text-[var(--ios-ink,var(--min-ink))]">
                      {item.name}
                    </h4>
                  </div>
                  {item.requirePhoto && !st.notApplicable ? (
                    <span
                      className={`shrink-0 font-mono text-[11px] font-semibold tabular-nums ${
                        st.photos.length >= item.photoCount
                          ? 'text-emerald-500'
                          : 'text-[var(--ios-ink-3,var(--min-ink-3))]'
                      }`}
                    >
                      拍照 {st.photos.length}/{item.photoCount}
                    </span>
                  ) : null}
                </div>

                {/* 第二行：评分选择按钮（企业红线为 合规 / 违规归零 / 不适用；其余板块按后台分值配置） */}
                <div className="flex flex-wrap items-center gap-2">
                  {item.section === 'redline' ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          updateEntry(item, {
                            redlineViolated: false,
                            notApplicable: false,
                            selectedScore: 0
                          })
                        }
                        className={`min-h-[34px] rounded-[11px] px-3.5 text-[12.5px] font-semibold transition active:scale-95 ${
                          !st.notApplicable && !st.redlineViolated
                            ? 'bg-emerald-500 text-white'
                            : 'bg-[var(--ios-surface-2,var(--neutral-3))] text-[var(--ios-ink-2,var(--min-ink-2))]'
                        }`}
                      >
                        合规
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateEntry(item, {
                            redlineViolated: true,
                            notApplicable: false,
                            selectedScore: 0
                          })
                        }
                        className={`min-h-[34px] rounded-[11px] px-3.5 text-[12.5px] font-semibold transition active:scale-95 ${
                          !st.notApplicable && st.redlineViolated
                            ? 'bg-rose-500 text-white'
                            : 'bg-[var(--ios-surface-2,var(--neutral-3))] text-[var(--ios-ink-2,var(--min-ink-2))]'
                        }`}
                      >
                        违规归零
                      </button>
                    </>
                  ) : item.scoreOptions.length > 0 && item.scoreOptions.every((v) => v === 0) ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          updateEntry(item, {
                            pureFailed: false,
                            notApplicable: false,
                            selectedScore: 0
                          })
                        }
                        className={`min-h-[34px] min-w-[54px] rounded-[11px] px-3.5 text-[12.5px] font-semibold transition active:scale-95 ${
                          !st.notApplicable && !st.pureFailed
                            ? 'bg-emerald-500 text-white'
                            : 'bg-[var(--ios-surface-2,var(--neutral-3))] text-[var(--ios-ink-2,var(--min-ink-2))]'
                        }`}
                      >
                        对
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateEntry(item, {
                            pureFailed: true,
                            notApplicable: false,
                            selectedScore: 0
                          })
                        }
                        className={`min-h-[34px] min-w-[54px] rounded-[11px] px-3.5 text-[12.5px] font-semibold transition active:scale-95 ${
                          !st.notApplicable && st.pureFailed
                            ? 'bg-rose-500 text-white'
                            : 'bg-[var(--ios-surface-2,var(--neutral-3))] text-[var(--ios-ink-2,var(--min-ink-2))]'
                        }`}
                      >
                        错
                      </button>
                    </>
                  ) : (
                    item.scoreOptions.map((val) => {
                      const selected = !st.notApplicable && st.selectedScore === val
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() =>
                            updateEntry(item, { selectedScore: val, notApplicable: false })
                          }
                          className={`min-h-[34px] min-w-[54px] rounded-[11px] px-3 font-mono text-[12.5px] font-bold tabular-nums transition active:scale-95 ${
                            selected
                              ? selectedScoreBtnClass(val)
                              : 'bg-[var(--ios-surface-2,var(--neutral-3))] text-[var(--ios-ink-2,var(--min-ink-2))]'
                          }`}
                        >
                          {formatScoreBtn(val)}
                        </button>
                      )
                    })
                  )}
                  {item.allowNotApplicable ? (
                    <button
                      type="button"
                      onClick={() =>
                        updateEntry(item, {
                          notApplicable: true,
                          redlineViolated: false,
                          selectedScore: undefined
                        })
                      }
                      className={`min-h-[34px] rounded-[11px] px-3 text-[12.5px] font-semibold transition active:scale-95 ${
                        st.notApplicable
                          ? 'bg-[var(--ios-ink,var(--min-ink))] text-[var(--ios-bg,var(--surface))]'
                          : 'bg-[var(--ios-surface-2,var(--neutral-3))] text-[var(--ios-ink-2,var(--min-ink-2))]'
                      }`}
                    >
                      不适用
                    </button>
                  ) : null}
                </div>

                {/* 第三行：检查标准/细则默认淡色显示在输入框中，编辑输入后自动替换 */}
                <textarea
                  rows={Math.min(4, Math.max(2, Math.ceil(item.standard.length / 26)))}
                  value={st.note}
                  onChange={(e) => updateEntry(item, { note: e.target.value })}
                  placeholder={item.standard}
                  className="w-full resize-none rounded-[12px] bg-[var(--ios-surface-2,var(--neutral-3))]/75 px-3 py-2.5 text-[13px] leading-[1.55] text-[var(--ios-ink,var(--min-ink))] placeholder:text-[var(--ios-ink-3,var(--min-ink-3))]/75 focus:outline-none focus:ring-2 focus:ring-[var(--primary,#4f46e5)]/30"
                />

                {/* 第四行：强制现场水印拍照（选不适用时自动免拍，支持重拍修改与删除） */}
                {item.requirePhoto && !st.notApplicable ? (
                  <div className="grid grid-cols-3 gap-2">
                    {st.photos.map((src, pIdx) => (
                      <div
                        key={pIdx}
                        className="relative aspect-square overflow-hidden rounded-[13px] bg-[var(--ios-surface-2,var(--neutral-3))]"
                      >
                        <img
                          src={src}
                          alt={`${item.name} 照片 ${pIdx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/60 px-1.5 py-1 text-[10.5px] font-semibold text-white">
                          <button
                            type="button"
                            onClick={() =>
                              setCameraTarget({ itemId: item.id, replaceIndex: pIdx })
                            }
                            className="px-1 active:opacity-70"
                          >
                            重拍
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateEntry(item, {
                                photos: st.photos.filter((_, i) => i !== pIdx)
                              })
                            }
                            className="px-1 text-rose-300 active:opacity-70"
                          >
                            删除
                          </button>
                        </div>
                      </div>
                    ))}
                    {st.photos.length < item.photoCount ? (
                      <button
                        type="button"
                        onClick={() => setCameraTarget({ itemId: item.id })}
                        className="flex aspect-square flex-col items-center justify-center gap-1 rounded-[13px] border border-dashed border-[var(--ios-border,var(--neutral-7))] bg-[var(--ios-surface-2,var(--neutral-3))]/55 text-[var(--ios-ink-2,var(--min-ink-2))] transition active:scale-95"
                      >
                        <Ico name="camera" size={20} />
                        <span className="text-[11px] font-semibold">现场拍照</span>
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )
          })
        )}
      </div>

      {/* 现场水印相机弹窗 */}
      <WatermarkCameraModal
        open={Boolean(cameraTarget)}
        brandName={BRAND_WATERMARK_NAME}
        storeName={storeName}
        onCapture={handlePhotoCaptured}
        onClose={() => setCameraTarget(null)}
      />
    </div>
  )
}

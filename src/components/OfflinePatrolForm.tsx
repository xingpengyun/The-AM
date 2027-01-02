import { useEffect, useMemo, useRef, useState } from 'react'
import Ico from '@/components/Ico'
import { resolveItemSubCategory } from '@/components/patrol/SelfCheckConfigEditor'
import {
  formatPreviousDeductionBadge,
  PreviousPatrolDeductionsCard,
  usePreviousOfflineDeductions,
  type PreviousDeductionItem
} from '@/components/patrol/PreviousPatrolDeductionsCard'
import {
  formatWatermarkTimestamp,
  WatermarkCameraModal
} from '@/components/patrol/WatermarkCameraModal'
import type { QscCategoryDef } from '@/data/offline-qsc-items'
import {
  DEFAULT_OFFLINE_MAJOR_CATEGORIES,
  DIRECT_SUB_CATEGORY,
  isSpecialDishVisibleForStore,
  usePatrolConfig
} from '@/data/patrol-config'
import {
  loadOfflinePatrolDraft,
  saveOfflinePatrolDraft
} from '@/data/patrol-drafts'
import {
  getActiveFocusTasksForStore,
  usePatrolFocusTasks,
  type PatrolFocusTask
} from '@/data/patrol-focus-tasks'
import type { PatrolChecklistItem } from '@/data/patrol-reports'

export type OfflinePatrolTab = string

export interface OfflinePatrolSnapshot {
  selectedOppIds: string[]
  opportunitiesText: string
  specialFocus: string
  issuesText: string
  summaryText: string
  score: number
  checklist: PatrolChecklistItem[]
  photos: string[]
  missingPhotoItems: Array<{ id: string; name: string }>
  missingNoteItems: Array<{ id: string; name: string }>
  answeredCount: number
}

export interface OfflinePatrolFormProps {
  storeId?: string
  storeName: string
  storeRegion?: string
  patrolDate: string
  quickFillSeed?: number
  focusItemTarget?: { id: string; reason?: 'photo' | 'note'; nonce: number } | null
  onSnapshotChange: (snapshot: OfflinePatrolSnapshot) => void
}

interface UnifiedCheckItem {
  id: string
  section: OfflinePatrolTab
  sectionLabel: string
  subCategory?: string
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
  /** 企业红线显式选择结果（未选时保持 undefined） */
  redlineResult?: 'pass' | 'fail'
  /** 纯对错不计分项（scoreOptions 全为 0）显式选择结果（未选时保持 undefined） */
  pureResult?: 'pass' | 'fail'
  note: string
  photos: string[]
}

const EMPTY_ENTRY: ItemEntryState = {
  selectedScore: undefined,
  notApplicable: false,
  redlineViolated: false,
  redlineResult: undefined,
  pureResult: undefined,
  note: '',
  photos: []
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
  storeRegion,
  patrolDate,
  quickFillSeed = 0,
  focusItemTarget = null,
  onSnapshotChange
}: OfflinePatrolFormProps) {
  const patrolConfig = usePatrolConfig()
  const showSpecialTab = isSpecialDishVisibleForStore(patrolConfig, storeId, storeName)
  const prevDeductions = usePreviousOfflineDeductions(storeId, storeName)
  const allFocusTasks = usePatrolFocusTasks()
  const storeFocusTasks = useMemo(
    () =>
      getActiveFocusTasksForStore(allFocusTasks, {
        name: storeName,
        region: storeRegion
      }),
    [allFocusTasks, storeName, storeRegion]
  )
  const focusTaskByItemId = useMemo(() => {
    const map = new Map<string, PatrolFocusTask>()
    for (const ft of storeFocusTasks) {
      if (ft.itemId) map.set(ft.itemId, ft)
    }
    return map
  }, [storeFocusTasks])
  const focusTaskByTitle = useMemo(() => {
    const map = new Map<string, PatrolFocusTask>()
    for (const ft of storeFocusTasks) {
      map.set(ft.itemTitle.trim(), ft)
    }
    return map
  }, [storeFocusTasks])

  const [keyword, setKeyword] = useState('')
  const [onlyPreviousLost, setOnlyPreviousLost] = useState(false)
  const [entries, setEntries] = useState<Record<string, ItemEntryState>>(
    () => loadOfflinePatrolDraft(storeId, storeName, patrolDate) ?? {}
  )
  const [cameraTarget, setCameraTarget] = useState<{
    itemId: string
    replaceIndex?: number
  } | null>(null)
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null)
  const [highlightedReason, setHighlightedReason] = useState<'photo' | 'note' | 'previous'>('photo')
  const draftKeyRef = useRef(`${storeId ?? ''}|${storeName}|${patrolDate}`)
  const skipNextSaveRef = useRef(false)

  /* 提交校验缺照片时自动清空搜索过滤、平滑滚到对应检查项并持续高亮直到补拍或设为不适用 */
  useEffect(() => {
    if (!focusItemTarget?.id) return
    const targetId = focusItemTarget.id
    setKeyword('')
    setOnlyPreviousLost(false)
    setHighlightedReason(focusItemTarget.reason ?? 'photo')
    setHighlightedItemId(targetId)
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        document
          .getElementById(`offline-patrol-item-${targetId}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 60)
    }
  }, [focusItemTarget])

  /* 切换门店或日期时读取对应草稿 */
  useEffect(() => {
    const nextKey = `${storeId ?? ''}|${storeName}|${patrolDate}`
    if (draftKeyRef.current !== nextKey) {
      draftKeyRef.current = nextKey
      skipNextSaveRef.current = true
      setOnlyPreviousLost(false)
      setEntries(loadOfflinePatrolDraft(storeId, storeName, patrolDate) ?? {})
    }
  }, [storeId, storeName, patrolDate])

  /* 填写过程实时暂存，防止误退或刷新丢失 */
  useEffect(() => {
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false
      return
    }
    const currKey = `${storeId ?? ''}|${storeName}|${patrolDate}`
    if (draftKeyRef.current !== currKey) return
    saveOfflinePatrolDraft(storeId, storeName, patrolDate, entries)
  }, [storeId, storeName, patrolDate, entries])

  const offlineMajors = useMemo<QscCategoryDef[]>(
    () =>
      patrolConfig.offlineMajorCategories?.length > 0
        ? patrolConfig.offlineMajorCategories
        : DEFAULT_OFFLINE_MAJOR_CATEGORIES,
    [patrolConfig.offlineMajorCategories]
  )

  const tabs = useMemo<Array<{ key: OfflinePatrolTab; label: string }>>(() => {
    const base = offlineMajors.map((m) => ({ key: m.key, label: m.label }))
    if (showSpecialTab) {
      base.push({ key: 'special', label: '专项重点' })
    }
    return base
  }, [offlineMajors, showSpecialTab])

  const qscCategories = patrolConfig.offlineQscCategories

  /* 统一汇总所有板块检查项（与巡店后台配置实时同步） */
  const allItems = useMemo<UnifiedCheckItem[]>(() => {
    const list: UnifiedCheckItem[] = []
    const catLabelMap = new Map(qscCategories.map((c) => [c.key, c.label]))

    for (const major of offlineMajors) {
      if (major.key === 'qsc') {
        for (const item of patrolConfig.offlineQscItems) {
          const scores =
            item.scoreOptions && item.scoreOptions.length > 0 ? item.scoreOptions : [1, 0]
          const isDirect = !item.category || item.category === DIRECT_SUB_CATEGORY
          list.push({
            id: item.id,
            section: 'qsc',
            sectionLabel: major.label,
            subCategory:
              qscCategories.length > 0
                ? isDirect
                  ? DIRECT_SUB_CATEGORY
                  : item.category
                : undefined,
            subCategoryLabel:
              qscCategories.length > 0 && !isDirect
                ? (catLabelMap.get(item.category) ?? item.categoryLabel)
                : undefined,
            name: item.title,
            standard: item.standard || item.title,
            requirePhoto: Boolean(item.requirePhoto ?? item.needPhoto),
            photoCount: item.photoCount ?? 1,
            scoreOptions: scores,
            allowNotApplicable: item.allowNotApplicable ?? true,
            rectifyHours: item.rectifyHours ?? 48
          })
        }
        continue
      }

      const rawList =
        major.key === 'storage'
          ? patrolConfig.offlineStorage
          : major.key === 'food_safety'
            ? patrolConfig.offlineFoodSafety
            : major.key === 'redline'
              ? patrolConfig.offlineRedline
              : major.key === 'ledger'
                ? patrolConfig.offlineLedger
                : major.key === 'food_safety_risk'
                  ? patrolConfig.offlineFoodSafetyRisk
                  : (patrolConfig.offlineCustomChecklists?.[major.key] ?? [])

      const subCats = patrolConfig.offlineSubCategories?.[major.key] ?? []
      const subLabelMap = new Map(subCats.map((c) => [c.key, c.label]))
      const isRedline = major.key === 'redline'
      const defaultScores = isRedline ? [0] : [1, 0]
      const defaultHours = isRedline || major.key === 'food_safety_risk' ? 24 : 48

      for (const item of rawList) {
        const scores =
          item.scoreOptions && item.scoreOptions.length > 0 ? item.scoreOptions : defaultScores
        const resolvedSub =
          subCats.length > 0 ? resolveItemSubCategory(item, subCats) : undefined
        const isDirect = resolvedSub === DIRECT_SUB_CATEGORY
        list.push({
          id: item.id,
          section: major.key,
          sectionLabel: major.label,
          subCategory: resolvedSub,
          subCategoryLabel:
            resolvedSub && !isDirect ? subLabelMap.get(resolvedSub) : undefined,
          name: item.group,
          standard: item.title,
          requirePhoto: Boolean(item.requirePhoto),
          photoCount: item.photoCount ?? 1,
          scoreOptions: scores,
          allowNotApplicable: item.allowNotApplicable ?? true,
          rectifyHours: item.rectifyHours ?? defaultHours,
          ...(isRedline && item.rectifyPhotoGuide
            ? { rectifyPhotoGuide: item.rectifyPhotoGuide }
            : {})
        })
      }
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
    offlineMajors,
    patrolConfig.offlineQscItems,
    patrolConfig.offlineStorage,
    patrolConfig.offlineFoodSafety,
    patrolConfig.offlineRedline,
    patrolConfig.offlineLedger,
    patrolConfig.offlineFoodSafetyRisk,
    patrolConfig.offlineCustomChecklists,
    patrolConfig.offlineSubCategories,
    qscCategories,
    showSpecialTab
  ])

  /* 顶栏「一键填写」触发：自动模拟全表打分、现场异常备注及右下角水印演示照片 */
  useEffect(() => {
    if (!quickFillSeed) return
    const next: Record<string, ItemEntryState> = {}
    const sharedDemoPhoto = makeDemoWatermarkPhoto(storeName, '现场核验')
    const issueSamples = [
      '现场核查发现台面边缘有轻微水渍，已通知当班店长现场清理复检。',
      '冷藏区个别物料效期标签字迹模糊，已现场更换新效期贴。',
      '高峰期备料摆盘略慢，已沟通调整动线。'
    ]
    let issueIdx = 0

    for (let i = 0; i < allItems.length; i++) {
      const item = allItems[i]!
      if (item.section === 'redline') {
        const redlinePhotos = item.requirePhoto && sharedDemoPhoto ? [sharedDemoPhoto] : []
        next[item.id] = {
          selectedScore: 0,
          notApplicable: false,
          redlineViolated: false,
          redlineResult: 'pass',
          note: '',
          photos: redlinePhotos
        }
        continue
      }

      const maxPos = defaultScoreOf(item.scoreOptions)
      const isPurePassFail =
        item.scoreOptions.length > 0 && item.scoreOptions.every((v) => v === 0)
      const isMockIssue = issueIdx < issueSamples.length && (i === 1 || i === 10 || i === 45)
      const isMockNA = i === 2 && item.allowNotApplicable
      const demoPhotos: string[] = []
      if (item.requirePhoto && !isMockNA) {
        const photo = isMockIssue
          ? makeDemoWatermarkPhoto(storeName, item.name)
          : sharedDemoPhoto
        if (photo) {
          demoPhotos.push(photo)
        }
      }

      if (isMockNA) {
        next[item.id] = {
          selectedScore: undefined,
          notApplicable: true,
          redlineViolated: false,
          pureResult: undefined,
          note: '',
          photos: []
        }
      } else if (isMockIssue) {
        next[item.id] = {
          selectedScore: 0,
          notApplicable: false,
          redlineViolated: false,
          pureResult: isPurePassFail ? 'fail' : undefined,
          note: issueSamples[issueIdx++]!,
          photos: demoPhotos
        }
      } else {
        next[item.id] = {
          selectedScore: maxPos,
          notApplicable: false,
          redlineViolated: false,
          pureResult: isPurePassFail ? 'pass' : undefined,
          note: '',
          photos: demoPhotos
        }
      }
    }
    setEntries(next)
  }, [quickFillSeed, allItems, storeName])

  const getEntry = (item: UnifiedCheckItem): ItemEntryState => {
    return entries[item.id] ?? EMPTY_ENTRY
  }

  const updateEntry = (item: UnifiedCheckItem, patch: Partial<ItemEntryState>) => {
    setEntries((prev) => {
      const curr = prev[item.id] ?? EMPTY_ENTRY
      return { ...prev, [item.id]: { ...curr, ...patch } }
    })
    if (highlightedItemId === item.id) {
      if (patch.notApplicable || highlightedReason === 'previous') {
        setHighlightedItemId(null)
      } else if (
        highlightedReason === 'note' &&
        patch.note !== undefined &&
        patch.note.trim().length >= 3
      ) {
        setHighlightedItemId(null)
      }
    }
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
    let answeredCount = 0
    const issueLines: string[] = []
    const specialLines: string[] = []
    const allPhotos: string[] = []
    const missingPhotoItems: Array<{ id: string; name: string }> = []
    const missingNoteItems: Array<{ id: string; name: string }> = []
    const checklist: PatrolChecklistItem[] = []

    for (const item of allItems) {
      const st = entries[item.id] ?? EMPTY_ENTRY
      const maxPos = Math.max(0, ...item.scoreOptions.filter((v) => v > 0))
      const scoreVal = st.notApplicable ? 0 : (st.selectedScore ?? 0)
      if (item.section !== 'special' && item.section !== 'redline') {
        rawScore += scoreVal
      }
      const isRedlineHit =
        item.section === 'redline' &&
        !st.notApplicable &&
        (st.redlineResult === 'fail' || Boolean(st.redlineViolated) || scoreVal < 0)
      if (isRedlineHit) {
        violatedRedlineCount += 1
      }

      const isPurePassFail =
        item.section !== 'redline' &&
        item.scoreOptions.length > 0 &&
        item.scoreOptions.every((v) => v === 0)

      const isJudged =
        item.section === 'redline'
          ? st.redlineResult !== undefined
          : isPurePassFail
            ? st.pureResult !== undefined
            : st.selectedScore !== undefined

      if (!st.notApplicable && item.requirePhoto && isJudged && st.photos.length < 1) {
        missingPhotoItems.push({ id: item.id, name: item.name })
      }
      if (isJudged || st.notApplicable || st.note.trim().length > 0 || st.photos.length > 0) {
        answeredCount += 1
      }

      const isFailed =
        isRedlineHit ||
        (!st.notApplicable &&
          item.section !== 'redline' &&
          (isPurePassFail
            ? st.pureResult === 'fail'
            : st.selectedScore !== undefined && ((maxPos > 0 && scoreVal < maxPos) || scoreVal < 0)))

      if (isRedlineHit) {
        issueLines.push(
          `[企业红线 · 违规归零] ${item.name}${st.note.trim() ? `：${st.note.trim()}` : ''}`
        )
      } else if (isFailed) {
        issueLines.push(
          isPurePassFail
            ? `[${item.sectionLabel}] ${item.name}（错）${st.note.trim() ? `：${st.note.trim()}` : ''}`
            : `[${item.sectionLabel}] ${item.name}（${scoreVal}分）${st.note.trim() ? `：${st.note.trim()}` : ''}`
        )
      }
      if (isFailed && st.note.trim().length < 3) {
        missingNoteItems.push({ id: item.id, name: item.name })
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
        selectedScore: st.notApplicable || isPurePassFail ? undefined : st.selectedScore,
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
      photos: allPhotos,
      missingPhotoItems,
      missingNoteItems,
      answeredCount
    })
  }, [allItems, entries, storeName, patrolDate, onSnapshotChange])

  const groupedSections = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    const baseItems =
      onlyPreviousLost && prevDeductions
        ? allItems.filter(
            (item) =>
              prevDeductions.byId.has(item.id) ||
              prevDeductions.byTitle.has(item.name.trim())
          )
        : allItems
    const filtered = !q
      ? baseItems
      : baseItems.filter(
          (item) =>
            item.name.toLowerCase().includes(q) ||
            item.standard.toLowerCase().includes(q) ||
            item.sectionLabel.toLowerCase().includes(q) ||
            (item.subCategoryLabel?.toLowerCase().includes(q) ?? false)
        )

    const out: Array<{
      key: string
      label: string
      subGroups: Array<{
        key: string
        label: string
        items: Array<UnifiedCheckItem & { globalIndex: number }>
      }>
    }> = []

    let seq = 0
    for (const major of tabs) {
      const majorItems = filtered.filter((item) => item.section === major.key)
      if (majorItems.length === 0) continue

      const subDefs =
        major.key === 'qsc'
          ? qscCategories
          : major.key === 'special'
            ? []
            : (patrolConfig.offlineSubCategories?.[major.key] ?? [])

      const subGroups: Array<{
        key: string
        label: string
        items: Array<UnifiedCheckItem & { globalIndex: number }>
      }> = []

      if (subDefs.length === 0) {
        subGroups.push({
          key: `${major.key}__all`,
          label: '',
          items: majorItems.map((it) => ({ ...it, globalIndex: ++seq }))
        })
      } else {
        const directItems = majorItems.filter(
          (it) => !it.subCategory || it.subCategory === DIRECT_SUB_CATEGORY
        )
        const namedGroups: Array<{ key: string; label: string; items: UnifiedCheckItem[] }> = []
        const seenKeys = new Set<string>()
        for (const sub of subDefs) {
          const matched = majorItems.filter((it) => it.subCategory === sub.key)
          if (matched.length > 0) {
            namedGroups.push({ key: sub.key, label: sub.label, items: matched })
            seenKeys.add(sub.key)
          }
        }
        const extraMatched = majorItems.filter(
          (it) =>
            it.subCategory &&
            it.subCategory !== DIRECT_SUB_CATEGORY &&
            !seenKeys.has(it.subCategory)
        )
        for (const it of extraMatched) {
          const fallbackLabel = it.subCategoryLabel || it.subCategory!
          const existing = namedGroups.find((g) => g.key === it.subCategory)
          if (existing) existing.items.push(it)
          else namedGroups.push({ key: it.subCategory!, label: fallbackLabel, items: [it] })
        }

        if (namedGroups.length > 0 && directItems.length > 0) {
          subGroups.push({
            key: `${major.key}__direct`,
            label: '通用',
            items: directItems.map((it) => ({ ...it, globalIndex: ++seq }))
          })
        } else if (directItems.length > 0) {
          subGroups.push({
            key: `${major.key}__direct`,
            label: '',
            items: directItems.map((it) => ({ ...it, globalIndex: ++seq }))
          })
        }
        for (const grp of namedGroups) {
          subGroups.push({
            key: grp.key,
            label: grp.label,
            items: grp.items.map((it) => ({ ...it, globalIndex: ++seq }))
          })
        }
      }

      out.push({ key: major.key, label: major.label, subGroups })
    }

    return out
  }, [allItems, tabs, keyword, qscCategories, patrolConfig.offlineSubCategories, onlyPreviousLost, prevDeductions])

  const handleJumpToPreviousItem = (prevItem: PreviousDeductionItem) => {
    const matched =
      allItems.find((it) => it.id === prevItem.id) ??
      allItems.find((it) => it.name.trim() === prevItem.title.trim())
    if (!matched) return
    setKeyword('')
    setHighlightedReason('previous')
    setHighlightedItemId(matched.id)
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        document
          .getElementById(`offline-patrol-item-${matched.id}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 60)
    }
  }

  const handleJumpToFocusTask = (task: PatrolFocusTask) => {
    const matched =
      (task.itemId ? allItems.find((it) => it.id === task.itemId) : undefined) ??
      allItems.find((it) => it.name.trim() === task.itemTitle.trim())
    if (!matched) return
    setKeyword('')
    setOnlyPreviousLost(false)
    setHighlightedReason('previous')
    setHighlightedItemId(matched.id)
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        document
          .getElementById(`offline-patrol-item-${matched.id}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 60)
    }
  }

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
    if (highlightedItemId === item.id) {
      setHighlightedItemId(null)
    }
  }

  const sectionProgress = useMemo(() => {
    const counts = new Map<string, { done: number; total: number }>()
    let totalDone = 0
    for (const item of allItems) {
      const st = entries[item.id] ?? EMPTY_ENTRY
      const answered = Boolean(
        st.notApplicable ||
          st.selectedScore !== undefined ||
          st.pureResult !== undefined ||
          st.redlineResult !== undefined
      )
      const cur = counts.get(item.section) ?? { done: 0, total: 0 }
      cur.total += 1
      if (answered) {
        cur.done += 1
        totalDone += 1
      }
      counts.set(item.section, cur)
    }
    return { counts, totalDone, total: allItems.length }
  }, [allItems, entries])

  return (
    <div className="space-y-4">
      {/* 紧凑搜索框 + 总进度 */}
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Ico
            name="search"
            size={14}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--ios-ink-3,var(--min-ink-3))]"
          />
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索大类、子分类、检查项或标准…"
            className="h-9.5 w-full rounded-[12px] bg-[var(--ios-surface,var(--surface))] pr-7 pl-8.5 text-[12.5px] text-[var(--ios-ink,var(--min-ink))] placeholder:text-[var(--ios-ink-3,var(--min-ink-3))] focus:outline-none focus:ring-2 focus:ring-[var(--primary,#4f46e5)]/25"
          />
          {keyword ? (
            <button
              type="button"
              onClick={() => setKeyword('')}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[14px] text-[var(--ios-ink-3,var(--min-ink-3))]"
            >
              ×
            </button>
          ) : null}
        </div>
        <span className="shrink-0 whitespace-nowrap rounded-[10px] bg-[var(--ios-surface,var(--surface))] px-2.5 py-2 font-mono text-[11px] font-semibold tabular-nums text-[var(--ios-ink-2,var(--min-ink-2))]">
          {sectionProgress.totalDone}/{sectionProgress.total}
        </span>
      </div>

      {/* 已下发的本次重点巡检任务卡（仅当前门店命中时展示） */}
      {storeFocusTasks.length > 0 ? (
        <section className="ios-card rounded-[18px] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Ico
                name="thumbtack"
                size={13}
                className="shrink-0 text-[var(--primary,#4f46e5)] dark:text-[#9BB0FF]"
              />
              <h4 className="text-[13.5px] font-bold text-[var(--ios-ink,var(--min-ink))]">
                本次重点巡检任务
              </h4>
            </div>
            <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--primary,#4f46e5)]/12 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[var(--primary,#4f46e5)] dark:bg-[#637BFF]/18 dark:text-[#9BB0FF]">
              {storeFocusTasks.length} 项
            </span>
          </div>
          <div className="mt-2.5 space-y-1.5">
            {storeFocusTasks.map((ft) => (
              <button
                key={ft.id}
                type="button"
                onClick={() => handleJumpToFocusTask(ft)}
                className="block w-full rounded-[12px] bg-[var(--primary,#4f46e5)]/[0.08] px-3 py-2 text-left transition active:scale-[0.985] dark:bg-[#637BFF]/14"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13px] font-bold text-[var(--primary,#4f46e5)] dark:text-[#9BB0FF]">
                    重点 · {ft.itemTitle}
                  </span>
                  <span className="shrink-0 text-[10.5px] text-[var(--ios-ink-3,var(--min-ink-3))]">
                    {ft.itemGroup}
                  </span>
                </div>
                {ft.note ? (
                  <p className="mt-1 line-clamp-2 text-[11.5px] leading-[1.45] text-[var(--ios-ink-2,var(--min-ink-2))]">
                    {ft.note}
                  </p>
                ) : null}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* 上次巡检丢分项复查卡（仅该门店存在上次线下巡检丢分项时展示） */}
      {prevDeductions ? (
        <PreviousPatrolDeductionsCard
          info={prevDeductions}
          onlyPreviousActive={onlyPreviousLost}
          onToggleOnlyPrevious={() => setOnlyPreviousLost((v) => !v)}
          onJumpToItem={handleJumpToPreviousItem}
        />
      ) : null}

      {/* 触发企业红线时的总分归零告警条（仅真正触发违规时展示） */}
      {redlineViolationCount > 0 ? (
        <div className="flex items-center justify-between gap-2 rounded-[14px] bg-rose-500/14 px-3.5 py-2.5 text-[12px] font-semibold text-rose-500 dark:text-rose-300">
          <span>已触发 {redlineViolationCount} 项企业红线违规，本次巡检总分已归零</span>
          <span className="shrink-0 rounded-full bg-rose-500 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-white">
            0 分
          </span>
        </div>
      ) : null}

      {/* 从上往下顺序填写：大类标题 + 子分类标题 + 检查项卡片 */}
      <div className="space-y-5">
        {groupedSections.length === 0 ? (
          <div className="ios-card rounded-[18px] py-10 text-center text-[12.5px] text-[var(--ios-ink-3,var(--min-ink-3))]">
            暂无匹配的检查项
          </div>
        ) : (
          groupedSections.map((sec) => {
            const stat = sectionProgress.counts.get(sec.key) ?? { done: 0, total: 0 }
            return (
              <section key={sec.key} className="space-y-3">
                {/* 一级大类标题栏 */}
                <div className="flex items-center justify-between gap-2 border-b border-[var(--ios-border,var(--line-soft))] px-1 pb-2">
                  <h3 className="text-[15.5px] font-bold tracking-tight text-[var(--ios-ink,var(--min-ink))]">
                    {sec.label}
                  </h3>
                  <span className="shrink-0 rounded-full bg-[var(--ios-surface,var(--surface))] px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--ios-ink-2,var(--min-ink-2))]">
                    {stat.done}/{stat.total}
                  </span>
                </div>

                {/* 二级子分类分组 */}
                <div className="space-y-3.5">
                  {sec.subGroups.map((sub) => (
                    <div key={sub.key} className="space-y-2.5">
                      {sub.label ? (
                        <div className="flex items-center justify-between gap-2 px-1 pt-0.5">
                          <span className="text-[12.5px] font-semibold text-[var(--primary,#4f46e5)]">
                            {sub.label}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-[var(--ios-ink-3,var(--min-ink-3))]">
                            {sub.items.length} 项
                          </span>
                        </div>
                      ) : null}

                      <div className="space-y-2.5">
                        {sub.items.map((item) => {
                          const st = getEntry(item)
                          const isPurePassFailItem =
                            item.section !== 'redline' &&
                            item.scoreOptions.length > 0 &&
                            item.scoreOptions.every((v) => v === 0)
                          const isJudged =
                            item.section === 'redline'
                              ? st.redlineResult !== undefined
                              : isPurePassFailItem
                                ? st.pureResult !== undefined
                                : st.selectedScore !== undefined
                          const photoSatisfied = st.photos.length >= 1
                          const photoFull = st.photos.length >= item.photoCount
                          const photoMissing =
                            isJudged && !st.notApplicable && item.requirePhoto && st.photos.length < 1
                          const maxPosItem = item.scoreOptions.length > 0 ? Math.max(...item.scoreOptions) : 0
                          const isRedlineHitItem =
                            item.section === 'redline' &&
                            !st.notApplicable &&
                            (st.redlineResult === 'fail' || Boolean(st.redlineViolated) || (st.selectedScore ?? 0) < 0)
                          const isItemFailed =
                            isRedlineHitItem ||
                            (!st.notApplicable &&
                              item.section !== 'redline' &&
                              (isPurePassFailItem
                                ? st.pureResult === 'fail'
                                : st.selectedScore !== undefined &&
                                  ((maxPosItem > 0 && st.selectedScore < maxPosItem) || st.selectedScore < 0)))
                          const noteMissing = isItemFailed && st.note.trim().length < 3
                          const isHighlighted = highlightedItemId === item.id
                          const prevLost =
                            prevDeductions?.byId.get(item.id) ??
                            prevDeductions?.byTitle.get(item.name.trim())
                          const focusTask =
                            focusTaskByItemId.get(item.id) ??
                            focusTaskByTitle.get(item.name.trim())
                          return (
                            <div
                              key={item.id}
                              id={`offline-patrol-item-${item.id}`}
                              className={`ios-card space-y-2.5 rounded-[18px] p-3.5 transition-all duration-200 ${
                                isHighlighted ? 'patrol-item-highlight' : ''
                              }`}
                            >
                              {/* 第一行：满宽序号 + 检查项标题 */}
                              <div className="flex items-start justify-between gap-2">
                                <h4 className="min-w-0 flex-1 text-[14.5px] leading-[1.45] font-bold text-[var(--ios-ink,var(--min-ink))]">
                                  <span className="mr-1.5 font-mono text-[12px] font-semibold tabular-nums text-[var(--ios-ink-3,var(--min-ink-3))]">
                                    {String(item.globalIndex).padStart(2, '0')}
                                  </span>
                                  {item.name}
                                </h4>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  {focusTask ? (
                                    <span className="whitespace-nowrap rounded-full bg-[var(--primary,#4f46e5)]/14 px-2 py-0.5 text-[10.5px] font-bold text-[var(--primary,#4f46e5)] dark:bg-[#637BFF]/20 dark:text-[#9BB0FF]">
                                      本次重点
                                    </span>
                                  ) : null}
                                  {prevLost ? (
                                    <span className="whitespace-nowrap rounded-full bg-amber-500/14 px-2 py-0.5 text-[10.5px] font-bold text-amber-600 dark:text-amber-300">
                                      上次丢分
                                    </span>
                                  ) : null}
                                  {isHighlighted && highlightedReason !== 'previous' ? (
                                    <span className="whitespace-nowrap rounded-full bg-rose-500 px-2 py-0.5 text-[10.5px] font-bold text-white">
                                      {photoMissing ? '缺照片' : noteMissing ? '至少3字' : '待完善'}
                                    </span>
                                  ) : null}
                                </div>
                              </div>

                {/* 第三行：独立检查标准说明 */}
                {item.standard ? (
                  <p className="whitespace-pre-line text-[12px] leading-[1.55] text-[var(--ios-ink-3,var(--min-ink-3))]">
                    {item.standard}
                  </p>
                ) : null}

                {/* 本次重点巡检要求（仅命中重点下发且填写了说明时展示） */}
                {focusTask?.note ? (
                  <div className="rounded-[11px] bg-[var(--primary,#4f46e5)]/[0.08] px-3 py-2 text-[11.5px] leading-[1.45] text-[var(--primary,#4f46e5)] dark:bg-[#637BFF]/14 dark:text-[#9BB0FF]">
                    <span className="font-semibold">重点要求</span> · {focusTask.note}
                  </div>
                ) : null}

                {/* 上次巡检该项丢分记录（仅上次丢分时展示） */}
                {prevLost ? (
                  <div className="rounded-[11px] bg-amber-500/[0.09] px-3 py-2 text-[11.5px] leading-[1.45] text-amber-700 dark:text-amber-200">
                    <span className="font-mono font-bold tabular-nums">
                      上次 {formatPreviousDeductionBadge(prevLost)}
                    </span>
                    {prevLost.note ? <span> · {prevLost.note}</span> : null}
                  </div>
                ) : null}

                {/* 第四行：评分选择按钮（企业红线为 合规 / 违规归零 / 不适用；其余板块按后台分值配置） */}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {item.section === 'redline' ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          updateEntry(item, {
                            redlineViolated: false,
                            redlineResult: 'pass',
                            notApplicable: false,
                            selectedScore: 0
                          })
                        }
                        className={`h-9 min-w-[58px] rounded-[11px] px-3.5 text-[12.5px] font-semibold transition active:scale-95 ${
                          !st.notApplicable && st.redlineResult === 'pass'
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
                            redlineResult: 'fail',
                            notApplicable: false,
                            selectedScore: 0
                          })
                        }
                        className={`h-9 min-w-[58px] rounded-[11px] px-3.5 text-[12.5px] font-semibold transition active:scale-95 ${
                          !st.notApplicable && st.redlineResult === 'fail'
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
                            pureResult: 'pass',
                            notApplicable: false,
                            selectedScore: 0
                          })
                        }
                        className={`h-9 min-w-[58px] rounded-[11px] px-3.5 text-[12.5px] font-semibold transition active:scale-95 ${
                          !st.notApplicable && st.pureResult === 'pass'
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
                            pureResult: 'fail',
                            notApplicable: false,
                            selectedScore: 0
                          })
                        }
                        className={`h-9 min-w-[58px] rounded-[11px] px-3.5 text-[12.5px] font-semibold transition active:scale-95 ${
                          !st.notApplicable && st.pureResult === 'fail'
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
                          className={`h-9 min-w-[58px] rounded-[11px] px-3 font-mono text-[12.5px] font-bold tabular-nums transition active:scale-95 ${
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
                          redlineResult: undefined,
                          pureResult: undefined,
                          selectedScore: undefined
                        })
                      }
                      className={`h-9 rounded-[11px] px-3 text-[12.5px] font-semibold transition active:scale-95 ${
                        st.notApplicable
                          ? 'bg-[var(--ios-ink,var(--min-ink))] text-[var(--ios-bg,var(--surface))]'
                          : 'bg-[var(--ios-surface-2,var(--neutral-3))] text-[var(--ios-ink-2,var(--min-ink-2))]'
                      }`}
                    >
                      不适用
                    </button>
                  ) : null}
                  {item.requirePhoto && !st.notApplicable ? (
                    <button
                      type="button"
                      disabled={photoFull}
                      onClick={() => {
                        if (!photoFull) setCameraTarget({ itemId: item.id })
                      }}
                      className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[11px] px-3 font-mono text-[12px] font-semibold tabular-nums transition active:scale-95 ${
                        photoSatisfied
                          ? 'bg-emerald-500/14 text-emerald-600 dark:text-emerald-300'
                          : photoMissing
                            ? 'bg-rose-500/14 text-rose-600 dark:text-rose-300'
                            : 'bg-[var(--primary,#4f46e5)]/12 text-[var(--primary,#4f46e5)]'
                      } ${photoFull ? 'cursor-default opacity-90' : ''}`}
                    >
                      <Ico name="camera" size={13} />
                      <span>
                        {photoSatisfied ? '已拍' : photoMissing ? '必拍' : '拍照'} {st.photos.length}/{item.photoCount}
                      </span>
                    </button>
                  ) : null}
                </div>

                {/* 第五行：紧凑现场备注输入（问题项必填至少 3 个字） */}
                <textarea
                  rows={2}
                  value={st.note}
                  onChange={(e) => updateEntry(item, { note: e.target.value })}
                  placeholder={
                    isItemFailed ? '请填写问题描述（至少 3 个字）…' : '补充说明（选填）…'
                  }
                  className={`w-full resize-none rounded-[12px] px-3 py-2 text-[12.5px] leading-[1.5] text-[var(--ios-ink,var(--min-ink))] placeholder:text-[var(--ios-ink-3,var(--min-ink-3))]/75 focus:outline-none focus:ring-2 ${
                    isHighlighted && noteMissing
                      ? 'bg-rose-500/[0.08] ring-1 ring-rose-500/60 focus:ring-rose-500/50'
                      : 'bg-[var(--ios-surface-2,var(--neutral-3))]/75 focus:ring-[var(--primary,#4f46e5)]/30'
                  }`}
                />

                {/* 第六行：仅在已有照片时展示紧凑 4 列缩略图 */}
                {st.photos.length > 0 && !st.notApplicable ? (
                  <div className="grid grid-cols-4 gap-2">
                    {st.photos.map((src, pIdx) => (
                      <div
                        key={pIdx}
                        className="relative aspect-square overflow-hidden rounded-[11px] bg-[var(--ios-surface-2,var(--neutral-3))]"
                      >
                        <img
                          src={src}
                          alt={`${item.name} 照片 ${pIdx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          <button
                            type="button"
                            onClick={() =>
                              setCameraTarget({ itemId: item.id, replaceIndex: pIdx })
                            }
                            className="px-0.5 active:opacity-70"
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
                            className="px-0.5 text-rose-300 active:opacity-70"
                          >
                            删除
                          </button>
                        </div>
                      </div>
                    ))}
                    {item.requirePhoto && st.photos.length < item.photoCount ? (
                      <button
                        type="button"
                        onClick={() => setCameraTarget({ itemId: item.id })}
                        aria-label={`补拍 ${item.name}`}
                        className="flex aspect-square flex-col items-center justify-center gap-0.5 rounded-[11px] bg-[var(--ios-surface-2,var(--neutral-3))]/80 text-[var(--ios-ink-2,var(--min-ink-2))] transition active:scale-95"
                      >
                        <span className="text-[18px] leading-none font-medium">+</span>
                        <span className="font-mono text-[10px] font-semibold tabular-nums">
                          {st.photos.length}/{item.photoCount}
                        </span>
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )
          })}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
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

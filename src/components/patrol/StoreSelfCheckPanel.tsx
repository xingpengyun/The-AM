import { useEffect, useMemo, useRef, useState } from 'react'
import Ico from '@/components/Ico'
import { StorePatrolReportView } from '@/components/patrol/StorePatrolReportView'
import { WatermarkCameraModal } from '@/components/patrol/WatermarkCameraModal'
import {
  buildSelfCheckChecklistFromConfig,
  DEFAULT_SELF_CHECK_MAJOR_CATEGORIES,
  DIRECT_SUB_CATEGORY,
  usePatrolConfig,
  type SelfCheckShift
} from '@/data/patrol-config'
import {
  clearSelfCheckDraft,
  loadSelfCheckDraft,
  saveSelfCheckDraft
} from '@/data/patrol-drafts'
import {
  isSelfCheckReport,
  submitPatrolReport,
  usePatrolReports,
  type PatrolChecklistItem,
  type PatrolReportRecord
} from '@/data/patrol-reports'
import { useStoresStore } from '@/data/stores'
import { getSession } from '@/utils/auth'

export interface StoreSelfCheckPanelProps {
  onBack?: () => void
  onNotice?: (message: string) => void
}

const BRAND_WATERMARK_NAME = '云阿蛮'

function todayIsoDate(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function formatScoreLabel(v: number): string {
  return v > 0 ? `+${v}分` : `${v}分`
}

function isPurePassFailItem(item: PatrolChecklistItem): boolean {
  return Boolean(
    item.scoreOptions &&
      item.scoreOptions.length > 0 &&
      item.scoreOptions.every((v) => v === 0)
  )
}

function hasCustomScoreOptions(item: PatrolChecklistItem): boolean {
  return Boolean(
    item.scoreOptions && item.scoreOptions.length > 0 && !isPurePassFailItem(item)
  )
}

type SelfCheckWorkingItem = PatrolChecklistItem & { judged?: boolean }

function initChecklistForShift(shift: SelfCheckShift): SelfCheckWorkingItem[] {
  return buildSelfCheckChecklistFromConfig(shift).map((item) => ({
    ...item,
    selectedScore: undefined,
    notApplicable: false,
    judged: false,
    photos: []
  }))
}

export function StoreSelfCheckPanel({ onNotice }: StoreSelfCheckPanelProps) {
  const session = getSession()
  const stores = useStoresStore()
  const patrolConfig = usePatrolConfig()
  const allReports = usePatrolReports()

  const [hubView, setHubView] = useState<'hub' | 'self_check' | 'patrol_reports'>('hub')
  const [shift, setShift] = useState<SelfCheckShift>('open')
  const [subTab, setSubTab] = useState<'form' | 'history'>('form')
  const [checklist, setChecklist] = useState<SelfCheckWorkingItem[]>(() =>
    initChecklistForShift('open')
  )
  const [issues, setIssues] = useState('')
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null)

  /* 现场拍照目标：itemId + 可选替换的照片索引（传 index 表示重拍修改，不传表示新增） */
  const [cameraTarget, setCameraTarget] = useState<{
    itemId: string
    replaceIndex?: number
  } | null>(null)
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null)
  const focusChecklistItem = (itemId: string) => {
    setHighlightedItemId(itemId)
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        document
          .getElementById(`selfcheck-item-${itemId}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 60)
    }
  }

  const today = todayIsoDate()

  const targetStore = useMemo(() => {
    const matched =
      stores.find((s) => Boolean(session?.storeName && s.name === session.storeName)) ?? null
    if (matched) {
      return {
        id: matched.id,
        name: matched.name,
        region:
          [matched.province, matched.city].filter(Boolean).join(' · ') || '门店自检'
      }
    }
    return {
      id: `self-${session?.username || 'store'}`,
      name: session?.storeName || '当前门店',
      region: '门店自检'
    }
  }, [stores, session?.storeName, session?.username])

  const loadedDraftKeyRef = useRef<string | null>(null)
  const skipNextSaveRef = useRef(false)

  /* 切换开档 / 收档或后台配置更新时刷新核查清单，并保留已有草稿 */
  useEffect(() => {
    setHighlightedItemId(null)
    const key = `${targetStore.id}|${shift}|${today}`
    const baseList = initChecklistForShift(shift)
    const draft = loadSelfCheckDraft(targetStore.id, shift, today)
    skipNextSaveRef.current = true
    if (draft) {
      setChecklist(
        baseList.map((item) => {
          const saved = draft.items[item.id]
          if (!saved) return item
          const isJudged = Boolean(saved.judged || saved.notApplicable)
          return {
            ...item,
            passed: isJudged ? saved.passed : true,
            judged: isJudged,
            selectedScore: isJudged ? saved.selectedScore : undefined,
            notApplicable: saved.notApplicable,
            note: saved.note,
            photos: saved.photos ? [...saved.photos] : []
          }
        })
      )
      setIssues(draft.issues || '')
    } else {
      setChecklist(baseList)
      setIssues('')
    }
    loadedDraftKeyRef.current = key
  }, [shift, patrolConfig.updatedAt, targetStore.id, today])

  /* 门店自检 / 周清填写实时暂存 */
  useEffect(() => {
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false
      return
    }
    const key = `${targetStore.id}|${shift}|${today}`
    if (loadedDraftKeyRef.current !== key) return
    const items: Record<
      string,
      {
        passed: boolean
        judged?: boolean
        selectedScore?: number
        notApplicable?: boolean
        note?: string
        photos?: string[]
      }
    > = {}
    for (const item of checklist) {
      items[item.id] = {
        passed: item.passed,
        judged: item.judged,
        selectedScore: item.selectedScore,
        notApplicable: item.notApplicable,
        note: item.note,
        photos: item.photos
      }
    }
    saveSelfCheckDraft(targetStore.id, shift, today, { items, issues })
  }, [checklist, issues, targetStore.id, shift, today])

  const mySelfCheckReports = useMemo(
    () =>
      allReports.filter(
        (r) =>
          isSelfCheckReport(r) &&
          (r.storeId === targetStore.id ||
            r.storeName === targetStore.name ||
            (session?.username && r.inspectorUsername === session.username))
      ),
    [allReports, targetStore.id, targetStore.name, session?.username]
  )

  const todayOpenDone = useMemo(
    () =>
      mySelfCheckReports.some(
        (r) => r.patrolDate === today && (r.selfCheckShift === 'open' || !r.selfCheckShift)
      ),
    [mySelfCheckReports, today]
  )

  const currentWeekRange = useMemo(() => {
    const [y, m, d] = today.split('-').map(Number)
    const base = new Date(y || 2026, (m || 1) - 1, d || 1)
    const dow = base.getDay()
    const diffToMon = dow === 0 ? -6 : 1 - dow
    const mon = new Date(base)
    mon.setDate(base.getDate() + diffToMon)
    const sun = new Date(mon)
    sun.setDate(mon.getDate() + 6)
    const fmt = (dt: Date) =>
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
    return { startIso: fmt(mon), endIso: fmt(sun) }
  }, [today])

  const todayCloseDone = useMemo(
    () =>
      mySelfCheckReports.some(
        (r) =>
          r.selfCheckShift === 'close' &&
          r.patrolDate >= currentWeekRange.startIso &&
          r.patrolDate <= currentWeekRange.endIso
      ),
    [mySelfCheckReports, currentWeekRange]
  )

  /* 督导线下/线上巡检提交给本门店的只读报告（排除开店内部筹备与自检；超级管理员预览时若未绑定门店则展示最近报告） */
  const supervisorOfflineReports = useMemo(() => {
    const storeVisible = allReports.filter(
      (r) => !isSelfCheckReport(r) && (r.category === 'offline' || r.category === 'online')
    )
    if (session?.role === 'admin' && !session?.storeName) {
      return storeVisible.slice(0, 20)
    }
    const norm = (v?: string) => (v ?? '').trim().replace(/[（(]/g, '(').replace(/[）)]/g, ')').replace(/\s+/g, '')
    const targetNorm = norm(targetStore.name)
    return storeVisible.filter(
      (r) =>
        (targetStore.id && r.storeId === targetStore.id) ||
        (targetNorm && norm(r.storeName) === targetNorm)
    )
  }, [allReports, session?.role, session?.storeName, targetStore.id, targetStore.name])

  const selectItemScore = (id: string, score: number) => {
    setChecklist((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        const opts = item.scoreOptions && item.scoreOptions.length > 0 ? item.scoreOptions : []
        const maxPos = opts.length > 0 ? Math.max(...opts) : 0
        const isPassed = maxPos > 0 ? score >= maxPos : score >= 0
        const next = {
          ...item,
          selectedScore: score,
          notApplicable: false,
          judged: true,
          passed: isPassed
        }
        if (highlightedItemId === id && (!next.requirePhoto || (next.photos?.length ?? 0) >= 1)) {
          setHighlightedItemId(null)
        }
        return next
      })
    )
  }

  const selectItemNotApplicable = (id: string) => {
    setChecklist((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, notApplicable: true, judged: true, selectedScore: undefined, passed: true }
          : item
      )
    )
    if (highlightedItemId === id) {
      setHighlightedItemId(null)
    }
  }

  const toggleItemPassed = (id: string, passed: boolean) => {
    setChecklist((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        const next = { ...item, passed, judged: true, notApplicable: false }
        if (highlightedItemId === id && (!next.requirePhoto || (next.photos?.length ?? 0) >= 1)) {
          setHighlightedItemId(null)
        }
        return next
      })
    )
  }

  const updateItemNote = (id: string, note: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, note } : item))
    )
  }

  const handlePhotoCaptured = (dataUrl: string) => {
    if (!cameraTarget) return
    const { itemId, replaceIndex } = cameraTarget
    setChecklist((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item
        const curr = [...(item.photos ?? [])]
        if (replaceIndex !== undefined && replaceIndex >= 0 && replaceIndex < curr.length) {
          curr[replaceIndex] = dataUrl
        } else {
          const limit = item.photoCount ?? 1
          if (curr.length < limit) curr.push(dataUrl)
        }
        return { ...item, photos: curr }
      })
    )
    if (highlightedItemId === itemId) {
      setHighlightedItemId(null)
    }
  }

  const removeItemPhoto = (itemId: string, photoIdx: number) => {
    setChecklist((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item
        return {
          ...item,
          photos: (item.photos ?? []).filter((_, i) => i !== photoIdx)
        }
      })
    )
  }

  const hasCustomScores = checklist.some(hasCustomScoreOptions)

  const totalScore = useMemo(() => {
    if (hasCustomScores) {
      return checklist.reduce(
        (sum, item) => sum + (item.notApplicable ? 0 : (item.selectedScore ?? 0)),
        0
      )
    }
    const judgedApplicable = checklist.filter((i) => !i.notApplicable && i.judged)
    if (judgedApplicable.length === 0) return 0
    const passed = judgedApplicable.filter((i) => i.passed).length
    return Math.round((passed / judgedApplicable.length) * 100)
  }, [checklist, hasCustomScores])

  const groupedChecklistSections = useMemo(() => {
    const tabKey = shift === 'close' ? 'self_close' : 'self_open'
    const rawMajors = patrolConfig.selfCheckMajorCategories?.[tabKey] ?? []
    const majors =
      rawMajors.length > 0 ? rawMajors : DEFAULT_SELF_CHECK_MAJOR_CATEGORIES[tabKey]
    const subMap = patrolConfig.selfCheckSubCategories?.[tabKey] ?? {}

    const resolveMajor = (item: PatrolChecklistItem): string => {
      if (item.majorCategory && majors.some((m) => m.key === item.majorCategory)) {
        return item.majorCategory
      }
      if (item.subCategory) {
        for (const m of majors) {
          if ((subMap[m.key] ?? []).some((c) => c.key === item.subCategory)) {
            return m.key
          }
        }
      }
      return majors[0]?.key ?? ''
    }

    type IndexedEntry = { item: SelfCheckWorkingItem; idx: number }
    const clusterByGroup = (entries: IndexedEntry[]) => {
      const clusters: Array<{ group: string; entries: IndexedEntry[] }> = []
      const map = new Map<string, IndexedEntry[]>()
      for (const entry of entries) {
        const key = entry.item.group
        const bucket = map.get(key)
        if (bucket) {
          bucket.push(entry)
        } else {
          const next = [entry]
          map.set(key, next)
          clusters.push({ group: key, entries: next })
        }
      }
      return clusters
    }

    const majorBuckets = new Map<string, IndexedEntry[]>()
    checklist.forEach((item, idx) => {
      const mk = resolveMajor(item)
      const list = majorBuckets.get(mk)
      if (list) list.push({ item, idx })
      else majorBuckets.set(mk, [{ item, idx }])
    })

    const sections: Array<{
      key: string
      label: string
      subSections: Array<{
        key: string
        label: string | null
        clusters: Array<{ group: string; entries: IndexedEntry[] }>
      }>
    }> = []

    for (const major of majors) {
      const entries = majorBuckets.get(major.key)
      if (!entries || entries.length === 0) continue
      const subCats = subMap[major.key] ?? []
      if (subCats.length === 0) {
        sections.push({
          key: major.key,
          label: major.label,
          subSections: [{ key: `${major.key}__flat`, label: null, clusters: clusterByGroup(entries) }]
        })
      } else {
        const directEntries: IndexedEntry[] = []
        const subBuckets = new Map<string, IndexedEntry[]>()
        for (const entry of entries) {
          if (entry.item.subCategory === DIRECT_SUB_CATEGORY) {
            directEntries.push(entry)
            continue
          }
          const match =
            entry.item.subCategory && subCats.some((c) => c.key === entry.item.subCategory)
              ? entry.item.subCategory
              : subCats[0].key
          const list = subBuckets.get(match)
          if (list) list.push(entry)
          else subBuckets.set(match, [entry])
        }
        const subSections: Array<{
          key: string
          label: string | null
          clusters: Array<{ group: string; entries: IndexedEntry[] }>
        }> = []
        if (directEntries.length > 0) {
          subSections.push({
            key: `${major.key}__direct`,
            label: null,
            clusters: clusterByGroup(directEntries)
          })
        }
        for (const cat of subCats) {
          const subEntries = subBuckets.get(cat.key)
          if (!subEntries || subEntries.length === 0) continue
          subSections.push({
            key: `${major.key}__${cat.key}`,
            label: cat.label,
            clusters: clusterByGroup(subEntries)
          })
        }
        sections.push({
          key: major.key,
          label: major.label,
          subSections
        })
      }
    }

    /* 按最终展示顺序（大类 → 子分类 → 分组）连续重新编号，避免序号跳跃错乱 */
    let displaySeq = 0
    for (const sec of sections) {
      for (const sub of sec.subSections) {
        for (const cluster of sub.clusters) {
          for (const entry of cluster.entries) {
            entry.idx = displaySeq++
          }
        }
      }
    }

    return sections
  }, [checklist, patrolConfig.selfCheckMajorCategories, patrolConfig.selfCheckSubCategories, shift])

  const handleSubmit = () => {
    for (const item of checklist) {
      if (item.notApplicable) continue
      if (!item.judged) {
        focusChecklistItem(item.id)
        onNotice?.(`请先为「${item.group}」选择结果`)
        return
      }
      if (hasCustomScoreOptions(item) && item.selectedScore === undefined) {
        focusChecklistItem(item.id)
        onNotice?.(`请为「${item.group}」选择打分`)
        return
      }
      if (item.requirePhoto) {
        const maxCount = item.photoCount ?? 1
        const actualCount = item.photos?.length ?? 0
        if (actualCount < 1) {
          focusChecklistItem(item.id)
          onNotice?.(`「${item.group}」至少需拍摄 1 张现场照片（最多 ${maxCount} 张）`)
          return
        }
      }
    }

    const allPhotos = checklist.flatMap((i) => i.photos ?? [])
    const total = checklist.length
    const passedCount = checklist.filter((i) => i.passed).length
    const shiftLabel = shift === 'open' ? '每日自检' : '周清'
    const roleLabel = session?.externalRole || '店长'
    const inspectorLabel = `${session?.displayName || roleLabel} · ${roleLabel}`

    clearSelfCheckDraft(targetStore.id, shift, today)

    submitPatrolReport({
      category: 'offline',
      storeId: targetStore.id,
      storeName: targetStore.name,
      region: targetStore.region,
      inspectorName: inspectorLabel,
      inspectorUsername: session?.username,
      patrolDate: today,
      checkInType: 'none_required',
      score: totalScore,
      summary: `${shiftLabel} · 得分 ${totalScore > 0 && hasCustomScores ? `+${totalScore}` : totalScore} 分（${passedCount}/${total} 项合格${allPhotos.length > 0 ? ` · ${allPhotos.length} 张现场照` : ''}）`,
      issues: issues.trim() || undefined,
      checklist: checklist.map(({ judged: _judged, ...rest }) => ({
        ...rest,
        photos: rest.photos ? [...rest.photos] : undefined
      })),
      isSelfCheck: true,
      selfCheckShift: shift,
      photos: allPhotos
    })

    setHighlightedItemId(null)
    onNotice?.(`${targetStore.name} ${shiftLabel}已提交`)
    setChecklist(initChecklistForShift(shift))
    setIssues('')
    setSubTab('history')
  }

  if (hubView === 'patrol_reports') {
    return (
      <StorePatrolReportView
        reports={supervisorOfflineReports}
        onBack={() => setHubView('hub')}
      />
    )
  }

  if (hubView === 'hub') {
    const latestReport = supervisorOfflineReports[0]
    return (
      <div className="space-y-3.5 pt-1 pb-4">
        {/* 门店头卡 */}
        <div className="ios-card rounded-[20px] p-4">
          <div className="min-w-0">
            <p className="truncate text-[16px] font-bold text-[var(--ios-ink)]">
              {targetStore.name}
            </p>
            <p className="mt-0.5 truncate text-[11.5px] tabular-nums text-[var(--ios-ink-3)]">
              {targetStore.region} · {today}
            </p>
          </div>
        </div>

        {/* 入口一：门店自检（每日自检表 + 周清） */}
        <button
          type="button"
          onClick={() => setHubView('self_check')}
          className="ios-card flex w-full items-center justify-between gap-3 rounded-[22px] p-4 text-left transition active:scale-[0.985]"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[var(--primary,#4f46e5)]/14 text-[var(--primary,#4f46e5)]">
              <Ico name="clipboard" size={20} />
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-[var(--ios-ink)]">门店自检</p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                    todayOpenDone
                      ? 'bg-emerald-500/14 text-emerald-500'
                      : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-3)]'
                  }`}
                >
                  今日自检{todayOpenDone ? '已交' : '未交'}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                    todayCloseDone
                      ? 'bg-emerald-500/14 text-emerald-500'
                      : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-3)]'
                  }`}
                >
                  本周周清{todayCloseDone ? '已交' : '未交'}
                </span>
              </div>
            </div>
          </div>
          <Ico name="chevron-right" size={16} className="shrink-0 text-[var(--ios-ink-3)]" />
        </button>

        {/* 入口二：督导巡检报告（只读 + 维度图 + 整改项） */}
        <button
          type="button"
          onClick={() => setHubView('patrol_reports')}
          className="ios-card flex w-full items-center justify-between gap-3 rounded-[22px] p-4 text-left transition active:scale-[0.985]"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-emerald-500/14 text-emerald-500">
              <Ico name="file" size={20} />
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-[var(--ios-ink)]">巡检报告</p>
              <p className="mt-1 truncate text-[11.5px] tabular-nums text-[var(--ios-ink-3)]">
                {latestReport
                  ? `最新 ${latestReport.score ?? 0} 分 · 共 ${supervisorOfflineReports.length} 份`
                  : '暂无督导线下巡检报告'}
              </p>
            </div>
          </div>
          <Ico name="chevron-right" size={16} className="shrink-0 text-[var(--ios-ink-3)]" />
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-3.5 pt-1 pb-4">
      {/* 顶栏 */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setHubView('hub')}
          className="inline-flex h-9 items-center gap-1 rounded-full bg-[var(--ios-surface)] px-3 text-[12.5px] font-semibold text-[var(--ios-ink)] transition active:scale-95"
        >
          <Ico name="chevron-left" size={14} />
          <span>返回</span>
        </button>
        <span className="truncate text-[14.5px] font-bold text-[var(--ios-ink)]">门店自检</span>
        <button
          type="button"
          onClick={() => setSubTab((t) => (t === 'form' ? 'history' : 'form'))}
          className={`inline-flex h-9 items-center gap-1 rounded-full px-3 text-[12px] font-semibold transition active:scale-95 ${
            subTab === 'history'
              ? 'bg-[var(--primary,#4f46e5)] text-white'
              : 'bg-[var(--ios-surface)] text-[var(--ios-ink-2)]'
          }`}
        >
          <span>{subTab === 'history' ? '去填报' : `记录 ${mySelfCheckReports.length}`}</span>
        </button>
      </div>

      {/* 门店信息与今日开收档状态 */}
      <div className="ios-card rounded-[20px] p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[15.5px] font-bold text-[var(--ios-ink)]">
              {targetStore.name}
            </p>
            <p className="mt-0.5 truncate text-[11.5px] tabular-nums text-[var(--ios-ink-3)]">
              {targetStore.region} · {today}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                  todayOpenDone
                    ? 'bg-emerald-500/14 text-emerald-600 dark:text-emerald-400'
                    : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-3)]'
                }`}
              >
                自检{todayOpenDone ? '已交' : '未交'}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                  todayCloseDone
                    ? 'bg-emerald-500/14 text-emerald-600 dark:text-emerald-400'
                    : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-3)]'
                }`}
              >
                周清{todayCloseDone ? '已交' : '未交'}
              </span>
          </div>
        </div>
      </div>

      {subTab === 'form' ? (
        <>
          {/* 自检表（每日） / 周清（每周日截止）分段器（纯 CSS 滑块锁死容器坐标，防止下拉刷新脱节） */}
          <div
            role="tablist"
            aria-label="自检类型切换"
            className="relative grid grid-cols-2 rounded-[15px] bg-[var(--ios-surface-2)] p-1"
          >
            <span
              aria-hidden="true"
              style={{
                width: 'calc((100% - 8px) / 2)',
                transform: `translate3d(${shift === 'close' ? '100%' : '0%'}, 0, 0)`
              }}
              className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-[11px] bg-[var(--primary,#4f46e5)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
            />
            {(
              [
                { key: 'open', label: '自检表 · 每日' },
                { key: 'close', label: '周清 · 周日截止' }
              ] as const
            ).map((opt) => {
              const active = shift === opt.key
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setShift(opt.key)}
                  className={`relative z-10 rounded-[11px] py-2 text-[13px] font-semibold transition-colors ${
                    active ? 'text-white' : 'text-[var(--ios-ink-2)]'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>

          {/* 逐项核查清单（一级分类 → 可选二级子分类 → 检查项聚合卡片） */}
          <div className="space-y-4">
            {groupedChecklistSections.map((sec) => {
              const showMajorHeader =
                groupedChecklistSections.length > 1 ||
                sec.subSections.some((s) => s.label !== null)
              const renderItemControls = (
                item: SelfCheckWorkingItem,
                idx: number,
                insideGroupCard: boolean
              ) => {
                const hasScores = hasCustomScoreOptions(item)
                const needPhoto = Boolean(item.requirePhoto)
                const requiredPhotoCount = item.photoCount ?? 1
                const itemPhotos = item.photos ?? []
                const photoSatisfied = itemPhotos.length >= 1
                const photoFull = itemPhotos.length >= requiredPhotoCount
                const photoMissing = Boolean(item.judged) && !item.notApplicable && needPhoto && !photoSatisfied

                const isHighlighted = highlightedItemId === item.id
                const highlightTag = isHighlighted
                  ? !item.judged
                    ? '待选择'
                    : photoMissing
                      ? '缺照片'
                      : '待完善'
                  : null
                return (
                  <div
                    key={item.id}
                    id={`selfcheck-item-${item.id}`}
                    className={
                      insideGroupCard
                        ? `space-y-2.5 py-3.5 transition-all duration-200 first:pt-2 last:pb-0 ${
                            isHighlighted ? '-mx-2 rounded-[14px] px-2.5 patrol-item-highlight-inline' : ''
                          }`
                        : `ios-card space-y-2.5 rounded-[18px] p-3.5 transition-all duration-200 ${
                            isHighlighted ? 'patrol-item-highlight' : ''
                          }`
                    }
                  >
                    {/* 第一行：主标题（序号 + 检查项名称粗体突出；聚合卡片内仅显示序号） */}
                    {insideGroupCard ? (
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-1 items-start gap-1.5">
                          <span className="mt-0.5 shrink-0 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ios-ink-3)]">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <p className="min-w-0 flex-1 whitespace-pre-line text-[12.5px] leading-[1.55] font-normal text-[var(--ios-ink-3)]">
                            {item.title}
                          </p>
                        </div>
                        {highlightTag ? (
                          <span className="shrink-0 whitespace-nowrap rounded-full bg-rose-500 px-2 py-0.5 text-[10.5px] font-bold text-white">
                            {highlightTag}
                          </span>
                        ) : null}
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="min-w-0 flex-1 text-[14.5px] leading-[1.45] font-bold text-[var(--ios-ink)]">
                            <span className="mr-1.5 font-mono text-[12px] font-semibold tabular-nums text-[var(--ios-ink-3)]">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            {item.group}
                          </h4>
                          {highlightTag ? (
                            <span className="shrink-0 whitespace-nowrap rounded-full bg-rose-500 px-2 py-0.5 text-[10.5px] font-bold text-white">
                              {highlightTag}
                            </span>
                          ) : null}
                        </div>
                        {/* 第二行：次级检查标准细则 */}
                        {item.title ? (
                          <p className="whitespace-pre-line text-[12px] leading-[1.55] font-normal text-[var(--ios-ink-3)]">
                            {item.title}
                          </p>
                        ) : null}
                      </>
                    )}

                    {/* 第三行：选择项（默认均不选中，与巡检表一致）+ 紧跟拍照按钮 */}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {!hasScores ? (
                        <>
                          <button
                            type="button"
                            onClick={() => toggleItemPassed(item.id, true)}
                            className={`h-9 min-w-[58px] rounded-[11px] px-3.5 text-[12.5px] font-semibold transition active:scale-95 ${
                              item.judged && !item.notApplicable && item.passed
                                ? 'bg-emerald-500 text-white'
                                : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-2)]'
                            }`}
                          >
                            对
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleItemPassed(item.id, false)}
                            className={`h-9 min-w-[58px] rounded-[11px] px-3.5 text-[12.5px] font-semibold transition active:scale-95 ${
                              item.judged && !item.notApplicable && !item.passed
                                ? 'bg-rose-500 text-white'
                                : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-2)]'
                            }`}
                          >
                            错
                          </button>
                        </>
                      ) : (
                        item.scoreOptions!.map((val, optIdx) => {
                          const isPassFailStyled = item.scoreOptions!.length === 2
                          const selected =
                            Boolean(item.judged) && !item.notApplicable && item.selectedScore === val
                          const activeCls = isPassFailStyled
                            ? optIdx === 0
                              ? 'bg-emerald-500 text-white'
                              : 'bg-rose-500 text-white'
                            : val < 0
                              ? 'bg-rose-500 text-white'
                              : val > 0
                                ? 'bg-emerald-500 text-white'
                                : 'bg-[var(--primary,#4f46e5)] text-white'
                          const btnText = isPassFailStyled
                            ? `${optIdx === 0 ? '对' : '错'} ${formatScoreLabel(val)}`
                            : formatScoreLabel(val)
                          return (
                            <button
                              key={val}
                              type="button"
                              onClick={() => selectItemScore(item.id, val)}
                              className={`h-9 min-w-[58px] rounded-[11px] px-3 font-mono text-[12.5px] font-bold tabular-nums transition active:scale-95 ${
                                selected
                                  ? activeCls
                                  : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-2)]'
                              }`}
                            >
                              {btnText}
                            </button>
                          )
                        })
                      )}

                      {item.allowNotApplicable ? (
                        <button
                          type="button"
                          onClick={() => selectItemNotApplicable(item.id)}
                          className={`h-9 rounded-[11px] px-3 text-[12.5px] font-semibold transition active:scale-95 ${
                            item.notApplicable
                              ? 'bg-[var(--ios-ink)] text-[var(--ios-bg)]'
                              : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-2)]'
                          }`}
                        >
                          不适用
                        </button>
                      ) : null}

                      {needPhoto && !item.notApplicable ? (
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
                            {photoSatisfied ? '已拍' : photoMissing ? '必拍' : '拍照'} {itemPhotos.length}/{requiredPhotoCount}
                          </span>
                        </button>
                      ) : null}
                    </div>

                    {/* 异常说明：仅主动选「错」或负分时出现 */}
                    {item.judged && !item.notApplicable && !item.passed ? (
                      <input
                        type="text"
                        value={item.note ?? ''}
                        onChange={(e) => updateItemNote(item.id, e.target.value)}
                        placeholder="填写异常说明或整改措施"
                        className="h-9 w-full rounded-[10px] border border-[var(--ios-border)] bg-[var(--ios-surface-2)] px-3 text-[12.5px] text-[var(--ios-ink)] focus:border-[var(--primary,#4f46e5)] focus:outline-none"
                      />
                    ) : null}

                    {/* 仅在已有照片时展示紧凑 4 列缩略图 + 补拍加号格 */}
                    {needPhoto && !item.notApplicable && itemPhotos.length > 0 ? (
                      <div className="grid grid-cols-4 gap-2 pt-0.5">
                        {itemPhotos.map((src, pIdx) => (
                          <div
                            key={pIdx}
                            className="relative aspect-square overflow-hidden rounded-[11px] bg-[var(--ios-surface-2)]"
                          >
                            <img
                              src={src}
                              alt={`${item.group} 照片 ${pIdx + 1}`}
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
                                onClick={() => removeItemPhoto(item.id, pIdx)}
                                className="px-0.5 text-rose-300 active:opacity-70"
                              >
                                删除
                              </button>
                            </div>
                          </div>
                        ))}
                        {itemPhotos.length < requiredPhotoCount ? (
                          <button
                            type="button"
                            onClick={() => setCameraTarget({ itemId: item.id })}
                            aria-label={`补拍 ${item.group}`}
                            className="flex aspect-square flex-col items-center justify-center gap-0.5 rounded-[11px] bg-[var(--ios-surface-2)]/80 text-[var(--ios-ink-2)] transition active:scale-95"
                          >
                            <span className="text-[18px] leading-none font-medium">+</span>
                            <span className="font-mono text-[10px] font-semibold tabular-nums">
                              {itemPhotos.length}/{requiredPhotoCount}
                            </span>
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                )
              }

              return (
                <div key={sec.key} className="space-y-3">
                  {showMajorHeader ? (
                    <div className="flex items-center justify-between px-1 pt-1">
                      <h3 className="text-[13px] font-bold tracking-[0.01em] text-[var(--ios-ink)]">
                        {sec.label}
                      </h3>
                    </div>
                  ) : null}

                  {sec.subSections.map((sub) => (
                    <div key={sub.key} className="space-y-3">
                      {sub.label ? (
                        <div className="px-1">
                          <span className="inline-flex h-6 items-center rounded-full bg-[var(--ios-surface-2)] px-2.5 text-[11px] font-semibold text-[var(--ios-ink-2)]">
                            {sub.label}
                          </span>
                        </div>
                      ) : null}

                      {sub.clusters.map((cluster) => {
                        if (cluster.entries.length === 1) {
                          const { item, idx } = cluster.entries[0]
                          return renderItemControls(item, idx, false)
                        }
                        return (
                          <div
                            key={`${sub.key}-${cluster.group}`}
                            className="ios-card rounded-[18px] p-3.5"
                          >
                            <div className="flex items-center justify-between gap-2 pb-1.5">
                              <h4 className="text-[14.5px] leading-[1.45] font-bold text-[var(--ios-ink)]">
                                {cluster.group}
                              </h4>
                              <span className="shrink-0 font-mono text-[11px] font-medium tabular-nums text-[var(--ios-ink-3)]">
                                {cluster.entries.length} 条细则
                              </span>
                            </div>
                            <div className="divide-y divide-[var(--ios-border)]">
                              {cluster.entries.map(({ item, idx }) =>
                                renderItemControls(item, idx, true)
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  ))}
                </div>
              )
            })}
          </div>

          {/* 备注说明 */}
          <div className="ios-card space-y-2 rounded-[20px] p-4">
            <span className="text-[13px] font-semibold text-[var(--ios-ink)]">
              {shift === 'open' ? '自检备注' : '周清备注'}
            </span>
            <textarea
              rows={2}
              value={issues}
              onChange={(e) => setIssues(e.target.value)}
              placeholder="补充备料、设备或卫生异常说明（选填）"
              className="w-full resize-none rounded-[12px] border border-[var(--ios-border)] bg-[var(--ios-surface-2)]/60 p-3 text-[13px] text-[var(--ios-ink)] focus:border-[var(--primary,#4f46e5)] focus:outline-none"
            />
          </div>

          {/* 提交按钮 */}
          <button
            type="button"
            onClick={handleSubmit}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[16px] bg-[var(--primary,#4f46e5)] text-[14px] font-semibold text-white transition active:scale-[0.985]"
          >
            <Ico name="check" size={15} />
            <span className="tabular-nums">
              提交{shift === 'open' ? '每日自检' : '本周周清'} ·{' '}
              {hasCustomScores && totalScore > 0 ? `+${totalScore}` : totalScore} 分
            </span>
          </button>
        </>
      ) : (
        /* 历史提交记录 */
        <div className="space-y-2.5">
          {mySelfCheckReports.length === 0 ? (
            <div className="ios-card rounded-[20px] px-5 py-10 text-center text-[13px] text-[var(--ios-ink-3)]">
              暂无自检记录
            </div>
          ) : (
            mySelfCheckReports.map((rep: PatrolReportRecord) => {
              const expanded = expandedReportId === rep.id
              const shiftLabel = rep.selfCheckShift === 'close' ? '周清' : '自检表'
              const issueCount = rep.checklist?.filter((c) => !c.passed).length ?? 0
              return (
                <div key={rep.id} className="ios-card rounded-[18px] p-3.5">
                  <button
                    type="button"
                    onClick={() => setExpandedReportId(expanded ? null : rep.id)}
                    className="w-full text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                            rep.selfCheckShift === 'close'
                              ? 'bg-indigo-500/14 text-indigo-600 dark:text-indigo-300'
                              : 'bg-amber-500/14 text-amber-600 dark:text-amber-300'
                          }`}
                        >
                          {shiftLabel}
                        </span>
                        <span className="truncate text-[13px] font-semibold tabular-nums text-[var(--ios-ink)]">
                          {rep.patrolDate}
                        </span>
                        <span
                          className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                            rep.supervisorConfirmedAt
                              ? 'bg-emerald-500/14 text-emerald-600 dark:text-emerald-300'
                              : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-3)]'
                          }`}
                        >
                          {rep.supervisorConfirmedAt ? '督导已确认' : '待督导确认'}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                          issueCount > 0 || (rep.score !== undefined && rep.score < 0)
                            ? 'bg-rose-500/14 text-rose-600 dark:text-rose-400'
                            : 'bg-emerald-500/14 text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {rep.score !== undefined ? `${rep.score} 分` : issueCount > 0 ? `异常 ${issueCount} 项` : '合格'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11.5px] tabular-nums text-[var(--ios-ink-3)]">
                      {rep.inspectorName} · {rep.submittedAt}
                      {rep.photos.length > 0 ? ` · ${rep.photos.length} 张照片` : ''}
                    </p>
                    {rep.supervisorConfirmedAt ? (
                      <p className="mt-1 text-[11.5px] font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                        督导已确认 · {rep.supervisorConfirmedBy || '区域督导'} · {rep.supervisorConfirmedAt}
                      </p>
                    ) : null}
                  </button>

                  {expanded ? (
                    <div className="mt-3 space-y-2.5 border-t border-[var(--ios-border)] pt-3">
                      {rep.checklist?.map((item) => (
                        <div key={item.id} className="space-y-1.5 text-[12px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-[var(--ios-ink-3)]">{item.group}</span>
                            {item.notApplicable ? (
                              <span className="text-[var(--ios-ink-3)]">不适用</span>
                            ) : item.selectedScore !== undefined ? (
                              <span
                                className={`font-mono font-bold tabular-nums ${
                                  item.selectedScore < 0
                                    ? 'text-rose-500'
                                    : item.selectedScore > 0
                                      ? 'text-emerald-500'
                                      : 'text-[var(--ios-ink-2)]'
                                }`}
                              >
                                {formatScoreLabel(item.selectedScore)}
                              </span>
                            ) : (
                              <span
                                className={
                                  item.passed ? 'text-emerald-500' : 'font-semibold text-rose-500'
                                }
                              >
                                {item.passed ? '合格' : '异常'}
                              </span>
                            )}
                          </div>
                          <p className="text-[var(--ios-ink)]">{item.title}</p>
                          {item.note ? (
                            <p className="text-[11.5px] text-rose-500/90">{item.note}</p>
                          ) : null}
                          {item.photos && item.photos.length > 0 ? (
                            <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                              {item.photos.map((src, i) => (
                                <img
                                  key={i}
                                  src={src}
                                  alt={`现场照 ${i + 1}`}
                                  className="aspect-square w-full rounded-[10px] object-cover"
                                />
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              )
            })
          )}
        </div>
      )}

      {/* 现场水印相机弹窗 */}
      <WatermarkCameraModal
        open={Boolean(cameraTarget)}
        brandName={BRAND_WATERMARK_NAME}
        storeName={targetStore.name}
        onCapture={handlePhotoCaptured}
        onClose={() => setCameraTarget(null)}
      />
    </div>
  )
}

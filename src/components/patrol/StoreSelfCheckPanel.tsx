import { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import { StorePatrolReportView } from '@/components/patrol/StorePatrolReportView'
import { WatermarkCameraModal } from '@/components/patrol/WatermarkCameraModal'
import {
  buildSelfCheckChecklistFromConfig,
  usePatrolConfig,
  type SelfCheckShift
} from '@/data/patrol-config'
import {
  isSelfCheckReport,
  submitPatrolReport,
  usePatrolReports,
  type PatrolChecklistItem,
  type PatrolReportRecord
} from '@/data/patrol-reports'
import { useStoresStore } from '@/data/stores'
import { SPRING_PILL } from '@/lib/motion'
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

function initChecklistForShift(shift: SelfCheckShift): PatrolChecklistItem[] {
  return buildSelfCheckChecklistFromConfig(shift).map((item) => ({
    ...item,
    selectedScore:
      item.scoreOptions && item.scoreOptions.length > 0
        ? item.scoreOptions.includes(0)
          ? 0
          : item.scoreOptions[0]
        : undefined,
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
  const [checklist, setChecklist] = useState<PatrolChecklistItem[]>(() =>
    initChecklistForShift('open')
  )
  const [issues, setIssues] = useState('')
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null)

  /* 现场拍照目标：itemId + 可选替换的照片索引（传 index 表示重拍修改，不传表示新增） */
  const [cameraTarget, setCameraTarget] = useState<{
    itemId: string
    replaceIndex?: number
  } | null>(null)

  const today = todayIsoDate()

  /* 切换开档 / 收档或后台配置更新时刷新核查清单 */
  useEffect(() => {
    setChecklist(initChecklistForShift(shift))
    setIssues('')
  }, [shift, patrolConfig.updatedAt])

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

  /* 督导线下巡检提交给本门店的只读报告（超级管理员预览时若未绑定门店则展示最近线下巡检报告） */
  const supervisorOfflineReports = useMemo(() => {
    const offlineOnly = allReports.filter(
      (r) => !isSelfCheckReport(r) && r.category === 'offline'
    )
    if (session?.role === 'admin' && !session?.storeName) {
      return offlineOnly.slice(0, 20)
    }
    return offlineOnly.filter(
      (r) => r.storeId === targetStore.id || r.storeName === targetStore.name
    )
  }, [allReports, session?.role, session?.storeName, targetStore.id, targetStore.name])

  const selectItemScore = (id: string, score: number) => {
    setChecklist((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, selectedScore: score, notApplicable: false, passed: score >= 0 }
          : item
      )
    )
  }

  const selectItemNotApplicable = (id: string) => {
    setChecklist((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, notApplicable: true, selectedScore: undefined, passed: true }
          : item
      )
    )
  }

  const toggleItemPassed = (id: string, passed: boolean) => {
    setChecklist((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, passed, notApplicable: false } : item
      )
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

  const hasCustomScores = checklist.some(
    (c) => Array.isArray(c.scoreOptions) && c.scoreOptions.length > 0
  )

  const totalScore = useMemo(() => {
    if (hasCustomScores) {
      return checklist.reduce(
        (sum, item) => sum + (item.notApplicable ? 0 : (item.selectedScore ?? 0)),
        0
      )
    }
    const applicable = checklist.filter((i) => !i.notApplicable)
    const total = applicable.length
    const passed = applicable.filter((i) => i.passed).length
    return total > 0 ? Math.round((passed / total) * 100) : 100
  }, [checklist, hasCustomScores])

  const handleSubmit = () => {
    for (const item of checklist) {
      if (item.notApplicable) continue
      if (item.scoreOptions && item.scoreOptions.length > 0 && item.selectedScore === undefined) {
        onNotice?.(`请为「${item.group}」选择打分`)
        return
      }
      if (item.requirePhoto) {
        const requiredCount = item.photoCount ?? 1
        const actualCount = item.photos?.length ?? 0
        if (actualCount < requiredCount) {
          onNotice?.(`「${item.group}」还需拍摄 ${requiredCount - actualCount} 张现场照片`)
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
      checklist: checklist.map((i) => ({ ...i, photos: i.photos ? [...i.photos] : undefined })),
      isSelfCheck: true,
      selfCheckShift: shift,
      photos: allPhotos
    })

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
          {/* 自检表（每日） / 周清（每周日截止）分段器 */}
          <div
            role="tablist"
            aria-label="自检类型切换"
            className="grid grid-cols-2 gap-1 rounded-[15px] bg-[var(--ios-surface-2)] p-1"
          >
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
                  className={`relative rounded-[11px] py-2 text-[13px] font-semibold transition-colors ${
                    active ? 'text-white' : 'text-[var(--ios-ink-2)]'
                  }`}
                >
                  {active ? (
                    <motion.span
                      layoutId="store-selfcheck-shift-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-[11px] bg-[var(--primary,#4f46e5)]"
                    />
                  ) : null}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              )
            })}
          </div>

          {/* 逐项核查清单（标签顶行，正文满宽，逐项打分 + 逐项强制拍照） */}
          <div className="space-y-3">
            {checklist.map((item, idx) => {
              const hasScores = Boolean(item.scoreOptions && item.scoreOptions.length > 0)
              const needPhoto = Boolean(item.requirePhoto)
              const requiredPhotoCount = item.photoCount ?? 1
              const itemPhotos = item.photos ?? []

              return (
                <div key={item.id} className="ios-card space-y-2.5 rounded-[20px] p-4">
                  {/* 顶行：序号 + 分组 + 拍照进度或合格开关 */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--ios-ink-3)]">
                      <span className="font-mono tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="rounded-md bg-[var(--ios-surface-2)] px-2 py-0.5 text-[11px] text-[var(--ios-ink-2)]">
                        {item.group}
                      </span>
                    </span>

                    {!hasScores ? (
                      <div className="inline-flex shrink-0 items-center rounded-full bg-[var(--ios-surface-2)] p-0.5 text-[11px] font-semibold">
                        <button
                          type="button"
                          onClick={() => toggleItemPassed(item.id, true)}
                          className={`rounded-full px-2.5 py-1 transition active:scale-95 ${
                            !item.notApplicable && item.passed
                              ? 'bg-emerald-500 text-white'
                              : 'text-[var(--ios-ink-3)]'
                          }`}
                        >
                          合格
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleItemPassed(item.id, false)}
                          className={`rounded-full px-2.5 py-1 transition active:scale-95 ${
                            !item.notApplicable && !item.passed
                              ? 'bg-rose-500 text-white'
                              : 'text-[var(--ios-ink-3)]'
                          }`}
                        >
                          异常
                        </button>
                        {item.allowNotApplicable ? (
                          <button
                            type="button"
                            onClick={() => selectItemNotApplicable(item.id)}
                            className={`rounded-full px-2.5 py-1 transition active:scale-95 ${
                              item.notApplicable
                                ? 'bg-[var(--ios-ink)] text-[var(--ios-bg)]'
                                : 'text-[var(--ios-ink-3)]'
                            }`}
                          >
                            不适用
                          </button>
                        ) : null}
                      </div>
                    ) : needPhoto && !item.notApplicable ? (
                      <span
                        className={`font-mono text-[11px] font-semibold tabular-nums ${
                          itemPhotos.length >= requiredPhotoCount
                            ? 'text-emerald-500'
                            : 'text-amber-500'
                        }`}
                      >
                        拍照 {itemPhotos.length}/{requiredPhotoCount}
                      </span>
                    ) : null}
                  </div>

                  {/* 正文满宽 */}
                  <p className="text-[14px] leading-[1.6] font-medium text-[var(--ios-ink)]">
                    {item.title}
                  </p>

                  {/* 打分按钮组（2 档显示「对 +N分 / 错 N分」，多档显示具体分值 + 不适用） */}
                  {hasScores ? (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {item.scoreOptions!.map((val, optIdx) => {
                        const isPassFailStyled = item.scoreOptions!.length === 2
                        const selected = !item.notApplicable && item.selectedScore === val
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
                            className={`min-h-[36px] min-w-[64px] rounded-[11px] px-3 font-mono text-[12.5px] font-bold tabular-nums transition active:scale-95 ${
                              selected
                                ? activeCls
                                : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-2)]'
                            }`}
                          >
                            {btnText}
                          </button>
                        )
                      })}
                      {item.allowNotApplicable ? (
                        <button
                          type="button"
                          onClick={() => selectItemNotApplicable(item.id)}
                          className={`min-h-[36px] rounded-[11px] px-3 text-[12.5px] font-semibold transition active:scale-95 ${
                            item.notApplicable
                              ? 'bg-[var(--ios-ink)] text-[var(--ios-bg)]'
                              : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-2)]'
                          }`}
                        >
                          不适用
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {/* 选负分或异常时补充说明 */}
                  {!item.notApplicable && !item.passed ? (
                    <input
                      type="text"
                      value={item.note ?? ''}
                      onChange={(e) => updateItemNote(item.id, e.target.value)}
                      placeholder="填写异常说明或整改措施"
                      className="h-9 w-full rounded-[10px] border border-[var(--ios-border)] bg-[var(--ios-surface-2)] px-3 text-[12.5px] text-[var(--ios-ink)] focus:border-[var(--primary,#4f46e5)] focus:outline-none"
                    />
                  ) : null}

                  {/* 强制现场拍照区（选择「不适用」时自动免拍） */}
                  {needPhoto && !item.notApplicable ? (
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      {itemPhotos.map((src, pIdx) => (
                        <div
                          key={pIdx}
                          className="relative aspect-square overflow-hidden rounded-[13px] bg-[var(--ios-surface-2)]"
                        >
                          <img
                            src={src}
                            alt={`${item.group} 照片 ${pIdx + 1}`}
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
                              onClick={() => removeItemPhoto(item.id, pIdx)}
                              className="px-1 text-rose-300 active:opacity-70"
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
                          className="flex aspect-square flex-col items-center justify-center gap-1 rounded-[13px] border border-dashed border-[var(--ios-border)] bg-[var(--ios-surface-2)]/65 text-[var(--ios-ink-2)] transition active:scale-95"
                        >
                          <Ico name="camera" size={20} />
                          <span className="text-[11px] font-semibold">现场拍照</span>
                        </button>
                      ) : null}
                    </div>
                  ) : null}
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
                      <div className="flex min-w-0 items-center gap-2">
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

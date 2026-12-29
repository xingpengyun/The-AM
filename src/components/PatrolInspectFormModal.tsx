import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { OpeningPreForm } from '@/components/OpeningPreForm'
import { OpeningDayOneForm } from '@/components/OpeningDayOneForm'
import { OfflinePatrolForm, type OfflinePatrolSnapshot } from '@/components/OfflinePatrolForm'
import { SignaturePad } from '@/components/SignaturePad'
import { buildChecklistFromConfig } from '@/data/patrol-config'
import {
  PATROL_CATEGORY_BY_KEY,
  submitPatrolReport,
  type OpeningDayKey,
  type OpeningFormSnapshot,
  type PatrolCategory,
  type PatrolCheckInRecord,
  type PatrolCheckInType,
  type PatrolChecklistItem,
  type PatrolReportRecord
} from '@/data/patrol-reports'
import { BACKDROP_TRANSITION, BACKDROP_VARIANTS, SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'

export interface PatrolTargetStore {
  id: string
  name: string
  region: string
  address: string
  scheduledDate: string
}

export interface PatrolInspectFormModalProps {
  open: boolean
  category: PatrolCategory
  templateMode?: 'default' | 'self_check'
  store: PatrolTargetStore | null
  inspectorName: string
  inspectorUsername?: string
  checkInRecord?: PatrolCheckInRecord
  overlayPositionClass: string
  onClose: () => void
  onSubmitted: (report: PatrolReportRecord) => void
}

const OPENING_DAYS: Array<{ key: OpeningDayKey; label: string }> = [
  { key: 'pre', label: '前置' },
  { key: 'day1', label: '下店前' },
  { key: 'day2', label: '开业' },
  { key: 'day3', label: '第二天' },
  { key: 'wrap', label: '离店收尾' }
]

export function PatrolInspectFormModal({
  open,
  category,
  templateMode = 'default',
  store,
  inspectorName,
  inspectorUsername,
  checkInRecord,
  overlayPositionClass,
  onClose,
  onSubmitted
}: PatrolInspectFormModalProps) {
  const [openingDay, setOpeningDay] = useState<OpeningDayKey>('pre')
  const [openingPreSnap, setOpeningPreSnap] = useState<Omit<
    OpeningFormSnapshot,
    'day' | 'dayLabel'
  > | null>(null)

  const [checklist, setChecklist] = useState<PatrolChecklistItem[]>(() =>
    buildChecklistFromConfig(
      templateMode === 'self_check' ? 'self_check' : category === 'online' ? 'online' : 'offline'
    )
  )
  const [opportunities, setOpportunities] = useState('')
  const [issues, setIssues] = useState('')
  const [summary, setSummary] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [offlineSnap, setOfflineSnap] = useState<OfflinePatrolSnapshot | null>(null)
  const [offlineQuickFillSeed, setOfflineQuickFillSeed] = useState(0)
  const handleOfflineSnap = useCallback((snap: OfflinePatrolSnapshot) => {
    setOfflineSnap(snap)
  }, [])

  const needsStoreSignature =
    templateMode !== 'self_check' &&
    (category === 'offline' ||
      (category === 'opening' && openingDay !== 'pre' && openingDay !== 'day1'))
  const [storeSignerRole, setStoreSignerRole] = useState<'店长' | '老板'>('店长')
  const [storeSignatureDataUrl, setStoreSignatureDataUrl] = useState<string | null>(null)
  const [storeSignedAt, setStoreSignedAt] = useState<string | undefined>(undefined)
  const [sigResetKey, setSigResetKey] = useState(0)
  const [sigStepOpen, setSigStepOpen] = useState(false)

  useEffect(() => {
    if (open) {
      setStoreSignatureDataUrl(null)
      setStoreSignedAt(undefined)
      setSigResetKey((k) => k + 1)
      setSigStepOpen(false)
    }
  }, [open, store?.id, category, openingDay])

  const handleSignatureChange = useCallback((svgDataUrl: string | null) => {
    setStoreSignatureDataUrl(svgDataUrl)
    if (svgDataUrl) {
      const now = new Date()
      const pad = (n: number) => String(n).padStart(2, '0')
      setStoreSignedAt(
        `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`
      )
    } else {
      setStoreSignedAt(undefined)
    }
  }, [])

  const photoInputRef = useRef<HTMLInputElement | null>(null)

  const handleOpeningSnap = useCallback(
    (snap: Omit<OpeningFormSnapshot, 'day' | 'dayLabel'>) => {
      setOpeningPreSnap(snap)
    },
    []
  )

  const handleUploadPhotos = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    const files = Array.from(e.target.files ?? [])
    if (files.length === 0) return
    files.slice(0, 9).forEach((file) => {
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setter((prev) => (prev.length >= 18 ? prev : [...prev, reader.result as string]))
        }
      }
      reader.readAsDataURL(file)
    })
    e.target.value = ''
  }

  const toggleCheckItem = (id: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, passed: !item.passed } : item))
    )
  }

  const updateCheckNote = (id: string, note: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, note } : item))
    )
  }

  const resolveCheckInType = (): PatrolCheckInType => {
    if (category === 'online') return 'none_required'
    if (checkInRecord?.status === 'approved') return 'approved_bypass'
    if (checkInRecord?.checkInMode === 'gps') return 'gps'
    return 'test_quick'
  }

  const handleSubmit = () => {
    if (!store) return
    if (needsStoreSignature && !storeSignatureDataUrl) {
      if (!sigStepOpen) {
        setSigStepOpen(true)
        return
      }
      toast('请先由门店店长或老板完成手写签字', 'error')
      return
    }
    setSigStepOpen(false)
    const checkInType = resolveCheckInType()

    if (category === 'opening') {
      const dayLabel = OPENING_DAYS.find((d) => d.key === openingDay)?.label ?? '前置'
      const baseSnap = openingPreSnap ?? {
        fillDate: store.scheduledDate,
        basicItems: [],
        materialItems: [],
        noticeItems: [],
        planText: '',
        photos: []
      }
      const combinedPhotos = baseSnap.photos
      const checkedCount =
        baseSnap.basicItems.filter((i) => i.checked).length +
        baseSnap.materialItems.filter((i) => i.checked).length +
        baseSnap.noticeItems.filter((i) => i.checked).length
      const totalCount =
        baseSnap.basicItems.length +
        baseSnap.materialItems.length +
        baseSnap.noticeItems.length

      const openingSummary = `开业${dayLabel}核对已提交（完成 ${checkedCount}/${totalCount || 15} 项）`

      const report = submitPatrolReport({
        category: 'opening',
        storeId: store.id,
        storeName: store.name,
        region: store.region,
        inspectorName,
        inspectorUsername,
        patrolDate: baseSnap.fillDate || store.scheduledDate,
        checkInType,
        checkInAt: checkInRecord?.checkedInAt,
        checkInAddress: checkInRecord?.checkInAddress,
        checkInPhotoDataUrl: checkInRecord?.checkInPhotoDataUrl,
        bypassReason: checkInRecord?.applyReason,
        bypassApprovedBy: checkInRecord?.reviewedBy,
        summary: openingSummary,
        openingData: {
          ...baseSnap,
          day: openingDay,
          dayLabel,
          daySummary: baseSnap.planText || undefined
        },
        storeSignatureDataUrl: storeSignatureDataUrl ?? undefined,
        storeSignerRole: storeSignatureDataUrl ? storeSignerRole : undefined,
        storeSignedAt,
        photos: combinedPhotos
      })
      onSubmitted(report)
      onClose()
      return
    }

    const passedCount = checklist.filter((c) => c.passed).length
    const score =
      checklist.length > 0 ? Math.round((passedCount / checklist.length) * 100) : 100

    if (category === 'offline') {
      const snap = offlineSnap
      const finalScore = snap?.score ?? score
      const finalChecklist = snap?.checklist ?? checklist.map((c) => ({ ...c }))
      const report = submitPatrolReport({
        category,
        storeId: store.id,
        storeName: store.name,
        region: store.region,
        inspectorName,
        inspectorUsername,
        patrolDate: store.scheduledDate,
        checkInType,
        checkInAt: checkInRecord?.checkedInAt,
        checkInAddress: checkInRecord?.checkInAddress,
        checkInPhotoDataUrl: checkInRecord?.checkInPhotoDataUrl,
        bypassReason: checkInRecord?.applyReason,
        bypassApprovedBy: checkInRecord?.reviewedBy,
        score: finalScore,
        summary:
          snap?.summaryText.trim() ||
          `${PATROL_CATEGORY_BY_KEY[category].moduleLabel}完成（${finalScore} 分）`,
        opportunities: snap?.opportunitiesText.trim() || undefined,
        issues: snap?.issuesText.trim() || undefined,
        checklist: finalChecklist,
        storeSignatureDataUrl: storeSignatureDataUrl ?? undefined,
        storeSignerRole: storeSignatureDataUrl ? storeSignerRole : undefined,
        storeSignedAt,
        photos: snap?.photos ?? []
      })
      onSubmitted(report)
      onClose()
      return
    }

    const isSelfCheck = templateMode === 'self_check'
    const defaultSummary =
      summary.trim() ||
      (passedCount === checklist.length
        ? `${isSelfCheck ? '门店自检' : PATROL_CATEGORY_BY_KEY[category].moduleLabel}全项合格`
        : `${isSelfCheck ? '门店自检' : PATROL_CATEGORY_BY_KEY[category].moduleLabel}完成，${checklist.length - passedCount} 项待整改`)

    const report = submitPatrolReport({
      category,
      storeId: store.id,
      storeName: store.name,
      region: store.region,
      inspectorName,
      inspectorUsername,
      patrolDate: store.scheduledDate,
      checkInType,
      checkInAt: checkInRecord?.checkedInAt,
      checkInAddress: checkInRecord?.checkInAddress,
      checkInPhotoDataUrl: checkInRecord?.checkInPhotoDataUrl,
      bypassReason: checkInRecord?.applyReason,
      bypassApprovedBy: checkInRecord?.reviewedBy,
      score,
      summary: defaultSummary,
      opportunities: opportunities.trim() || undefined,
      issues: issues.trim() || undefined,
      checklist: checklist.map((c) => ({ ...c })),
      isSelfCheck: isSelfCheck || undefined,
      photos
    })
    onSubmitted(report)
    onClose()
  }

  const meta = PATROL_CATEGORY_BY_KEY[category]
  const passedCount = checklist.filter((c) => c.passed).length
  const liveScore =
    category === 'offline'
      ? (offlineSnap?.score ?? 100)
      : checklist.length > 0
        ? Math.round((passedCount / checklist.length) * 100)
        : 100

  return (
    <AnimatePresence>
      {open && store ? (
        <motion.div
          key="patrol-form-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="hidden"
          animate="visible"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          onClick={onClose}
          className={`${overlayPositionClass} z-50 flex items-end justify-center bg-black/48 backdrop-blur-[6px]`}
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 36, mass: 0.9 }}
            onClick={(e) => e.stopPropagation()}
            className="relative flex h-[93%] w-full max-w-[520px] flex-col overflow-hidden rounded-t-[28px] bg-[var(--ios-bg,var(--neutral-1))] text-left text-[var(--ios-ink,var(--min-ink))] shadow-[0_-18px_48px_rgba(0,0,0,0.22)]"
          >
            {/* 顶部拉手 + 吸顶导航头（与页面深浅主题完全同源） */}
            <header className="shrink-0 border-b border-[var(--ios-border,var(--line-soft))] bg-[var(--ios-surface,var(--surface))] px-5 pt-3 pb-4">
              <div className="mx-auto mb-3.5 h-1 w-10 rounded-full bg-[var(--ios-ink-3,var(--min-ink-3))]/30" />
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-[19px] font-bold tracking-tight text-[var(--ios-ink,var(--min-ink))]">
                      {meta.moduleLabel}
                    </h3>
                    {category !== 'opening' ? (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold tabular-nums ${
                          liveScore >= 90
                            ? 'bg-emerald-500/14 text-emerald-600 dark:text-emerald-300'
                            : liveScore >= 80
                              ? 'bg-amber-500/14 text-amber-600 dark:text-amber-300'
                              : 'bg-rose-500/14 text-rose-600 dark:text-rose-300'
                        }`}
                      >
                        {liveScore} 分
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 truncate text-[12.5px] text-[var(--ios-ink-3,var(--min-ink-3))]">
                    {store.name} · {store.scheduledDate}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {category === 'offline' ? (
                    <button
                      type="button"
                      onClick={() => setOfflineQuickFillSeed((n) => n + 1)}
                      className="inline-flex h-8.5 items-center rounded-full bg-[var(--primary,#4f46e5)]/14 px-3 text-[12px] font-semibold text-[var(--primary,#4f46e5)] transition hover:bg-[var(--primary,#4f46e5)]/22 active:scale-95"
                    >
                      一键填写
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="关闭"
                    className="grid h-8.5 w-8.5 shrink-0 place-items-center rounded-full bg-[var(--ios-surface-2,var(--neutral-3))] text-[16px] font-normal text-[var(--ios-ink-2,var(--min-ink-2))] transition active:scale-90"
                  >
                    ×
                  </button>
                </div>
              </div>

              {/* 开店巡检 5 阶段分段控制器 */}
              {category === 'opening' ? (
                <div className="mt-3 grid grid-cols-5 rounded-[12px] bg-[var(--ios-surface-2,var(--neutral-3))] p-1">
                  {OPENING_DAYS.map((d) => {
                    const active = openingDay === d.key
                    return (
                      <button
                        key={d.key}
                        type="button"
                        onClick={() => setOpeningDay(d.key)}
                        className={`relative rounded-[9px] py-1.5 text-[12px] font-semibold transition-colors ${
                          active
                            ? 'text-[var(--ios-lime-ink,#ffffff)]'
                            : 'text-[var(--ios-ink-2,var(--min-ink-2))] hover:text-[var(--ios-ink,var(--min-ink))]'
                        }`}
                      >
                        {active ? (
                          <motion.span
                            layoutId="patrol-opening-day-pill"
                            transition={SPRING_PILL}
                            className="absolute inset-0 rounded-[9px] bg-[var(--ios-lime,var(--primary))] shadow-xs"
                          />
                        ) : null}
                        <span className="relative z-10">{d.label}</span>
                      </button>
                    )
                  })}
                </div>
              ) : null}
            </header>

            {/* 滚动表单内容区 */}
            <div className="flex-1 space-y-5 overflow-y-auto px-4 pt-4 pb-6">
              {category === 'opening' ? (
                openingDay === 'pre' ? (
                  <OpeningPreForm
                    storeName={store.name}
                    inspectorName={inspectorName}
                    defaultDate={store.scheduledDate}
                    onSnapshotChange={handleOpeningSnap}
                  />
                ) : (
                  <OpeningDayOneForm
                    key={openingDay}
                    variant={openingDay}
                    storeName={store.name}
                    inspectorName={inspectorName}
                    defaultDate={store.scheduledDate}
                    onSnapshotChange={handleOpeningSnap}
                  />
                )
              ) : category === 'offline' ? (
                <OfflinePatrolForm
                  storeId={store.id}
                  storeName={store.name}
                  patrolDate={store.scheduledDate}
                  quickFillSeed={offlineQuickFillSeed}
                  onSnapshotChange={handleOfflineSnap}
                />
              ) : (
                <>
                  {/* 线下 / 线上检查清单：分类与状态同一行，正文满宽排版杜绝单字换行 */}
                  <section className="space-y-3">
                    <div className="flex items-center justify-between px-1">
                      <h4 className="text-[12px] font-medium tracking-[0.06em] text-[var(--ios-ink-3)]">
                        线上监控与运营核查
                      </h4>
                      <span className="text-[12px] font-medium tabular-nums text-[#e5c7a3]">
                        {passedCount} / {checklist.length} 合格
                      </span>
                    </div>

                    <div className="overflow-hidden rounded-[22px] bg-[var(--ios-surface)]">
                      {checklist.map((item, idx) => (
                        <div
                          key={item.id}
                          className={`px-4 py-4 ${
                            idx > 0 ? 'border-t border-white/[0.06]' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-[11px] font-medium tracking-[0.08em] text-[var(--ios-ink-3)]">
                              {item.group}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleCheckItem(item.id)}
                              className={`min-h-[28px] shrink-0 rounded-full px-3.5 text-[11.5px] font-medium transition-all active:scale-95 ${
                                item.passed
                                  ? 'bg-emerald-500/14 text-emerald-300'
                                  : 'bg-rose-500/16 text-rose-300'
                              }`}
                            >
                              {item.passed ? '合格' : '异常'}
                            </button>
                          </div>

                          <p className="mt-2 text-[14.5px] leading-[1.6] font-normal text-[var(--ios-ink)]">
                            {item.title}
                          </p>

                          <AnimatePresence initial={false}>
                            {!item.passed ? (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.18 }}
                                className="overflow-hidden"
                              >
                                <input
                                  type="text"
                                  value={item.note ?? ''}
                                  onChange={(e) => updateCheckNote(item.id, e.target.value)}
                                  placeholder="填写异常说明或整改要求…"
                                  className="mt-3 w-full rounded-xl bg-rose-500/[0.08] px-3.5 py-2.5 text-[13px] text-[var(--ios-ink)] placeholder:text-rose-300/70 focus:outline-none"
                                />
                              </motion.div>
                            ) : null}
                          </AnimatePresence>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* 经营机会点 / 问题清单 / 评语 */}
                  <section className="space-y-2">
                    <h4 className="px-1 text-[12.5px] font-semibold text-[var(--ios-ink-2)]">
                      运营建议与异常记录
                    </h4>
                    <div className="divide-y divide-[var(--ios-border)] overflow-hidden rounded-[18px] border border-[var(--ios-border)] bg-[var(--ios-surface)] shadow-[0_6px_18px_-8px_rgba(0,0,0,0.18)]">
                      <div className="px-4 py-3">
                        <span className="block text-[11px] font-medium text-[var(--ios-ink-3)]">
                          运营优化建议
                        </span>
                        <textarea
                          rows={2}
                          value={opportunities}
                          onChange={(e) => setOpportunities(e.target.value)}
                          placeholder="选填…"
                          className="mt-1 w-full resize-none bg-transparent text-[13px] leading-relaxed text-[var(--ios-ink)] placeholder:text-[var(--ios-ink-3)]/70 focus:outline-none"
                        />
                      </div>
                      <div className="px-4 py-3">
                        <span className="block text-[11px] font-medium text-[var(--ios-ink-3)]">
                          问题清单
                        </span>
                        <textarea
                          rows={2}
                          value={issues}
                          onChange={(e) => setIssues(e.target.value)}
                          placeholder="填写需整改的问题项（选填）…"
                          className="mt-1 w-full resize-none bg-transparent text-[13px] leading-relaxed text-[var(--ios-ink)] placeholder:text-[var(--ios-ink-3)]/70 focus:outline-none"
                        />
                      </div>
                      <div className="px-4 py-3">
                        <span className="block text-[11px] font-medium text-[var(--ios-ink-3)]">
                          综合评语
                        </span>
                        <textarea
                          rows={2}
                          value={summary}
                          onChange={(e) => setSummary(e.target.value)}
                          placeholder="填写本次巡检综合结论（选填）…"
                          className="mt-1 w-full resize-none bg-transparent text-[13px] leading-relaxed text-[var(--ios-ink)] placeholder:text-[var(--ios-ink-3)]/70 focus:outline-none"
                        />
                      </div>
                    </div>
                  </section>

                  {/* 现场照片 / 截图 */}
                  <section className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <h4 className="text-[12.5px] font-semibold text-[var(--ios-ink-2)]">
                        监控 / 平台截图
                      </h4>
                      <span className="font-mono text-[11px] tabular-nums text-[var(--ios-ink-3)]">
                        {photos.length} 张
                      </span>
                    </div>
                    <div className="rounded-[18px] border border-[var(--ios-border)] bg-[var(--ios-surface)] p-3.5 shadow-[0_6px_18px_-8px_rgba(0,0,0,0.18)]">
                      <div className="grid grid-cols-3 gap-2.5">
                        <button
                          type="button"
                          onClick={() => photoInputRef.current?.click()}
                          className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[var(--ios-border)] bg-[var(--ios-surface-2)] text-[11.5px] font-medium text-[var(--ios-ink-3)] active:scale-[0.97]"
                        >
                          <span className="text-[20px] leading-none">+</span>
                          <span>添加图片</span>
                        </button>
                        {photos.map((src, idx) => (
                          <div
                            key={idx}
                            className="relative aspect-square overflow-hidden rounded-2xl"
                          >
                            <img
                              src={src}
                              alt={`附件 ${idx + 1}`}
                              className="h-full w-full object-cover"
                            />
                            <button
                              type="button"
                              aria-label="删除图片"
                              onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                              className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-black/65 text-[11px] text-white"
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
                        onChange={(e) => handleUploadPhotos(e, setPhotos)}
                      />
                    </div>
                  </section>
                </>
              )}
            </div>

            {/* 底部吸底操作栏 */}
            <footer
              className="shrink-0 border-t border-[var(--ios-border)] bg-[var(--ios-surface)] px-4 pt-3 backdrop-blur-xl"
              style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom, 0px))' }}
            >
              <div className="grid grid-cols-[1fr_2fr] gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[46px] rounded-[15px] bg-[var(--ios-surface-2)] text-[14px] font-semibold text-[var(--ios-ink)] transition-transform active:scale-[0.985]"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleSubmit}
                  className="min-h-[46px] rounded-[15px] bg-[var(--ios-lime)] text-[14px] font-semibold text-[var(--ios-lime-ink,#ffffff)] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.22)] transition-transform active:scale-[0.985]"
                >
                  {needsStoreSignature && !storeSignatureDataUrl ? '填写完成 · 去签字' : '提交巡检报告'}
                </button>
              </div>
            </footer>

            {/* 整份巡检表填写完成后再弹出的门店签字确认层 */}
            <AnimatePresence>
              {sigStepOpen && needsStoreSignature ? (
                <motion.div
                  key="sig-confirm-overlay"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  onClick={() => setSigStepOpen(false)}
                  className="absolute inset-0 z-30 flex items-end justify-center bg-black/45 backdrop-blur-[3px]"
                >
                  <motion.div
                    initial={{ y: '100%' }}
                    animate={{ y: 0 }}
                    exit={{ y: '100%' }}
                    transition={{ type: 'spring', stiffness: 380, damping: 34 }}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full rounded-t-[26px] bg-[var(--ios-surface)] px-5 pt-4 shadow-[0_-12px_36px_rgba(0,0,0,0.22)]"
                    style={{ paddingBottom: 'max(18px, env(safe-area-inset-bottom, 0px))' }}
                  >
                    <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--ios-ink-3,var(--min-ink-3))]/30" />
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h4 className="text-[15px] font-bold text-[var(--ios-ink)]">
                        门店签字确认
                      </h4>
                      <div className="inline-flex items-center rounded-full bg-[var(--ios-surface-2)] p-0.5 text-[11.5px] font-medium">
                        {(['店长', '老板'] as const).map((role) => {
                          const active = storeSignerRole === role
                          return (
                            <button
                              key={role}
                              type="button"
                              onClick={() => setStoreSignerRole(role)}
                              className={`rounded-full px-3 py-1 transition-all active:scale-95 ${
                                active
                                  ? 'bg-[var(--ios-ink)] text-[var(--ios-bg)] shadow-xs'
                                  : 'text-[var(--ios-ink-3)] hover:text-[var(--ios-ink)]'
                              }`}
                            >
                              {role}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div className="flex justify-center">
                      <SignaturePad
                        key={sigResetKey}
                        hint={`请门店${storeSignerRole}在此签字`}
                        signedLabel={`${storeSignerRole}已签字`}
                        clearLabel="重写"
                        onSignatureChange={handleSignatureChange}
                      />
                    </div>

                    <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2.5">
                      <button
                        type="button"
                        onClick={() => setSigStepOpen(false)}
                        className="min-h-[44px] rounded-[14px] bg-[var(--ios-surface-2)] text-[13.5px] font-semibold text-[var(--ios-ink)] transition active:scale-[0.985]"
                      >
                        返回检查
                      </button>
                      <button
                        type="button"
                        onClick={handleSubmit}
                        className="min-h-[44px] rounded-[14px] bg-[var(--ios-lime)] text-[13.5px] font-semibold text-[var(--ios-lime-ink,#ffffff)] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.22)] transition active:scale-[0.985]"
                      >
                        确认签字并提交
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

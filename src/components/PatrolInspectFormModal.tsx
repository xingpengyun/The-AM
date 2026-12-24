import { useCallback, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { OpeningPreForm } from '@/components/OpeningPreForm'
import {
  DEFAULT_OFFLINE_CHECKLIST,
  DEFAULT_ONLINE_CHECKLIST,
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
  { key: 'day1', label: '第1天' },
  { key: 'day2', label: '第2天' },
  { key: 'day3', label: '第3天' },
  { key: 'wrap', label: '收尾' }
]

export function PatrolInspectFormModal({
  open,
  category,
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
  const [openingDayNote, setOpeningDayNote] = useState('')
  const [openingDayPhotos, setOpeningDayPhotos] = useState<string[]>([])

  const [checklist, setChecklist] = useState<PatrolChecklistItem[]>(() =>
    (category === 'online' ? DEFAULT_ONLINE_CHECKLIST : DEFAULT_OFFLINE_CHECKLIST).map((i) => ({
      ...i
    }))
  )
  const [opportunities, setOpportunities] = useState('')
  const [issues, setIssues] = useState('')
  const [summary, setSummary] = useState('')
  const [photos, setPhotos] = useState<string[]>([])

  const photoInputRef = useRef<HTMLInputElement | null>(null)
  const openingPhotoRef = useRef<HTMLInputElement | null>(null)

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
      const combinedPhotos = openingDay === 'pre' ? baseSnap.photos : openingDayPhotos
      const checkedCount =
        baseSnap.basicItems.filter((i) => i.checked).length +
        baseSnap.materialItems.filter((i) => i.checked).length +
        baseSnap.noticeItems.filter((i) => i.checked).length
      const totalCount =
        baseSnap.basicItems.length +
        baseSnap.materialItems.length +
        baseSnap.noticeItems.length

      const openingSummary =
        openingDay === 'pre'
          ? `开业前置核对已提交（完成 ${checkedCount}/${totalCount || 14} 项）`
          : openingDayNote.trim() || `开业日报 · ${dayLabel}已提交`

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
          daySummary: openingDay === 'pre' ? undefined : openingDayNote.trim()
        },
        photos: combinedPhotos
      })
      onSubmitted(report)
      onClose()
      return
    }

    const passedCount = checklist.filter((c) => c.passed).length
    const score =
      checklist.length > 0 ? Math.round((passedCount / checklist.length) * 100) : 100
    const defaultSummary =
      summary.trim() ||
      (passedCount === checklist.length
        ? `${PATROL_CATEGORY_BY_KEY[category].moduleLabel}全项合格`
        : `${PATROL_CATEGORY_BY_KEY[category].moduleLabel}完成，${checklist.length - passedCount} 项待整改`)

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
      photos
    })
    onSubmitted(report)
    onClose()
  }

  const meta = PATROL_CATEGORY_BY_KEY[category]
  const passedCount = checklist.filter((c) => c.passed).length
  const liveScore =
    checklist.length > 0 ? Math.round((passedCount / checklist.length) * 100) : 100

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
            className="flex h-[93%] w-full max-w-[520px] flex-col overflow-hidden rounded-t-[28px] bg-[var(--ios-bg,#F2F2F7)] text-left text-[var(--ios-ink)] shadow-[0_-18px_48px_rgba(0,0,0,0.28)]"
          >
            {/* 顶部拉手 + 吸顶导航头 */}
            <header className="shrink-0 bg-[var(--ios-bg,#0e0e11)] px-5 pt-3 pb-4">
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/18" />
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-[20px] font-semibold tracking-tight text-[var(--ios-ink)]">
                      {meta.moduleLabel}
                    </h3>
                    {category !== 'opening' ? (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold tabular-nums ${
                          liveScore >= 90
                            ? 'bg-emerald-500/14 text-emerald-300'
                            : liveScore >= 80
                              ? 'bg-[#2c231a] text-[#e5c7a3]'
                              : 'bg-rose-500/16 text-rose-300'
                        }`}
                      >
                        {liveScore} 分
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 truncate text-[12.5px] text-[var(--ios-ink-3)]">
                    {store.name} · {store.scheduledDate}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="关闭"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.08] text-[16px] font-normal text-[var(--ios-ink-2)] transition active:scale-90"
                >
                  ×
                </button>
              </div>

              {/* 开店巡检 5 阶段一体式 iOS 分段控制器 */}
              {category === 'opening' ? (
                <div className="mt-3 grid grid-cols-5 rounded-[13px] border border-[var(--ios-border)] bg-[var(--ios-surface-2)] p-1">
                  {OPENING_DAYS.map((d) => {
                    const active = openingDay === d.key
                    return (
                      <button
                        key={d.key}
                        type="button"
                        onClick={() => setOpeningDay(d.key)}
                        className={`relative rounded-[9px] py-1.5 text-[12px] font-semibold transition-colors ${
                          active
                            ? 'text-[var(--ios-lime-ink,#090b14)]'
                            : 'text-[var(--ios-ink-2)] hover:text-[var(--ios-ink)]'
                        }`}
                      >
                        {active ? (
                          <motion.span
                            layoutId="patrol-opening-day-pill"
                            transition={SPRING_PILL}
                            className="absolute inset-0 rounded-[9px] bg-[var(--ios-lime)] shadow-xs"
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
                  <div className="space-y-5">
                    <section className="space-y-2">
                      <h4 className="px-1 text-[12.5px] font-semibold text-[var(--ios-ink-2)]">
                        {OPENING_DAYS.find((d) => d.key === openingDay)?.label}执行记录
                      </h4>
                      <div className="overflow-hidden rounded-[18px] border border-[var(--ios-border)] bg-[var(--ios-surface)] shadow-[0_6px_18px_-8px_rgba(0,0,0,0.18)]">
                        <textarea
                          rows={6}
                          value={openingDayNote}
                          onChange={(e) => setOpeningDayNote(e.target.value)}
                          placeholder="记录当日出餐效率、人员配合、备料损耗与异常情况…"
                          className="w-full resize-none bg-transparent px-4 py-3.5 text-[13px] leading-[1.65] text-[var(--ios-ink)] placeholder:text-[var(--ios-ink-3)] focus:outline-none"
                        />
                      </div>
                    </section>

                    <section className="space-y-2">
                      <div className="flex items-center justify-between px-1">
                        <h4 className="text-[12.5px] font-semibold text-[var(--ios-ink-2)]">
                          现场照片
                        </h4>
                        <span className="font-mono text-[11px] tabular-nums text-[var(--ios-ink-3)]">
                          {openingDayPhotos.length} 张
                        </span>
                      </div>
                      <div className="rounded-[18px] border border-[var(--ios-border)] bg-[var(--ios-surface)] p-3.5 shadow-[0_6px_18px_-8px_rgba(0,0,0,0.18)]">
                        <div className="grid grid-cols-3 gap-2.5">
                          <button
                            type="button"
                            onClick={() => openingPhotoRef.current?.click()}
                            className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[var(--ios-border)] bg-[var(--ios-surface-2)] text-[11.5px] font-medium text-[var(--ios-ink-3)] active:scale-[0.97]"
                          >
                            <span className="text-[20px] leading-none">+</span>
                            <span>添加照片</span>
                          </button>
                          {openingDayPhotos.map((src, idx) => (
                            <div
                              key={idx}
                              className="relative aspect-square overflow-hidden rounded-2xl"
                            >
                              <img
                                src={src}
                                alt={`现场照片 ${idx + 1}`}
                                className="h-full w-full object-cover"
                              />
                              <button
                                type="button"
                                aria-label="删除照片"
                                onClick={() =>
                                  setOpeningDayPhotos((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-black/65 text-[11px] text-white"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                        <input
                          ref={openingPhotoRef}
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => handleUploadPhotos(e, setOpeningDayPhotos)}
                        />
                      </div>
                    </section>
                  </div>
                )
              ) : (
                <>
                  {/* 线下 / 线上检查清单：分类与状态同一行，正文满宽排版杜绝单字换行 */}
                  <section className="space-y-3">
                    <div className="flex items-center justify-between px-1">
                      <h4 className="text-[12px] font-medium tracking-[0.06em] text-[var(--ios-ink-3)]">
                        {category === 'offline' ? 'QSC 现场核查' : '线上监控与运营核查'}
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
                      {category === 'offline' ? '巡店小结与整改项' : '运营建议与异常记录'}
                    </h4>
                    <div className="divide-y divide-[var(--ios-border)] overflow-hidden rounded-[18px] border border-[var(--ios-border)] bg-[var(--ios-surface)] shadow-[0_6px_18px_-8px_rgba(0,0,0,0.18)]">
                      <div className="px-4 py-3">
                        <span className="block text-[11px] font-medium text-[var(--ios-ink-3)]">
                          {category === 'offline' ? '经营机会点' : '运营优化建议'}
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
                        {category === 'offline' ? '现场照片' : '监控 / 平台截图'}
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
                  提交巡检报告
                </button>
              </div>
            </footer>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

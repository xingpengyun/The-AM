import { useMemo, useRef, useState, useSyncExternalStore } from 'react'
import Ico from '@/components/Ico'
import { WatermarkCameraModal } from '@/components/patrol/WatermarkCameraModal'
import {
  formatDeadlineCountdown,
  getEffectiveRectifyStatus,
  submitStoreItemRectify,
  submitStoreRectifyPhotos,
  usePatrolRectifyTasks,
  type PatrolRectifyItemEntry,
  type PatrolRectifyTask
} from '@/data/patrol-rectify'
import {
  PATROL_CATEGORY_BY_KEY,
  isSelfCheckReport,
  usePatrolReports,
  type PatrolReportRecord
} from '@/data/patrol-reports'
import { toast } from '@/lib/toast'

const STORE_RECTIFY_STORAGE_KEY = 'bonbon:store-rectify:v1'

export interface StoreRectifySubmission {
  taskId: string
  note: string
  photos: string[]
  submittedBy: string
  submittedAt: string
}

export interface StoreRectifyTask {
  id: string
  reportId: string
  categoryLabel: string
  title: string
  storeName: string
  sender: string
  timeLabel: string
  score?: number
  summary: string
  issues: string[]
  opportunities?: string
  deadline: string
  report?: PatrolReportRecord
}

let cachedMap: Record<string, StoreRectifySubmission> = loadRectifyMap()
const listeners = new Set<() => void>()

function loadRectifyMap(): Record<string, StoreRectifySubmission> {
  try {
    const raw = window.localStorage.getItem(STORE_RECTIFY_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, StoreRectifySubmission>)
      : {}
  } catch {
    return {}
  }
}

function saveRectifySubmission(sub: StoreRectifySubmission): void {
  cachedMap = { ...cachedMap, [sub.taskId]: sub }
  try {
    window.localStorage.setItem(STORE_RECTIFY_STORAGE_KEY, JSON.stringify(cachedMap))
  } catch {
    /* ignore */
  }
  listeners.forEach((fn) => fn())
}

export function useStoreRectifyMap(): Record<string, StoreRectifySubmission> {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => cachedMap,
    () => cachedMap
  )
}

export function buildRectifyTasksFromReports(
  reports: PatrolReportRecord[],
  storeFilter?: string
): StoreRectifyTask[] {
  const nonSelfCheck = reports.filter((rep) => !isSelfCheckReport(rep))
  const scoped = storeFilter
    ? nonSelfCheck.filter((rep) => rep.storeName === storeFilter)
    : nonSelfCheck

  if (scoped.length === 0) {
    return []
  }

  const tasks: StoreRectifyTask[] = []
  for (const rep of scoped.slice(0, 30)) {
    const failedList = (rep.checklist ?? []).filter((item) => !item.passed && !item.notApplicable)
    const failedItems = failedList.map((item) => {
      const hourTag =
        typeof item.rectifyHours === 'number'
          ? item.rectifyHours <= 0
            ? ' · 立即整改'
            : ` · 限${item.rectifyHours}h`
          : ''
      const base = item.note ? `${item.title}（${item.note}）` : item.title
      return `${base}${hourTag}`
    })
    const issueLines =
      failedItems.length > 0
        ? failedItems
        : rep.issues
          ? rep.issues
              .split(/[\n；;]+/)
              .map((s) => s.trim())
              .filter(Boolean)
          : []
    const needsRectify = issueLines.length > 0 || (typeof rep.score === 'number' && rep.score < 85)
    if (!needsRectify) continue
    const catMeta = PATROL_CATEGORY_BY_KEY[rep.category]
    const hoursList = failedList
      .map((c) => c.rectifyHours)
      .filter((h): h is number => typeof h === 'number' && Number.isFinite(h) && h >= 0)
    const minHours = hoursList.length > 0 ? Math.min(...hoursList) : 48
    tasks.push({
      id: `patrol-${rep.id}`,
      reportId: rep.id,
      categoryLabel: '待整改',
      title: `${catMeta?.moduleLabel ?? '线下巡检'}整改通知（${Math.max(issueLines.length, 1)} 项）`,
      storeName: rep.storeName,
      sender: `督导 · ${rep.inspectorName}`,
      timeLabel: rep.submittedAt || rep.patrolDate,
      score: rep.score,
      summary: rep.summary || '督导已完成本次巡检，请按要求落实整改并上传凭证。',
      issues: issueLines,
      opportunities: rep.opportunities || undefined,
      deadline: minHours <= 0 ? '立即整改' : `${minHours} 小时内`,
      report: rep
    })
  }
  return tasks
}

function formatNow(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

interface MobileStoreRectifyViewProps {
  storeName?: string
  operatorName: string
  initialTaskId?: string | null
  onBack: () => void
}

export default function MobileStoreRectifyView({
  storeName,
  operatorName,
  initialTaskId,
  onBack
}: MobileStoreRectifyViewProps) {
  const reports = usePatrolReports()
  const rectifyMap = useStoreRectifyMap()
  const tasks = useMemo(
    () => buildRectifyTasksFromReports(reports, storeName),
    [reports, storeName]
  )

  const [selectedId, setSelectedId] = useState<string | null>(initialTaskId ?? null)
  const [photos, setPhotos] = useState<string[]>([])
  const [itemDrafts, setItemDrafts] = useState<Record<string, { note: string; photos: string[] }>>({})
  const [cameraTargetItemId, setCameraTargetItemId] = useState<string | null>(null)
  const [uploadTargetItemId, setUploadTargetItemId] = useState<string | null>(null)
  const [cameraOpen, setCameraOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const workflowTasks = usePatrolRectifyTasks()
  const workflowByReportId = useMemo(
    () => new Map<string, PatrolRectifyTask>(workflowTasks.map((t) => [t.reportId, t])),
    [workflowTasks]
  )

  const selected = useMemo(
    () => tasks.find((t) => t.id === selectedId) ?? null,
    [tasks, selectedId]
  )

  function openTask(task: StoreRectifyTask): void {
    const existing = rectifyMap[task.id]
    const wf = workflowByReportId.get(task.reportId)
    setSelectedId(task.id)
    setPhotos(existing?.photos ?? wf?.storePhotos ?? [])
    const nextDrafts: Record<string, { note: string; photos: string[] }> = {}
    for (const entry of wf?.itemRectifications ?? []) {
      nextDrafts[entry.itemId] = {
        note: entry.storeNote ?? '',
        photos: entry.storePhotos ? [...entry.storePhotos] : []
      }
    }
    setItemDrafts(nextDrafts)
  }

  function handlePickPhotos(files: FileList | null): void {
    if (!files || files.length === 0) return
    const targetItem = uploadTargetItemId
    if (targetItem) {
      const curLen = itemDrafts[targetItem]?.photos.length ?? 0
      const list = Array.from(files).slice(0, Math.max(0, 4 - curLen))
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
    const list = Array.from(files).slice(0, Math.max(0, 4 - photos.length))
    for (const file of list) {
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPhotos((prev) => (prev.length >= 4 ? prev : [...prev, reader.result as string]))
        }
      }
      reader.readAsDataURL(file)
    }
  }

  function handleSubmitItem(itemId: string, itemTitle: string): void {
    if (!selected?.report) return
    const draft = itemDrafts[itemId] ?? { note: '', photos: [] }
    if (draft.photos.length === 0) {
      toast(`请先为「${itemTitle}」拍摄或上传整改照片`, 'warning')
      return
    }
    submitStoreItemRectify(
      selected.reportId,
      itemId,
      { photos: draft.photos, note: '', submittedBy: operatorName },
      selected.report
    )
    toast(`「${itemTitle}」整改已提交`, 'success')
  }

  function handleSubmitRectify(): void {
    if (!selected) return
    if (photos.length === 0) {
      toast('请至少上传 1 张整改照片凭证', 'warning')
      return
    }
    saveRectifySubmission({
      taskId: selected.id,
      note: '',
      photos,
      submittedBy: operatorName,
      submittedAt: formatNow()
    })
    submitStoreRectifyPhotos(
      selected.reportId,
      { photos, note: '', submittedBy: operatorName },
      selected.report
    )
    toast('整改照片已回传，等待督导确认', 'success')
  }

  if (selected) {
    const submitted = rectifyMap[selected.id]
    const wf = workflowByReportId.get(selected.reportId)
    const effStatus = wf ? getEffectiveRectifyStatus(wf) : submitted ? 'submitted' : 'pending'
    const countdown = wf ? formatDeadlineCountdown(wf.deadlineAt) : null
    const statusBadge =
      effStatus === 'approved'
        ? { text: '督导已确认 · 整改完成', cls: 'bg-[#E5F7F0] text-[#059669] dark:bg-[#10B981]/20 dark:text-[#6EE7B7]' }
        : effStatus === 'submitted'
          ? { text: '已回传照片 · 待督导确认', cls: 'bg-[#EEF2FF] text-[#4F46E5] dark:bg-[#637BFF]/20 dark:text-[#9BB0FF]' }
          : effStatus === 'escalated_special'
            ? { text: '超期未整改 · 稽核已转专项', cls: 'bg-[#FFE4E6] text-[#E11D48] dark:bg-[#E11D48]/20 dark:text-[#FDA4AF]' }
            : effStatus === 'overdue_pending_audit'
              ? { text: `${countdown?.label ?? '已超期'} · 待稽核确认`, cls: 'bg-[#FFE4E6] text-[#E11D48] dark:bg-[#E11D48]/20 dark:text-[#FDA4AF]' }
              : { text: countdown ? countdown.label : `限期 ${selected.deadline}`, cls: 'bg-[#FEF3C7] text-[#B45309] dark:bg-[#F59E0B]/20 dark:text-[#FCD34D]' }
    return (
      <div className="space-y-4 pt-1 pb-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-[#24252C] shadow-[0_6px_18px_-8px_rgba(36,37,44,0.16)] transition-transform active:scale-90 dark:bg-[#1A1A1D] dark:text-white"
            aria-label="返回整改列表"
          >
            <Ico name="chevron-left" size={16} />
          </button>
          <h2 className="truncate text-[16.5px] font-bold tracking-[-0.02em] text-[#24252C] dark:text-white">
            门店巡检整改
          </h2>
          <span className="h-10 w-10 shrink-0" />
        </div>

        <div className="space-y-3.5 rounded-[22px] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D]">
          <div className="flex items-center justify-between gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${statusBadge.cls}`}>
              {statusBadge.text}
            </span>
            <span className="text-[11px] tabular-nums text-[#6E6A7C] dark:text-white/50">
              {selected.timeLabel}
            </span>
          </div>

          <div>
            <h3 className="text-[15.5px] font-bold text-[#24252C] dark:text-white">
              {selected.title}
            </h3>
            <p className="mt-1 text-[12px] text-[#6E6A7C] dark:text-white/55">
              {selected.storeName} · {selected.sender}
            </p>
          </div>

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

          {(() => {
            const checklistFailed = (selected.report?.checklist ?? []).filter(
              (c) =>
                !c.notApplicable &&
                (!c.passed || (c.selectedScore !== undefined && c.selectedScore < 0))
            )
            if (checklistFailed.length > 0) {
              const entryByItemId = new Map<string, PatrolRectifyItemEntry>(
                (wf?.itemRectifications ?? []).map((e) => [e.itemId, e])
              )
              return (
                <div className="space-y-3">
                  {checklistFailed.map((item, idx) => {
                    const entry = entryByItemId.get(item.id)
                    const itemStatus = entry?.status ?? 'pending'
                    const hours = typeof item.rectifyHours === 'number' ? item.rectifyHours : 48
                    const cd = entry?.deadlineAt ? formatDeadlineCountdown(entry.deadlineAt) : null
                    const pillCls =
                      itemStatus === 'approved'
                        ? 'bg-[#E5F7F0] text-[#059669] dark:bg-[#10B981]/20 dark:text-[#6EE7B7]'
                        : itemStatus === 'submitted'
                          ? 'bg-[#EEF2FF] text-[#4F46E5] dark:bg-[#637BFF]/20 dark:text-[#9BB0FF]'
                          : itemStatus === 'rejected'
                            ? 'bg-[#FFE4E6] text-[#E11D48] dark:bg-[#E11D48]/20 dark:text-[#FDA4AF]'
                            : 'bg-[#FEF3C7] text-[#B45309] dark:bg-[#F59E0B]/20 dark:text-[#FCD34D]'
                    const pillText =
                      itemStatus === 'approved'
                        ? '已整改完成'
                        : itemStatus === 'submitted'
                          ? '待督导确认'
                          : itemStatus === 'rejected'
                            ? '已退回重改'
                            : cd
                              ? `${hours <= 0 ? '立即' : `限${hours}h`} · ${cd.label}`
                              : hours <= 0
                                ? '立即整改'
                                : `限 ${hours} 小时内`
                    const draft = itemDrafts[item.id] ?? { note: '', photos: [] }
                    return (
                      <div
                        key={item.id}
                        className="space-y-2.5 rounded-2xl bg-[#F5F4FA] p-3.5 dark:bg-white/[0.05]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-[11px] font-semibold text-[#6E6A7C] dark:text-white/55">
                            {String(idx + 1).padStart(2, '0')} · {item.group}
                          </span>
                          <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${pillCls}`}>
                            {pillText}
                          </span>
                        </div>
                        <p className="text-[13.5px] font-semibold text-[#24252C] dark:text-white">
                          {item.title}
                        </p>
                        {item.note ? (
                          <p className="text-[12px] text-[#E11D48] dark:text-[#FDA4AF]">
                            巡检问题：{item.note}
                          </p>
                        ) : null}
                        {item.rectifyPhotoGuide?.trim() ? (
                          <p className="rounded-xl bg-[#EEF2FF] px-2.5 py-1.5 text-[11.5px] text-[#4F46E5] dark:bg-[#637BFF]/14 dark:text-[#A5B4FC]">
                            拍照指引：{item.rectifyPhotoGuide.trim()}
                          </p>
                        ) : null}
                        {itemStatus === 'rejected' && entry?.reviewNote ? (
                          <p className="rounded-xl bg-[#FFE4E6] px-2.5 py-1.5 text-[11.5px] text-[#BE123C] dark:bg-[#E11D48]/18 dark:text-[#FDA4AF]">
                            督导退回：{entry.reviewNote}
                          </p>
                        ) : null}
                        {itemStatus === 'approved' ? (
                          <div className="space-y-1.5 rounded-xl bg-[#E5F7F0] p-2.5 text-[12px] text-[#059669] dark:bg-[#10B981]/15 dark:text-[#6EE7B7]">
                            <div className="font-semibold">
                              已由 {entry?.reviewedBy ?? '督导'} 确认通过
                            </div>
                            {entry?.storeNote ? <p>{entry.storeNote}</p> : null}
                          </div>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-[#6E6A7C] dark:text-white/55">
                                整改照片（{draft.photos.length}/4）
                              </span>
                              {draft.photos.length < 4 ? (
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCameraTargetItemId(item.id)
                                      setCameraOpen(true)
                                    }}
                                    className="inline-flex items-center gap-1 rounded-full bg-[#5F33E1]/12 px-2.5 py-1 text-[11px] font-semibold text-[#5F33E1] dark:text-[#C4B5FD]"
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
                                    className="text-[11px] font-semibold text-[#5F33E1] dark:text-[#C4B5FD]"
                                  >
                                    + 相册上传
                                  </button>
                                </div>
                              ) : null}
                            </div>
                            {draft.photos.length > 0 ? (
                              <div className="grid grid-cols-4 gap-1.5">
                                {draft.photos.map((src, pIdx) => (
                                  <div key={pIdx} className="relative aspect-square overflow-hidden rounded-lg">
                                    <img src={src} alt={`整改图 ${pIdx + 1}`} className="h-full w-full object-cover" />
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
                                      className="absolute right-1 top-1 grid h-4.5 w-4.5 place-items-center rounded-full bg-black/60 text-[10px] text-white"
                                    >
                                      ×
                                    </button>
                                  </div>
                                ))}
                              </div>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => handleSubmitItem(item.id, item.title)}
                              className="w-full rounded-[12px] bg-[#5F33E1] py-2 text-[12.5px] font-bold text-white transition active:scale-[0.985]"
                            >
                              {itemStatus === 'submitted' ? '更新本项整改' : '提交本项整改'}
                            </button>
                          </>
                        )}
                      </div>
                    )
                  })}
                </div>
              )
            }

            return (
              <>
                {selected.issues.length > 0 ? (
                  <div className="space-y-2 rounded-2xl bg-[#FFF1F2] p-3.5 dark:bg-[#E11D48]/12">
                    <span className="text-[12px] font-bold text-[#BE123C] dark:text-[#FDA4AF]">
                      待整改扣分项
                    </span>
                    <ol className="list-decimal space-y-1.5 pl-4 text-[12.5px] leading-relaxed text-[#24252C] dark:text-white/90">
                      {selected.issues.map((issue, idx) => (
                        <li key={`${selected.id}-iss-${idx}`}>{issue}</li>
                      ))}
                    </ol>
                  </div>
                ) : null}

                <div className="space-y-2 pt-1">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-semibold text-[#24252C] dark:text-white">
                        整改凭证照片（{photos.length}/4）
                      </span>
                      {photos.length < 4 ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setCameraTargetItemId(null)
                              setCameraOpen(true)
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-[#5F33E1]/12 px-2.5 py-1 text-[11.5px] font-semibold text-[#5F33E1] dark:text-[#C4B5FD]"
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
                            className="text-[11.5px] font-semibold text-[#5F33E1] dark:text-[#C4B5FD]"
                          >
                            + 相册上传
                          </button>
                        </div>
                      ) : null}
                    </div>
                    {photos.length > 0 ? (
                      <div className="grid grid-cols-4 gap-2">
                        {photos.map((src, idx) => (
                          <div key={idx} className="relative aspect-square overflow-hidden rounded-xl">
                            <img src={src} alt={`整改图 ${idx + 1}`} className="h-full w-full object-cover" />
                            <button
                              type="button"
                              onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                              className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/60 text-[11px] text-white"
                              aria-label="删除照片"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSubmitRectify}
                  className="w-full rounded-[14px] bg-[#5F33E1] py-2.5 text-[13px] font-bold text-white shadow-[0_10px_24px_-8px_rgba(95,51,225,0.45)] transition active:scale-[0.985]"
                >
                  {submitted ? '更新整改提交' : '提交整改完成'}
                </button>
              </>
            )
          })()}

          {submitted ? (
            <p className="text-center text-[11px] text-[#6E6A7C] dark:text-white/50">
              最近提交：{submitted.submittedBy} · {submitted.submittedAt}
            </p>
          ) : null}
        </div>

        <WatermarkCameraModal
          open={cameraOpen}
          brandName="云阿蛮"
          storeName={selected.storeName}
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
              setPhotos((prev) => (prev.length >= 4 ? prev : [...prev, dataUrl]))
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

  const pendingCount = tasks.filter((t) => !rectifyMap[t.id]).length

  return (
    <div className="space-y-4 pt-1 pb-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-[#24252C] shadow-[0_6px_18px_-8px_rgba(36,37,44,0.16)] transition-transform active:scale-90 dark:bg-[#1A1A1D] dark:text-white"
          aria-label="返回"
        >
          <Ico name="chevron-left" size={16} />
        </button>
        <h2 className="truncate text-[18px] font-bold tracking-[-0.02em] text-[#24252C] dark:text-white">
          门店巡检整改
        </h2>
        <span className="shrink-0 text-[11.5px] font-semibold tabular-nums text-[#E11D48] dark:text-[#FDA4AF]">
          {pendingCount > 0 ? `${pendingCount} 项待改` : '已清零'}
        </span>
      </div>

      {tasks.length === 0 ? (
        <div className="rounded-[20px] bg-white p-8 text-center text-[12.5px] text-[#6E6A7C] shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:text-white/55">
          当前暂无待整改任务
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map((task) => {
            const sub = rectifyMap[task.id]
            const wf = workflowByReportId.get(task.reportId)
            const eff = wf ? getEffectiveRectifyStatus(wf) : sub ? 'submitted' : 'pending'
            const cd = wf ? formatDeadlineCountdown(wf.deadlineAt) : null
            const badgeText =
              eff === 'approved'
                ? '已整改完成'
                : eff === 'submitted'
                  ? '待督导确认'
                  : eff === 'overdue_pending_audit' || eff === 'escalated_special'
                    ? (cd?.label ?? '已超期')
                    : cd
                      ? cd.label
                      : `限 ${task.deadline}`
            const badgeCls =
              eff === 'approved'
                ? 'bg-[#E5F7F0] text-[#059669] dark:bg-[#10B981]/20 dark:text-[#6EE7B7]'
                : eff === 'submitted'
                  ? 'bg-[#EEF2FF] text-[#4F46E5] dark:bg-[#637BFF]/20 dark:text-[#9BB0FF]'
                  : eff === 'overdue_pending_audit' || eff === 'escalated_special'
                    ? 'bg-[#FFE4E6] text-[#E11D48] dark:bg-[#E11D48]/20 dark:text-[#FDA4AF]'
                    : 'bg-[#FEF3C7] text-[#B45309] dark:bg-[#F59E0B]/20 dark:text-[#FCD34D]'
            return (
              <button
                key={task.id}
                type="button"
                onClick={() => openTask(task)}
                className="w-full space-y-2 rounded-[18px] bg-white p-4 text-left shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] transition-transform active:scale-[0.985] dark:bg-[#1A1A1D]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${badgeCls}`}>
                    {badgeText}
                  </span>
                  <span className="text-[10.5px] tabular-nums text-[#6E6A7C] dark:text-white/45">
                    {task.timeLabel}
                  </span>
                </div>
                <p className="text-[14px] font-semibold text-[#24252C] dark:text-white">
                  {task.title}
                </p>
                <p className="line-clamp-2 text-[12px] text-[#6E6A7C] dark:text-white/55">
                  {task.summary}
                </p>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'
import { useInspectionTrainingStore } from '@/data/inspection-training'
import {
  PEIXUN_GANTT_LABELS,
  formatDateISO,
  type GanttBoardLabels,
  type GanttScheduleStore,
  type PeixunGanttItem,
  type PeixunTrainingStore
} from '@/data/peixun-gantt'
import {
  appendStoreTrainingRecord,
  type StoreTraineeScore,
  type StoreTrainingRecord,
  type StoreTrainingResult
} from '@/data/stores'
import { toast } from '@/lib/toast'
import { getSession } from '@/utils/auth'
import type { StoreStaffAccount } from '@/types/domain'

export interface PeixunAssessmentModalProps {
  item: PeixunGanttItem | null
  trainingStoreName: string
  staffAccounts: StoreStaffAccount[]
  onClose: () => void
  onSubmitted: (
    item: PeixunGanttItem,
    record: Omit<StoreTrainingRecord, 'id' | 'submittedAt'>
  ) => void
}

interface TraineeDraftRow {
  key: string
  staffId?: string
  name: string
  role: string
  score: string
  passed: boolean
  remark: string
  isManual?: boolean
}

const RESULT_OPTIONS: StoreTrainingResult[] = ['通过', '补考通过', '未通过需复训']

function matchTrainees(
  staffAccounts: StoreStaffAccount[],
  storeId: string,
  storeName: string
): StoreStaffAccount[] {
  return staffAccounts.filter(
    (acc) =>
      acc.status !== 'disabled' &&
      ((storeId && acc.storeId === storeId) ||
        (storeName && acc.storeName === storeName))
  )
}

export function PeixunAssessmentModal({
  item,
  trainingStoreName,
  staffAccounts,
  onClose,
  onSubmitted
}: PeixunAssessmentModalProps) {
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [result, setResult] = useState<StoreTrainingResult>('通过')
  const [summary, setSummary] = useState('')
  const [rows, setRows] = useState<TraineeDraftRow[]>([])

  useEffect(() => {
    if (!item) return
    setStartDate(item.startDate)
    setEndDate(item.endDate)
    setResult('通过')
    setSummary('')
    const matched = matchTrainees(staffAccounts, item.storeId, item.storeName)
    setRows(
      matched.map((acc) => ({
        key: acc.id,
        staffId: acc.id,
        name: acc.name,
        role: acc.role,
        score: '90',
        passed: true,
        remark: ''
      }))
    )
  }, [item, staffAccounts])

  const handleAddManualRow = () => {
    setRows((prev) => [
      ...prev,
      {
        key: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: '',
        role: '店员',
        score: '90',
        passed: true,
        remark: '',
        isManual: true
      }
    ])
  }

  const updateRow = (key: string, patch: Partial<TraineeDraftRow>) => {
    setRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row))
    )
  }

  const removeRow = (key: string) => {
    setRows((prev) => prev.filter((row) => row.key !== key))
  }

  const handleSubmit = () => {
    if (!item) return
    const cleanStart = startDate || item.startDate
    const cleanEnd = endDate && endDate >= cleanStart ? endDate : cleanStart

    const parsedTrainees: StoreTraineeScore[] = []
    for (const row of rows) {
      const cleanName = row.name.trim()
      if (!cleanName) {
        toast('请填写参训人员姓名或移除空白行', 'warning')
        return
      }
      const numScore = Number(row.score)
      const clampedScore = Number.isFinite(numScore)
        ? Math.min(100, Math.max(0, Math.round(numScore)))
        : 0
      parsedTrainees.push({
        staffId: row.staffId,
        name: cleanName,
        role: row.role.trim() || '店员',
        score: clampedScore,
        passed: row.passed,
        remark: row.remark.trim() || undefined
      })
    }

    const session = getSession()
    const submittedBy = session?.displayName || '培训部'

    onSubmitted(item, {
      trainingStoreName: trainingStoreName || '培训基地',
      startDate: cleanStart,
      endDate: cleanEnd,
      result,
      trainees: parsedTrainees,
      summary: summary.trim() || undefined,
      submittedBy,
      sourceScheduleId: item.id
    })
  }

  return (
    <AnimatePresence>
      {item ? (
        <motion.div
          key="pxg-assess-backdrop"
          {...BACKDROP_VARIANTS}
          transition={BACKDROP_TRANSITION}
          className="pxg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="培训结业考核提交"
          onClick={onClose}
        >
          <motion.div
            key="pxg-assess-card"
            {...MODAL_VARIANTS}
            transition={SPRING_PANEL}
            className="pxg-modal pxg-assess-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pxg-modal-head">
              <span>提交培训考核结果 · {item.storeName || item.title}</span>
              <button
                type="button"
                className="pxg-bar-more"
                onClick={onClose}
                aria-label="关闭"
              >
                ×
              </button>
            </div>

            <div className="pxg-modal-body">
              <div className="pxg-assess-meta-bar">
                <span>培训门店 / 导师：{trainingStoreName}</span>
                <span>原排期：{item.startDate} ~ {item.endDate}</span>
              </div>

              <div className="pxg-field-row">
                <div className="pxg-field">
                  <label htmlFor="pxg-assess-start">实际培训开始日期</label>
                  <input
                    id="pxg-assess-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      const next = e.target.value
                      setStartDate(next)
                      if (endDate < next) setEndDate(next)
                    }}
                  />
                </div>
                <div className="pxg-field">
                  <label htmlFor="pxg-assess-end">考核 / 结业日期</label>
                  <input
                    id="pxg-assess-end"
                    type="date"
                    value={endDate}
                    min={startDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="pxg-field">
                <label>门店培训结果</label>
                <div className="pxg-assess-result-group">
                  {RESULT_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className={`pxg-assess-result-btn${
                        result === opt ? ' is-active' : ''
                      }${opt === '未通过需复训' ? ' is-danger' : ''}`}
                      onClick={() => setResult(opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pxg-field">
                <div className="pxg-assess-label-row">
                  <label>
                    参训人员考核成绩
                    <span className="pxg-field-sub">
                      （默认同步「加盟商管理」员工账号，可调整分数或增补）
                    </span>
                  </label>
                  <button
                    type="button"
                    className="pxg-assess-add-btn"
                    onClick={handleAddManualRow}
                  >
                    + 添加参训人
                  </button>
                </div>

                {rows.length === 0 ? (
                  <div className="pxg-trainees-empty">
                    该门店暂无员工账号，可点击右上角「+ 添加参训人」录入考核成绩，或直接提交门店整体结果。
                  </div>
                ) : (
                  <div className="pxg-assess-rows">
                    {rows.map((row) => (
                      <div key={row.key} className="pxg-assess-row">
                        <input
                          type="text"
                          className="pxg-assess-name-input"
                          placeholder="姓名"
                          value={row.name}
                          onChange={(e) => updateRow(row.key, { name: e.target.value })}
                        />
                        <input
                          type="text"
                          className="pxg-assess-role-input"
                          placeholder="岗位"
                          value={row.role}
                          onChange={(e) => updateRow(row.key, { role: e.target.value })}
                        />
                        <div className="pxg-assess-score-wrap">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={row.score}
                            onChange={(e) => {
                              const val = e.target.value
                              const num = Number(val)
                              updateRow(row.key, {
                                score: val,
                                passed: Number.isFinite(num) ? num >= 60 : row.passed
                              })
                            }}
                          />
                          <span>分</span>
                        </div>
                        <button
                          type="button"
                          className={`pxg-assess-pass-btn${
                            row.passed ? ' is-pass' : ' is-fail'
                          }`}
                          onClick={() => updateRow(row.key, { passed: !row.passed })}
                        >
                          {row.passed ? '合格' : '不合格'}
                        </button>
                        <input
                          type="text"
                          className="pxg-assess-remark-input"
                          placeholder="个人考核评语（选填）"
                          value={row.remark}
                          onChange={(e) => updateRow(row.key, { remark: e.target.value })}
                        />
                        {row.isManual && (
                          <button
                            type="button"
                            className="pxg-assess-row-del"
                            aria-label="删除此行"
                            onClick={() => removeRow(row.key)}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pxg-field">
                <label htmlFor="pxg-assess-summary">培训总结与交接备注（选填）</label>
                <textarea
                  id="pxg-assess-summary"
                  rows={2}
                  placeholder="记录门店实操掌握情况、薄弱环节或复训安排..."
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                />
              </div>
            </div>

            <div className="pxg-modal-foot">
              <span className="pxg-field-sub">
                提交后将归档至「全门店管理 → 门店培训信息」并移出排期表
              </span>
              <div className="pxg-modal-actions">
                <button type="button" className="pxg-tool-btn" onClick={onClose}>
                  取消
                </button>
                <button
                  type="button"
                  className="pxg-tool-btn is-primary"
                  onClick={handleSubmit}
                >
                  提交并归档
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

export interface PeixunAssessmentListSectionProps {
  items: PeixunGanttItem[]
  trainingStores: PeixunTrainingStore[]
  scheduleStore: GanttScheduleStore
  labels?: GanttBoardLabels
}

/* 底部全宽「待考核结业提交」面板（与客服部「推送展示」同布局规范，挂于工作台主卡片下方） */
export function PeixunAssessmentListSection({
  items,
  trainingStores,
  scheduleStore,
  labels = PEIXUN_GANTT_LABELS
}: PeixunAssessmentListSectionProps) {
  const { staffAccounts } = useInspectionTrainingStore()
  const [assessmentItem, setAssessmentItem] = useState<PeixunGanttItem | null>(null)
  const todayIso = useMemo(() => formatDateISO(new Date()), [])

  const trainingStoreMap = useMemo(
    () => new Map(trainingStores.map((ts) => [ts.id, ts])),
    [trainingStores]
  )

  const dueItems = useMemo(
    () =>
      items
        .filter((it) => it.endDate <= todayIso)
        .sort((a, b) => a.endDate.localeCompare(b.endDate)),
    [items, todayIso]
  )

  const handleSubmitted = (
    item: PeixunGanttItem,
    record: Omit<StoreTrainingRecord, 'id' | 'submittedAt'>
  ) => {
    const saved = appendStoreTrainingRecord({
      storeId: item.storeId,
      storeName: item.storeName || item.title,
      record
    })
    if (!saved) {
      toast('未在「全门店管理」匹配到该门店档案，无法归档（请先关联具体门店）', 'warning', 3600)
      return
    }
    scheduleStore.deleteItem(item.id)
    setAssessmentItem(null)
    toast(
      `已将「${saved.name}」培训考核归档至「全门店管理 → 培训信息」，并移出当前排期表`,
      'success',
      3400
    )
  }

  return (
    <>
      <aside className="dept-node-info" aria-label="待考核结业提交">
        <div className="dept-rec-head">
          <div>
            <span className="dept-info-kicker">待考核结业提交</span>
            <div className="dept-rec-sub">
              培训最后一天到期后展示于此（共 {dueItems.length} 家待提交），提交培训时间、结果与个人成绩后自动归档至「全门店管理 → 培训信息」并移出排期表
            </div>
          </div>
          <div className="dept-rec-tabs">
            <span className="rounded-full bg-[var(--min-blue-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--min-blue-ink)]">
              待提交 {dueItems.length}
            </span>
          </div>
        </div>

        <div className="dept-rec-list">
          {dueItems.length === 0 ? (
            <div className="dept-rec-empty">
              <p>暂无到期考核门店</p>
              <span>当排期到达最后一天考核日后，门店将自动出现在此区域供提交考核成绩</span>
            </div>
          ) : (
            dueItems.map((it) => {
              const lane = trainingStoreMap.get(it.trainingStoreId) ?? trainingStores[0]
              const isTodayDue = it.endDate === todayIso
              const dueTrainees = matchTrainees(staffAccounts, it.storeId, it.storeName)
              const traineeNames = dueTrainees.map((t) => `${t.name}(${t.role})`).join('、')
              return (
                <div
                  key={it.id}
                  className={`dept-rec-card ${isTodayDue ? 'is-tone-blue' : 'is-tone-amber'}`}
                >
                  <div className="dept-rec-card-top">
                    <div className="dept-rec-card-title">
                      <span className="truncate font-bold text-[var(--min-ink)]">
                        {it.storeName || it.title}
                      </span>
                      <span className="dept-rec-stage-tag">
                        {lane?.name ?? labels.laneNoun}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                          isTodayDue
                            ? 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                            : 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
                        }`}
                      >
                        {isTodayDue ? '今日考核日' : '到期未提交'}
                      </span>
                    </div>
                  </div>

                  <div className="dept-rec-steps">
                    <div className="dept-rec-step">
                      <span className="dept-rec-step-code">培训周期</span>
                      <span className="tabular-nums text-[var(--min-ink)]">
                        {it.startDate} ~ {it.endDate}
                      </span>
                    </div>
                    <div className="dept-rec-step">
                      <span className="dept-rec-step-code">培训人员</span>
                      <span className="text-[var(--min-ink)]">
                        {dueTrainees.length > 0
                          ? `${traineeNames}（${dueTrainees.length}人）`
                          : '暂未在加盟商管理创建员工账号'}
                      </span>
                    </div>
                    {it.description ? (
                      <div className="dept-rec-step">
                        <span className="dept-rec-step-code">备注</span>
                        <span className="truncate text-[var(--min-ink-2)]">
                          {it.description}
                        </span>
                      </div>
                    ) : null}
                  </div>

                  <div className="dept-rec-actions">
                    <button
                      type="button"
                      className="dept-rec-btn is-next"
                      onClick={() => setAssessmentItem(it)}
                    >
                      <Ico name="clipboard" size={12} />
                      <span>提交考核结果</span>
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </aside>

      <PeixunAssessmentModal
        item={assessmentItem}
        trainingStoreName={
          (assessmentItem &&
            trainingStoreMap.get(assessmentItem.trainingStoreId)?.name) ||
          labels.laneNoun
        }
        staffAccounts={staffAccounts}
        onClose={() => setAssessmentItem(null)}
        onSubmitted={handleSubmitted}
      />
    </>
  )
}

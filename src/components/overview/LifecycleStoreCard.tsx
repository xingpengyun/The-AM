import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import type { StoreFilingRecord } from '@/data/kefu-filing'
import type { PatrolReportRecord, PatrolVisitLog } from '@/data/patrol-reports'
import type { PeixunGanttItem } from '@/data/peixun-gantt'
import type { StoreRecord } from '@/data/stores'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'

export type LifecycleStageKey =
  | 'handover'
  | 'filing'
  | 'drawing'
  | 'training'
  | 'opening'
  | 'patrol'

export type StageState = 'done' | 'active' | 'pending'

export interface LifecycleStageDef {
  key: LifecycleStageKey
  label: string
  deptPath: string
  deptName: string
}

export const LIFECYCLE_STAGES: LifecycleStageDef[] = [
  { key: 'handover', label: '招商交接', deptPath: '/dept/zhaoshang', deptName: '招商中心' },
  { key: 'filing', label: '建群建档', deptPath: '/dept/kefu', deptName: '客服中心' },
  { key: 'drawing', label: '营建图纸', deptPath: '/dept/yingjian', deptName: '营建设计部' },
  { key: 'training', label: '运营培训', deptPath: '/dept/peixun', deptName: '培训部' },
  { key: 'opening', label: '督导开店', deptPath: '/dept/quyu', deptName: '区域督导部' },
  { key: 'patrol', label: '常态巡检', deptPath: '/dept/compliance', deptName: '巡检汇总' }
]

export interface LifecycleStoreItem {
  id: string
  kind: 'store' | 'lead'
  name: string
  region: string
  statusLabel: string
  franchiseeName: string
  ownerName: string
  dateLabel: string
  currentStage: LifecycleStageKey
  stageStates: Record<LifecycleStageKey, StageState>
  stageHints: Record<LifecycleStageKey, string>
  completedCount: number
  store?: StoreRecord
  filing?: StoreFilingRecord
  trainingSchedules: PeixunGanttItem[]
  supervisorSchedules: PeixunGanttItem[]
  openingReports: PatrolReportRecord[]
  patrolReports: PatrolReportRecord[]
  visits: PatrolVisitLog[]
  leadNote?: string
}

const MOSAIC_CHECK = new Set(['0,4', '1,3', '2,2', '3,1', '2,0'])
const MOSAIC_ACTIVE = new Set(['1,1', '1,2', '1,3', '2,1', '2,2', '2,3', '3,1', '3,2', '3,3'])
const MOSAIC_CELLS: Array<{ r: number; c: number; key: string }> = (() => {
  const list: Array<{ r: number; c: number; key: string }> = []
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      list.push({ r, c, key: `${r},${c}` })
    }
  }
  return list
})()

function StageMosaicIcon({ state, size = 16 }: { state: StageState; size?: number }) {
  const gap = 1.2
  const cell = (24 - gap * 4) / 5
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className="relative shrink-0 text-[var(--min-ink-3)]"
      aria-hidden="true"
    >
      {MOSAIC_CELLS.map(({ r, c, key }) => {
        const x = c * (cell + gap)
        const y = r * (cell + gap)
        if (state === 'done') {
          const isCheck = MOSAIC_CHECK.has(key)
          return (
            <rect
              key={key}
              x={x}
              y={y}
              width={cell}
              height={cell}
              rx={0.9}
              fill={isCheck ? '#16a34a' : 'currentColor'}
              fillOpacity={isCheck ? 1 : 0.14}
            />
          )
        }
        if (state === 'active') {
          const isMid = MOSAIC_ACTIVE.has(key)
          return (
            <rect
              key={key}
              x={x}
              y={y}
              width={cell}
              height={cell}
              rx={0.9}
              fill={isMid ? 'var(--primary)' : 'currentColor'}
              fillOpacity={isMid ? 0.85 : 0.14}
            />
          )
        }
        return (
          <rect
            key={key}
            x={x}
            y={y}
            width={cell}
            height={cell}
            rx={0.9}
            fill="currentColor"
            fillOpacity={0.18}
          />
        )
      })}
    </svg>
  )
}

export function LifecycleStoreCard({ item }: { item: LifecycleStoreItem }) {
  const navigate = useNavigate()
  const [modalStage, setModalStage] = useState<LifecycleStageKey | null>(null)

  useEffect(() => {
    if (!modalStage) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalStage(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [modalStage])

  const activeStageDef = modalStage
    ? LIFECYCLE_STAGES.find((s) => s.key === modalStage) ?? LIFECYCLE_STAGES[0]
    : null

  const renderModalBody = (stage: LifecycleStageKey) => {
    if (stage === 'handover') {
      return (
        <div className="divide-y divide-[var(--line-soft)] text-[12.5px]">
          <InfoRow label="合作模式" value={item.store?.cooperationMode || '招商跟进中'} />
          <InfoRow label="加盟商" value={item.franchiseeName || '待补充'} />
          <InfoRow label="联系电话" value={item.store?.phone || '待补充'} />
          <InfoRow label="签约日期" value={item.store?.signDate || item.dateLabel || '待签约'} />
          <InfoRow label="招商负责人" value={item.store?.bizManager || item.ownerName || '待分配'} />
          {item.leadNote ? <InfoRow label="交接备注" value={item.leadNote} /> : null}
        </div>
      )
    }

    if (stage === 'filing') {
      return (
        <div className="divide-y divide-[var(--line-soft)] text-[12.5px]">
          <InfoRow
            label="台账状态"
            value={item.store ? `已建群入库（${item.store.status}）` : '尚未完成建群建档'}
          />
          <InfoRow
            label="建档表单"
            value={
              item.filing
                ? item.filing.status === 'submitted'
                  ? `已提交（${item.filing.submittedAt || item.filing.updatedAt}）`
                  : `草稿暂存（${item.filing.updatedAt}）`
                : '待填写建档资料'
            }
          />
          <InfoRow label="归属仓库" value={item.store?.warehouse || '待分配'} />
          <InfoRow label="详细地址" value={item.store?.address || item.region} />
          <InfoRow label="区域经理" value={item.store?.regionalManager || '待分配'} />
        </div>
      )
    }

    if (stage === 'drawing') {
      const d = item.store?.drawings
      return d ? (
        <div className="divide-y divide-[var(--line-soft)] text-[12.5px]">
          <InfoRow label="施工图" value={d.constructionFile || '未上传'} />
          <InfoRow label="平面图" value={d.floorplanFile || '未上传'} />
          <InfoRow label="效果图" value={d.renderingFile || d.renderingLink || '未上传'} />
          <InfoRow label="推送人" value={d.pushedBy || '营建设计部'} />
          <InfoRow label="推送时间" value={d.pushedAt || d.drawingDate || '-'} />
        </div>
      ) : (
        <EmptyHint text="营建设计部尚未推送该门店图纸资料" />
      )
    }

    if (stage === 'training') {
      const recs = item.store?.trainingRecords ?? []
      return (
        <div className="space-y-4">
          {item.trainingSchedules.length > 0 ? (
            <div className="space-y-1.5">
              <h4 className="text-[12px] font-bold text-[var(--min-ink-2)]">
                培训排期（{item.trainingSchedules.length}）
              </h4>
              <div className="divide-y divide-[var(--line-soft)] border-t border-[var(--line-soft)]">
                {item.trainingSchedules.map((sc) => (
                  <div
                    key={sc.id}
                    className="flex items-center justify-between gap-3 py-2.5 text-[12.5px]"
                  >
                    <span className="font-medium text-[var(--min-ink)]">
                      {sc.startDate} ~ {sc.endDate}
                    </span>
                    <span className="text-[11.5px] text-[var(--min-ink-3)]">
                      {sc.completed ? '已完成培训' : '排期进行中'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {recs.length > 0 ? (
            <div className="space-y-1.5">
              <h4 className="text-[12px] font-bold text-[var(--min-ink-2)]">
                考核结业记录（{recs.length}）
              </h4>
              <div className="divide-y divide-[var(--line-soft)] border-t border-[var(--line-soft)]">
                {recs.map((rec) => (
                  <div key={rec.id} className="space-y-1 py-2.5 text-[12.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--min-ink)]">
                        {rec.trainingStoreName}（{rec.startDate} ~ {rec.endDate}）
                      </span>
                      <span className="rounded-full bg-[var(--min-mint-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--min-mint-ink)]">
                        {rec.result}
                      </span>
                    </div>
                    {rec.summary ? (
                      <p className="text-[12px] text-[var(--min-ink-3)]">{rec.summary}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {item.trainingSchedules.length === 0 && recs.length === 0 ? (
            <EmptyHint text="运营/培训部尚未安排该门店培训排期" />
          ) : null}
        </div>
      )
    }

    if (stage === 'opening') {
      return (
        <div className="space-y-4">
          {item.supervisorSchedules.length > 0 ? (
            <div className="space-y-1.5">
              <h4 className="text-[12px] font-bold text-[var(--min-ink-2)]">
                督导下店排班（{item.supervisorSchedules.length}）
              </h4>
              <div className="divide-y divide-[var(--line-soft)] border-t border-[var(--line-soft)]">
                {item.supervisorSchedules.map((sc) => (
                  <div
                    key={sc.id}
                    className="flex items-center justify-between gap-3 py-2 text-[12.5px]"
                  >
                    <span className="font-medium text-[var(--min-ink)]">
                      {sc.startDate} ~ {sc.endDate}
                    </span>
                    <span className="text-[11.5px] text-[var(--min-ink-3)]">
                      {sc.storeName}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {item.openingReports.length > 0 ? (
            <div className="space-y-1.5">
              <h4 className="text-[12px] font-bold text-[var(--min-ink-2)]">
                开店阶段报告（已提交 {item.openingReports.length} 条）
              </h4>
              <div className="divide-y divide-[var(--line-soft)] border-t border-[var(--line-soft)]">
                {item.openingReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="flex items-start justify-between gap-3 py-2.5 text-[12px]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-[var(--min-ink)]">
                        {rep.openingData?.dayLabel || '开店阶段'} · {rep.inspectorName}
                      </div>
                      <div className="mt-0.5 text-[var(--min-ink-3)]">{rep.summary}</div>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--min-ink-3)]">
                      {rep.submittedAt}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {item.visits.length > 0 ? (
            <div className="space-y-1.5">
              <h4 className="text-[12px] font-bold text-[var(--min-ink-2)]">
                督导到店签到 / 签离（{item.visits.length} 次）
              </h4>
              <div className="divide-y divide-[var(--line-soft)] border-t border-[var(--line-soft)]">
                {item.visits.slice(0, 8).map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between gap-2 py-2 text-[11.5px] tabular-nums"
                  >
                    <span className="font-mono text-[var(--min-ink)]">
                      签到 {v.checkInAt.slice(5, 16)} · 签离{' '}
                      {v.checkOutAt ? v.checkOutAt.slice(5, 16) : '在店中'}
                    </span>
                    <span className="text-[var(--min-ink-3)]">{v.inspectorName}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {item.supervisorSchedules.length === 0 &&
          item.openingReports.length === 0 &&
          item.visits.length === 0 ? (
            <EmptyHint text="区域督导部尚未接入该门店开店带教" />
          ) : null}
        </div>
      )
    }

    // patrol
    return item.patrolReports.length > 0 ? (
      <div className="divide-y divide-[var(--line-soft)]">
        {item.patrolReports.map((rep) => (
          <div key={rep.id} className="flex items-start justify-between gap-3 py-2.5 text-[12px]">
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-[var(--min-ink)]">
                {rep.category === 'offline' ? '线下巡检' : '线上巡检'} · {rep.inspectorName}
              </div>
              <div className="mt-0.5 text-[var(--min-ink-3)]">{rep.summary}</div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-0.5">
              {rep.score !== undefined ? (
                <span className="font-mono text-[12px] font-bold text-emerald-600 dark:text-emerald-400">
                  {rep.score} 分
                </span>
              ) : null}
              <span className="font-mono text-[10.5px] tabular-nums text-[var(--min-ink-3)]">
                {rep.submittedAt}
              </span>
            </div>
          </div>
        ))}
      </div>
    ) : (
      <EmptyHint text="暂无开业后常规线下 / 线上巡检记录" />
    )
  }

  const modal = (
    <AnimatePresence>
      {modalStage && activeStageDef ? (
        <motion.div
          key="lifecycle-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          onClick={() => setModalStage(null)}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
        >
          <motion.div
            key="lifecycle-panel"
            variants={MODAL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={SPRING_PANEL}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`${item.name}全周期档案`}
            className="flex max-h-[84vh] w-full max-w-[680px] flex-col overflow-hidden rounded-[22px] bg-[var(--surface)] shadow-[0_24px_64px_-16px_rgba(15,23,42,0.28)] dark:bg-[#1a1a1d] dark:shadow-[0_24px_64px_-16px_rgba(0,0,0,0.75)]"
          >
            <header className="flex shrink-0 items-start justify-between gap-3 px-6 pt-5 pb-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="truncate text-[16px] font-bold tracking-[-0.02em] text-[var(--min-ink)]">
                    {item.name}
                  </h3>
                  <span className="shrink-0 rounded-full bg-[var(--neutral-3)] px-2 py-0.5 text-[11px] font-semibold text-[var(--min-ink-2)]">
                    {item.statusLabel}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 text-[12px] text-[var(--min-ink-3)]">
                  <span>{item.region}</span>
                  {item.franchiseeName ? (
                    <>
                      <span>·</span>
                      <span>加盟商 {item.franchiseeName}</span>
                    </>
                  ) : null}
                  {item.ownerName ? (
                    <>
                      <span>·</span>
                      <span>负责人 {item.ownerName}</span>
                    </>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalStage(null)}
                aria-label="关闭"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-3)] hover:text-[var(--min-ink)]"
              >
                <Ico name="plus" size={16} className="rotate-45" />
              </button>
            </header>

            <nav className="flex shrink-0 items-center gap-5 overflow-x-auto border-b border-[var(--line-soft)] px-6 pt-1">
              {LIFECYCLE_STAGES.map((st) => {
                const active = modalStage === st.key
                const stState = item.stageStates[st.key]
                return (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setModalStage(st.key)}
                    className={`relative shrink-0 py-2.5 text-[12.5px] font-semibold leading-none transition-colors ${
                      active
                        ? 'text-[var(--primary)]'
                        : stState === 'pending'
                          ? 'text-[var(--min-ink-3)]/70 hover:text-[var(--min-ink-2)]'
                          : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                    }`}
                  >
                    <span>{st.label}</span>
                    {active ? (
                      <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[var(--primary)]" />
                    ) : null}
                  </button>
                )
              })}
            </nav>

            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
              {renderModalBody(modalStage)}
            </div>

            <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--line-soft)] px-6 py-3">
              <button
                type="button"
                onClick={() => {
                  setModalStage(null)
                  navigate(activeStageDef.deptPath)
                }}
                className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary)]/10"
              >
                <span>前往{activeStageDef.deptName}办理</span>
                <Ico name="chevron-right" size={13} />
              </button>
              <button
                type="button"
                onClick={() => setModalStage(null)}
                className="inline-flex h-8 items-center rounded-full bg-[var(--neutral-3)] px-4 text-[12px] font-semibold text-[var(--min-ink)] transition hover:opacity-90"
              >
                关闭
              </button>
            </footer>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )

  return (
    <>
      <article className="rounded-[18px] bg-[var(--surface)] px-4 py-3.5 shadow-[0_6px_20px_-10px_rgba(24,24,27,0.08)] dark:bg-[#1a1a1d] dark:shadow-none">
        <div className="flex flex-col gap-3.5 xl:flex-row xl:items-center xl:justify-between xl:gap-5">
          {/* 左侧门店/客户基础信息 */}
          <button
            type="button"
            onClick={() => setModalStage(item.currentStage)}
            className="min-w-0 text-left xl:w-[250px] xl:shrink-0"
          >
            <div className="flex items-center gap-2">
              <h3 className="truncate text-[14px] font-bold text-[var(--min-ink)] transition-colors hover:text-[var(--primary)]">
                {item.name}
              </h3>
              <span className="shrink-0 rounded-full bg-[var(--neutral-3)]/80 px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-ink-2)] dark:bg-[#242428]">
                {item.statusLabel}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11.5px] text-[var(--min-ink-3)]">
              <span className="truncate">{item.region}</span>
              {item.ownerName ? (
                <>
                  <span>·</span>
                  <span>{item.ownerName}</span>
                </>
              ) : null}
            </div>
          </button>

          {/* 右侧：真实业务 6 环节一条线进度（5×5 马赛克方块对号） */}
          <div className="flex min-w-0 flex-1 items-center gap-3 xl:justify-end">
            <div className="flex w-full max-w-[660px] items-center overflow-x-auto py-0.5">
              {LIFECYCLE_STAGES.map((st, idx) => {
                const state = item.stageStates[st.key]
                const nextSt = LIFECYCLE_STAGES[idx + 1]
                const nextState = nextSt ? item.stageStates[nextSt.key] : 'pending'
                const done = state === 'done'
                const active = state === 'active'
                return (
                  <div
                    key={st.key}
                    className={`flex items-center ${idx < LIFECYCLE_STAGES.length - 1 ? 'flex-1' : 'shrink-0'}`}
                  >
                    <button
                      type="button"
                      title={`${st.label}：${item.stageHints[st.key]}（点击查看详情）`}
                      onClick={() => setModalStage(st.key)}
                      className="group flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-1.5 py-1 transition hover:bg-[var(--neutral-3)]/70 active:scale-[0.97]"
                    >
                      <span
                        className={`grid h-6 w-6 place-items-center rounded-[7px] transition-colors ${
                          done
                            ? 'bg-emerald-500/[0.09] group-hover:bg-emerald-500/[0.15]'
                            : active
                              ? 'bg-[var(--primary)]/10'
                              : ''
                        }`}
                      >
                        <StageMosaicIcon state={state} size={15} />
                      </span>
                      <span
                        className={`whitespace-nowrap text-[12px] font-semibold ${
                          done || active ? 'text-[var(--min-ink)]' : 'text-[var(--min-ink-3)]/70'
                        }`}
                      >
                        {st.label}
                      </span>
                    </button>

                    {idx < LIFECYCLE_STAGES.length - 1 ? (
                      <div
                        aria-hidden
                        className={`mx-1 h-[1.5px] min-w-[10px] flex-1 rounded-full transition-colors ${
                          done && nextState !== 'pending'
                            ? 'bg-[#16a34a]'
                            : done
                              ? 'bg-[#16a34a]/35'
                              : active
                                ? 'bg-[var(--primary)]/35'
                                : 'bg-[var(--neutral-4)] dark:bg-white/10'
                        }`}
                      />
                    ) : null}
                  </div>
                )
              })}
            </div>

            <span className="shrink-0 font-mono text-[11.5px] font-bold tabular-nums text-[var(--min-ink-2)]">
              {item.completedCount}/{LIFECYCLE_STAGES.length}
            </span>
          </div>
        </div>
      </article>

      {typeof document !== 'undefined' ? createPortal(modal, document.body) : null}
    </>
  )
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <span className="shrink-0 text-[var(--min-ink-3)]">{label}</span>
      <span className="text-right font-medium text-[var(--min-ink)]">{value}</span>
    </div>
  )
}

function EmptyHint({ text }: { text: string }) {
  return <div className="py-10 text-center text-[12.5px] text-[var(--min-ink-3)]">{text}</div>
}

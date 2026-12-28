import { useMemo, useState } from 'react'
import Ico from '@/components/Ico'
import {
  PATROL_CATEGORY_BY_KEY,
  isSelfCheckReport,
  usePatrolReports,
  type PatrolReportRecord
} from '@/data/patrol-reports'
import { toast } from '@/lib/toast'

const INBOX_READ_KEY = 'aman:mobile-inbox-read:v1'
const INBOX_ACK_KEY = 'aman:mobile-inbox-ack:v1'

export interface InboxMessageItem {
  id: string
  kind: 'rectify' | 'report'
  categoryLabel: string
  title: string
  storeName: string
  sender: string
  timeLabel: string
  score?: number
  summary: string
  issues: string[]
  opportunities?: string
  deadline?: string
}

function readIdSet(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function writeIdSet(key: string, ids: string[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(ids))
  } catch {
    /* ignore */
  }
}

const DEMO_INBOX_MESSAGES: InboxMessageItem[] = [
  {
    id: 'demo-inbox-rectify-1',
    kind: 'rectify',
    categoryLabel: '限期整改',
    title: '线下 QSC 巡检整改通知（3 项待复查）',
    storeName: '直营示范店',
    sender: '区域督导 · 陈明',
    timeLabel: '今天 14:20',
    score: 84,
    summary: '本次线下巡检整体出餐效率良好，但后厨效期标签与冻品解冻记录存在 3 处扣分项，需门店老板在 48 小时内完成整改。',
    issues: [
      '冰柜内半成品牛肉效期标签未写明解冻截止时间',
      '收档清洁记录表缺少近两日店长复核签字',
      '前厅备餐台抹布未按色标分区摆放'
    ],
    opportunities: '建议早晚班交接时由值班经理统一核对效期标签，避免高峰期遗漏。',
    deadline: '48 小时内'
  },
  {
    id: 'demo-inbox-report-2',
    kind: 'report',
    categoryLabel: '线下巡检',
    title: '本月线下运营巡检综合报告已生成',
    storeName: '直营示范店',
    sender: '区域督导 · 陈明',
    timeLabel: '昨天 18:05',
    score: 92,
    summary: '前厅迎宾动线、产品出品温度与外卖打包规范均达到优秀标准，建议继续保持并在店内晨会同步表扬。',
    issues: [],
    opportunities: '午市高峰堂食翻台节奏良好，可结合线上团购套餐进一步拉升晚市客流。'
  }
]

function buildMessagesFromReports(
  reports: PatrolReportRecord[],
  storeFilter?: string
): InboxMessageItem[] {
  const nonSelfCheck = reports.filter((rep) => !isSelfCheckReport(rep))
  const scoped = storeFilter
    ? nonSelfCheck.filter((rep) => rep.storeName === storeFilter)
    : nonSelfCheck

  if (scoped.length === 0) {
    return DEMO_INBOX_MESSAGES
  }

  return scoped.slice(0, 30).map((rep) => {
    const failedItems = (rep.checklist ?? [])
      .filter((item) => !item.passed && !item.notApplicable)
      .map((item) =>
        item.note ? `${item.title}（${item.note}）` : item.title
      )
    const issueLines = [
      ...(rep.issues
        ? rep.issues
            .split(/[\n；;]+/)
            .map((s) => s.trim())
            .filter(Boolean)
        : []),
      ...failedItems
    ]
    const needsRectify = issueLines.length > 0 || (typeof rep.score === 'number' && rep.score < 85)
    const catMeta = PATROL_CATEGORY_BY_KEY[rep.category]

    return {
      id: `patrol-${rep.id}`,
      kind: needsRectify ? 'rectify' : 'report',
      categoryLabel: needsRectify ? '待整改' : catMeta?.moduleLabel ?? '线下巡检',
      title: needsRectify
        ? `${catMeta?.moduleLabel ?? '线下巡检'}整改通知（${Math.max(issueLines.length, 1)} 项）`
        : `${catMeta?.moduleLabel ?? '线下巡检'}报告 · ${rep.patrolDate}`,
      storeName: rep.storeName,
      sender: `督导 · ${rep.inspectorName}`,
      timeLabel: rep.submittedAt || rep.patrolDate,
      score: rep.score,
      summary: rep.summary || '督导已完成本次巡检，请查看详情并跟进落实。',
      issues: issueLines,
      opportunities: rep.opportunities || undefined,
      deadline: needsRectify ? '48 小时内' : undefined
    }
  })
}

export function useMobileInboxUnreadCount(storeName?: string): number {
  const reports = usePatrolReports()
  const messages = useMemo(
    () => buildMessagesFromReports(reports, storeName),
    [reports, storeName]
  )
  const readIds = readIdSet(INBOX_READ_KEY)
  return messages.filter((m) => !readIds.includes(m.id)).length
}

interface MobileInboxViewProps {
  storeName?: string
  onBack: () => void
  onReadChange?: () => void
}

export default function MobileInboxView({
  storeName,
  onBack,
  onReadChange
}: MobileInboxViewProps) {
  const reports = usePatrolReports()
  const messages = useMemo(
    () => buildMessagesFromReports(reports, storeName),
    [reports, storeName]
  )
  const [filter, setFilter] = useState<'all' | 'rectify' | 'report'>('all')
  const [readIds, setReadIds] = useState<string[]>(() => readIdSet(INBOX_READ_KEY))
  const [ackIds, setAckIds] = useState<string[]>(() => readIdSet(INBOX_ACK_KEY))
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const filtered = useMemo(() => {
    if (filter === 'all') return messages
    return messages.filter((m) => m.kind === filter)
  }, [messages, filter])

  const selected = useMemo(
    () => messages.find((m) => m.id === selectedId) ?? null,
    [messages, selectedId]
  )

  const unreadCount = messages.filter((m) => !readIds.includes(m.id)).length

  function markRead(id: string): void {
    if (readIds.includes(id)) return
    const next = [...readIds, id]
    setReadIds(next)
    writeIdSet(INBOX_READ_KEY, next)
    onReadChange?.()
  }

  function markAllRead(): void {
    const next = Array.from(new Set([...readIds, ...messages.map((m) => m.id)]))
    setReadIds(next)
    writeIdSet(INBOX_READ_KEY, next)
    onReadChange?.()
    toast('已全部标为已读', 'success')
  }

  function toggleAck(id: string): void {
    const exists = ackIds.includes(id)
    const next = exists ? ackIds.filter((x) => x !== id) : [...ackIds, id]
    setAckIds(next)
    writeIdSet(INBOX_ACK_KEY, next)
    if (!exists) {
      markRead(id)
      toast('已确认收到整改通知', 'success')
    }
  }

  if (selected) {
    const isAcked = ackIds.includes(selected.id)
    return (
      <div className="space-y-4 pt-1">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-[#24252C] shadow-[0_6px_18px_-8px_rgba(36,37,44,0.16)] transition-transform active:scale-90 dark:bg-[#1A1A1D] dark:text-white"
            aria-label="返回收件箱"
          >
            <Ico name="chevron-left" size={16} />
          </button>
          <h2 className="truncate text-[16.5px] font-bold tracking-[-0.02em] text-[#24252C] dark:text-white">
            通知详情
          </h2>
          <span className="h-10 w-10 shrink-0" />
        </div>

        <div className="space-y-3.5 rounded-[22px] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                selected.kind === 'rectify'
                  ? 'bg-[#FFE4E6] text-[#E11D48] dark:bg-[#E11D48]/20 dark:text-[#FDA4AF]'
                  : 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/22 dark:text-[#C4B5FD]'
              }`}
            >
              {selected.categoryLabel}
            </span>
            <span className="text-[11px] tabular-nums text-[#6E6A7C] dark:text-white/50">
              {selected.timeLabel}
            </span>
          </div>

          <div>
            <h3 className="text-[16px] font-bold leading-snug text-[#24252C] dark:text-white">
              {selected.title}
            </h3>
            <p className="mt-1 text-[12px] text-[#6E6A7C] dark:text-white/55">
              {selected.storeName} · {selected.sender}
            </p>
          </div>

          {typeof selected.score === 'number' ? (
            <div className="flex items-center justify-between rounded-2xl bg-[#F5F3FF] px-3.5 py-2.5 dark:bg-white/[0.05]">
              <span className="text-[12px] font-medium text-[#6E6A7C] dark:text-white/65">
                本次巡检评分
              </span>
              <span className="text-[18px] font-bold tabular-nums text-[#5F33E1] dark:text-[#C4B5FD]">
                {selected.score} 分
              </span>
            </div>
          ) : null}

          <div className="space-y-1">
            <p className="text-[11.5px] font-semibold text-[#6E6A7C] dark:text-white/55">
              巡检总结
            </p>
            <p className="text-[13px] leading-relaxed text-[#24252C] dark:text-white/90">
              {selected.summary}
            </p>
          </div>

          {selected.issues.length > 0 ? (
            <div className="space-y-2 rounded-2xl bg-[#FFF1F2] p-3.5 dark:bg-[#E11D48]/12">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-bold text-[#BE123C] dark:text-[#FDA4AF]">
                  要求整改项
                </span>
                {selected.deadline ? (
                  <span className="text-[11px] font-semibold text-[#E11D48] dark:text-[#FDA4AF]">
                    限期 {selected.deadline}
                  </span>
                ) : null}
              </div>
              <ol className="space-y-1.5 pl-4 text-[12.5px] leading-relaxed text-[#24252C] list-decimal dark:text-white/90">
                {selected.issues.map((issue, idx) => (
                  <li key={`${selected.id}-issue-${idx}`}>{issue}</li>
                ))}
              </ol>
            </div>
          ) : null}

          {selected.opportunities ? (
            <div className="space-y-1 rounded-2xl bg-[#F4F4F5] p-3 dark:bg-white/[0.05]">
              <p className="text-[11.5px] font-semibold text-[#6E6A7C] dark:text-white/55">
                优化建议
              </p>
              <p className="text-[12.5px] leading-relaxed text-[#24252C] dark:text-white/85">
                {selected.opportunities}
              </p>
            </div>
          ) : null}

          {selected.kind === 'rectify' ? (
            <button
              type="button"
              onClick={() => toggleAck(selected.id)}
              className={`w-full rounded-[14px] py-2.5 text-[13px] font-bold transition active:scale-[0.985] ${
                isAcked
                  ? 'bg-[#E5F7F0] text-[#059669] dark:bg-[#10B981]/18 dark:text-[#6EE7B7]'
                  : 'bg-[#5F33E1] text-white shadow-[0_10px_24px_-8px_rgba(95,51,225,0.55)]'
              }`}
            >
              {isAcked ? '已确认收到整改通知' : '确认收到并安排整改'}
            </button>
          ) : null}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4 pt-1">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-[#24252C] shadow-[0_6px_18px_-8px_rgba(36,37,44,0.16)] transition-transform active:scale-90 dark:bg-[#1A1A1D] dark:text-white"
          aria-label="返回首页"
        >
          <Ico name="chevron-left" size={16} />
        </button>
        <h2 className="truncate text-[18px] font-bold tracking-[-0.02em] text-[#24252C] dark:text-white">
          收件箱
        </h2>
        <button
          type="button"
          disabled={unreadCount === 0}
          onClick={markAllRead}
          className="shrink-0 text-[12px] font-semibold text-[#5F33E1] disabled:opacity-35 dark:text-[#C4B5FD]"
        >
          全部已读
        </button>
      </div>

      <div className="flex items-center gap-1.5 px-0.5">
        {(
          [
            { key: 'all', label: `全部 (${messages.length})` },
            {
              key: 'rectify',
              label: `待整改 (${messages.filter((m) => m.kind === 'rectify').length})`
            },
            {
              key: 'report',
              label: `巡检报告 (${messages.filter((m) => m.kind === 'report').length})`
            }
          ] as const
        ).map((tab) => {
          const active = filter === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`rounded-[10px] px-3 py-1.5 text-[11.5px] font-semibold transition-all active:scale-95 ${
                active
                  ? 'bg-[#5F33E1] text-white'
                  : 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/18 dark:text-[#C4B5FD]'
              }`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[20px] bg-white p-8 text-center text-[12.5px] text-[#6E6A7C] shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:text-white/55">
          暂无推送消息
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const isUnread = !readIds.includes(item.id)
            const isAcked = ackIds.includes(item.id)
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  markRead(item.id)
                  setSelectedId(item.id)
                }}
                className="w-full space-y-2 rounded-[18px] bg-white p-4 text-left shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] transition-transform duration-150 active:scale-[0.985] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                        item.kind === 'rectify'
                          ? 'bg-[#FFE4E6] text-[#E11D48] dark:bg-[#E11D48]/20 dark:text-[#FDA4AF]'
                          : 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/22 dark:text-[#C4B5FD]'
                      }`}
                    >
                      {item.categoryLabel}
                    </span>
                    {isUnread ? (
                      <span className="rounded-full bg-[#F43F5E] px-1.5 py-0.5 text-[9.5px] font-bold text-white">
                        未读
                      </span>
                    ) : null}
                    {item.kind === 'rectify' && isAcked ? (
                      <span className="rounded-full bg-[#E5F7F0] px-2 py-0.5 text-[10px] font-semibold text-[#059669] dark:bg-[#10B981]/18 dark:text-[#6EE7B7]">
                        已确认
                      </span>
                    ) : null}
                  </div>
                  <span className="shrink-0 text-[10.5px] tabular-nums text-[#6E6A7C] dark:text-white/45">
                    {item.timeLabel}
                  </span>
                </div>

                <p className="text-[14px] font-semibold leading-snug text-[#24252C] dark:text-white">
                  {item.title}
                </p>

                <p className="line-clamp-2 text-[12px] leading-relaxed text-[#6E6A7C] dark:text-white/55">
                  {item.summary}
                </p>

                <div className="flex items-center justify-between pt-0.5 text-[11px] text-[#6E6A7C] dark:text-white/45">
                  <span className="truncate">
                    {item.storeName} · {item.sender}
                  </span>
                  {typeof item.score === 'number' ? (
                    <span className="shrink-0 font-bold tabular-nums text-[#5F33E1] dark:text-[#C4B5FD]">
                      {item.score} 分
                    </span>
                  ) : null}
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

import { useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT } from '@/api/cloud-sync'
import { assigneeOfCase, type CustomerCase } from '@/data/customer-pipeline'
import type { StoreFilingRecord } from '@/data/kefu-filing'
import type { LocationReviewItem } from '@/data/location-reviews'
import type { OnlinePatrolTask } from '@/data/online-patrol-tasks'
import { getEffectiveRectifyStatus, type PatrolRectifyTask } from '@/data/patrol-rectify'
import type { PatrolReportRecord, PatrolVisitLog } from '@/data/patrol-reports'
import type { PeixunGanttItem } from '@/data/peixun-gantt'
import type { StoreRecord } from '@/data/stores'

export type SolarBranchKey =
  | 'entry'
  | 'yingjian'
  | 'kefu'
  | 'peixun'
  | 'quyu'
  | 'yunnan'
  | 'open'
  | 'compliance'

export type SolarNodeId =
  | 'zs-site'
  | 'zs-handover'
  | 'hub'
  | 'yj-draw'
  | 'kf-design'
  | 'kf-first'
  | 'kf-filing'
  | 'kf-ship'
  | 'px-uni'
  | 'px-sched'
  | 'px-exam'
  | 'qy-assign'
  | 'qy-review'
  | 'qy-open'
  | 'yn-meituan'
  | 'yn-ads'
  | 'cp-offline'
  | 'cp-rectify'
  | 'cp-online'

export interface SolarNodeDef {
  id: SolarNodeId
  branch: SolarBranchKey
  title: string
  short: string
  deptLabel: string
  deptPath: string
}

export const SOLAR_BRANCH_META: Record<
  SolarBranchKey,
  { label: string; colorLight: string; colorDark: string; softClass: string; textClass: string }
> = {
  entry: {
    label: '招商中心',
    colorLight: '#4f46e5',
    colorDark: '#818cf8',
    softClass: 'bg-[var(--min-blue-soft)]',
    textClass: 'text-[var(--min-blue-ink)]'
  },
  yingjian: {
    label: '营建设计',
    colorLight: '#0284c7',
    colorDark: '#38bdf8',
    softClass: 'bg-[var(--min-blue-soft)]',
    textClass: 'text-[var(--min-blue-ink)]'
  },
  kefu: {
    label: '客服中心',
    colorLight: '#6d28d9',
    colorDark: '#a78bfa',
    softClass: 'bg-[var(--min-lavender-soft)]',
    textClass: 'text-[var(--min-lavender-ink)]'
  },
  peixun: {
    label: '培训部',
    colorLight: '#059669',
    colorDark: '#34d399',
    softClass: 'bg-[var(--min-mint-soft)]',
    textClass: 'text-[var(--min-mint-ink)]'
  },
  quyu: {
    label: '区域运营',
    colorLight: '#d97706',
    colorDark: '#fbbf24',
    softClass: 'bg-[var(--min-amber-soft)]',
    textClass: 'text-[var(--min-amber-ink)]'
  },
  yunnan: {
    label: '云南线上',
    colorLight: '#0d9488',
    colorDark: '#2dd4bf',
    softClass: 'bg-[var(--min-mint-soft)]',
    textClass: 'text-[var(--min-mint-ink)]'
  },
  open: {
    label: '门店孵化枢纽',
    colorLight: '#4f46e5',
    colorDark: '#637bff',
    softClass: 'bg-[var(--min-blue-soft)]',
    textClass: 'text-[var(--min-blue-ink)]'
  },
  compliance: {
    label: '合规管理',
    colorLight: '#e11d48',
    colorDark: '#fb7185',
    softClass: 'bg-[var(--min-coral-soft)]',
    textClass: 'text-[var(--min-coral-ink)]'
  }
}

export const SOLAR_NODE_DEFS: SolarNodeDef[] = [
  { id: 'zs-site', branch: 'entry', title: '点位踏勘', short: '点位踏勘', deptLabel: '招商中心', deptPath: '/dept/zhaoshang' },
  { id: 'zs-handover', branch: 'entry', title: '签约移交', short: '签约移交', deptLabel: '招商中心', deptPath: '/dept/zhaoshang?stage=tab2' },
  { id: 'hub', branch: 'open', title: '门店孵化枢纽', short: '孵化枢纽', deptLabel: '客服中心', deptPath: '/dept/kefu' },

  { id: 'yj-draw', branch: 'yingjian', title: '图纸抄送', short: '图纸抄送', deptLabel: '营建设计', deptPath: '/dept/yingjian' },

  { id: 'kf-design', branch: 'kefu', title: '设计确认', short: '设计确认', deptLabel: '客服中心', deptPath: '/dept/kefu' },
  { id: 'kf-first', branch: 'kefu', title: '首批下单', short: '首批下单', deptLabel: '客服中心', deptPath: '/dept/kefu' },
  { id: 'kf-filing', branch: 'kefu', title: '建档资料', short: '建档资料', deptLabel: '客服中心', deptPath: '/dept/kefu' },
  { id: 'kf-ship', branch: 'kefu', title: '发货物料', short: '发货物料', deptLabel: '客服中心', deptPath: '/dept/kefu' },

  { id: 'px-uni', branch: 'peixun', title: '训前准备', short: '训前准备', deptLabel: '培训部', deptPath: '/dept/peixun' },
  { id: 'px-sched', branch: 'peixun', title: '排期培训', short: '排期培训', deptLabel: '培训部', deptPath: '/dept/peixun' },
  { id: 'px-exam', branch: 'peixun', title: '考核补训', short: '考核通关', deptLabel: '培训部', deptPath: '/dept/peixun' },

  { id: 'qy-assign', branch: 'quyu', title: '指派督导', short: '指派督导', deptLabel: '区域运营', deptPath: '/dept/quyu' },
  { id: 'qy-review', branch: 'quyu', title: '图纸审核', short: '审图', deptLabel: '区域运营', deptPath: '/dept/quyu' },
  { id: 'qy-open', branch: 'quyu', title: '开业带教', short: '开业带教', deptLabel: '区域运营', deptPath: '/dept/quyu' },

  { id: 'yn-meituan', branch: 'yunnan', title: '美团建档', short: '美团建档', deptLabel: '云南线上', deptPath: '/dept/yunnan-online' },
  { id: 'yn-ads', branch: 'yunnan', title: '开业投流', short: '开业投流', deptLabel: '云南线上', deptPath: '/dept/yunnan-online' },

  { id: 'cp-offline', branch: 'compliance', title: '线下巡检', short: '线下巡检', deptLabel: '合规管理', deptPath: '/dept/compliance?stage=s8' },
  { id: 'cp-rectify', branch: 'compliance', title: '待整改', short: '待整改', deptLabel: '合规管理', deptPath: '/dept/compliance?stage=s8' },
  { id: 'cp-online', branch: 'compliance', title: '线上复检', short: '线上复检', deptLabel: '合规管理', deptPath: '/dept/compliance?stage=s8' }
]

export const SOLAR_NODE_BY_ID: Record<SolarNodeId, SolarNodeDef> = Object.fromEntries(
  SOLAR_NODE_DEFS.map((d) => [d.id, d])
) as Record<SolarNodeId, SolarNodeDef>

export interface SolarTaskEntry {
  nodeId: SolarNodeId
  note: string
  owner: string
  stayDays: number
  overdue: boolean
}

export interface SolarStoreEntry {
  id: string
  kind: 'store' | 'lead' | 'location'
  name: string
  region: string
  statusLabel: string
  owner: string
  progress: number
  stayDays: number
  overdue: boolean
  note: string
  deptPath: string
  doneNodes: SolarNodeId[]
  activeNodes: SolarNodeId[]
  overdueNodes: SolarNodeId[]
  activeDetails: SolarTaskEntry[]
}

export interface SolarNodeSummary extends SolarNodeDef {
  items: SolarStoreEntry[]
  count: number
  overdueCount: number
  completionPct: number
}

export interface SolarLifecycleModel {
  nodes: Record<SolarNodeId, SolarNodeSummary>
  stores: SolarStoreEntry[]
  totalActiveCount: number
  operatingCount: number
  openedThisMonthCount: number
  blockedCount: number
  topBottleneckNodeId: SolarNodeId
}

interface KefuTaskRaw {
  stageName?: string
  done?: boolean
  dueDate?: string
}

const KEFU_TASKS_KEY = 'bonbon:kefu-store-tasks:v2'
const KEFU_TASKS_EVENT = 'bonbon:kefu-store-tasks-changed'

let kefuRawCache: string | null = null
let kefuMapCache: Record<string, KefuTaskRaw[]> = {}
const kefuListeners = new Set<() => void>()

function readKefuTasks(): Record<string, KefuTaskRaw[]> {
  if (typeof window === 'undefined') return kefuMapCache
  try {
    const raw = window.localStorage.getItem(KEFU_TASKS_KEY)
    if (raw === kefuRawCache) return kefuMapCache
    kefuRawCache = raw
    if (!raw) {
      kefuMapCache = {}
      return kefuMapCache
    }
    const parsed: unknown = JSON.parse(raw)
    kefuMapCache =
      parsed && typeof parsed === 'object' ? (parsed as Record<string, KefuTaskRaw[]>) : {}
    return kefuMapCache
  } catch {
    return {}
  }
}

if (typeof window !== 'undefined') {
  const onChange = () => {
    kefuRawCache = null
    kefuListeners.forEach((fn) => fn())
  }
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key === KEFU_TASKS_KEY) onChange()
  })
  window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, onChange)
  window.addEventListener(KEFU_TASKS_EVENT, onChange)
}

export function useKefuStoreTasksSnapshot(): Record<string, KefuTaskRaw[]> {
  return useSyncExternalStore(
    (listener) => {
      kefuListeners.add(listener)
      return () => kefuListeners.delete(listener)
    },
    readKefuTasks,
    () => ({})
  )
}

function localTodayIso(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function parseDaysSince(raw?: string): number {
  if (!raw) return 1
  const normalized = raw.trim().replace(/\//g, '-')
  const m = normalized.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  const ms = m
    ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime()
    : Date.parse(normalized.replace(' ', 'T'))
  if (!Number.isFinite(ms)) return 1
  return Math.max(1, Math.floor((Date.now() - ms) / 86_400_000))
}

function matchStore(
  targetStoreId: string | undefined,
  targetStoreName: string | undefined,
  store: StoreRecord
): boolean {
  if (targetStoreId && targetStoreId === store.id) return true
  if (targetStoreName && targetStoreName.trim() === store.name.trim()) return true
  return false
}

export interface BuildSolarInput {
  stores: StoreRecord[]
  filings: Record<string, StoreFilingRecord>
  kefuTasksMap: Record<string, KefuTaskRaw[]>
  locationReviews: LocationReviewItem[]
  zhaoshangCases: CustomerCase[]
  yunnanCases: CustomerCase[]
  trainingItems: PeixunGanttItem[]
  supervisorItems: PeixunGanttItem[]
  patrolReports: PatrolReportRecord[]
  patrolVisits: PatrolVisitLog[]
  rectifyTasks: PatrolRectifyTask[]
  onlineTasks: OnlinePatrolTask[]
}

export function buildSolarLifecycleModel(input: BuildSolarInput): SolarLifecycleModel {
  const todayIso = localTodayIso()
  const curMonthPrefix = todayIso.slice(0, 7)

  const nodeBuckets: Record<SolarNodeId, SolarStoreEntry[]> = {
    'zs-site': [],
    'zs-handover': [],
    hub: [],
    'yj-draw': [],
    'kf-design': [],
    'kf-first': [],
    'kf-filing': [],
    'kf-ship': [],
    'px-uni': [],
    'px-sched': [],
    'px-exam': [],
    'qy-assign': [],
    'qy-review': [],
    'qy-open': [],
    'yn-meituan': [],
    'yn-ads': [],
    'cp-offline': [],
    'cp-rectify': [],
    'cp-online': []
  }

  const nodeDoneCounter: Record<SolarNodeId, number> = {
    'zs-site': 0,
    'zs-handover': 0,
    hub: 0,
    'yj-draw': 0,
    'kf-design': 0,
    'kf-first': 0,
    'kf-filing': 0,
    'kf-ship': 0,
    'px-uni': 0,
    'px-sched': 0,
    'px-exam': 0,
    'qy-assign': 0,
    'qy-review': 0,
    'qy-open': 0,
    'yn-meituan': 0,
    'yn-ads': 0,
    'cp-offline': 0,
    'cp-rectify': 0,
    'cp-online': 0
  }

  const allEntries: SolarStoreEntry[] = []
  const linkedCaseIds = new Set<string>()
  const storeNameSet = new Set<string>()

  const pushEntryToNode = (
    nodeId: SolarNodeId,
    entry: SolarStoreEntry,
    detail: SolarTaskEntry
  ) => {
    entry.activeNodes.push(nodeId)
    if (detail.overdue) entry.overdueNodes.push(nodeId)
    entry.activeDetails.push(detail)
    nodeBuckets[nodeId].push({
      ...entry,
      stayDays: detail.stayDays,
      overdue: detail.overdue,
      note: detail.note,
      owner: detail.owner || entry.owner,
      deptPath: SOLAR_NODE_BY_ID[nodeId].deptPath
    })
  }

  let operatingCount = 0
  let openedThisMonthCount = 0
  let preparingCount = 0
  let leadOrLocCount = 0

  /* 1. 正式入库门店（不含闭店） */
  for (const store of input.stores) {
    if (store.status === '闭店') continue
    storeNameSet.add(store.name.trim())
    if (store.sourceCaseId) linkedCaseIds.add(store.sourceCaseId)

    const isOperating = store.status === '营业中'
    if (isOperating) {
      operatingCount += 1
      if (store.openedAt && store.openedAt.startsWith(curMonthPrefix)) {
        openedThisMonthCount += 1
      }
    } else {
      preparingCount += 1
    }

    const region = [store.province, store.city].filter(Boolean).join(' · ') || '待补区域'
    const baseOwner = store.regionalManager || store.bizManager || '未分配'
    const baseDays = parseDaysSince(store.signDate || store.openedAt)
    const filing = input.filings[store.id]
    const filingSubmitted = filing?.status === 'submitted'
    const filingCompleted = filing?.status === 'completed'
    const kefuTasks = input.kefuTasksMap[store.id] ?? []

    const storeTrainings = input.trainingItems.filter((it) =>
      matchStore(it.storeId, it.storeName, store)
    )
    const storeSupervisors = input.supervisorItems.filter((it) =>
      matchStore(it.storeId, it.storeName, store)
    )
    const storeOpeningReports = input.patrolReports.filter(
      (r) => r.category === 'opening' && matchStore(r.storeId, r.storeName, store)
    )
    const storeOfflineReports = input.patrolReports.filter(
      (r) => r.category !== 'opening' && matchStore(r.storeId, r.storeName, store)
    )
    const storeVisits = input.patrolVisits.filter((v) =>
      matchStore(v.storeId, v.storeName, store)
    )
    const storeRectifies = input.rectifyTasks.filter((t) =>
      matchStore(t.storeId, t.storeName, store)
    )
    const storeOnlineTasks = input.onlineTasks.filter((t) =>
      matchStore(t.storeId, t.storeName, store)
    )
    const storeYunnanCases = input.yunnanCases.filter(
      (c) => c.title.trim() === store.name.trim()
    )

    const entry: SolarStoreEntry = {
      id: `store:${store.id}`,
      kind: 'store',
      name: store.name,
      region,
      statusLabel: store.status,
      owner: baseOwner,
      progress: 0,
      stayDays: baseDays,
      overdue: false,
      note: '',
      deptPath: '/stores',
      doneNodes: ['zs-site', 'zs-handover', 'hub'],
      activeNodes: [],
      overdueNodes: [],
      activeDetails: []
    }

    const markDone = (nid: SolarNodeId) => {
      if (!entry.doneNodes.includes(nid)) entry.doneNodes.push(nid)
      nodeDoneCounter[nid] += 1
    }

    nodeDoneCounter['zs-site'] += 1
    nodeDoneCounter['zs-handover'] += 1
    nodeDoneCounter.hub += 1

    const hasDrawing = Boolean(
      store.drawings &&
        (store.drawings.constructionFile ||
          store.drawings.floorplanFile ||
          store.drawings.renderingFile ||
          store.drawings.renderingLink)
    )

    /* 分支 1：营建设计 */
    if (hasDrawing || isOperating) {
      markDone('yj-draw')
    } else {
      pushEntryToNode('yj-draw', entry, {
        nodeId: 'yj-draw',
        note: '待推送平面/施工/效果图',
        owner: '营建空间设计部',
        stayDays: baseDays,
        overdue: baseDays >= 7
      })
    }

    /* 分支 2：客服中心 */
    const isKefuStageDone = (stageName: string): boolean => {
      const hits = kefuTasks.filter((t) => t.stageName === stageName)
      return hits.length > 0 && hits.every((t) => Boolean(t.done))
    }
    const isKefuStageOverdue = (stageName: string): boolean =>
      kefuTasks.some(
        (t) =>
          t.stageName === stageName &&
          !t.done &&
          Boolean(t.dueDate && t.dueDate < todayIso)
      )

    if (isOperating) {
      markDone('kf-design')
      markDone('kf-first')
      markDone('kf-filing')
      markDone('kf-ship')
    } else {
      const designDone = isKefuStageDone('设计阶段') || hasDrawing
      const firstDone = isKefuStageDone('首批阶段') || (designDone && filingSubmitted)
      const filingDone = filingSubmitted || isKefuStageDone('建档资料')
      const shipDone = isKefuStageDone('发货阶段') && isKefuStageDone('广告物料')

      if (!designDone) {
        pushEntryToNode('kf-design', entry, {
          nodeId: 'kf-design',
          note: '跟进平面图与效果图确认',
          owner: '客服部',
          stayDays: baseDays,
          overdue: isKefuStageOverdue('设计阶段')
        })
      } else {
        markDone('kf-design')
        if (!firstDone) {
          pushEntryToNode('kf-first', entry, {
            nodeId: 'kf-first',
            note: '待确认首批物料设备下单',
            owner: '客服部',
            stayDays: baseDays,
            overdue: isKefuStageOverdue('首批阶段')
          })
        } else {
          markDone('kf-first')
          if (!filingDone) {
            const fDays = filing?.updatedAt ? parseDaysSince(filing.updatedAt) : baseDays
            pushEntryToNode('kf-filing', entry, {
              nodeId: 'kf-filing',
              note: filing ? '建档资料填写中，待提交' : '已建群，待完善营业执照与结算资料',
              owner: '客服部',
              stayDays: fDays,
              overdue: isKefuStageOverdue('建档资料') || fDays >= 5
            })
          } else {
            markDone('kf-filing')
            if (!shipDone) {
              pushEntryToNode('kf-ship', entry, {
                nodeId: 'kf-ship',
                note: '跟踪首批物流与开业广告物料',
                owner: '客服部',
                stayDays: baseDays,
                overdue:
                  isKefuStageOverdue('发货阶段') || isKefuStageOverdue('广告物料')
              })
            } else {
              markDone('kf-ship')
            }
          }
        }
      }
    }

    /* 分支 3：培训部 */
    const trainingRecords = store.trainingRecords ?? []
    const trainingDone =
      isOperating ||
      trainingRecords.some((r) => r.result === '通过' || r.result === '补考通过') ||
      storeTrainings.some((t) => Boolean(t.completed))

    if (trainingDone) {
      markDone('px-uni')
      markDone('px-sched')
      markDone('px-exam')
    } else if (trainingRecords.length > 0) {
      markDone('px-uni')
      markDone('px-sched')
      pushEntryToNode('px-exam', entry, {
        nodeId: 'px-exam',
        note: '待完成结业考核或补训复检',
        owner: trainingRecords[0]?.submittedBy || '培训部',
        stayDays: parseDaysSince(trainingRecords[0]?.submittedAt),
        overdue: false
      })
    } else if (storeTrainings.length > 0) {
      markDone('px-uni')
      pushEntryToNode('px-sched', entry, {
        nodeId: 'px-sched',
        note: `已排期 ${storeTrainings[0]?.startDate ?? ''}`,
        owner: '培训部',
        stayDays: parseDaysSince(storeTrainings[0]?.startDate),
        overdue: false
      })
    } else {
      pushEntryToNode('px-uni', entry, {
        nodeId: 'px-uni',
        note: '待领取工服与开通培训易',
        owner: '培训部',
        stayDays: baseDays,
        overdue: false
      })
    }

    /* 分支 4：区域运营 */
    const openingDaysSet = new Set(
      storeOpeningReports.map((r) => r.openingData?.day ?? 'pre')
    )
    if (isOperating || openingDaysSet.size >= 5) {
      markDone('qy-assign')
      markDone('qy-review')
      markDone('qy-open')
    } else if (storeOpeningReports.length > 0 || storeVisits.length > 0) {
      markDone('qy-assign')
      markDone('qy-review')
      const lastRep = storeOpeningReports[0]
      pushEntryToNode('qy-open', entry, {
        nodeId: 'qy-open',
        note: `开店报告 ${openingDaysSet.size}/5 · 到店 ${storeVisits.length} 次`,
        owner: lastRep?.inspectorName || baseOwner,
        stayDays: parseDaysSince(lastRep?.patrolDate || lastRep?.submittedAt),
        overdue: false
      })
    } else if (storeSupervisors.length > 0) {
      markDone('qy-assign')
      pushEntryToNode('qy-review', entry, {
        nodeId: 'qy-review',
        note: `已派督导 · 待审图与开业前准备`,
        owner: baseOwner,
        stayDays: parseDaysSince(storeSupervisors[0]?.startDate),
        overdue: false
      })
    } else {
      pushEntryToNode('qy-assign', entry, {
        nodeId: 'qy-assign',
        note: '待指派开业跟进督导',
        owner: baseOwner,
        stayDays: baseDays,
        overdue: baseDays >= 7
      })
    }

    /* 分支 5：云南线上 */
    const yunnanActiveCase = storeYunnanCases[0]
    if (isOperating) {
      markDone('yn-meituan')
      markDone('yn-ads')
    } else if (filingCompleted || yunnanActiveCase) {
      markDone('yn-meituan')
      pushEntryToNode('yn-ads', entry, {
        nodeId: 'yn-ads',
        note: '美团已建档，推进开业线上投流',
        owner: yunnanActiveCase ? assigneeOfCase(yunnanActiveCase) || '云南线上' : '云南线上',
        stayDays: filing?.completedAt
          ? parseDaysSince(filing.completedAt)
          : filing?.submittedAt
            ? parseDaysSince(filing.submittedAt)
            : baseDays,
        overdue: false
      })
    } else if (filingSubmitted) {
      pushEntryToNode('yn-meituan', entry, {
        nodeId: 'yn-meituan',
        note: '客服已提交资料，待确认建档',
        owner: '云南线上',
        stayDays: filing?.submittedAt ? parseDaysSince(filing.submittedAt) : baseDays,
        overdue: false
      })
    } else {
      pushEntryToNode('yn-meituan', entry, {
        nodeId: 'yn-meituan',
        note: '等待证照资料齐备后平台建档',
        owner: '云南线上',
        stayDays: baseDays,
        overdue: false
      })
    }

    /* 外环：合规管理（待整改 / 线上复检 / 线下巡检） */
    const openRectifies = storeRectifies.filter((t) => {
      const eff = getEffectiveRectifyStatus(t)
      return (
        eff === 'pending' ||
        eff === 'submitted' ||
        eff === 'overdue_pending_audit' ||
        eff === 'escalated_special'
      )
    })
    const pendingOnlines = storeOnlineTasks.filter((t) => t.status === 'pending')

    if (openRectifies.length > 0) {
      const worst = openRectifies[0]
      const eff = getEffectiveRectifyStatus(worst)
      const isOverdue = eff === 'overdue_pending_audit' || eff === 'escalated_special'
      pushEntryToNode('cp-rectify', entry, {
        nodeId: 'cp-rectify',
        note: isOverdue
          ? `整改已超期（${worst.issues[0] || '待处理'}）`
          : `待门店整改 / 督导核验（${worst.issues.length} 项）`,
        owner: worst.inspectorName || baseOwner,
        stayDays: parseDaysSince(worst.createdAt),
        overdue: isOverdue
      })
    }
    if (pendingOnlines.length > 0) {
      const ot = pendingOnlines[0]
      pushEntryToNode('cp-online', entry, {
        nodeId: 'cp-online',
        note: `线下闭环后线上复检（${ot.scheduledDate}）`,
        owner: ot.inspectorName || '合规管理',
        stayDays: parseDaysSince(ot.scheduledDate),
        overdue: false
      })
    }
    if (isOperating && openRectifies.length === 0 && pendingOnlines.length === 0) {
      const latest = storeOfflineReports[0]
      pushEntryToNode('cp-offline', entry, {
        nodeId: 'cp-offline',
        note: latest
          ? `最近巡检 ${latest.patrolDate}${typeof latest.score === 'number' ? ` · ${latest.score} 分` : ''}`
          : '营业中 · 待安排常态巡检',
        owner: latest?.inspectorName || baseOwner,
        stayDays: latest ? parseDaysSince(latest.patrolDate) : 1,
        overdue: false
      })
    } else if (isOperating && storeOfflineReports.length > 0) {
      markDone('cp-offline')
    }

    const totalApplicable = Math.max(1, entry.doneNodes.length + entry.activeNodes.length)
    entry.progress = Math.round((entry.doneNodes.length / totalApplicable) * 100)
    entry.overdue = entry.overdueNodes.length > 0
    if (entry.activeDetails.length > 0) {
      const top = [...entry.activeDetails].sort(
        (a, b) => Number(b.overdue) - Number(a.overdue) || b.stayDays - a.stayDays
      )[0]
      entry.stayDays = top.stayDays
      entry.note = top.note
      entry.deptPath = SOLAR_NODE_BY_ID[top.nodeId].deptPath
    }
    allEntries.push(entry)
  }

  /* 2. 招商中心未入库线索 */
  for (const c of input.zhaoshangCases) {
    if (linkedCaseIds.has(c.id)) continue
    leadOrLocCount += 1
    const firstStep = c.steps['zhaoshang:s1:L1']
    const isHandover =
      c.handoffStatus === 'pending_leader_review' ||
      c.handoffStatus === 'handed_over_kefu' ||
      c.currentTaskId.includes(':s4:')
    const targetNode: SolarNodeId = isHandover ? 'zs-handover' : 'zs-site'
    const stayDays = parseDaysSince(c.updatedAt || c.createdAt)
    const entry: SolarStoreEntry = {
      id: `lead:${c.id}`,
      kind: 'lead',
      name: c.title,
      region: firstStep?.b || '待确认区域',
      statusLabel: isHandover ? '签约移交' : '选址跟进',
      owner: assigneeOfCase(c) || c.submittedBy || '招商中心',
      progress: isHandover ? 14 : 7,
      stayDays,
      overdue: stayDays >= 7,
      note: isHandover ? '待提交或审核签约移交单' : '招商线索选址踏勘中',
      deptPath: SOLAR_NODE_BY_ID[targetNode].deptPath,
      doneNodes: isHandover ? ['zs-site'] : [],
      activeNodes: [],
      overdueNodes: [],
      activeDetails: []
    }
    if (isHandover) nodeDoneCounter['zs-site'] += 1
    pushEntryToNode(targetNode, entry, {
      nodeId: targetNode,
      note: entry.note,
      owner: entry.owner,
      stayDays,
      overdue: entry.overdue
    })
    allEntries.push(entry)
  }

  /* 3. 待评审选址点位 */
  for (const loc of input.locationReviews) {
    if (loc.status !== 'pending') continue
    if (storeNameSet.has(loc.mallName.trim())) continue
    leadOrLocCount += 1
    const stayDays = parseDaysSince(loc.createdAt)
    const entry: SolarStoreEntry = {
      id: `loc:${loc.id}`,
      kind: 'location',
      name: loc.mallName,
      region: [loc.province, loc.city].filter(Boolean).join(' · ') || '待补区域',
      statusLabel: '待选址评审',
      owner: loc.supervisor || loc.submitter || '招商中心',
      progress: 5,
      stayDays,
      overdue: stayDays >= 4,
      note: loc.remark?.trim() || '等待区域督导点评选址',
      deptPath: '/dept/zhaoshang',
      doneNodes: [],
      activeNodes: [],
      overdueNodes: [],
      activeDetails: []
    }
    pushEntryToNode('zs-site', entry, {
      nodeId: 'zs-site',
      note: entry.note,
      owner: entry.owner,
      stayDays,
      overdue: entry.overdue
    })
    allEntries.push(entry)
  }

  /* 汇总节点统计 */
  let blockedCount = 0
  let topBottleneckNodeId: SolarNodeId = 'kf-filing'
  let topScore = -1

  const nodes = {} as Record<SolarNodeId, SolarNodeSummary>
  for (const def of SOLAR_NODE_DEFS) {
    const items = [...nodeBuckets[def.id]].sort(
      (a, b) => Number(b.overdue) - Number(a.overdue) || b.stayDays - a.stayDays
    )
    const overdueCount = items.filter((i) => i.overdue).length
    blockedCount += overdueCount
    const doneTotal = nodeDoneCounter[def.id]
    const denom = doneTotal + items.length
    const completionPct = denom > 0 ? Math.round((doneTotal / denom) * 100) : 0

    if (def.id !== 'hub') {
      const score = overdueCount * 3 + items.length
      if (score > topScore && items.length > 0) {
        topScore = score
        topBottleneckNodeId = def.id
      }
    }

    nodes[def.id] = {
      ...def,
      items,
      count: items.length,
      overdueCount,
      completionPct
    }
  }

  const totalActiveCount = preparingCount + leadOrLocCount

  return {
    nodes,
    stores: allEntries,
    totalActiveCount,
    operatingCount,
    openedThisMonthCount,
    blockedCount,
    topBottleneckNodeId
  }
}

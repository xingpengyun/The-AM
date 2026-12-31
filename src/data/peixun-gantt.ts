/*
 * 培训认证（S6）甘特图排期与培训门店容量数据层
 * ---------------------------------------------
 * 1. 管理可配置的「培训门店」（默认 4 家，单店日接待上限默认 4 家，支持增删改）
 * 2. 管理「筹备中门店」培训排期条目（关联到具体培训门店与起止日期）
 * 3. 提供纯函数容量冲突检测、日占用统计与泳道多行排布算法
 */

import { useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT } from '@/api/cloud-sync'
import { pushLeadAssignNotification } from '@/data/notifications'
import { recordOperationLog } from '@/data/operation-logs'
import type { StoreRecord } from '@/data/stores'
import { getSession, listAccounts } from '@/utils/auth'

export type PeixunGanttTone = 'coral' | 'amber' | 'emerald' | 'violet' | 'sky'

export interface PeixunTrainingStore {
  id: string
  name: string
  capacity: number
  tone: PeixunGanttTone
  managerName?: string
  supervisorUsername?: string
}

export interface PeixunGanttItem {
  id: string
  storeId: string
  storeName: string
  trainingStoreId: string
  title: string
  description: string
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  tone?: PeixunGanttTone
  tags?: string[]
  row?: number
  assignees: string[]
  completed?: boolean
  /** 单个任务防误拖锁定（锁定后禁止拖拽移动与拉伸改期，但删除/放回仍保持最高权限） */
  locked?: boolean
  /** 运营部任务类型：opening=筹建开店排期（默认），inspection=营业中门店巡检任务，teaching=空闲督导支援门店教学，special=超期未整改转专项巡检 */
  taskKind?: 'opening' | 'inspection' | 'teaching' | 'special'
  /** 关联的整改任务 ID / 巡检报告 ID（仅专项巡检使用） */
  rectifyTaskId?: string
  reportId?: string
}

function normalizeRow(raw: unknown): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return undefined
  return Math.floor(raw)
}

function normalizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const entry of raw) {
    if (typeof entry !== 'string') continue
    const t = entry.trim()
    if (!t || seen.has(t)) continue
    seen.add(t)
    out.push(t)
    if (out.length >= 8) break
  }
  return out
}

export const PEIXUN_TONE_META: Record<
  PeixunGanttTone,
  { label: string; short: string }
> = {
  coral: { label: '建档与开通', short: '紧急/启动' },
  amber: { label: '课程与实操', short: '进行中' },
  emerald: { label: '考核与认证', short: '验收' },
  violet: { label: '带训与督导', short: '协同' },
  sky: { label: '补训与复训', short: '跟进' }
}

export const DEFAULT_TRAINING_STORES: PeixunTrainingStore[] = []

export const DEFAULT_OPENING_SUPERVISORS: PeixunTrainingStore[] = []

export interface GanttBoardLabels {
  laneNoun: string
  laneShort: string
  capacityUnit: string
  capacityPerDayUnit: string
  laneCornerTitle: string
  scheduleNoun: string
  assignBtnLabel: string
  editBtnLabel: string
  unassignedBadge: string
  newScheduleTitle: string
  editScheduleTitle: string
  manageLanesTitle: string
  manageLanesSubtitle: string
  addLaneHeading: string
  addLanePlaceholder: string
  addLaneBtn: string
  laneLimitPrefix: string
  laneFieldLabel: string
  dateRangeFieldLabel: string
  notesPlaceholder: string
  defaultCapacity: number
}

export const PEIXUN_GANTT_LABELS: GanttBoardLabels = {
  laneNoun: '培训门店',
  laneShort: '门店',
  capacityUnit: '家',
  capacityPerDayUnit: '家/天',
  laneCornerTitle: '培训门店 / 容量',
  scheduleNoun: '培训排期',
  assignBtnLabel: '填写培训时间',
  editBtnLabel: '修改培训时间',
  unassignedBadge: '未排期',
  newScheduleTitle: '新增培训排期',
  editScheduleTitle: '编辑培训排期',
  manageLanesTitle: '培训门店管理',
  manageLanesSubtitle:
    '可随时增减培训门店，门店名称将直接作为甘特图与看板标题，并可设置每日接待上限',
  addLaneHeading: '新增培训门店',
  addLanePlaceholder: '例如：上海静安店',
  addLaneBtn: '添加门店',
  laneLimitPrefix: '上限',
  laneFieldLabel: '所属培训门店',
  dateRangeFieldLabel: '培训起止日期',
  notesPlaceholder: '例如：需重点跟进饮品制作、收银系统实操…',
  defaultCapacity: 4
}

export const QUYU_SUPERVISOR_LABELS: GanttBoardLabels = {
  laneNoun: '区域督导',
  laneShort: '督导',
  capacityUnit: '店',
  capacityPerDayUnit: '店/天',
  laneCornerTitle: '区域督导 / 上限',
  scheduleNoun: '督导排期',
  assignBtnLabel: '安排督导排期',
  editBtnLabel: '调整督导排期',
  unassignedBadge: '待安排',
  newScheduleTitle: '新增督导排期',
  editScheduleTitle: '调整督导排期',
  manageLanesTitle: '区域督导管理',
  manageLanesSubtitle:
    '可随时增减区域督导（部门成员）、指定归属区域管理员，并设置每日同时带店上限',
  addLaneHeading: '新增区域督导',
  addLanePlaceholder: '例如：张宁（华南区）',
  addLaneBtn: '添加督导',
  laneLimitPrefix: '上限',
  laneFieldLabel: '指派区域督导',
  dateRangeFieldLabel: '驻店带教起止日期',
  notesPlaceholder: '例如：开业前3天进场筹备、首日动线与出杯盯控…',
  defaultCapacity: 1
}

export function formatDateISO(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseDateISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y || 2026, (m || 1) - 1, d || 1)
}

export function addDaysISO(iso: string, delta: number): string {
  const d = parseDateISO(iso)
  d.setDate(d.getDate() + delta)
  return formatDateISO(d)
}

export function diffDaysISO(startIso: string, endIso: string): number {
  const a = parseDateISO(startIso)
  const b = parseDateISO(endIso)
  return Math.round((b.getTime() - a.getTime()) / 86_400_000)
}

export function enumerateDatesISO(startIso: string, endIso: string): string[] {
  if (!startIso) return []
  const effectiveEnd = endIso && endIso >= startIso ? endIso : startIso
  const span = Math.min(365, Math.max(0, diffDaysISO(startIso, effectiveEnd)))
  const out: string[] = []
  for (let i = 0; i <= span; i++) {
    out.push(addDaysISO(startIso, i))
  }
  return out
}

function clampCapacity(cap: number | undefined, fallback = 4): number {
  const n = Number.isFinite(cap) ? Math.round(cap as number) : fallback
  return Math.max(1, Math.min(99, n))
}

export interface GanttScheduleStore {
  defaultCapacity: number
  useLanes: () => PeixunTrainingStore[]
  useItems: () => PeixunGanttItem[]
  ensureSeed: (preparingStores: StoreRecord[]) => void
  addLane: (input: {
    name: string
    capacity?: number
    tone?: PeixunGanttTone
    managerName?: string
    supervisorUsername?: string
  }) => PeixunTrainingStore
  updateLane: (
    id: string,
    patch: Partial<Omit<PeixunTrainingStore, 'id'>>
  ) => void
  deleteLane: (id: string) => boolean
  syncLanes: (nextLanes: PeixunTrainingStore[]) => void
  getItems: () => PeixunGanttItem[]
  addItem: (input: Omit<PeixunGanttItem, 'id'>) => PeixunGanttItem
  updateItem: (id: string, patch: Partial<Omit<PeixunGanttItem, 'id'>>) => void
  deleteItem: (id: string) => void
  deleteItemsByStore: (storeId: string, storeName?: string) => number
  syncOpeningDateForStore: (storeId: string, openedAt: string) => void
  upsertStoreSchedule: (input: {
    itemId?: string
    storeId: string
    storeName: string
    trainingStoreId: string
    startDate: string
    endDate: string
    title?: string
    description?: string
    tone?: PeixunGanttTone
    tags?: string[]
    row?: number
    assignees?: string[]
    taskKind?: 'opening' | 'inspection' | 'teaching' | 'special'
    rectifyTaskId?: string
    reportId?: string
  }) => PeixunGanttItem
}

export interface GanttScheduleStoreConfig {
  itemsKey: string
  lanesKey: string
  legacyLanesKey?: string
  legacyDefaultNames?: ReadonlySet<string>
  defaultLanes: PeixunTrainingStore[]
  defaultCapacity: number
  fallbackLaneName: string
  defaultItemTitle: string
  laneIdPrefix: string
  itemIdPrefix: string
}

function resolveValidLaneId(
  candidate: string | undefined,
  lanes: PeixunTrainingStore[]
): string {
  const fallback = lanes[0]?.id ?? DEFAULT_TRAINING_STORES[0]?.id ?? ''
  if (!candidate) return fallback
  return lanes.some((s) => s.id === candidate) ? candidate : fallback
}

export function createGanttScheduleStore(
  config: GanttScheduleStoreConfig
): GanttScheduleStore {
  const readLanes = (): PeixunTrainingStore[] => {
    try {
      const raw = window.localStorage.getItem(config.lanesKey)
      if (raw) {
        const parsed: unknown = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          if (parsed.length === 0 && config.defaultLanes.length === 0) {
            return []
          }
          if (parsed.length > 0) {
            return (parsed as Partial<PeixunTrainingStore>[]).map((s, idx) => ({
              id:
                typeof s.id === 'string' && s.id.trim()
                  ? s.id.trim()
                  : `${config.laneIdPrefix}-${idx + 1}`,
              name:
                typeof s.name === 'string' && s.name.trim()
                  ? s.name.trim()
                  : config.fallbackLaneName,
              capacity: clampCapacity(s.capacity, config.defaultCapacity),
              tone: s.tone ?? 'violet',
              managerName:
                typeof s.managerName === 'string' && s.managerName.trim()
                  ? s.managerName.trim()
                  : undefined,
              supervisorUsername:
                typeof s.supervisorUsername === 'string' && s.supervisorUsername.trim()
                  ? s.supervisorUsername.trim()
                  : undefined
            }))
          }
        }
      }

      if (config.legacyLanesKey) {
        const legacyRaw = window.localStorage.getItem(config.legacyLanesKey)
        if (legacyRaw) {
          const legacyParsed: unknown = JSON.parse(legacyRaw)
          if (Array.isArray(legacyParsed) && legacyParsed.length > 0) {
            const defaultById = new Map(
              config.defaultLanes.map((d) => [d.id, d])
            )
            const migrated: PeixunTrainingStore[] = (
              legacyParsed as Partial<PeixunTrainingStore>[]
            ).map((s, idx) => {
              const id =
                typeof s.id === 'string' && s.id.trim()
                  ? s.id.trim()
                  : `${config.laneIdPrefix}-${idx + 1}`
              const rawName = typeof s.name === 'string' ? s.name.trim() : ''
              const isLegacyDefault =
                !rawName ||
                Boolean(config.legacyDefaultNames?.has(rawName)) ||
                (id === `${config.laneIdPrefix}-1` && rawName === '一')
              const def = defaultById.get(id)
              const name = isLegacyDefault
                ? def?.name ?? (rawName || config.fallbackLaneName)
                : rawName
              return {
                id,
                name,
                capacity: clampCapacity(s.capacity, config.defaultCapacity),
                tone: s.tone ?? def?.tone ?? 'violet',
                managerName:
                  typeof s.managerName === 'string' && s.managerName.trim()
                    ? s.managerName.trim()
                    : def?.managerName,
                supervisorUsername:
                  typeof s.supervisorUsername === 'string' && s.supervisorUsername.trim()
                    ? s.supervisorUsername.trim()
                    : def?.supervisorUsername
              }
            })
            try {
              window.localStorage.setItem(
                config.lanesKey,
                JSON.stringify(migrated)
              )
            } catch {
              /* ignore */
            }
            return migrated
          }
        }
      }
    } catch {
      /* ignore */
    }
    return config.defaultLanes.map((s) => ({ ...s }))
  }

  let cachedLanes: PeixunTrainingStore[] = readLanes()
  const laneListeners = new Set<() => void>()

  const emitLanes = () => {
    for (const fn of laneListeners) fn()
  }

  const persistLanes = (next: PeixunTrainingStore[]) => {
    cachedLanes = next
    try {
      window.localStorage.setItem(config.lanesKey, JSON.stringify(next))
    } catch {
      /* ignore */
    }
    emitLanes()
  }

  const subscribeLanes = (fn: () => void) => {
    laneListeners.add(fn)
    return () => {
      laneListeners.delete(fn)
    }
  }

  const getLanesSnapshot = (): PeixunTrainingStore[] => cachedLanes

  const useLanes = (): PeixunTrainingStore[] =>
    useSyncExternalStore(subscribeLanes, getLanesSnapshot, getLanesSnapshot)

  const readItems = (): PeixunGanttItem[] => {
    try {
      const raw = window.localStorage.getItem(config.itemsKey)
      if (!raw) return []
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return (parsed as Partial<PeixunGanttItem>[]).map((it, idx) => {
        const start = it.startDate || formatDateISO(new Date())
        const end = it.endDate && it.endDate >= start ? it.endDate : start
        return {
          id: it.id || `${config.itemIdPrefix}-migrated-${idx}`,
          storeId: it.storeId ?? '',
          storeName: it.storeName ?? '未命名门店',
          trainingStoreId: resolveValidLaneId(it.trainingStoreId, cachedLanes),
          title: it.title ?? config.defaultItemTitle,
          description: it.description ?? '',
          startDate: start,
          endDate: end,
          tone: it.tone,
          tags: normalizeTags(it.tags),
          row: normalizeRow(it.row),
          assignees: Array.isArray(it.assignees) ? it.assignees : [],
          completed: Boolean(it.completed),
          locked: Boolean(it.locked),
          taskKind:
            it.taskKind === 'inspection' || it.taskKind === 'teaching' || it.taskKind === 'special'
              ? it.taskKind
              : 'opening',
          ...(it.rectifyTaskId ? { rectifyTaskId: it.rectifyTaskId } : {}),
          ...(it.reportId ? { reportId: it.reportId } : {})
        }
      })
    } catch {
      return []
    }
  }

  let cachedItems: PeixunGanttItem[] = readItems()
  const itemListeners = new Set<() => void>()

  const emitItems = () => {
    for (const fn of itemListeners) fn()
  }

  const persistItems = (next: PeixunGanttItem[]) => {
    cachedItems = next
    try {
      window.localStorage.setItem(config.itemsKey, JSON.stringify(next))
    } catch {
      /* ignore */
    }
    emitItems()
  }

  const subscribeItems = (fn: () => void) => {
    itemListeners.add(fn)
    return () => {
      itemListeners.delete(fn)
    }
  }

  const getItemsSnapshot = (): PeixunGanttItem[] => cachedItems

  if (typeof window !== 'undefined') {
    window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, () => {
      cachedLanes = readLanes()
      cachedItems = readItems()
      emitLanes()
      emitItems()
    })
  }

  const useItems = (): PeixunGanttItem[] =>
    useSyncExternalStore(subscribeItems, getItemsSnapshot, getItemsSnapshot)

  const addLane: GanttScheduleStore['addLane'] = (input) => {
    const lane: PeixunTrainingStore = {
      id: `${config.laneIdPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: input.name.trim() || config.fallbackLaneName,
      capacity: clampCapacity(input.capacity, config.defaultCapacity),
      tone: input.tone || 'violet',
      managerName: input.managerName?.trim() || undefined,
      supervisorUsername: input.supervisorUsername?.trim() || undefined
    }
    persistLanes([...cachedLanes, lane])
    return lane
  }

  const updateLane: GanttScheduleStore['updateLane'] = (id, patch) => {
    persistLanes(
      cachedLanes.map((s) => {
        if (s.id !== id) return s
        return {
          ...s,
          ...patch,
          name: patch.name !== undefined ? patch.name.trim() || s.name : s.name,
          capacity:
            patch.capacity !== undefined
              ? clampCapacity(patch.capacity, config.defaultCapacity)
              : s.capacity,
          managerName:
            patch.managerName !== undefined
              ? patch.managerName.trim() || undefined
              : s.managerName,
          supervisorUsername:
            patch.supervisorUsername !== undefined
              ? patch.supervisorUsername.trim() || undefined
              : s.supervisorUsername
        }
      })
    )
  }

  const deleteLane: GanttScheduleStore['deleteLane'] = (id) => {
    if (cachedLanes.length <= 1) return false
    const nextLanes = cachedLanes.filter((s) => s.id !== id)
    if (nextLanes.length === cachedLanes.length) return false
    const fallbackId = nextLanes[0].id
    persistLanes(nextLanes)

    // 自动将原本指向已删除泳道的排期迁移到首个保留泳道，避免孤儿数据
    const hasOrphan = cachedItems.some((it) => it.trainingStoreId === id)
    if (hasOrphan) {
      persistItems(
        cachedItems.map((it) =>
          it.trainingStoreId === id ? { ...it, trainingStoreId: fallbackId } : it
        )
      )
    }
    return true
  }

  const syncLanes: GanttScheduleStore['syncLanes'] = (nextLanes) => {
    const isSame =
      nextLanes.length === cachedLanes.length &&
      nextLanes.every((lane, idx) => {
        const cur = cachedLanes[idx]
        return (
          cur &&
          cur.id === lane.id &&
          cur.name === lane.name &&
          cur.capacity === lane.capacity &&
          cur.tone === lane.tone &&
          (cur.managerName ?? '') === (lane.managerName ?? '') &&
          (cur.supervisorUsername ?? '') === (lane.supervisorUsername ?? '')
        )
      })
    if (isSame) return
    persistLanes(nextLanes)
  }

  const ensureSeed: GanttScheduleStore['ensureSeed'] = (_preparingStores) => {
    if (cachedItems.length === 0) return
    const validSet = new Set(cachedLanes.map((s) => s.id))
    const fallbackId =
      cachedLanes[0]?.id ??
      config.defaultLanes[0]?.id ??
      DEFAULT_TRAINING_STORES[0]?.id ??
      ''
    let changed = false
    const next = cachedItems.map((it) => {
      if (!validSet.has(it.trainingStoreId)) {
        changed = true
        return { ...it, trainingStoreId: fallbackId }
      }
      return it
    })
    if (changed) {
      persistItems(next)
    }
  }

  const notifyScheduleAssignee = (item: PeixunGanttItem, isUpdate: boolean) => {
    const isQuyu = config.itemIdPrefix === 'qy'
    const dept = isQuyu ? 'quyu' : 'peixun'
    const targetPath = isQuyu ? '/dept/quyu' : '/dept/peixun'
    const session = getSession()
    const operatorName = (session?.displayName || '管理员').trim()
    const operatorUname = session?.username?.trim().toLowerCase() || ''

    const accounts = listAccounts()
    const lane = cachedLanes.find((l) => l.id === item.trainingStoreId)
    const recipients = new Map<string, { name: string; username?: string }>()

    const addRecipient = (name?: string, username?: string) => {
      const cleanName = (name ?? '').trim()
      const cleanUname = (username ?? '').trim().toLowerCase()
      if (!cleanName && !cleanUname) return
      if (operatorUname && cleanUname && cleanUname === operatorUname) return
      if (operatorName && cleanName && cleanName === operatorName && !cleanUname) return
      const key = cleanUname || cleanName
      if (!recipients.has(key)) {
        recipients.set(key, { name: cleanName || cleanUname, username: cleanUname || undefined })
      }
    }

    if (isQuyu) {
      let matchedUname = lane?.supervisorUsername?.trim() || ''
      let matchedName = lane?.name?.trim() || ''
      if (!matchedUname) {
        const rawId = item.trainingStoreId
        const stripped = rawId.replace(/^sup-(?:admin-|mgr-)?/, '').trim().toLowerCase()
        const byId = accounts.find((a) => a.username.toLowerCase() === stripped)
        if (byId) {
          matchedUname = byId.username
          matchedName = byId.displayName
        } else if (matchedName) {
          const byName = accounts.find((a) => a.displayName.trim() === matchedName)
          if (byName) {
            matchedUname = byName.username
            matchedName = byName.displayName
          }
        }
      }
      if (matchedUname || matchedName) {
        addRecipient(matchedName, matchedUname)
      }
      if (recipients.size === 0 && item.assignees?.length) {
        for (const rawName of item.assignees) {
          const hit = accounts.find((a) => a.displayName.trim() === rawName.trim())
          if (hit) addRecipient(hit.displayName, hit.username)
        }
      }
    } else {
      if (lane?.supervisorUsername) {
        const hit = accounts.find(
          (a) => a.username.toLowerCase() === lane.supervisorUsername?.trim().toLowerCase()
        )
        addRecipient(hit?.displayName ?? lane.name, lane.supervisorUsername)
      }
      for (const rawName of item.assignees ?? []) {
        const hit = accounts.find((a) => a.displayName.trim() === rawName.trim())
        if (hit) addRecipient(hit.displayName, hit.username)
      }
    }

    if (recipients.size === 0) return

    const dateText =
      item.startDate === item.endDate ? item.startDate : `${item.startDate} ~ ${item.endDate}`
    const taskLabel = !isQuyu
      ? `门店培训${lane?.name ? `（${lane.name}）` : ''}`
      : item.taskKind === 'special'
        ? '专项巡检'
        : item.taskKind === 'inspection'
          ? '例行巡检'
          : item.taskKind === 'teaching'
            ? '门店带教'
            : '开店督导'

    recipients.forEach((rec) => {
      pushLeadAssignNotification({
        recipientName: rec.name,
        recipientUsername: rec.username,
        kind: 'schedule_assigned',
        targetPath,
        caseId: `sched:${item.id}`,
        customerTitle: item.storeName || item.title,
        note: `${isUpdate ? '排班已调整：' : '已为您安排'}${taskLabel}（${dateText}）`,
        assignedBy: operatorName,
        dept
      })
    })
  }

  const addItem: GanttScheduleStore['addItem'] = (input) => {
    const startDate = input.startDate || formatDateISO(new Date())
    const endDate =
      input.endDate && input.endDate >= startDate ? input.endDate : startDate
    const item: PeixunGanttItem = {
      ...input,
      trainingStoreId: resolveValidLaneId(input.trainingStoreId, cachedLanes),
      startDate,
      endDate,
      tags: normalizeTags(input.tags),
      row: normalizeRow(input.row),
      id: `${config.itemIdPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    }
    persistItems([...cachedItems, item])
    notifyScheduleAssignee(item, false)
    return item
  }

  const updateItem: GanttScheduleStore['updateItem'] = (id, patch) => {
    const prev = cachedItems.find((it) => it.id === id)
    let updatedItem: PeixunGanttItem | null = null
    persistItems(
      cachedItems.map((it) => {
        if (it.id !== id) return it
        const nextStart = patch.startDate ?? it.startDate
        const rawEnd = patch.endDate ?? it.endDate
        const nextEnd = rawEnd >= nextStart ? rawEnd : nextStart
        updatedItem = {
          ...it,
          ...patch,
          trainingStoreId:
            patch.trainingStoreId !== undefined
              ? resolveValidLaneId(patch.trainingStoreId, cachedLanes)
              : it.trainingStoreId,
          tone: 'tone' in patch ? patch.tone : it.tone,
          tags: patch.tags !== undefined ? normalizeTags(patch.tags) : it.tags,
          row: patch.row !== undefined ? normalizeRow(patch.row) : it.row,
          startDate: nextStart,
          endDate: nextEnd
        }
        return updatedItem
      })
    )
    if (prev && updatedItem) {
      const next = updatedItem as PeixunGanttItem
      const changed =
        next.trainingStoreId !== prev.trainingStoreId ||
        next.startDate !== prev.startDate ||
        next.endDate !== prev.endDate
      if (changed) {
        notifyScheduleAssignee(next, next.trainingStoreId === prev.trainingStoreId)
      }
    }
  }

  const deleteItem: GanttScheduleStore['deleteItem'] = (id) => {
    const target = cachedItems.find((it) => it.id === id)
    persistItems(cachedItems.filter((it) => it.id !== id))
    if (target) {
      const lane = cachedLanes.find((l) => l.id === target.trainingStoreId)
      const who = target.assignees?.[0] || lane?.managerName || lane?.name || ''
      recordOperationLog({
        module: 'schedule',
        action: '删除排班',
        target: target.storeName || target.title,
        detail: `${who ? `${who} · ` : ''}${target.startDate}~${target.endDate}`,
        level: 'danger'
      })
    }
  }

  const deleteItemsByStore: GanttScheduleStore['deleteItemsByStore'] = (
    storeId,
    storeName
  ) => {
    const cleanId = storeId.trim()
    const cleanName = (storeName ?? '').trim()
    if (!cleanId && !cleanName) return 0
    const next = cachedItems.filter((it) => {
      if (cleanId && it.storeId === cleanId) return false
      if (cleanName && (it.storeName ?? '').trim() === cleanName) return false
      return true
    })
    const removedCount = cachedItems.length - next.length
    if (removedCount > 0) persistItems(next)
    return removedCount
  }

  /* 门店在「全门店管理」修改开业时间时，自动同步移动对应开店排期的起止日期（保留原驻店天数） */
  const syncOpeningDateForStore: GanttScheduleStore['syncOpeningDateForStore'] = (
    storeId,
    openedAt
  ) => {
    const cleaned = (openedAt ?? '').trim().replace(/\//g, '-')
    const m = cleaned.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
    if (!m) return
    const nextStart = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
    let changed = false
    const next = cachedItems.map((it) => {
      if (it.completed || it.storeId !== storeId || it.taskKind === 'inspection' || it.taskKind === 'teaching' || it.taskKind === 'special') return it
      if (it.startDate === nextStart) return it
      changed = true
      const spanDays = Math.max(1, diffDaysISO(it.startDate, it.endDate) + 1)
      return {
        ...it,
        startDate: nextStart,
        endDate: addDaysISO(nextStart, spanDays - 1)
      }
    })
    if (changed) persistItems(next)
  }

  const upsertStoreSchedule: GanttScheduleStore['upsertStoreSchedule'] = (
    input
  ) => {
    const startDate = input.startDate || formatDateISO(new Date())
    const endDate =
      input.endDate && input.endDate >= startDate ? input.endDate : startDate
    const trainingStoreId = resolveValidLaneId(
      input.trainingStoreId,
      cachedLanes
    )
    const resolvedTitle = input.title?.trim() || input.storeName

    if (input.itemId) {
      const existing = cachedItems.find((it) => it.id === input.itemId)
      if (existing) {
        const updated: PeixunGanttItem = {
          ...existing,
          storeId: input.storeId,
          storeName: input.storeName,
          trainingStoreId,
          startDate,
          endDate,
          title: input.title?.trim() ? input.title.trim() : existing.title,
          description:
            input.description !== undefined
              ? input.description.trim()
              : existing.description,
          tone: 'tone' in input ? input.tone : existing.tone,
          tags: input.tags !== undefined ? normalizeTags(input.tags) : (existing.tags ?? []),
          row: input.row !== undefined ? normalizeRow(input.row) : existing.row,
          assignees: input.assignees ?? existing.assignees,
          taskKind: input.taskKind ?? existing.taskKind ?? 'opening',
          rectifyTaskId: input.rectifyTaskId ?? existing.rectifyTaskId,
          reportId: input.reportId ?? existing.reportId
        }
        persistItems(
          cachedItems.map((it) => (it.id === existing.id ? updated : it))
        )
        const changed =
          updated.trainingStoreId !== existing.trainingStoreId ||
          updated.startDate !== existing.startDate ||
          updated.endDate !== existing.endDate
        if (changed) {
          notifyScheduleAssignee(updated, updated.trainingStoreId === existing.trainingStoreId)
        }
        const lane = cachedLanes.find((l) => l.id === trainingStoreId)
        const who = updated.assignees?.[0] || lane?.managerName || lane?.name || ''
        recordOperationLog({
          module: 'schedule',
          action: '修改排班',
          target: updated.storeName || updated.title,
          detail: `${who ? `${who} · ` : ''}${startDate}~${endDate}`,
          level: 'info'
        })
        return updated
      }
    }

    const created = addItem({
      storeId: input.storeId,
      storeName: input.storeName,
      trainingStoreId,
      title: resolvedTitle,
      description: input.description?.trim() ?? '',
      startDate,
      endDate,
      tone: input.tone,
      tags: input.tags ? normalizeTags(input.tags) : [],
      row: normalizeRow(input.row),
      assignees: input.assignees ?? [],
      taskKind: input.taskKind ?? 'opening',
      ...(input.rectifyTaskId ? { rectifyTaskId: input.rectifyTaskId } : {}),
      ...(input.reportId ? { reportId: input.reportId } : {})
    })
    const lane = cachedLanes.find((l) => l.id === trainingStoreId)
    const who = created.assignees?.[0] || lane?.managerName || lane?.name || ''
    recordOperationLog({
      module: 'schedule',
      action: '新增排班',
      target: created.storeName || created.title,
      detail: `${who ? `${who} · ` : ''}${startDate}~${endDate}`,
      level: 'info'
    })
    return created
  }

  return {
    defaultCapacity: config.defaultCapacity,
    useLanes,
    useItems,
    ensureSeed,
    addLane,
    updateLane,
    deleteLane,
    syncLanes,
    getItems: getItemsSnapshot,
    addItem,
    updateItem,
    deleteItem,
    deleteItemsByStore,
    syncOpeningDateForStore,
    upsertStoreSchedule
  }
}

const LEGACY_DEFAULT_NAMES = new Set([
  '一号培训门店',
  '二号培训门店',
  '三号培训门店',
  '四号培训门店'
])

export const peixunScheduleStore = createGanttScheduleStore({
  itemsKey: 'bonbon:peixun-gantt:v2',
  lanesKey: 'bonbon:peixun-training-stores:v2',
  legacyLanesKey: 'bonbon:peixun-training-stores:v1',
  legacyDefaultNames: LEGACY_DEFAULT_NAMES,
  defaultLanes: DEFAULT_TRAINING_STORES,
  defaultCapacity: 4,
  fallbackLaneName: '未命名门店',
  defaultItemTitle: '门店培训排期',
  laneIdPrefix: 'ts',
  itemIdPrefix: 'px'
})

const LEGACY_QUYU_DEFAULT_NAMES = new Set(['李明', '罗晴', '周凯', '林悦'])

export const quyuSupervisorStore = createGanttScheduleStore({
  itemsKey: 'bonbon:quyu-supervisor-gantt:v1',
  lanesKey: 'bonbon:quyu-supervisors:v2',
  legacyLanesKey: 'bonbon:quyu-supervisors:v1',
  legacyDefaultNames: LEGACY_QUYU_DEFAULT_NAMES,
  defaultLanes: DEFAULT_OPENING_SUPERVISORS,
  defaultCapacity: 2,
  fallbackLaneName: '未命名督导',
  defaultItemTitle: '开业督导排期',
  laneIdPrefix: 'sup',
  itemIdPrefix: 'qy'
})

/* ------------------------------ 向后兼容的培训门店 & 排期导出 ------------------------------ */

export const usePeixunTrainingStores = peixunScheduleStore.useLanes
export const addPeixunTrainingStore = peixunScheduleStore.addLane
export const updatePeixunTrainingStore = peixunScheduleStore.updateLane
export const deletePeixunTrainingStore = peixunScheduleStore.deleteLane

export const usePeixunGanttStore = peixunScheduleStore.useItems
export const ensurePeixunGanttSeed = peixunScheduleStore.ensureSeed
export const addPeixunGanttItem = peixunScheduleStore.addItem
export const updatePeixunGanttItem = peixunScheduleStore.updateItem
export const deletePeixunGanttItem = peixunScheduleStore.deleteItem
export const upsertStoreTrainingSchedule = peixunScheduleStore.upsertStoreSchedule

/* ------------------------------ 容量计算与泳道排布 ------------------------------ */

export function computeDailyLoadMap(
  items: PeixunGanttItem[],
  trainingStores: PeixunTrainingStore[]
): Map<string, Map<string, number>> {
  const map = new Map<string, Map<string, number>>()
  for (const ts of trainingStores) {
    map.set(ts.id, new Map<string, number>())
  }
  const fallbackId = trainingStores[0]?.id ?? DEFAULT_TRAINING_STORES[0]?.id ?? ''
  for (const item of items) {
    if (item.completed) continue
    const tsId = resolveValidLaneId(item.trainingStoreId, trainingStores) || fallbackId
    let dayMap = map.get(tsId)
    if (!dayMap) {
      dayMap = new Map<string, number>()
      map.set(tsId, dayMap)
    }
    for (const day of enumerateDatesISO(item.startDate, item.endDate)) {
      dayMap.set(day, (dayMap.get(day) ?? 0) + 1)
    }
  }
  return map
}

export function getItemOverloadInfo(
  item: { trainingStoreId: string; startDate: string; endDate: string },
  loadMap: Map<string, Map<string, number>>,
  trainingStores: PeixunTrainingStore[]
): {
  isOverloaded: boolean
  peakCount: number
  capacity: number
  overloadedDates: string[]
} {
  const ts =
    trainingStores.find((s) => s.id === item.trainingStoreId) ?? trainingStores[0]
  const capacity = ts?.capacity ?? 4
  const dayMap = ts ? loadMap.get(ts.id) : undefined
  if (!dayMap) {
    return { isOverloaded: false, peakCount: 0, capacity, overloadedDates: [] }
  }
  let peakCount = 0
  const overloadedDates: string[] = []
  for (const day of enumerateDatesISO(item.startDate, item.endDate)) {
    const count = dayMap.get(day) ?? 0
    if (count > peakCount) peakCount = count
    if (count > capacity) overloadedDates.push(day)
  }
  return {
    isOverloaded: overloadedDates.length > 0,
    peakCount,
    capacity,
    overloadedDates
  }
}

export function checkScheduleCapacityConflict(params: {
  trainingStoreId: string
  startDate: string
  endDate: string
  excludeItemId?: string
  items: PeixunGanttItem[]
  trainingStores: PeixunTrainingStore[]
}): {
  capacity: number
  maxCount: number
  overloadedDays: Array<{ date: string; count: number }>
} {
  const { trainingStoreId, startDate, endDate, excludeItemId, items, trainingStores } = params
  const ts =
    trainingStores.find((s) => s.id === trainingStoreId) ?? trainingStores[0]
  const capacity = ts?.capacity ?? 4
  const resolvedId = ts?.id ?? trainingStoreId

  const otherItems = excludeItemId
    ? items.filter((it) => it.id !== excludeItemId)
    : items
  const loadMap = computeDailyLoadMap(otherItems, trainingStores)
  const dayMap = loadMap.get(resolvedId) ?? new Map<string, number>()

  let maxCount = 0
  const overloadedDays: Array<{ date: string; count: number }> = []
  for (const date of enumerateDatesISO(startDate, endDate)) {
    const projected = (dayMap.get(date) ?? 0) + 1
    if (projected > maxCount) maxCount = projected
    if (projected > capacity) {
      overloadedDays.push({ date, count: projected })
    }
  }
  return { capacity, maxCount, overloadedDays }
}

export function packItemsIntoTracks<
  T extends { startDate: string; endDate: string; row?: number }
>(items: T[]): { placements: Array<{ item: T; track: number }>; trackCount: number } {
  const trackIntervals: Array<Array<{ start: string; end: string }>> = []
  const placements: Array<{ item: T; track: number }> = []
  let maxPlacedTrack = 0

  const hasConflict = (trackIdx: number, start: string, end: string): boolean => {
    const segs = trackIntervals[trackIdx]
    if (!segs) return false
    return segs.some((seg) => seg.start <= end && start <= seg.end)
  }

  const placeAt = (item: T, startTrack: number) => {
    let t = Math.max(0, startTrack)
    while (hasConflict(t, item.startDate, item.endDate)) {
      t += 1
    }
    if (!trackIntervals[t]) trackIntervals[t] = []
    trackIntervals[t].push({ start: item.startDate, end: item.endDate })
    if (t > maxPlacedTrack) maxPlacedTrack = t
    placements.push({ item, track: t })
  }

  const pinned = items
    .filter((it) => typeof it.row === 'number' && it.row >= 0)
    .sort((a, b) => {
      const rc = (a.row ?? 0) - (b.row ?? 0)
      if (rc !== 0) return rc
      const sc = a.startDate.localeCompare(b.startDate)
      if (sc !== 0) return sc
      return a.endDate.localeCompare(b.endDate)
    })

  const unpinned = items
    .filter((it) => typeof it.row !== 'number' || it.row < 0)
    .sort((a, b) => {
      const sc = a.startDate.localeCompare(b.startDate)
      if (sc !== 0) return sc
      return a.endDate.localeCompare(b.endDate)
    })

  for (const item of pinned) {
    placeAt(item, item.row ?? 0)
  }
  for (const item of unpinned) {
    placeAt(item, 0)
  }

  return {
    placements,
    trackCount: Math.max(1, maxPlacedTrack + 1)
  }
}

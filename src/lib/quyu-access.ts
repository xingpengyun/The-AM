/*
 * 运营中心区域运营部（quyu）三级权限裁剪逻辑
 * ------------------------------------------------------------------
 * 级别链：总经理（gm） > 区域经理（regional_manager） > 区域督导（supervisor）
 * - 总经理：可见全部筹备门店、全部区域督导与全部排期，可安排排期、管理督导归属，并可切换预览下级视角。
 * - 区域经理：仅可见自己负责的筹备门店与名下区域督导，由区域经理为下属督导安排门店与排期。
 * - 区域督导：仅可见安排给自己的筹备门店与自己的排期（严格只读，不可改排他人或自行排期）。
 */

import { normalizeProvinceName } from '@/data/china-regions'
import type { PeixunGanttItem, PeixunGanttTone, PeixunTrainingStore } from '@/data/peixun-gantt'
import type { StoreRecord } from '@/data/stores'
import {
  listAccounts,
  listQuyuAccounts,
  resolveQuyuRole,
  type AccountSummary,
  type QuyuRole,
  type Session
} from '@/utils/auth'

const SYNC_LANE_TONES: ReadonlyArray<PeixunGanttTone> = [
  'violet',
  'sky',
  'emerald',
  'amber',
  'coral'
]

/**
 * 当区域督导未显式绑定 managerUsername 时，根据其负责省份（managedProvinces）
 * 与各区域管理的分管省份重合度自动推断归属的区域管理账号。
 */
function inferManagerAccountByProvinces(
  acc: AccountSummary,
  managerAccounts: AccountSummary[]
): AccountSummary | undefined {
  const supProvs = new Set(
    (acc.managedProvinces ?? []).map(normalizeProvinceName).filter(Boolean)
  )
  if (supProvs.size === 0 || managerAccounts.length === 0) return undefined
  let best: AccountSummary | undefined
  let bestOverlap = 0
  for (const mgr of managerAccounts) {
    const mgrProvs = (mgr.managedProvinces ?? [])
      .map(normalizeProvinceName)
      .filter(Boolean)
    if (mgrProvs.length === 0) continue
    let overlap = 0
    for (const p of mgrProvs) {
      if (supProvs.has(p)) overlap += 1
    }
    if (overlap > bestOverlap) {
      bestOverlap = overlap
      best = mgr
    }
  }
  return best
}

function findAccountByUsername(
  accountByUsername: Map<string, AccountSummary>,
  username?: string
): AccountSummary | undefined {
  const key = username?.trim().toLowerCase()
  return key ? accountByUsername.get(key) : undefined
}

/**
 * 将「人员权限」中已开通的运营中心区域运营部账号（区域管理本人 + 区域督导）
 * 同步为右侧甘特图泳道列表，确保与人员权限实时一致，不显示已删除的演示成员。
 */
export function buildSyncedQuyuLanes(
  existingLanes: PeixunTrainingStore[]
): PeixunTrainingStore[] {
  const quyuAccounts = listQuyuAccounts()
  const accountByUsername = new Map(
    quyuAccounts.map((a) => [a.username.toLowerCase(), a])
  )
  const managerAccounts = quyuAccounts.filter(
    (a) => a.role === 'region_admin' || a.quyuRole === 'regional_manager'
  )
  const activeMembers = quyuAccounts.filter(
    (a) => a.role === 'region_admin' || a.role === 'staff'
  )
  const activeAdmins = listAccounts().filter(
    (a) => a.role === 'admin' && a.permission === 'active'
  )
  const seenUsernames = new Set(activeMembers.map((a) => a.username.toLowerCase()))
  const mergedMembers = [
    ...activeMembers,
    ...activeAdmins.filter((a) => !seenUsernames.has(a.username.toLowerCase()))
  ]
  if (mergedMembers.length === 0) return []

  const existingByUsername = new Map<string, PeixunTrainingStore>()
  const existingByName = new Map<string, PeixunTrainingStore>()
  for (const lane of existingLanes) {
    if (lane.supervisorUsername) {
      existingByUsername.set(lane.supervisorUsername.toLowerCase(), lane)
    }
    const cleanName = lane.name.trim()
    if (cleanName && !existingByName.has(cleanName)) existingByName.set(cleanName, lane)
  }

  const resolveAccManagerName = (acc: AccountSummary): string => {
    if (acc.role === 'admin') {
      return ''
    }
    if (acc.role === 'region_admin' || acc.quyuRole === 'regional_manager') {
      return acc.displayName.trim()
    }
    const direct = findAccountByUsername(accountByUsername, acc.managerUsername)
    if (direct) return direct.displayName.trim()
    const inferred = inferManagerAccountByProvinces(acc, managerAccounts)
    if (inferred) return inferred.displayName.trim()
    return ''
  }

  // 区域管理本人优先，再按归属区域管理分组排列下属区域督导，系统管理员置顶/独立可用
  const sorted = [...mergedMembers].sort((a, b) => {
    const aIsAdmin = a.role === 'admin' ? 0 : 1
    const bIsAdmin = b.role === 'admin' ? 0 : 1
    if (aIsAdmin !== bIsAdmin) return aIsAdmin - bIsAdmin
    const aMgr = resolveAccManagerName(a) || 'zzz'
    const bMgr = resolveAccManagerName(b) || 'zzz'
    const mgrCmp = aMgr.localeCompare(bMgr, 'zh-CN')
    if (mgrCmp !== 0) return mgrCmp
    const roleRankA = a.role === 'region_admin' ? 0 : 1
    const roleRankB = b.role === 'region_admin' ? 0 : 1
    if (roleRankA !== roleRankB) return roleRankA - roleRankB
    return a.displayName.localeCompare(b.displayName, 'zh-CN')
  })

  return sorted.map((acc, idx) => {
    const existing =
      existingByUsername.get(acc.username.toLowerCase()) ??
      existingByName.get(acc.displayName.trim())
    const isAdmin = acc.role === 'admin'
    const isManager = acc.role === 'region_admin' || acc.quyuRole === 'regional_manager'
    const resolvedMgr = resolveAccManagerName(acc)
    const managerName = isAdmin
      ? '系统管理员'
      : isManager
        ? acc.displayName.trim()
        : resolvedMgr || existing?.managerName
    return {
      id:
        existing?.id ??
        (isAdmin
          ? `sup-admin-${acc.username}`
          : isManager
            ? `sup-mgr-${acc.username}`
            : `sup-${acc.username}`),
      name: acc.displayName.trim(),
      capacity: isAdmin ? 5 : 2,
      tone: existing?.tone ?? SYNC_LANE_TONES[idx % SYNC_LANE_TONES.length],
      managerName: managerName || undefined,
      supervisorUsername: acc.username
    }
  })
}

export type QuyuPerspective = 'gm_all' | 'manager' | 'supervisor'

export interface QuyuAccessOptions {
  perspective?: QuyuPerspective
  selectedManagerName?: string
  selectedSupervisorLaneId?: string
  managerFilterLaneId?: string
  selectedStoreManagerName?: string
}

export interface QuyuAccessContext {
  actualRole: QuyuRole
  effectiveRole: QuyuRole
  canSwitchPerspective: boolean
  isPreviewingSubordinate: boolean
  activeLabel: string
  scopeDescription: string
  readOnly: boolean
  canManageLanes: boolean
  showLaneManager: boolean
  lockedManagerName?: string
  managerAccounts: AccountSummary[]
  managerOptions: string[]
  supervisorLanes: PeixunTrainingStore[]
  visiblePreparingStores: StoreRecord[]
  visibleLanes: PeixunTrainingStore[]
  visibleItems: PeixunGanttItem[]
}

function normalizeName(v?: string): string {
  return (v ?? '').trim()
}

function resolveLaneManagerName(
  lane: PeixunTrainingStore,
  accountByUsername: Map<string, AccountSummary>,
  accountByName: Map<string, AccountSummary>,
  managerAccounts: AccountSummary[] = []
): string {
  if (lane.managerName && lane.managerName.trim()) {
    return lane.managerName.trim()
  }
  const supAcc =
    findAccountByUsername(accountByUsername, lane.supervisorUsername) ??
    accountByName.get(lane.name.trim())
  if (supAcc) {
    if (supAcc.role === 'region_admin' || supAcc.quyuRole === 'regional_manager') {
      return supAcc.displayName.trim()
    }
    const direct = findAccountByUsername(accountByUsername, supAcc.managerUsername)
    if (direct) return direct.displayName.trim()
    const inferred = inferManagerAccountByProvinces(supAcc, managerAccounts)
    if (inferred) return inferred.displayName.trim()
  }
  return ''
}

function laneMatchesSupervisorAccount(
  lane: PeixunTrainingStore,
  username?: string,
  displayName?: string
): boolean {
  if (
    username &&
    lane.supervisorUsername &&
    lane.supervisorUsername.toLowerCase() === username.toLowerCase()
  ) {
    return true
  }
  const dn = normalizeName(displayName)
  return Boolean(dn && lane.name.trim() === dn)
}

export function resolveQuyuAccessContext(params: {
  session: Session | null
  preparingStores: StoreRecord[]
  allLanes: PeixunTrainingStore[]
  allItems: PeixunGanttItem[]
  options?: QuyuAccessOptions
}): QuyuAccessContext {
  const { session, preparingStores, allLanes, allItems, options } = params
  const actualRole = resolveQuyuRole(session)

  const quyuAccounts = listQuyuAccounts()
  const accountByUsername = new Map(
    quyuAccounts.map((a) => [a.username.toLowerCase(), a])
  )
  const accountByName = new Map(quyuAccounts.map((a) => [a.displayName.trim(), a]))

  const managerAccounts = quyuAccounts.filter(
    (a) => a.role === 'region_admin' || a.quyuRole === 'regional_manager'
  )
  const managerOptionSet = new Set<string>()
  for (const m of managerAccounts) managerOptionSet.add(m.displayName.trim())
  for (const lane of allLanes) {
    const mn = resolveLaneManagerName(lane, accountByUsername, accountByName, managerAccounts)
    if (mn) managerOptionSet.add(mn)
  }
  for (const s of preparingStores) {
    const rm = normalizeName(s.regionalManager)
    if (rm && rm !== '-') managerOptionSet.add(rm)
  }
  const managerOptions = Array.from(managerOptionSet)

  // 将所有督导泳道按「归属区域经理 -> 原顺序」稳定排列，便于总经理总览
  const orderedLanes = [...allLanes].sort((a, b) => {
    const ma = resolveLaneManagerName(a, accountByUsername, accountByName, managerAccounts) || 'zzz'
    const mb = resolveLaneManagerName(b, accountByUsername, accountByName, managerAccounts) || 'zzz'
    return ma.localeCompare(mb, 'zh-CN')
  })

  // 1. 区域督导登录：可查看自己所在区域（所属区域管理本人 + 同组全部区域督导）的时间轴与排期
  if (actualRole === 'supervisor') {
    const myAccount =
      findAccountByUsername(accountByUsername, session?.username) ??
      (session?.displayName ? accountByName.get(session.displayName.trim()) : undefined)
    const myManagerAcc =
      findAccountByUsername(accountByUsername, myAccount?.managerUsername) ??
      (myAccount ? inferManagerAccountByProvinces(myAccount, managerAccounts) : undefined)
    const myManagerName = normalizeName(myManagerAcc?.displayName)

    const myOwnLanes = orderedLanes.filter((lane) =>
      laneMatchesSupervisorAccount(lane, session?.username, session?.displayName)
    )
    const regionLanes = myManagerName
      ? orderedLanes.filter((lane) => {
          if (laneMatchesSupervisorAccount(lane, session?.username, session?.displayName)) {
            return true
          }
          if (
            myManagerAcc?.username &&
            lane.supervisorUsername?.toLowerCase() === myManagerAcc.username.toLowerCase()
          ) {
            return true
          }
          if (lane.name.trim() === myManagerName) return true
          const resolved = resolveLaneManagerName(
            lane,
            accountByUsername,
            accountByName,
            managerAccounts
          )
          if (resolved && resolved === myManagerName) return true
          const supAcc =
            findAccountByUsername(accountByUsername, lane.supervisorUsername) ??
            accountByName.get(lane.name.trim())
          return Boolean(
            supAcc?.managerUsername &&
              myManagerAcc?.username &&
              supAcc.managerUsername.toLowerCase() === myManagerAcc.username.toLowerCase()
          )
        })
      : myOwnLanes

    const visibleLanes = regionLanes.length > 0 ? regionLanes : myOwnLanes
    const visibleLaneIds = new Set(visibleLanes.map((l) => l.id))
    const visibleItems = allItems.filter((it) => visibleLaneIds.has(it.trainingStoreId))
    const myManagerProvs = new Set(
      [...(myAccount?.managedProvinces ?? []), ...(myManagerAcc?.managedProvinces ?? [])]
        .map(normalizeProvinceName)
        .filter(Boolean)
    )
    const visiblePreparingStores =
      myManagerName || myManagerProvs.size > 0
        ? preparingStores.filter(
            (s) =>
              (myManagerName && normalizeName(s.regionalManager) === myManagerName) ||
              (myManagerProvs.size > 0 &&
                myManagerProvs.has(normalizeProvinceName(s.province || '')))
          )
        : preparingStores.filter((s) =>
            visibleItems.some((it) => it.storeId && it.storeId === s.id)
          )

    return {
      actualRole,
      effectiveRole: 'supervisor',
      canSwitchPerspective: false,
      isPreviewingSubordinate: false,
      activeLabel: `区域督导 · ${session?.displayName ?? '未命名'}`,
      scopeDescription: myManagerName
        ? `可查看「${myManagerName}」区域全部成员排期`
        : '可查看本区域排期',
      readOnly: true,
      canManageLanes: false,
      showLaneManager: false,
      managerAccounts,
      managerOptions,
      supervisorLanes: visibleLanes,
      visiblePreparingStores,
      visibleLanes,
      visibleItems
    }
  }

  // 2. 区域管理登录：仅看本人名下门店、本人及名下区域督导
  if (actualRole === 'regional_manager') {
    const managerName = normalizeName(session?.displayName)
    const ownedLanes = orderedLanes.filter((lane) => {
      if (
        session?.username &&
        lane.supervisorUsername?.toLowerCase() === session.username.toLowerCase()
      ) {
        return true
      }
      if (managerName && lane.name.trim() === managerName) return true
      const resolved = resolveLaneManagerName(
        lane,
        accountByUsername,
        accountByName,
        managerAccounts
      )
      if (resolved && managerName) return resolved === managerName
      const supAcc =
        findAccountByUsername(accountByUsername, lane.supervisorUsername) ??
        accountByName.get(lane.name.trim())
      return Boolean(
        supAcc?.managerUsername &&
          session?.username &&
          supAcc.managerUsername.toLowerCase() === session.username.toLowerCase()
      )
    })

    const filterLaneId = options?.managerFilterLaneId
    const visibleLanes =
      filterLaneId && ownedLanes.some((l) => l.id === filterLaneId)
        ? ownedLanes.filter((l) => l.id === filterLaneId)
        : ownedLanes

    const myMgrAcc =
      findAccountByUsername(accountByUsername, session?.username) ??
      (managerName ? accountByName.get(managerName) : undefined)
    const myMgrProvs = new Set(
      (myMgrAcc?.managedProvinces ?? []).map(normalizeProvinceName).filter(Boolean)
    )
    const ownedStoreList = preparingStores.filter(
      (s) =>
        normalizeName(s.regionalManager) === managerName ||
        (myMgrProvs.size > 0 && myMgrProvs.has(normalizeProvinceName(s.province || '')))
    )
    const ownedStoreIds = new Set(ownedStoreList.map((s) => s.id))
    const visibleLaneIds = new Set(visibleLanes.map((l) => l.id))

    const visibleItems = allItems.filter(
      (it) =>
        visibleLaneIds.has(it.trainingStoreId) &&
        (it.taskKind === 'inspection' || it.taskKind === 'special' || !it.storeId || ownedStoreIds.has(it.storeId))
    )

    return {
      actualRole,
      effectiveRole: 'regional_manager',
      canSwitchPerspective: false,
      isPreviewingSubordinate: false,
      activeLabel: `区域管理 · ${managerName || '本人'}`,
      scopeDescription: '仅查看本人门店，并为下属区域督导分配筹备门店与排期',
      readOnly: false,
      canManageLanes: true,
      showLaneManager: false,
      lockedManagerName: managerName || undefined,
      managerAccounts,
      managerOptions,
      supervisorLanes: ownedLanes,
      visiblePreparingStores: ownedStoreList,
      visibleLanes,
      visibleItems
    }
  }

  // 3. 总经理（含系统总管理员）：拥有全部权限，并可切换预览下级视角
  const perspective: QuyuPerspective = options?.perspective ?? 'gm_all'

  if (perspective === 'manager') {
    const targetManager =
      normalizeName(options?.selectedManagerName) || managerOptions[0] || ''
    const ownedLanes = targetManager
      ? orderedLanes.filter(
          (lane) =>
            lane.name.trim() === targetManager ||
            resolveLaneManagerName(lane, accountByUsername, accountByName, managerAccounts) ===
              targetManager
        )
      : orderedLanes
    const ownedStores = targetManager
      ? preparingStores.filter((s) => normalizeName(s.regionalManager) === targetManager)
      : preparingStores
    const ownedStoreIds = new Set(ownedStores.map((s) => s.id))
    const ownedLaneIds = new Set(ownedLanes.map((l) => l.id))
    const visibleItems = allItems.filter(
      (it) =>
        ownedLaneIds.has(it.trainingStoreId) &&
        (it.taskKind === 'inspection' || it.taskKind === 'special' || !it.storeId || ownedStoreIds.has(it.storeId))
    )

    return {
      actualRole,
      effectiveRole: 'regional_manager',
      canSwitchPerspective: true,
      isPreviewingSubordinate: true,
      activeLabel: `区域管理视角 · ${targetManager || '未指定'}`,
      scopeDescription: `模拟「${targetManager || '区域管理'}」可见范围：仅显示其门店与下属督导`,
      readOnly: false,
      canManageLanes: true,
      showLaneManager: false,
      lockedManagerName: targetManager || undefined,
      managerAccounts,
      managerOptions,
      supervisorLanes: ownedLanes,
      visiblePreparingStores: ownedStores,
      visibleLanes: ownedLanes,
      visibleItems
    }
  }

  if (perspective === 'supervisor') {
    const targetLane =
      orderedLanes.find((l) => l.id === options?.selectedSupervisorLaneId) ?? orderedLanes[0]
    const visibleLanes = targetLane ? [targetLane] : []
    const visibleItems = targetLane
      ? allItems.filter((it) => it.trainingStoreId === targetLane.id)
      : []
    const assignedStoreIds = new Set(visibleItems.map((it) => it.storeId).filter(Boolean))
    const visiblePreparingStores = preparingStores.filter((s) => assignedStoreIds.has(s.id))
    const supManager = targetLane
      ? resolveLaneManagerName(targetLane, accountByUsername, accountByName)
      : ''

    return {
      actualRole,
      effectiveRole: 'supervisor',
      canSwitchPerspective: true,
      isPreviewingSubordinate: true,
      activeLabel: `区域督导视角 · ${targetLane?.name ?? '暂无督导'}`,
      scopeDescription: `模拟「${targetLane?.name ?? '区域督导'}」只读排期视图${supManager ? `（直属区域管理：${supManager}）` : ''}`,
      readOnly: true,
      canManageLanes: false,
      showLaneManager: false,
      managerAccounts,
      managerOptions,
      supervisorLanes: visibleLanes,
      visiblePreparingStores,
      visibleLanes,
      visibleItems
    }
  }

  // 默认：部门管理全部权限视图（若左侧选中了某家门店且该门店归属某位区域管理，右侧聚焦展示该区域管理本人、名下成员及系统管理员）
  const focusMgr = normalizeName(options?.selectedStoreManagerName)
  const scopedLanes =
    focusMgr && focusMgr !== '-'
      ? orderedLanes.filter(
          (lane) =>
            lane.id.startsWith('sup-admin-') ||
            lane.managerName === '系统管理员' ||
            lane.name.trim() === focusMgr ||
            resolveLaneManagerName(lane, accountByUsername, accountByName, managerAccounts) ===
              focusMgr
        )
      : orderedLanes
  const effectiveVisibleLanes = scopedLanes.length > 0 ? scopedLanes : orderedLanes
  const effectiveLaneIds = new Set(effectiveVisibleLanes.map((l) => l.id))
  const effectiveVisibleItems =
    focusMgr && focusMgr !== '-' && scopedLanes.length > 0
      ? allItems.filter((it) => effectiveLaneIds.has(it.trainingStoreId))
      : allItems

  return {
    actualRole,
    effectiveRole: 'gm',
    canSwitchPerspective: true,
    isPreviewingSubordinate: false,
    activeLabel: `部门管理 · ${session?.displayName ?? '全局'}`,
    scopeDescription: '',
    readOnly: false,
    canManageLanes: true,
    showLaneManager: true,
    managerAccounts,
    managerOptions,
    supervisorLanes: orderedLanes,
    visiblePreparingStores: preparingStores,
    visibleLanes: effectiveVisibleLanes,
    visibleItems: effectiveVisibleItems
  }
}

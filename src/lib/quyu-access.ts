/*
 * 运营中心区域运营部（quyu）三级权限裁剪逻辑
 * ------------------------------------------------------------------
 * 级别链：总经理（gm） > 区域经理（regional_manager） > 区域督导（supervisor）
 * - 总经理：可见全部筹备门店、全部区域督导与全部排期，可安排排期、管理督导归属，并可切换预览下级视角。
 * - 区域经理：仅可见自己负责的筹备门店与名下区域督导，由区域经理为下属督导安排门店与排期。
 * - 区域督导：仅可见安排给自己的筹备门店与自己的排期（严格只读，不可改排他人或自行排期）。
 */

import type { PeixunGanttItem, PeixunTrainingStore } from '@/data/peixun-gantt'
import type { StoreRecord } from '@/data/stores'
import {
  listQuyuAccounts,
  resolveQuyuRole,
  type AccountSummary,
  type QuyuRole,
  type Session
} from '@/utils/auth'

export type QuyuPerspective = 'gm_all' | 'manager' | 'supervisor'

export interface QuyuAccessOptions {
  perspective?: QuyuPerspective
  selectedManagerName?: string
  selectedSupervisorLaneId?: string
  managerFilterLaneId?: string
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
  accountByName: Map<string, AccountSummary>
): string {
  if (lane.managerName && lane.managerName.trim()) {
    return lane.managerName.trim()
  }
  const supAcc =
    (lane.supervisorUsername ? accountByUsername.get(lane.supervisorUsername) : undefined) ??
    accountByName.get(lane.name.trim())
  if (supAcc?.managerUsername) {
    return accountByUsername.get(supAcc.managerUsername)?.displayName ?? ''
  }
  return ''
}

function laneMatchesSupervisorAccount(
  lane: PeixunTrainingStore,
  username?: string,
  displayName?: string
): boolean {
  if (username && lane.supervisorUsername && lane.supervisorUsername === username) {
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
  const accountByUsername = new Map(quyuAccounts.map((a) => [a.username, a]))
  const accountByName = new Map(quyuAccounts.map((a) => [a.displayName.trim(), a]))

  const managerAccounts = quyuAccounts.filter(
    (a) => a.role === 'region_admin' || a.quyuRole === 'regional_manager'
  )
  const managerOptionSet = new Set<string>()
  for (const m of managerAccounts) managerOptionSet.add(m.displayName.trim())
  for (const lane of allLanes) {
    const mn = resolveLaneManagerName(lane, accountByUsername, accountByName)
    if (mn) managerOptionSet.add(mn)
  }
  for (const s of preparingStores) {
    const rm = normalizeName(s.regionalManager)
    if (rm && rm !== '-') managerOptionSet.add(rm)
  }
  const managerOptions = Array.from(managerOptionSet)

  // 将所有督导泳道按「归属区域经理 -> 原顺序」稳定排列，便于总经理总览
  const orderedLanes = [...allLanes].sort((a, b) => {
    const ma = resolveLaneManagerName(a, accountByUsername, accountByName) || 'zzz'
    const mb = resolveLaneManagerName(b, accountByUsername, accountByName) || 'zzz'
    return ma.localeCompare(mb, 'zh-CN')
  })

  // 1. 区域督导登录：严格只读，仅看自己被排期的门店与本人排期
  if (actualRole === 'supervisor') {
    const myLanes = orderedLanes.filter((lane) =>
      laneMatchesSupervisorAccount(lane, session?.username, session?.displayName)
    )
    const myLaneIds = new Set(myLanes.map((l) => l.id))
    const visibleItems = allItems.filter((it) => myLaneIds.has(it.trainingStoreId))
    const assignedStoreIds = new Set(visibleItems.map((it) => it.storeId).filter(Boolean))
    const visiblePreparingStores = preparingStores.filter((s) => assignedStoreIds.has(s.id))

    return {
      actualRole,
      effectiveRole: 'supervisor',
      canSwitchPerspective: false,
      isPreviewingSubordinate: false,
      activeLabel: `部门成员 · ${session?.displayName ?? '未命名'}`,
      scopeDescription: '仅展示区域管理员安排给本人的门店与排期（只读）',
      readOnly: true,
      canManageLanes: false,
      showLaneManager: false,
      managerAccounts,
      managerOptions,
      supervisorLanes: myLanes,
      visiblePreparingStores,
      visibleLanes: myLanes,
      visibleItems
    }
  }

  // 2. 区域经理登录：仅看本人名下门店与名下督导，并可给下属督导安排门店与排期
  if (actualRole === 'regional_manager') {
    const managerName = normalizeName(session?.displayName)
    const ownedLanes = orderedLanes.filter((lane) => {
      const resolved = resolveLaneManagerName(lane, accountByUsername, accountByName)
      if (resolved && managerName) return resolved === managerName
      const supAcc = lane.supervisorUsername
        ? accountByUsername.get(lane.supervisorUsername)
        : accountByName.get(lane.name.trim())
      return Boolean(supAcc?.managerUsername && session?.username && supAcc.managerUsername === session.username)
    })

    const filterLaneId = options?.managerFilterLaneId
    const visibleLanes =
      filterLaneId && ownedLanes.some((l) => l.id === filterLaneId)
        ? ownedLanes.filter((l) => l.id === filterLaneId)
        : ownedLanes

    const ownedStoreList = preparingStores.filter(
      (s) => normalizeName(s.regionalManager) === managerName
    )
    const ownedStoreIds = new Set(ownedStoreList.map((s) => s.id))
    const visibleLaneIds = new Set(visibleLanes.map((l) => l.id))

    const visibleItems = allItems.filter(
      (it) =>
        visibleLaneIds.has(it.trainingStoreId) &&
        (!it.storeId || ownedStoreIds.has(it.storeId))
    )

    return {
      actualRole,
      effectiveRole: 'regional_manager',
      canSwitchPerspective: false,
      isPreviewingSubordinate: false,
      activeLabel: `区域管理员 · ${managerName || '本人'}`,
      scopeDescription: '仅查看本人门店，并为下属部门成员分配筹备门店与排期',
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
            resolveLaneManagerName(lane, accountByUsername, accountByName) === targetManager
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
        (!it.storeId || ownedStoreIds.has(it.storeId))
    )

    return {
      actualRole,
      effectiveRole: 'regional_manager',
      canSwitchPerspective: true,
      isPreviewingSubordinate: true,
      activeLabel: `区域管理员视角 · ${targetManager || '未指定'}`,
      scopeDescription: `模拟「${targetManager || '区域管理员'}」可见范围：仅显示其门店与下属成员`,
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
      activeLabel: `部门成员视角 · ${targetLane?.name ?? '暂无成员'}`,
      scopeDescription: `模拟「${targetLane?.name ?? '部门成员'}」只读排期视图${supManager ? `（直属区域管理员：${supManager}）` : ''}`,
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

  // 默认：总经理全部权限视图
  return {
    actualRole,
    effectiveRole: 'gm',
    canSwitchPerspective: true,
    isPreviewingSubordinate: false,
    activeLabel: `部门管理员 · ${session?.displayName ?? '全局'}`,
    scopeDescription: '拥有全部门、全部区域管理员门店与全体部门成员排期管理权限',
    readOnly: false,
    canManageLanes: true,
    showLaneManager: true,
    managerAccounts,
    managerOptions,
    supervisorLanes: orderedLanes,
    visiblePreparingStores: preparingStores,
    visibleLanes: orderedLanes,
    visibleItems: allItems
  }
}

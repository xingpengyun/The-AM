import type { DepartmentKey } from '@/types/domain'
import { isAnyAdmin, type Session } from '@/utils/auth'

export interface CustomerStepData {
  a: string
  b: string
  c: string
  note: string
  assignee?: string
  extra?: Record<string, string>
  updatedAt: string
}

export type HandoffStatus = 'draft' | 'pending_leader_review' | 'rejected' | 'handed_over_kefu'

export interface CustomerCase {
  id: string
  dept: DepartmentKey
  title: string
  assignee?: string
  handoffStatus?: HandoffStatus
  submittedBy?: string
  rejectReason?: string
  handedOverAt?: string
  handoffFrom?: DepartmentKey
  currentTaskId: string
  steps: Record<string, CustomerStepData>
  createdAt: string
  updatedAt: string
}

export function assigneeOfCase(item: CustomerCase): string {
  return (item.assignee || item.steps['zhaoshang:s1:L1']?.assignee || '').trim()
}

/* 可见性隔离：管理员可看全部；普通员工仅可看分配给自己的客户，或跨部门移交待认领客户 */
export function canViewCustomerCase(
  item: CustomerCase,
  session: Pick<Session, 'role' | 'displayName' | 'department' | 'departments'> | null
): boolean {
  if (!session) return false
  if (isAnyAdmin(session)) return true
  const owner = assigneeOfCase(item)
  if (item.handoffFrom && !owner) {
    return (
      session.department === item.dept ||
      Boolean(session.departments?.includes(item.dept))
    )
  }
  if (!owner) return false
  return owner === session.displayName.trim()
}

function storageKey(dept: DepartmentKey): string {
  return `bonbon:customer-cases:${dept}`
}

export function getCustomerCases(dept: DepartmentKey): CustomerCase[] {
  try {
    const raw = window.localStorage.getItem(storageKey(dept))
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as CustomerCase[]) : []
  } catch {
    return []
  }
}

export function saveCustomerCases(dept: DepartmentKey, list: CustomerCase[]): CustomerCase[] {
  try {
    window.localStorage.setItem(storageKey(dept), JSON.stringify(list))
  } catch {
    /* 本地存储不可用时忽略 */
  }
  return list
}

export function upsertCustomerCase(dept: DepartmentKey, item: CustomerCase): CustomerCase[] {
  const list = getCustomerCases(dept)
  const idx = list.findIndex((c) => c.id === item.id)
  const next = idx >= 0 ? list.map((c, i) => (i === idx ? item : c)) : [item, ...list]
  return saveCustomerCases(dept, next)
}

export function removeCustomerCase(dept: DepartmentKey, id: string): CustomerCase[] {
  const next = getCustomerCases(dept).filter((c) => c.id !== id)
  return saveCustomerCases(dept, next)
}

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { HandoverSelect } from '@/components/HandoverPickers'
import Ico from '@/components/Ico'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { COMPANY_STAFF_STORE_ID } from '@/data/inspection-training'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'
import type { StoreStaffAccount } from '@/types/domain'

export interface StaffEditModalProps {
  staff: StoreStaffAccount | null
  canHqManage: boolean
  onClose: () => void
  onChangeRole: (staff: StoreStaffAccount, nextRole: StoreStaffAccount['role']) => void
  onActivate: (staff: StoreStaffAccount) => void
  onToggleSop: (staff: StoreStaffAccount) => void
  onToggleStatus: (staff: StoreStaffAccount) => void
  onDelete: (staff: StoreStaffAccount) => void
}

function statusBadgeMeta(status: StoreStaffAccount['status']): {
  label: string
  variant: 'mint' | 'lemon' | 'sakura'
} {
  if (status === 'active') return { label: '已开通', variant: 'mint' }
  if (status === 'pending') return { label: '待总部开通', variant: 'lemon' }
  return { label: '已停用', variant: 'sakura' }
}

export function StaffEditModal({
  staff,
  canHqManage,
  onClose,
  onChangeRole,
  onActivate,
  onToggleSop,
  onToggleStatus,
  onDelete
}: StaffEditModalProps) {
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    setConfirmDelete(false)
  }, [staff?.id])

  useEffect(() => {
    if (!staff) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [staff, onClose])

  const stBadge = staff ? statusBadgeMeta(staff.status) : null
  const isCompanyStaff = staff?.storeId === COMPANY_STAFF_STORE_ID

  return createPortal(
    <AnimatePresence>
      {staff && stBadge ? (
        <motion.div
          key="staff-edit-backdrop"
          {...BACKDROP_VARIANTS}
          transition={BACKDROP_TRANSITION}
          role="dialog"
          aria-modal="true"
          aria-label={`编辑${staff.name}`}
          onClick={onClose}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/32 p-4 backdrop-blur-[8px]"
        >
          <motion.div
            key="staff-edit-card"
            {...MODAL_VARIANTS}
            transition={SPRING_PANEL}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] rounded-[20px] bg-[var(--surface)] p-6 shadow-[0_24px_54px_-14px_rgba(15,23,42,0.22)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[16px] font-bold tracking-[-0.015em] text-[var(--min-ink)]">
                    {staff.name}
                  </h3>
                  <Badge variant="default">{staff.role}</Badge>
                  <Badge variant={stBadge.variant}>{stBadge.label}</Badge>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--min-ink-2)]">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Ico name="phone" size={12} />
                    {staff.phone}
                  </span>
                  <span>
                    {isCompanyStaff ? '归属：' : '门店：'}
                    {staff.storeName}
                  </span>
                </div>
              </div>

              <button
                type="button"
                aria-label="关闭"
                onClick={onClose}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--neutral-3)] text-[14px] font-medium text-[var(--min-ink-2)] transition-colors hover:bg-[var(--neutral-4)] hover:text-[var(--min-ink)] active:scale-[0.985]"
              >
                ✕
              </button>
            </div>

            <div className="mt-5 space-y-3">
              {!isCompanyStaff ? (
                <div className="flex items-center justify-between gap-3 rounded-[14px] bg-[var(--neutral-3)]/70 px-4 py-3 dark:bg-[var(--neutral-4)]/60">
                  <span className="text-[13px] font-semibold text-[var(--min-ink)]">职位角色</span>
                  <div className="w-[128px]">
                    <HandoverSelect
                      size="sm"
                      ariaLabel={`调整${staff.name}职位`}
                      disabled={!canHqManage}
                      value={staff.role}
                      options={[
                        { value: '店员', label: '店员' },
                        { value: '店长', label: '店长' },
                        { value: '加盟商', label: '加盟商' }
                      ]}
                      onChange={(val) => onChangeRole(staff, val as StoreStaffAccount['role'])}
                    />
                  </div>
                </div>
              ) : null}

              {staff.status !== 'active' ? (
                <div className="flex items-center justify-between gap-3 rounded-[14px] bg-[var(--neutral-3)]/70 px-4 py-3 dark:bg-[var(--neutral-4)]/60">
                  <span className="text-[13px] font-semibold text-[var(--min-ink)]">账号开通</span>
                  <Button
                    size="sm"
                    disabled={!canHqManage}
                    onClick={() => onActivate(staff)}
                  >
                    <Ico name="check" size={13} />
                    总部开通并授权 SOP
                  </Button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-3 rounded-[14px] bg-[var(--neutral-3)]/70 px-4 py-3 dark:bg-[var(--neutral-4)]/60">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold text-[var(--min-ink)]">
                        SOP 权限
                      </span>
                      <Badge variant={staff.canViewSop ? 'sky' : 'default'}>
                        {staff.canViewSop ? '已授权' : '未授权'}
                      </Badge>
                    </div>
                    <button
                      type="button"
                      disabled={!canHqManage}
                      className="min-pill-btn"
                      onClick={() => onToggleSop(staff)}
                    >
                      {staff.canViewSop ? '关闭 SOP 权限' : '开通 SOP 权限'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-[14px] bg-[var(--neutral-3)]/70 px-4 py-3 dark:bg-[var(--neutral-4)]/60">
                    <span className="text-[13px] font-semibold text-[var(--min-ink)]">
                      账号状态
                    </span>
                    <button
                      type="button"
                      disabled={!canHqManage}
                      className="min-pill-btn text-[var(--min-coral-ink)]"
                      onClick={() => onToggleStatus(staff)}
                    >
                      停用
                    </button>
                  </div>
                </>
              )}

              <div className="flex items-center justify-between gap-3 rounded-[14px] bg-[var(--neutral-3)]/70 px-4 py-3 dark:bg-[var(--neutral-4)]/60">
                <span className="text-[13px] font-semibold text-[var(--min-ink)]">删除账号</span>
                {confirmDelete ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!canHqManage}
                      className="min-pill-btn bg-[var(--min-coral-soft)] font-semibold text-[var(--min-coral-ink)]"
                      onClick={() => onDelete(staff)}
                    >
                      确认删除
                    </button>
                    <button
                      type="button"
                      className="min-pill-btn"
                      onClick={() => setConfirmDelete(false)}
                    >
                      取消
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!canHqManage}
                    className="min-pill-btn inline-flex items-center gap-1 text-[var(--min-coral-ink)]"
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Ico name="trash" size={12} />
                    删除
                  </button>
                )}
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="min-pill-btn px-4 font-semibold"
              >
                完成
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}

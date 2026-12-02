import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import Ico from '@/components/Ico'
import { assignableStaff } from '@/data/staff'
import { listAccounts, roleLabel } from '@/utils/auth'

export interface LeadAssignCandidate {
  id: string
  name: string
  roleText: string
}

export interface LeadAssignModalProps {
  open: boolean
  phone: string
  cardNote: string
  initialAssignee?: string
  onClose: () => void
  onConfirm: (assignee: string) => void
}

function getZhaoshangCandidates(): LeadAssignCandidate[] {
  const byName = new Map<string, LeadAssignCandidate>()

  /* 先从招商部门名册加载招商人员 */
  for (const item of assignableStaff('zhaoshang', '招商')) {
    byName.set(item.name, {
      id: item.id,
      name: item.name,
      roleText: item.position
    })
  }

  /* 补充本地账号中已开通的招商中心成员（去重） */
  try {
    const accounts = listAccounts()
    for (const acc of accounts) {
      if (acc.permission !== 'active') continue
      const inZhaoshang =
        acc.department === 'zhaoshang' || acc.departments?.includes('zhaoshang')
      if (!inZhaoshang) continue
      if (!byName.has(acc.displayName)) {
        byName.set(acc.displayName, {
          id: acc.username,
          name: acc.displayName,
          roleText: `招商中心 · ${roleLabel(acc.role)}`
        })
      }
    }
  } catch {
    /* 忽略本地读取异常 */
  }

  return Array.from(byName.values())
}

export default function LeadAssignModal({
  open,
  phone,
  cardNote,
  initialAssignee = '',
  onClose,
  onConfirm
}: LeadAssignModalProps) {
  const candidates = useMemo(() => (open ? getZhaoshangCandidates() : []), [open])
  const [selected, setSelected] = useState(initialAssignee)

  useEffect(() => {
    if (!open) return
    setSelected(initialAssignee || candidates[0]?.name || '')
  }, [open, initialAssignee, candidates])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div
      className="min-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="分配招商部门人员"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[460px] rounded-[16px] border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] p-6 shadow-[var(--elevation-pop)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[var(--min-black)] px-2.5 py-0.5 font-mono text-[10.5px] font-bold text-[var(--min-black-ink)]">
                L1 → L2
              </span>
              <span className="text-[11px] font-semibold text-[var(--min-ink-3)]">
                招商中心 · 线索分配
              </span>
            </div>
            <h2 className="mt-2 text-[18px] font-bold tracking-[-0.02em] text-[var(--min-ink)]">
              分配招商部门人员
            </h2>
            <p className="mt-0.5 text-[12px] text-[var(--min-ink-2)]">
              选择跟进人员后将自动提交线索卡并进入 L2 意向沟通
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--min-pod)] text-[17px] text-[var(--min-ink-2)] shadow-[var(--min-shadow-pod)] transition hover:bg-[var(--min-black)] hover:text-[var(--min-black-ink)]"
          >
            ×
          </button>
        </div>

        {/* 线索摘要回显 */}
        <div className="mt-4 rounded-xl border border-[var(--line-soft)] bg-[var(--min-pod-soft)] px-3.5 py-2.5 text-[12px]">
          <div className="flex items-center gap-2 text-[var(--min-ink)]">
            <Ico name="phone" size={13} className="shrink-0 text-[var(--min-ink-3)]" />
            <span className="font-semibold">电话登记：</span>
            <span className="font-mono font-semibold">{phone}</span>
          </div>
          {cardNote ? (
            <div className="mt-1.5 flex items-start gap-2 text-[var(--min-ink-2)]">
              <Ico name="file" size={13} className="mt-0.5 shrink-0 text-[var(--min-ink-3)]" />
              <span className="line-clamp-2">
                <b className="font-semibold text-[var(--min-ink)]">线索卡：</b>
                {cardNote}
              </span>
            </div>
          ) : null}
        </div>

        {/* 招商部门人员列表 */}
        <div className="mt-4">
          <div className="mb-2 text-[12px] font-semibold text-[var(--min-ink-2)]">
            请选择招商部门跟进人员 <span className="text-[var(--min-coral-ink)]">*</span>
          </div>
          <div className="grid max-h-[240px] grid-cols-2 gap-2 overflow-y-auto pr-0.5">
            {candidates.map((person) => {
              const active = selected === person.name
              return (
                <button
                  key={person.id}
                  type="button"
                  onClick={() => setSelected(person.name)}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all ${
                    active
                      ? 'border-[var(--min-black)] bg-[var(--min-black)] text-[var(--min-black-ink)] shadow-sm'
                      : 'border-[var(--line-soft)] bg-[var(--min-pod)] text-[var(--min-ink)] hover:border-[var(--line-strong)]'
                  }`}
                >
                  <span
                    className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11.5px] font-bold ${
                      active
                        ? 'bg-white/20 text-current'
                        : 'bg-[var(--min-pod-soft)] text-[var(--min-ink-2)]'
                    }`}
                  >
                    {person.name.slice(0, 1)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-semibold">
                      {person.name}
                    </span>
                    <span className="block truncate text-[10.5px] opacity-75">
                      {person.roleText}
                    </span>
                  </span>
                  {active ? <Ico name="check" size={14} className="shrink-0" /> : null}
                </button>
              )
            })}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-[var(--line-soft)] pt-4">
          <button type="button" className="min-pill-btn" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="min-pill-btn is-primary"
            disabled={!selected}
            onClick={() => {
              if (!selected) return
              onConfirm(selected)
            }}
          >
            <Ico name="check" size={14} />
            <span>确认分配并进入 L2</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import Ico from '@/components/Ico'
import type { CustomerCase } from '@/data/customer-pipeline'
import {
  createStoreFromCustomerCase,
  listImportableFieldsFromCustomerCase,
  suggestStoreNameFromCustomerCase,
  type StoreRecord
} from '@/data/stores'
import { toast } from '@/lib/toast'

export interface StoreImportModalProps {
  customerCase: CustomerCase | null
  onClose: () => void
  onImported?: (record: StoreRecord) => void
}

export default function StoreImportModal({
  customerCase,
  onClose,
  onImported
}: StoreImportModalProps) {
  const fields = useMemo(
    () => (customerCase ? listImportableFieldsFromCustomerCase(customerCase) : []),
    [customerCase]
  )

  const [storeName, setStoreName] = useState('')
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])

  useEffect(() => {
    if (!customerCase) return
    setStoreName(suggestStoreNameFromCustomerCase(customerCase))
    setSelectedKeys(fields.filter((f) => f.defaultSelected).map((f) => f.key))
  }, [customerCase?.id, fields])

  useEffect(() => {
    if (!customerCase) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [customerCase, onClose])

  if (!customerCase) return null

  const selectedSet = new Set(selectedKeys)

  const toggleKey = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    )
  }

  const handleConfirm = () => {
    if (!storeName.trim()) {
      toast('请填写确定的门店名称', 'warning')
      return
    }
    const { record, created, notifiedManager } = createStoreFromCustomerCase(customerCase, {
      selectedKeys,
      storeName: storeName.trim()
    })
    if (created) {
      toast(
        notifiedManager
          ? `已新增门店「${record.name}」，并已按地区自动分配并推送给区域经理「${notifiedManager}」`
          : `已按所选 ${selectedKeys.length} 项信息新增门店「${record.name}」到全门店管理`,
        'success'
      )
    } else {
      toast(`门店「${record.name}」已在全门店管理中`, 'info')
    }
    onImported?.(record)
    onClose()
  }

  return createPortal(
    <div
      className="min-modal-overlay fixed inset-0 z-[60] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="选择入档信息 · 新增门店"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-[620px] flex-col overflow-hidden rounded-[16px] border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] shadow-[var(--elevation-pop)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--line-soft)] px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-[16px] font-bold text-[var(--min-ink)]">
              选择入档信息 · 一键新增门店
            </h2>
            <p className="mt-0.5 text-[12px] text-[var(--min-ink-3)]">
              勾选需要同步到「全门店管理」的招商信息，未勾选或未填写的字段将留空
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[var(--min-ink-3)] transition hover:bg-[var(--min-pod-soft)] hover:text-[var(--min-ink)]"
          >
            ×
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <label className="block space-y-1.5">
            <span className="text-[12px] font-semibold text-[var(--min-ink)]">
              确定门店名称 *
            </span>
            <input
              type="text"
              autoFocus
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="请填写确定的门店名称（如：安阳吾悦广场店）"
              className="h-9 w-full rounded-[8px] border border-[var(--line-strong)] bg-[var(--min-pod)] px-3 text-[13px] text-[var(--min-ink)] outline-none focus:border-[var(--min-ink)]"
            />
          </label>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-[var(--min-ink)]">
                可提取的招商交接字段（已选 {selectedKeys.length} / {fields.length} 项）
              </span>
              <div className="flex items-center gap-1.5 text-[11.5px]">
                <button
                  type="button"
                  className="rounded-md bg-[var(--min-pod-soft)] px-2 py-1 text-[var(--min-ink-2)] hover:text-[var(--min-ink)]"
                  onClick={() => setSelectedKeys(fields.map((f) => f.key))}
                >
                  全选
                </button>
                <button
                  type="button"
                  className="rounded-md bg-[var(--min-pod-soft)] px-2 py-1 text-[var(--min-ink-2)] hover:text-[var(--min-ink)]"
                  onClick={() =>
                    setSelectedKeys(fields.filter((f) => f.defaultSelected).map((f) => f.key))
                  }
                >
                  常用项
                </button>
                <button
                  type="button"
                  className="rounded-md bg-[var(--min-pod-soft)] px-2 py-1 text-[var(--min-ink-2)] hover:text-[var(--min-ink)]"
                  onClick={() => setSelectedKeys([])}
                >
                  清空
                </button>
              </div>
            </div>

            {fields.length === 0 ? (
              <p className="rounded-xl border border-[var(--line-soft)] bg-[var(--min-pod-soft)] py-6 text-center text-[12px] text-[var(--min-ink-3)]">
                暂无可提取的招商字段，将仅以门店名称入档
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {fields.map((field) => {
                  const checked = selectedSet.has(field.key)
                  return (
                    <label
                      key={field.key}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2 text-[12px] transition ${
                        checked
                          ? 'border-[var(--min-blue-ink)] bg-[var(--min-blue-soft)]'
                          : 'border-[var(--line-soft)] bg-[var(--min-pod-soft)] hover:bg-[var(--min-pod)]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleKey(field.key)}
                        className="sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-[5px] transition ${
                          checked
                            ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                            : 'bg-[var(--neutral-3)] ring-1 ring-[var(--neutral-7)]'
                        }`}
                      >
                        {checked ? <Ico name="check" size={11} /> : null}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-[var(--min-ink)]">{field.label}</div>
                        <div className="mt-0.5 break-words text-[11.5px] text-[var(--min-ink-2)]">
                          {field.value}
                        </div>
                      </div>
                    </label>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--line-soft)] px-5 py-3">
          <button type="button" className="min-pill-btn" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="min-pill-btn is-primary"
            onClick={handleConfirm}
          >
            确认入档（新增门店）
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

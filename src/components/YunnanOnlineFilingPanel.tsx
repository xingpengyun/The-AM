import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import { useStoreFilings, type FilingFileItem } from '@/data/kefu-filing'

function formatShortTime(iso?: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function YunnanOnlineFilingPanel() {
  const filingMap = useStoreFilings()
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [previewFile, setPreviewFile] = useState<FilingFileItem | null>(null)

  const submittedList = useMemo(() => {
    return Object.values(filingMap)
      .filter((item) => item.status === 'submitted')
      .sort((a, b) => (b.submittedAt ?? b.updatedAt).localeCompare(a.submittedAt ?? a.updatedAt))
  }, [filingMap])

  if (submittedList.length === 0) return null

  return (
    <div className="mb-4 space-y-2.5 rounded-2xl border border-[var(--line-soft)] bg-[var(--min-pod)] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-bold text-[var(--min-ink)]">客服部建档资料</span>
          <span className="rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-blue-ink)]">
            {submittedList.length} 家
          </span>
        </div>
      </div>

      <div className="space-y-2">
        {submittedList.map((item) => {
          const isOpen = expandedId === item.storeId
          const files: Array<{ label: string; file: FilingFileItem | null }> = [
            { label: '营业执照', file: item.businessLicenseFile },
            { label: '法人银行卡', file: item.legalBankAccountFile },
            { label: '身份证正面', file: item.legalIdFrontFile },
            { label: '身份证反面', file: item.legalIdBackFile }
          ]

          return (
            <div
              key={item.storeId}
              className="overflow-hidden rounded-xl border border-[var(--line-soft)] bg-[var(--surface)]"
            >
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : item.storeId)}
                className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--min-pod-soft)]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[13px] font-bold text-[var(--min-ink)]">
                      {item.storeName}
                    </span>
                    <span className="rounded-md bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                      已提交
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-[var(--min-ink-3)]">
                    {[
                      item.openedAt ? `开业 ${item.openedAt}` : '',
                      item.businessPhone,
                      item.submittedAt ? formatShortTime(item.submittedAt) : ''
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
                <Ico
                  name="chevron-down"
                  size={13}
                  className={`shrink-0 text-[var(--min-ink-3)] transition-transform duration-150 ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isOpen ? (
                <div className="space-y-3 border-t border-[var(--line-soft)] bg-[var(--min-pod-soft)] px-3.5 py-3 text-[11.5px]">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <span className="text-[var(--min-ink-3)]">营业电话：</span>
                      <span className="font-medium text-[var(--min-ink)]">{item.businessPhone}</span>
                    </div>
                    <div>
                      <span className="text-[var(--min-ink-3)]">营业时间：</span>
                      <span className="font-medium text-[var(--min-ink)]">{item.businessHours}</span>
                    </div>
                    <div>
                      <span className="text-[var(--min-ink-3)]">开业时间：</span>
                      <span className="font-medium text-[var(--min-ink)]">{item.openedAt}</span>
                    </div>
                    <div>
                      <span className="text-[var(--min-ink-3)]">授权手机号：</span>
                      <span className="font-medium text-[var(--min-ink)]">
                        {item.authLoginPhone}
                      </span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-[var(--min-ink-3)]">详细地址：</span>
                      <span className="font-medium text-[var(--min-ink)]">{item.address}</span>
                    </div>
                    <div>
                      <span className="text-[var(--min-ink-3)]">开户行：</span>
                      <span className="font-medium text-[var(--min-ink)]">{item.bankName}</span>
                    </div>
                    <div>
                      <span className="text-[var(--min-ink-3)]">银行预留电话：</span>
                      <span className="font-medium text-[var(--min-ink)]">
                        {item.bankReservedPhone}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 border-t border-[var(--line-soft)] pt-2.5">
                    {files.map(({ label, file }) =>
                      file ? (
                        <button
                          key={label}
                          type="button"
                          onClick={() => setPreviewFile(file)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--min-ink)] transition-colors hover:border-[var(--min-blue)] hover:text-[var(--min-blue-ink)]"
                        >
                          <Ico name="file" size={11} />
                          <span>{label}</span>
                        </button>
                      ) : null
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          )
        })}
      </div>

      {createPortal(
        <AnimatePresence>
          {previewFile ? (
            <motion.div
              key="online-filing-preview"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPreviewFile(null)}
              className="fixed inset-0 z-[150] flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex max-h-[85vh] max-w-[90vw] flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-2xl"
              >
                <div className="flex items-center justify-between gap-4 border-b border-[var(--line-soft)] px-4 py-3">
                  <span className="truncate text-[13px] font-semibold text-[var(--ink)]">
                    {previewFile.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewFile(null)}
                    className="rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-2.5 py-1 text-[11.5px] text-[var(--ink-2)]"
                  >
                    关闭 ×
                  </button>
                </div>
                <div className="overflow-auto p-4">
                  {previewFile.type.startsWith('image/') ||
                  previewFile.dataUrl.startsWith('data:image/') ? (
                    <img
                      src={previewFile.dataUrl}
                      alt={previewFile.name}
                      className="max-h-[70vh] max-w-full rounded-lg object-contain"
                    />
                  ) : (
                    <iframe
                      src={previewFile.dataUrl}
                      title={previewFile.name}
                      className="h-[70vh] w-[min(720px,80vw)] rounded-lg border border-[var(--line-soft)]"
                    />
                  )}
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>,
        document.body
      )}
    </div>
  )
}

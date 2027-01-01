import { useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import {
  completeStoreFiling,
  returnStoreFilingToKefu,
  useStoreFilings,
  type FilingFileItem,
  type StoreFilingRecord
} from '@/data/kefu-filing'
import { toast } from '@/lib/toast'
import { getSession } from '@/utils/auth'

export interface YunnanOnlineFilingPanelProps {
  headerRight?: ReactNode
}

function formatShortTime(iso?: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function FilingAttachmentModal({
  file,
  onClose
}: {
  file: FilingFileItem | null
  onClose: () => void
}) {
  return createPortal(
    <AnimatePresence>
      {file ? (
        <motion.div
          key="online-filing-preview"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[150] flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] max-w-[90vw] flex-col overflow-hidden rounded-2xl bg-[var(--surface)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-4 border-b border-[var(--line-soft)] px-4 py-3">
              <span className="truncate text-[13px] font-semibold text-[var(--ink)]">
                {file.name}
              </span>
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-lg border-0 bg-[var(--paper-2)] px-2.5 py-1 text-[11.5px] text-[var(--ink-2)] outline-none"
              >
                关闭 ×
              </button>
            </div>
            <div className="overflow-auto p-4">
              {file.type.startsWith('image/') || file.dataUrl.startsWith('data:image/') ? (
                <img
                  src={file.dataUrl}
                  alt={file.name}
                  className="max-h-[70vh] max-w-full rounded-lg object-contain"
                />
              ) : (
                <iframe
                  src={file.dataUrl}
                  title={file.name}
                  className="h-[70vh] w-[min(720px,80vw)] rounded-lg border-0"
                />
              )}
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}

function FilingDetailBody({
  item,
  isCompleted,
  onPreview
}: {
  item: StoreFilingRecord
  isCompleted: boolean
  onPreview: (file: FilingFileItem) => void
}) {
  const files: Array<{ label: string; file: FilingFileItem | null }> = [
    { label: '营业执照', file: item.businessLicenseFile },
    { label: '法人银行卡', file: item.legalBankAccountFile },
    { label: '身份证正面', file: item.legalIdFrontFile },
    { label: '身份证反面', file: item.legalIdBackFile }
  ]

  return (
    <>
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
          <span className="font-medium text-[var(--min-ink)]">{item.authLoginPhone}</span>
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
          <span className="font-medium text-[var(--min-ink)]">{item.bankReservedPhone}</span>
        </div>
        {isCompleted && item.onlineNote ? (
          <div className="sm:col-span-2">
            <span className="text-[var(--min-ink-3)]">建档备注：</span>
            <span className="font-medium text-[var(--min-ink)]">{item.onlineNote}</span>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-1.5 pt-1">
        {files.map(({ label, file }) =>
          file ? (
            <button
              key={label}
              type="button"
              onClick={() => onPreview(file)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border-0 bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--min-ink)] shadow-[0_1px_2px_rgba(15,23,42,0.05)] outline-none transition-colors hover:text-[var(--min-blue-ink)] focus-visible:ring-2 focus-visible:ring-[var(--min-blue)]/30"
            >
              <Ico name="file" size={11} />
              <span>{label}</span>
            </button>
          ) : null
        )}
      </div>
    </>
  )
}

/**
 * 上方主区：仅展示客服部推送过来的待建档资料，核对后确认建档完成或退回补充。
 */
export function YunnanOnlineFilingPanel({ headerRight }: YunnanOnlineFilingPanelProps) {
  const filingMap = useStoreFilings()
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [previewFile, setPreviewFile] = useState<FilingFileItem | null>(null)
  const [meituanIdDrafts, setMeituanIdDrafts] = useState<Record<string, string>>({})
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({})
  const [returningId, setReturningId] = useState<string | null>(null)
  const [returnReason, setReturnReason] = useState('')

  const pendingList = useMemo(() => {
    return Object.values(filingMap)
      .filter((item) => item.status === 'submitted')
      .sort((a, b) => (b.submittedAt ?? b.updatedAt).localeCompare(a.submittedAt ?? a.updatedAt))
  }, [filingMap])

  const handleConfirmComplete = (item: StoreFilingRecord) => {
    const session = getSession()
    const operator = session?.displayName || session?.username || '云南线上运营部'
    const updated = completeStoreFiling(item.storeId, {
      meituanStoreId: meituanIdDrafts[item.storeId],
      onlineNote: noteDrafts[item.storeId],
      completedBy: operator
    })
    if (!updated) {
      toast('确认失败，请稍后重试', 'warning')
      return
    }
    setExpandedId(null)
    setReturningId(null)
    toast(`已确认「${item.storeName}」建档完成，并通知客服部`, 'success')
  }

  const handleConfirmReturn = (item: StoreFilingRecord) => {
    const reason = returnReason.trim()
    if (!reason) {
      toast('请填写退回原因', 'warning')
      return
    }
    const session = getSession()
    const operator = session?.displayName || session?.username || '云南线上运营部'
    const updated = returnStoreFilingToKefu(item.storeId, reason, operator)
    if (!updated) {
      toast('操作失败，请稍后重试', 'warning')
      return
    }
    setReturningId(null)
    setReturnReason('')
    setExpandedId(null)
    toast(`已退回「${item.storeName}」资料至客服部补充`, 'info')
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-[15px] font-bold text-[var(--min-ink)]">客服部推送建档资料</h2>
          <span className="rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-[var(--min-blue-ink)]">
            {pendingList.length} 家
          </span>
        </div>
        {headerRight}
      </div>

      {pendingList.length > 0 ? (
        <div className="space-y-2.5">
          {pendingList.map((item) => {
            const isOpen = expandedId === item.storeId
            const isReturning = returningId === item.storeId

            return (
              <div
                key={item.storeId}
                className="overflow-hidden rounded-xl bg-[var(--surface)] shadow-[0_1px_2px_rgba(15,23,42,0.05)] dark:shadow-[0_1px_3px_rgba(0,0,0,0.3)]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setExpandedId(isOpen ? null : item.storeId)
                    if (isOpen) {
                      setReturningId(null)
                      setReturnReason('')
                    }
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 border-0 bg-transparent px-3.5 py-2.5 text-left outline-none transition-colors hover:bg-[var(--min-pod-soft)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--min-blue)]/30"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[13px] font-bold text-[var(--min-ink)]">
                        {item.storeName}
                      </span>
                      <span className="rounded-md bg-[var(--min-blue-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--min-blue-ink)]">
                        待建档
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[var(--min-ink-3)]">
                      {[
                        item.openedAt ? `开业 ${item.openedAt}` : '',
                        item.businessPhone,
                        item.submittedAt ? `提交于 ${formatShortTime(item.submittedAt)}` : ''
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
                  <div className="space-y-3 bg-[var(--min-pod-soft)] px-3.5 py-3 text-[11.5px]">
                    <FilingDetailBody
                      item={item}
                      isCompleted={false}
                      onPreview={setPreviewFile}
                    />

                    <div className="space-y-2.5 pt-2">
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={meituanIdDrafts[item.storeId] ?? ''}
                          onChange={(e) =>
                            setMeituanIdDrafts((prev) => ({
                              ...prev,
                              [item.storeId]: e.target.value
                            }))
                          }
                          placeholder="美团门店 ID（选填）"
                          className="h-8 rounded-lg border-0 bg-[var(--surface)] px-2.5 text-[11.5px] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] focus:outline-none focus:ring-2 focus:ring-[var(--min-blue)]/30"
                        />
                        <input
                          type="text"
                          value={noteDrafts[item.storeId] ?? ''}
                          onChange={(e) =>
                            setNoteDrafts((prev) => ({ ...prev, [item.storeId]: e.target.value }))
                          }
                          placeholder="建档备注（选填）"
                          className="h-8 rounded-lg border-0 bg-[var(--surface)] px-2.5 text-[11.5px] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] focus:outline-none focus:ring-2 focus:ring-[var(--min-blue)]/30"
                        />
                      </div>

                      {isReturning ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={returnReason}
                            onChange={(e) => setReturnReason(e.target.value)}
                            placeholder="填写退回补充原因"
                            className="h-8 min-w-[180px] flex-1 rounded-lg border-0 bg-[var(--surface)] px-2.5 text-[11.5px] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                          />
                          <button
                            type="button"
                            onClick={() => handleConfirmReturn(item)}
                            className="h-8 cursor-pointer rounded-lg border-0 bg-rose-500 px-3 text-[11.5px] font-semibold text-white outline-none transition-transform active:scale-[0.985]"
                          >
                            确认退回
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReturningId(null)
                              setReturnReason('')
                            }}
                            className="h-8 cursor-pointer rounded-lg border-0 bg-[var(--surface)] px-2.5 text-[11.5px] text-[var(--min-ink-3)] outline-none hover:text-[var(--min-ink)]"
                          >
                            取消
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setReturningId(item.storeId)
                              setReturnReason('')
                            }}
                            className="h-8 cursor-pointer rounded-lg border-0 bg-[var(--surface)] px-3 text-[11.5px] font-medium text-[var(--min-ink-3)] outline-none transition-colors hover:text-rose-500 active:scale-[0.985]"
                          >
                            退回补充
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConfirmComplete(item)}
                            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border-0 bg-[var(--primary)] px-3.5 text-[11.5px] font-semibold text-[var(--primary-foreground)] outline-none transition-transform active:scale-[0.985]"
                          >
                            <Ico name="check" size={12} />
                            <span>确认建档完成并通知客服部</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      ) : (
        <div className="rounded-xl bg-[var(--min-pod)] px-4 py-8 text-center text-[12px] text-[var(--min-ink-3)]">
          暂无待建档门店
        </div>
      )}

      <FilingAttachmentModal file={previewFile} onClose={() => setPreviewFile(null)} />
    </div>
  )
}

/**
 * 底部记录区（dept-node-info 槽位）：专门承接已建档完成的门店记录。
 */
export function YunnanOnlineCompletedFilings() {
  const filingMap = useStoreFilings()
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [previewFile, setPreviewFile] = useState<FilingFileItem | null>(null)

  const completedList = useMemo(() => {
    return Object.values(filingMap)
      .filter((item) => item.status === 'completed')
      .sort((a, b) => (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt))
  }, [filingMap])

  return (
    <aside className="dept-node-info" aria-label="已建档记录">
      <div className="dept-rec-head">
        <div className="flex items-center gap-2">
          <h3 className="text-[13.5px] font-bold text-[var(--min-ink)]">已建档门店</h3>
          <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
            {completedList.length} 家
          </span>
        </div>
      </div>

      {completedList.length > 0 ? (
        <div className="space-y-2">
          {completedList.map((item) => {
            const isOpen = expandedId === item.storeId
            return (
              <div
                key={item.storeId}
                className="overflow-hidden rounded-xl bg-[var(--surface)] shadow-[0_1px_2px_rgba(15,23,42,0.05)] dark:shadow-[0_1px_3px_rgba(0,0,0,0.3)]"
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : item.storeId)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 border-0 bg-transparent px-3.5 py-2.5 text-left outline-none transition-colors hover:bg-[var(--min-pod-soft)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--min-blue)]/30"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[13px] font-bold text-[var(--min-ink)]">
                        {item.storeName}
                      </span>
                      <span className="rounded-md bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        已建档
                      </span>
                      {item.meituanStoreId ? (
                        <span className="font-mono text-[10.5px] text-[var(--min-ink-3)]">
                          ID {item.meituanStoreId}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[var(--min-ink-3)]">
                      {[
                        item.openedAt ? `开业 ${item.openedAt}` : '',
                        item.businessPhone,
                        item.completedAt ? `建档于 ${formatShortTime(item.completedAt)}` : ''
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
                  <div className="space-y-3 bg-[var(--min-pod-soft)] px-3.5 py-3 text-[11.5px]">
                    <FilingDetailBody
                      item={item}
                      isCompleted={true}
                      onPreview={setPreviewFile}
                    />
                    <div className="flex items-center justify-between pt-1 text-[11px] text-[var(--min-ink-3)]">
                      <span>
                        确认人：{item.completedBy || '云南线上运营部'}
                        {item.completedAt ? ` · ${formatShortTime(item.completedAt)}` : ''}
                      </span>
                      <span className="font-medium text-emerald-600 dark:text-emerald-400">
                        已通知客服部
                      </span>
                    </div>
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      ) : (
        <div className="rounded-xl bg-[var(--surface)] px-4 py-6 text-center text-[12px] text-[var(--min-ink-3)]">
          暂无已建档记录
        </div>
      )}

      <FilingAttachmentModal file={previewFile} onClose={() => setPreviewFile(null)} />
    </aside>
  )
}

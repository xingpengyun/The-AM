import { createPortal } from 'react-dom'
import Ico from '@/components/Ico'
import {
  markAllNotificationsReadFor,
  useNotificationsFor
} from '@/data/notifications'
import { getSession } from '@/utils/auth'

export default function AssignmentPushPopup() {
  const session = getSession()
  const recipientName = session?.displayName ?? ''
  const { unread } = useNotificationsFor(recipientName)

  if (!recipientName || unread.length === 0) return null

  const previewList = unread.slice(0, 5)
  const extraCount = Math.max(0, unread.length - previewList.length)

  return createPortal(
    <aside
      role="status"
      aria-live="polite"
      aria-label="新客户分配提醒"
      className="fixed bottom-5 right-5 z-50 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[16px] border border-[var(--line-strong)] bg-[var(--min-flow-surface,var(--surface))] shadow-[var(--elevation-pop)]"
    >
      <div className="flex items-start gap-3 px-4 pt-4 pb-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]">
          <Ico name="bell" size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-bold text-[var(--min-ink)]">
            新客户分配提醒
          </div>
          <p className="mt-0.5 text-[12px] text-[var(--min-ink-2)]">
            分配给你了 <b className="font-bold text-[var(--min-ink)]">{unread.length}</b> 个客户，请前往 L2 跟进
          </p>
        </div>
      </div>

      <div className="mx-4 max-h-[160px] space-y-1.5 overflow-y-auto rounded-xl border border-[var(--line-soft)] bg-[var(--min-pod-soft)] p-2.5">
        {previewList.map((item) => (
          <div key={item.id} className="text-[12px] leading-snug">
            <div className="font-mono font-semibold text-[var(--min-ink)]">
              {item.customerTitle}
            </div>
            {item.note ? (
              <div className="truncate text-[11px] text-[var(--min-ink-3)]">
                {item.note}
              </div>
            ) : null}
          </div>
        ))}
        {extraCount > 0 ? (
          <div className="text-[11px] text-[var(--min-ink-3)]">
            另有 {extraCount} 位客户…
          </div>
        ) : null}
      </div>

      <div className="flex items-center justify-end gap-2 px-4 py-3">
        <button
          type="button"
          className="min-pill-btn is-primary"
          onClick={() => markAllNotificationsReadFor(recipientName)}
        >
          <Ico name="check" size={13} />
          <span>已阅读</span>
        </button>
      </div>
    </aside>,
    document.body
  )
}

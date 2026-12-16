import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import CustomerDetailModal from '@/components/CustomerDetailModal'
import Ico from '@/components/Ico'
import { getCustomerCases, type CustomerCase } from '@/data/customer-pipeline'
import {
  markAllNotificationsReadForSession,
  notificationTargetUrl,
  useNotificationsFor,
  type AppNotification
} from '@/data/notifications'
import { standardTasks } from '@/data/tasks'
import { toast } from '@/lib/toast'
import { getSession } from '@/utils/auth'

function isDrawingPushItem(item?: AppNotification): boolean {
  return Boolean(item && item.kind === 'kefu_handoff' && (item.note ?? '').includes('图纸抄送'))
}

export default function AssignmentPushPopup() {
  const navigate = useNavigate()
  const session = getSession()
  const { unread } = useNotificationsFor(session)
  const [detailCase, setDetailCase] = useState<CustomerCase | null>(null)

  if (!session || (unread.length === 0 && !detailCase)) return null

  const handleOpenNotification = (item: AppNotification) => {
    const drawingPush = isDrawingPushItem(item)
    /* 所有推送消息弹窗：查看详情/跳转页面时不自动消退，必须由用户点击「确认已读」才消失 */
    if (item.kind === 'handover_review') {
      toast(
        `已定位「${item.customerTitle}」待审核交接表：请先点击「审核/驳回」核对资料，确认无误后点击「移交客服 →」`,
        'info'
      )
    }
    if ((drawingPush || item.kind === 'store_assigned') && item.targetPath) {
      navigate(item.targetPath)
      return
    }
    if (item.kind === 'kefu_handoff') {
      const found =
        getCustomerCases('kefu').find((c) => c.id === item.caseId) ??
        getCustomerCases(item.dept).find((c) => c.id === item.caseId)
      if (found) {
        setDetailCase(found)
        return
      }
    }
    navigate(notificationTargetUrl(item))
  }

  const previewList = unread.slice(0, 5)
  const extraCount = Math.max(0, unread.length - previewList.length)
  const firstItem = unread[0]
  const firstKind = firstItem?.kind ?? 'lead_assign'
  const targetUrl = firstItem ? notificationTargetUrl(firstItem) : '/home'

  const isDrawingPush = unread.some((item) => isDrawingPushItem(item))

  const heading =
    firstKind === 'handover_review'
      ? '待审核签约移交'
      : firstKind === 'handover_rejected'
        ? '签约移交被驳回'
        : firstKind === 'store_assigned'
          ? '新门店区域分配提醒'
          : isDrawingPush
            ? '图纸抄送推送提醒'
            : firstKind === 'kefu_handoff'
              ? '新签约客户移交提醒'
              : '新客户分配提醒'

  const subtitle =
    firstKind === 'handover_review'
      ? `有 ${unread.length} 位客户交接表待招商领导审核并移交客服`
      : firstKind === 'handover_rejected'
        ? `有 ${unread.length} 位客户的签约交接表被驳回，请修改后重新提交`
        : firstKind === 'store_assigned'
          ? `有 ${unread.length} 家新门店已按地区自动分配给您，请查收跟进`
          : isDrawingPush
            ? `营建空间设计部推送了 ${unread.length} 份图纸抄送，请查收`
            : firstKind === 'kefu_handoff'
              ? `招商中心移交了 ${unread.length} 位签约客户，请建服务群对接`
              : `分配给你了 ${unread.length} 个客户，请前往跟进`

  return (
    <>
      {unread.length > 0
        ? createPortal(
            <aside
              role="status"
              aria-live="polite"
              aria-label={heading}
              className="fixed bottom-5 right-5 z-50 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[16px] border border-[var(--line-strong)] bg-[var(--min-flow-surface,var(--surface))] shadow-[var(--elevation-pop)]"
            >
              <div className="flex items-start gap-3 px-4 pt-4 pb-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]">
                  <Ico name="bell" size={15} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-bold text-[var(--min-ink)]">{heading}</div>
                  <p className="mt-0.5 text-[12px] text-[var(--min-ink-2)]">{subtitle}</p>
                </div>
              </div>

              <div className="mx-4 max-h-[160px] space-y-1.5 overflow-y-auto rounded-xl border border-[var(--line-soft)] bg-[var(--min-pod-soft)] p-2">
                {previewList.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleOpenNotification(item)}
                    className="block w-full rounded-lg px-2 py-1.5 text-left text-[12px] leading-snug transition hover:bg-[var(--min-pod)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono font-semibold text-[var(--min-ink)]">
                        {item.customerTitle}
                      </span>
                      <span className="shrink-0 text-[10.5px] font-medium text-[var(--min-blue-ink)]">
                        {item.kind === 'kefu_handoff' ? '查看详情 →' : '查看 →'}
                      </span>
                    </div>
                    {item.note ? (
                      <div className="mt-0.5 truncate text-[11px] text-[var(--min-ink-3)]">{item.note}</div>
                    ) : null}
                  </button>
                ))}
                {extraCount > 0 ? (
                  <div className="px-2 py-1 text-[11px] text-[var(--min-ink-3)]">
                    另有 {extraCount} 位客户…
                  </div>
                ) : null}
              </div>

              <div className="flex items-center justify-end gap-2 px-4 py-3">
                <button
                  type="button"
                  className="min-pill-btn"
                  onClick={() => {
                    if (firstKind === 'handover_review') {
                      toast(
                        unread.length === 1 && firstItem
                          ? `已定位「${firstItem.customerTitle}」待审核交接表：请先点击「审核/驳回」核对资料，确认无误后点击「移交客服 →」`
                          : `当前有 ${unread.length} 位客户待您审核，请先核对资料后再点击「移交客服 →」`,
                        'info'
                      )
                    }
                    navigate(targetUrl)
                  }}
                >
                  {isDrawingPush ? '查看门店图纸' : '前往查看'}
                </button>
                <button
                  type="button"
                  className="min-pill-btn is-primary"
                  onClick={() => {
                    markAllNotificationsReadForSession(session)
                    toast(
                      isDrawingPush ? '已确认查收设计部图纸推送' : '已确认已读全部推送消息',
                      'success'
                    )
                  }}
                >
                  <Ico name="check" size={13} />
                  <span>确认已读</span>
                </button>
              </div>
            </aside>,
            document.body
          )
        : null}

      <CustomerDetailModal
        customerCase={detailCase}
        allTasks={standardTasks}
        onClose={() => setDetailCase(null)}
      />
    </>
  )
}

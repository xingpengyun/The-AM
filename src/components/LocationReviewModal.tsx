import { Suspense, lazy, useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import Ico from '@/components/Ico'
import { addLocationComment, type LocationReviewItem } from '@/data/location-reviews'
import { markCaseNotificationsRead, pushLeadAssignNotification } from '@/data/notifications'
import { toast } from '@/lib/toast'
import { getSession, isAnyAdmin, roleLabel } from '@/utils/auth'

const AmapLocationPicker = lazy(() => import('@/components/AmapLocationPicker'))

export interface LocationReviewModalProps {
  item: LocationReviewItem | null
  onClose: () => void
}

function fmtTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export default function LocationReviewModal({ item, onClose }: LocationReviewModalProps) {
  const session = getSession()
  const [commentText, setCommentText] = useState('')

  useEffect(() => {
    setCommentText('')
  }, [item?.id])

  useEffect(() => {
    if (!item) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [item, onClose])

  if (!item) return null

  const canComment = Boolean(session)

  const handleSendComment = (e: FormEvent) => {
    e.preventDefault()
    const content = commentText.trim()
    if (!content) {
      toast('请输入留言内容', 'warning')
      return
    }
    const author = (session?.displayName || session?.username || '区域督导').trim()
    const roleText =
      session?.role === 'dept_admin' || session?.quyuRole === 'gm'
        ? '部门主管'
        : session?.department === 'quyu'
          ? session.role === 'region_admin' || session.quyuRole === 'regional_manager'
            ? '区域主管'
            : '区域督导'
          : session?.department === 'zhaoshang'
            ? '招商中心'
            : isAnyAdmin(session)
              ? roleLabel(session?.role)
              : '团队成员'

    const submitterName = item.submitter.trim()
    const supervisorName = item.supervisor.trim()
    const isSubmitterReply = Boolean(submitterName && author === submitterName)
    /* 招商再次追问/回复时重新置为 pending（待主管回复），主管回复后置为 reviewed */
    const nextStatus: 'pending' | 'reviewed' = isSubmitterReply ? 'pending' : 'reviewed'

    const updated = addLocationComment(
      item.id,
      {
        author,
        roleLabel: roleText,
        content
      },
      item,
      nextStatus
    )
    setCommentText('')

    if (updated) {
      /* 任意一端（PC/移动）或任意一方（部门主管/区域主管/招商）回复后，先把本轮旧消息统一转为已处理，再推新一轮通知 */
      markCaseNotificationsRead(item.id)

      const notified = new Set<string>()
      /* 双向闭环：主管回复推给招商；招商追问推给主管，直到双方不再继续回复 */
      if (isSubmitterReply) {
        if (supervisorName && supervisorName !== author) {
          notified.add(supervisorName)
          pushLeadAssignNotification({
            recipientName: supervisorName,
            kind: 'lead_assign',
            targetPath: `/dept/quyu?locationId=${encodeURIComponent(item.id)}`,
            caseId: item.id,
            customerTitle: item.mallName,
            note: `${author}（${roleText}）回复了点位留言：${content}`,
            assignedBy: author,
            dept: 'quyu'
          })
        }
      } else {
        if (submitterName && submitterName !== author) {
          notified.add(submitterName)
          pushLeadAssignNotification({
            recipientName: submitterName,
            kind: 'lead_assign',
            targetPath: `/dept/zhaoshang?stage=tab1&locationId=${encodeURIComponent(item.id)}`,
            caseId: item.id,
            customerTitle: item.mallName,
            note: `${author}（${roleText}）对点位留言：${content}`,
            assignedBy: author,
            dept: 'zhaoshang'
          })
        }
        /* 若第三方管理员介入回复，同时通知指派区域主管 */
        if (supervisorName && supervisorName !== author && !notified.has(supervisorName)) {
          pushLeadAssignNotification({
            recipientName: supervisorName,
            kind: 'lead_assign',
            targetPath: `/dept/quyu?locationId=${encodeURIComponent(item.id)}`,
            caseId: item.id,
            customerTitle: item.mallName,
            note: `${author}（${roleText}）对点位留言：${content}`,
            assignedBy: author,
            dept: 'quyu'
          })
        }
      }
    }

    toast('留言已提交', 'success')
  }

  return createPortal(
    <div
      className="min-modal-overlay fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`点位详情：${item.mallName}`}
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-[660px] flex-col overflow-hidden rounded-[16px] border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] shadow-[var(--elevation-pop)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--line-soft)] px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-[16px] font-bold text-[var(--min-ink)]">
                {item.mallName}
              </h2>
              <span
                className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                  item.status === 'reviewed'
                    ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                    : 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
                }`}
              >
                {item.status === 'reviewed' ? '主管已留言' : '待主管查看'}
              </span>
            </div>
            <p className="mt-1 text-[12px] text-[var(--min-ink-3)]">
              提交人：{item.submitter} · 指派区域主管：{item.supervisor} · {fmtTime(item.createdAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭点位详情"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[var(--min-ink-3)] transition hover:bg-[var(--min-pod-soft)] hover:text-[var(--min-ink)]"
          >
            ×
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <Suspense
            fallback={
              <div className="flex h-[250px] items-center justify-center rounded-xl bg-[var(--min-pod-soft)] text-[12px] text-[var(--min-ink-3)]">
                正在加载高德地图…
              </div>
            }
          >
            <AmapLocationPicker
              readOnly
              heightClass="h-[250px]"
              value={{
                mallName: item.mallName,
                address: item.address,
                province: item.province,
                city: item.city,
                lng: item.lng,
                lat: item.lat
              }}
            />
          </Suspense>

          {item.remark ? (
            <div className="rounded-xl border border-[var(--line-soft)] bg-[var(--min-pod-soft)] px-3.5 py-2.5 text-[12.5px] text-[var(--min-ink-2)]">
              <span className="font-semibold text-[var(--min-ink)]">招商说明：</span>
              {item.remark}
            </div>
          ) : null}

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-[12.5px] font-bold text-[var(--min-ink)]">
              <span>位置评估与留言（{item.comments.length}）</span>
            </div>

            {item.comments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--line-soft)] px-4 py-5 text-center text-[12px] text-[var(--min-ink-3)]">
                暂无留言，区域督导查看位置后可在下方发表评估意见
              </div>
            ) : (
              <div className="space-y-2">
                {item.comments.map((cmt) => (
                  <div
                    key={cmt.id}
                    className="rounded-xl border border-[var(--line-soft)] bg-[var(--min-pod-soft)] px-3.5 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11.5px]">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-[var(--min-ink)]">{cmt.author}</span>
                        <span className="rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--min-blue-ink)]">
                          {cmt.roleLabel}
                        </span>
                      </div>
                      <span className="tabular-nums text-[var(--min-ink-3)]">
                        {fmtTime(cmt.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-[12.5px] leading-relaxed text-[var(--min-ink)]">
                      {cmt.content}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {canComment ? (
              <form onSubmit={handleSendComment} className="space-y-2 pt-1">
                <textarea
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="输入对该商场位置的查看意见或评估留言（如：商圈人流充足，建议推进签约）…"
                  className="min-h-[76px] w-full resize-y rounded-xl border border-[var(--line-strong)] bg-[var(--min-pod)] px-3 py-2 text-[12.5px] text-[var(--min-ink)] outline-none transition placeholder:text-[var(--min-ink-3)] focus:border-[var(--min-ink)]"
                />
                <div className="flex justify-end">
                  <button type="submit" className="min-pill-btn is-primary">
                    <Ico name="check" size={13} />
                    <span>提交留言</span>
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}

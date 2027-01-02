import { useState } from 'react'
import { openGlobalImageLightbox } from '@/components/GlobalImageLightbox'
import Ico from '@/components/Ico'
import { Badge } from '@/components/ui/badge'
import {
  cleanPhone,
  findMyHealthCert,
  resolveStaffResignReport,
  reviewHealthCert,
  type HealthCertRecord,
  type StaffHealthComplianceState
} from '@/data/staff-health-cert'
import { toast } from '@/lib/toast'
import type { StoreStaffAccount } from '@/types/domain'

function certStatusBadge(cert: HealthCertRecord | undefined): {
  label: string
  variant: 'default' | 'mint' | 'lemon' | 'sakura'
} {
  if (!cert) return { label: '未上传健康证', variant: 'default' }
  if (cert.status === 'approved') return { label: '健康证已确认', variant: 'mint' }
  if (cert.status === 'rejected') return { label: '健康证已退回', variant: 'sakura' }
  return {
    label: cert.isRenewal ? '新版健康证待审' : '健康证待审核',
    variant: 'lemon'
  }
}

function CertRow({
  title,
  cert,
  canReview,
  reviewerName
}: {
  title: string
  cert?: HealthCertRecord
  canReview: boolean
  reviewerName: string
}) {
  const [rejecting, setRejecting] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const badge = certStatusBadge(cert)
  const imgs = [
    cert?.frontImageUrl ? { src: cert.frontImageUrl, alt: `${title}正面` } : null,
    cert?.backImageUrl ? { src: cert.backImageUrl, alt: `${title}反面` } : null
  ].filter((x): x is { src: string; alt: string } => Boolean(x))

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-[12px]">
          <span className="font-semibold text-[var(--min-ink)]">{title}</span>
          <Badge variant={badge.variant}>{badge.label}</Badge>
          {cert?.certNo ? (
            <span className="font-mono text-[11.5px] text-[var(--min-ink-2)]">
              编号：{cert.certNo}
            </span>
          ) : null}
          {cert?.lastMonthlyConfirmedMonth ? (
            <span className="text-[11px] text-[var(--min-ink-3)]">
              {cert.lastMonthlyConfirmedMonth} 已核验
            </span>
          ) : null}
          {cert?.reviewedBy && cert.status === 'approved' ? (
            <span className="text-[11px] text-[var(--min-ink-3)]">
              确认人：{cert.reviewedBy}
            </span>
          ) : null}
        </div>

        {canReview && cert?.status === 'pending_review' ? (
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                reviewHealthCert({
                  certId: cert.id,
                  approved: true,
                  reviewerName
                })
                toast(`已确认通过「${cert.holderName}」健康证`, 'success')
              }}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-[var(--primary)] px-3 text-[11.5px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-90 active:scale-[0.98]"
            >
              <Ico name="check" size={11} />
              <span>确认通过</span>
            </button>
            <button
              type="button"
              onClick={() => setRejecting((v) => !v)}
              className="inline-flex h-7 cursor-pointer items-center rounded-full bg-[var(--min-coral-soft)] px-2.5 text-[11.5px] font-semibold text-[var(--min-coral-ink)] transition hover:opacity-90 active:scale-[0.98]"
            >
              退回
            </button>
          </div>
        ) : null}
      </div>

      {imgs.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          {imgs.map((img, idx) => (
            <button
              key={img.alt}
              type="button"
              onClick={() => openGlobalImageLightbox(imgs, idx)}
              className="group relative overflow-hidden rounded-xl bg-[var(--neutral-3)]/60 p-0 text-left transition active:scale-95"
            >
              <img
                src={img.src}
                alt={img.alt}
                className="h-14 w-22 object-cover transition group-hover:scale-105"
              />
              <span className="absolute inset-x-0 bottom-0 bg-black/55 px-1.5 py-0.5 text-center text-[10px] font-medium text-white">
                {idx === 0 && cert?.frontImageUrl ? '正面' : '反面'}
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {cert?.status === 'rejected' && cert.rejectReason ? (
        <div className="text-[11.5px] text-[var(--min-coral-ink)]">
          退回原因：{cert.rejectReason}
        </div>
      ) : null}

      {rejecting && cert ? (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <input
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="填写退回原因（如照片模糊、证件过期）"
            className="h-8 min-w-[200px] flex-1 rounded-xl bg-[var(--neutral-3)]/70 px-3 text-[12px] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] outline-none"
          />
          <button
            type="button"
            onClick={() => {
              reviewHealthCert({
                certId: cert.id,
                approved: false,
                reviewerName,
                rejectReason
              })
              setRejecting(false)
              setRejectReason('')
              toast(`已退回「${cert.holderName}」健康证，需重新上传`, 'info')
            }}
            className="h-8 cursor-pointer rounded-xl bg-rose-500 px-3 text-[12px] font-semibold text-white active:scale-95"
          >
            确认退回
          </button>
          <button
            type="button"
            onClick={() => setRejecting(false)}
            className="h-8 cursor-pointer rounded-xl bg-[var(--neutral-3)] px-2.5 text-[12px] font-medium text-[var(--min-ink-2)]"
          >
            取消
          </button>
        </div>
      ) : null}
    </div>
  )
}

export interface StaffCardComplianceFooterProps {
  staff: StoreStaffAccount
  healthState: StaffHealthComplianceState
  canReview: boolean
  reviewerName: string
  onDisableStaff: (staff: StoreStaffAccount, resignReportId: string) => void
  onDeleteStaff: (staff: StoreStaffAccount, resignReportId: string) => void
}

/** 后台每张员工卡片底部的可折叠健康证审核与月底离职盘点处理区（默认收起一行，适配上千账号高密度浏览） */
export function StaffCardComplianceFooter({
  staff,
  healthState,
  canReview,
  reviewerName,
  onDisableStaff,
  onDeleteStaff
}: StaffCardComplianceFooterProps) {
  const [expanded, setExpanded] = useState(false)

  const myCert = findMyHealthCert(healthState.certs, {
    staffId: staff.id,
    phone: staff.phone
  })

  const staffPhoneClean = cleanPhone(staff.phone)
  const otherUploadedCerts = healthState.certs.filter(
    (c) =>
      c.ownerType === 'other' &&
      staffPhoneClean &&
      cleanPhone(c.submittedByPhone) === staffPhoneClean
  )
  const pendingOtherCount = otherUploadedCerts.filter((c) => c.status === 'pending_review').length

  const pendingResign = healthState.resignReports.find(
    (r) =>
      r.status === 'pending' &&
      (r.staffId === staff.id || (staffPhoneClean && cleanPhone(r.staffPhone) === staffPhoneClean))
  )

  const badge = certStatusBadge(myCert)
  const photoCount = (myCert?.frontImageUrl ? 1 : 0) + (myCert?.backImageUrl ? 1 : 0)
  const hasDetailToExpand =
    Boolean(myCert) || otherUploadedCerts.length > 0 || Boolean(pendingResign)

  return (
    <div className="mt-2.5 border-t border-[var(--line-soft)] pt-2">
      {/* 紧凑单行折叠栏：默认只占 1 行高度 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          disabled={!hasDetailToExpand}
          onClick={() => setExpanded((v) => !v)}
          className={`flex min-w-0 flex-1 flex-wrap items-center gap-2 border-0 bg-transparent p-0 text-left text-[12px] outline-none ${
            hasDetailToExpand ? 'cursor-pointer' : 'cursor-default'
          }`}
        >
          <Badge variant={badge.variant}>{badge.label}</Badge>
          {myCert?.certNo ? (
            <span className="font-mono text-[11.5px] text-[var(--min-ink-2)]">
              编号 {myCert.certNo}
            </span>
          ) : null}
          {photoCount > 0 ? (
            <span className="text-[11px] text-[var(--min-ink-3)]">{photoCount} 张证件照</span>
          ) : null}
          {otherUploadedCerts.length > 0 ? (
            <Badge variant={pendingOtherCount > 0 ? 'lemon' : 'default'}>
              代传他人 {otherUploadedCerts.length}
              {pendingOtherCount > 0 ? `（${pendingOtherCount} 待审）` : ''}
            </Badge>
          ) : null}
          {pendingResign ? <Badge variant="sakura">盘点提报离职</Badge> : null}
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          {!expanded && canReview && myCert?.status === 'pending_review' ? (
            <button
              type="button"
              onClick={() => {
                reviewHealthCert({
                  certId: myCert.id,
                  approved: true,
                  reviewerName
                })
                toast(`已确认通过「${myCert.holderName}」健康证`, 'success')
              }}
              className="inline-flex h-6.5 cursor-pointer items-center gap-1 rounded-full bg-[var(--primary)] px-2.5 text-[11px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-90 active:scale-[0.98]"
            >
              <Ico name="check" size={10} />
              <span>通过</span>
            </button>
          ) : null}

          {hasDetailToExpand ? (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex h-6.5 cursor-pointer items-center gap-1 rounded-full bg-[var(--neutral-3)]/70 px-2.5 text-[11px] font-medium text-[var(--min-ink-2)] transition hover:text-[var(--min-ink)] active:scale-95"
            >
              <span>{expanded ? '收起' : '展开详情'}</span>
              <Ico
                name="chevron-down"
                size={11}
                className={`transition-transform duration-150 ${expanded ? 'rotate-180' : ''}`}
              />
            </button>
          ) : null}
        </div>
      </div>

      {/* 展开后的完整健康证图片、审核、他人代传与离职处理区 */}
      {expanded ? (
        <div className="mt-2.5 space-y-2.5 rounded-xl bg-[var(--neutral-3)]/35 p-3">
          <CertRow
            title="本人健康证"
            cert={myCert}
            canReview={canReview}
            reviewerName={reviewerName}
          />

          {otherUploadedCerts.length > 0 ? (
            <div className="space-y-2 border-t border-[var(--line-soft)] pt-2.5">
              <div className="text-[11px] font-semibold text-[var(--min-ink-3)]">
                代传他人健康证（{otherUploadedCerts.length}）
              </div>
              {otherUploadedCerts.map((oc) => (
                <CertRow
                  key={oc.id}
                  title={`${oc.holderName}${oc.phone ? `（${oc.phone}）` : ''}`}
                  cert={oc}
                  canReview={canReview}
                  reviewerName={reviewerName}
                />
              ))}
            </div>
          ) : null}

          {pendingResign ? (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl bg-[var(--min-coral-soft)] px-3 py-2.5">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-bold text-[var(--min-coral-ink)]">
                  <Ico name="bell" size={13} />
                  <span>{pendingResign.month} 月底盘点提报离职</span>
                </div>
                <div className="text-[11.5px] text-[var(--min-ink-2)]">
                  提报人：{pendingResign.reportedBy}（{pendingResign.reportedAt}）
                  {pendingResign.note ? ` · ${pendingResign.note}` : ''}
                </div>
              </div>

              {canReview ? (
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onDisableStaff(staff, pendingResign.id)}
                    className="h-7 cursor-pointer rounded-full bg-[var(--min-amber-soft)] px-2.5 text-[11.5px] font-semibold text-[var(--min-amber-ink)] active:scale-95"
                  >
                    关闭权限
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteStaff(staff, pendingResign.id)}
                    className="h-7 cursor-pointer rounded-full bg-rose-500 px-2.5 text-[11.5px] font-semibold text-white active:scale-95"
                  >
                    删除账号
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resolveStaffResignReport({
                        reportId: pendingResign.id,
                        resolution: 'dismissed',
                        handledBy: reviewerName
                      })
                      toast('已忽略该条离职提报', 'info')
                    }}
                    className="h-7 cursor-pointer rounded-full bg-[var(--neutral-3)] px-2.5 text-[11.5px] font-medium text-[var(--min-ink-2)] active:scale-95"
                  >
                    保留在职
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

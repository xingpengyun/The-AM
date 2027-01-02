import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { uploadCloudFile } from '@/api/cloud-upload'
import { openGlobalImageLightbox } from '@/components/GlobalImageLightbox'
import Ico from '@/components/Ico'
import {
  confirmMonthlyHealthCertNoChange,
  submitMonthlyStaffInventory,
  upsertHealthCertSubmission,
  type HealthCertRecord
} from '@/data/staff-health-cert'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'
import { toast } from '@/lib/toast'
import type { StoreStaffAccount } from '@/types/domain'

async function uploadCertImage(file: File): Promise<string> {
  const uploaded = await uploadCloudFile(file, 'patrol', file.name)
  if (uploaded?.url) return uploaded.url
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('图片读取失败'))
    }
    reader.onerror = () => reject(new Error('图片读取失败'))
    reader.readAsDataURL(file)
  })
}

function ImageUploadSlot({
  label,
  value,
  uploading,
  onPick,
  onClear
}: {
  label: string
  value: string
  uploading: boolean
  onPick: (file: File) => void
  onClear: () => void
}) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  return (
    <div className="space-y-1.5">
      <div className="text-[12px] font-semibold text-[var(--ink-2)]">{label}</div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onPick(f)
          e.target.value = ''
        }}
      />
      {value ? (
        <div className="relative overflow-hidden rounded-2xl bg-[var(--neutral-3)]/70">
          <img
            src={value}
            alt={label}
            onClick={() => openGlobalImageLightbox([{ src: value, alt: label }], 0)}
            className="h-28 w-full cursor-pointer object-cover"
          />
          <div className="absolute right-2 bottom-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm active:scale-95"
            >
              重传
            </button>
            <button
              type="button"
              onClick={onClear}
              className="rounded-full bg-rose-500/85 px-2.5 py-1 text-[11px] font-semibold text-white active:scale-95"
            >
              移除
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="flex h-28 w-full flex-col items-center justify-center gap-1.5 rounded-2xl bg-[var(--neutral-3)]/65 text-[var(--ink-3)] transition hover:text-[var(--ink)] active:scale-[0.985] dark:bg-white/[0.06]"
        >
          <Ico name="camera" size={20} />
          <span className="text-[12px] font-medium">
            {uploading ? '正在上传…' : `点击上传${label}`}
          </span>
        </button>
      )}
    </div>
  )
}

export interface HealthCertUploadSheetProps {
  open: boolean
  mode: 'self' | 'other' | 'renewal'
  existingCert?: HealthCertRecord
  currentStaff: {
    staffId?: string
    name: string
    phone: string
    storeId: string
    storeName: string
    region: string
  }
  storePeers: StoreStaffAccount[]
  onClose: () => void
  onSubmitted?: (record: HealthCertRecord) => void
}

/** 我的健康证 / 上传他人健康证 / 新版换发弹窗 */
export function HealthCertUploadSheet({
  open,
  mode,
  existingCert,
  currentStaff,
  storePeers,
  onClose,
  onSubmitted
}: HealthCertUploadSheetProps) {
  const [targetPeerId, setTargetPeerId] = useState<string>('__custom__')
  const [otherName, setOtherName] = useState('')
  const [otherPhone, setOtherPhone] = useState('')
  const [frontUrl, setFrontUrl] = useState('')
  const [backUrl, setBackUrl] = useState('')
  const [certNo, setCertNo] = useState('')
  const [uploadingSide, setUploadingSide] = useState<'front' | 'back' | null>(null)

  const storePeersRef = useRef(storePeers)
  storePeersRef.current = storePeers

  useEffect(() => {
    if (!open) return
    if (mode === 'other') {
      const firstPeer = storePeersRef.current.find((p) => p.phone !== currentStaff.phone)
      if (firstPeer) {
        setTargetPeerId(firstPeer.id)
        setOtherName(firstPeer.name)
        setOtherPhone(firstPeer.phone)
      } else {
        setTargetPeerId('__custom__')
        setOtherName('')
        setOtherPhone('')
      }
      setFrontUrl('')
      setBackUrl('')
      setCertNo('')
    } else if (mode === 'renewal') {
      setFrontUrl('')
      setBackUrl('')
      setCertNo('')
    } else {
      setFrontUrl(existingCert?.frontImageUrl ?? '')
      setBackUrl(existingCert?.backImageUrl ?? '')
      setCertNo(existingCert?.certNo ?? '')
    }
  }, [open, mode, existingCert?.id, currentStaff.phone])

  if (typeof document === 'undefined') return null

  const title =
    mode === 'other'
      ? '上传他人健康证'
      : mode === 'renewal'
        ? '上传新版健康证'
        : '我的健康证'

  async function handlePick(side: 'front' | 'back', file: File) {
    setUploadingSide(side)
    try {
      const url = await uploadCertImage(file)
      if (side === 'front') setFrontUrl(url)
      else setBackUrl(url)
    } catch {
      toast('图片上传失败，请重试', 'warning')
    } finally {
      setUploadingSide(null)
    }
  }

  function handleSubmit() {
    const cleanNo = certNo.trim()
    const hasImages = Boolean(frontUrl || backUrl)
    if (!hasImages && !cleanNo) {
      toast('请上传健康证正反面图片或填写健康证编号', 'warning')
      return
    }
    if (mode === 'other') {
      const peer = storePeers.find((p) => p.id === targetPeerId)
      const holderName = peer ? peer.name : otherName.trim()
      const holderPhone = peer ? peer.phone : otherPhone.trim()
      if (!holderName) {
        toast('请填写持证员工姓名', 'warning')
        return
      }
      const record = upsertHealthCertSubmission({
        ownerType: peer ? 'staff' : 'other',
        staffId: peer?.id,
        phone: holderPhone,
        holderName,
        storeId: peer?.storeId || currentStaff.storeId,
        storeName: peer?.storeName || currentStaff.storeName,
        region: peer?.region || currentStaff.region,
        frontImageUrl: frontUrl || undefined,
        backImageUrl: backUrl || undefined,
        certNo: cleanNo || undefined,
        submittedBy: currentStaff.name,
        submittedByPhone: currentStaff.phone
      })
      toast(`已提交「${holderName}」健康证，等待公司人员确认`, 'success')
      onSubmitted?.(record)
      onClose()
      return
    }

    const record = upsertHealthCertSubmission({
      ownerType: 'staff',
      staffId: currentStaff.staffId,
      phone: currentStaff.phone,
      holderName: currentStaff.name,
      storeId: currentStaff.storeId,
      storeName: currentStaff.storeName,
      region: currentStaff.region,
      frontImageUrl: frontUrl || undefined,
      backImageUrl: backUrl || undefined,
      certNo: cleanNo || undefined,
      submittedBy: currentStaff.name,
      submittedByPhone: currentStaff.phone,
      isRenewal: mode === 'renewal'
    })
    toast('健康证已提交，等待督导/客服/培训部确认', 'success')
    onSubmitted?.(record)
    onClose()
  }

  const peersSelectable = storePeers.filter((p) => p.phone !== currentStaff.phone)

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="hc-upload-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          onClick={onClose}
          className="fixed inset-0 z-[130] flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <motion.div
            key="hc-upload-panel"
            variants={MODAL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={SPRING_PANEL}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="max-h-[88dvh] w-full max-w-[440px] overflow-y-auto rounded-t-[24px] bg-[var(--surface)] px-5 pt-5 pb-[max(20px,env(safe-area-inset-bottom))] shadow-[0_24px_64px_-16px_rgba(15,23,42,0.32)] sm:rounded-[24px] sm:p-6 dark:bg-[#1a1a1d]"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[16px] font-bold text-[var(--ink)]">{title}</h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭"
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-[var(--ink-3)] active:scale-95"
              >
                <Ico name="plus" size={16} className="rotate-45" />
              </button>
            </div>

            {mode === 'self' && existingCert?.status === 'rejected' && existingCert.rejectReason ? (
              <div className="mt-3 rounded-2xl bg-[var(--min-coral-soft)] px-3.5 py-2.5 text-[12.5px] text-[var(--min-coral-ink)]">
                退回原因：{existingCert.rejectReason}
              </div>
            ) : null}

            <div className="mt-4 space-y-4">
              {mode === 'other' ? (
                <div className="space-y-2.5">
                  <div className="text-[12px] font-semibold text-[var(--ink-2)]">选择本店员工</div>
                  <div className="flex flex-wrap gap-1.5">
                    {peersSelectable.map((peer) => {
                      const active = targetPeerId === peer.id
                      return (
                        <button
                          key={peer.id}
                          type="button"
                          onClick={() => {
                            setTargetPeerId(peer.id)
                            setOtherName(peer.name)
                            setOtherPhone(peer.phone)
                          }}
                          className={`rounded-full px-3 py-1.5 text-[12px] font-semibold transition active:scale-95 ${
                            active
                              ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                              : 'bg-[var(--neutral-3)] text-[var(--ink-2)]'
                          }`}
                        >
                          {peer.name} · {peer.role}
                        </button>
                      )
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        setTargetPeerId('__custom__')
                        setOtherName('')
                        setOtherPhone('')
                      }}
                      className={`rounded-full px-3 py-1.5 text-[12px] font-semibold transition active:scale-95 ${
                        targetPeerId === '__custom__'
                          ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                          : 'bg-[var(--neutral-3)] text-[var(--ink-2)]'
                      }`}
                    >
                      其他店内人员
                    </button>
                  </div>

                  {targetPeerId === '__custom__' ? (
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        value={otherName}
                        onChange={(e) => setOtherName(e.target.value)}
                        placeholder="持证人姓名"
                        className="h-10 w-full rounded-xl bg-[var(--neutral-3)]/70 px-3 text-[14px] text-[var(--ink)] placeholder:text-[var(--ink-3)] outline-none dark:bg-white/[0.06]"
                      />
                      <input
                        value={otherPhone}
                        onChange={(e) => setOtherPhone(e.target.value)}
                        type="tel"
                        placeholder="手机号（选填）"
                        className="h-10 w-full rounded-xl bg-[var(--neutral-3)]/70 px-3 text-[14px] text-[var(--ink)] placeholder:text-[var(--ink-3)] outline-none dark:bg-white/[0.06]"
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-3">
                <ImageUploadSlot
                  label="健康证正面"
                  value={frontUrl}
                  uploading={uploadingSide === 'front'}
                  onPick={(f) => void handlePick('front', f)}
                  onClear={() => setFrontUrl('')}
                />
                <ImageUploadSlot
                  label="健康证反面"
                  value={backUrl}
                  uploading={uploadingSide === 'back'}
                  onPick={(f) => void handlePick('back', f)}
                  onClear={() => setBackUrl('')}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[12px] font-semibold text-[var(--ink-2)]">
                  健康证编号（图片或编号二选一即可）
                </label>
                <input
                  value={certNo}
                  onChange={(e) => setCertNo(e.target.value)}
                  placeholder="输入健康证编号"
                  className="h-11 w-full rounded-xl bg-[var(--neutral-3)]/70 px-3.5 text-[15px] text-[var(--ink)] placeholder:text-[var(--ink-3)] outline-none dark:bg-white/[0.06]"
                />
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-11 flex-1 cursor-pointer rounded-xl border-0 bg-[var(--neutral-3)] text-[13.5px] font-semibold text-[var(--ink-2)] active:scale-[0.985]"
              >
                取消
              </button>
              <button
                type="button"
                disabled={uploadingSide !== null}
                onClick={handleSubmit}
                className="h-11 flex-[1.5] cursor-pointer rounded-xl border-0 bg-[var(--primary)] text-[13.5px] font-semibold text-[var(--primary-foreground)] active:scale-[0.985] disabled:opacity-60"
              >
                提交审核
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}

export interface InitialHealthCertGateProps {
  cert?: HealthCertRecord
  currentStaff: {
    staffId?: string
    name: string
    phone: string
    storeId: string
    storeName: string
    region: string
  }
  onRefreshStatus: () => void
  onLogout?: () => void
}

/** 首次登录强制上传健康证与等待公司确认门禁 */
export function InitialHealthCertGate({
  cert,
  currentStaff,
  onRefreshStatus,
  onLogout
}: InitialHealthCertGateProps) {
  const [frontUrl, setFrontUrl] = useState(cert?.frontImageUrl ?? '')
  const [backUrl, setBackUrl] = useState(cert?.backImageUrl ?? '')
  const [certNo, setCertNo] = useState(cert?.certNo ?? '')
  const [editingPending, setEditingPending] = useState(false)
  const [uploadingSide, setUploadingSide] = useState<'front' | 'back' | null>(null)

  const isPending = cert?.status === 'pending_review' && !editingPending

  async function handlePick(side: 'front' | 'back', file: File) {
    setUploadingSide(side)
    try {
      const url = await uploadCertImage(file)
      if (side === 'front') setFrontUrl(url)
      else setBackUrl(url)
    } catch {
      toast('图片上传失败，请重试', 'warning')
    } finally {
      setUploadingSide(null)
    }
  }

  function handleSubmit() {
    const cleanNo = certNo.trim()
    if (!frontUrl && !backUrl && !cleanNo) {
      toast('请上传健康证正反面图片或填写健康证编号', 'warning')
      return
    }
    upsertHealthCertSubmission({
      ownerType: 'staff',
      staffId: currentStaff.staffId,
      phone: currentStaff.phone,
      holderName: currentStaff.name,
      storeId: currentStaff.storeId,
      storeName: currentStaff.storeName,
      region: currentStaff.region,
      frontImageUrl: frontUrl || undefined,
      backImageUrl: backUrl || undefined,
      certNo: cleanNo || undefined,
      submittedBy: currentStaff.name,
      submittedByPhone: currentStaff.phone
    })
    setEditingPending(false)
    toast('健康证已提交，请等待公司人员确认', 'success')
  }

  return (
    <div
      className="flex min-h-[100dvh] w-full flex-col justify-between bg-[var(--paper)] px-4 text-[var(--ink)]"
      style={{
        paddingTop: 'max(28px, calc(16px + env(safe-area-inset-top, 0px)))',
        paddingBottom: 'max(24px, env(safe-area-inset-bottom, 0px))'
      }}
    >
      <div className="mx-auto w-full max-w-[420px] space-y-4">
        <div className="space-y-1.5 px-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--min-blue-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--min-blue-ink)]">
            <Ico name="shield" size={12} />
            <span>首次登录认证</span>
          </div>
          <h1 className="text-[20px] font-bold tracking-[-0.02em] text-[var(--ink)]">
            {isPending ? '健康证审核中' : '请先提交我的健康证'}
          </h1>
          <p className="text-[13px] leading-relaxed text-[var(--ink-3)]">
            {currentStaff.storeName} · {currentStaff.name}
          </p>
        </div>

        {isPending ? (
          <div className="space-y-4 rounded-[22px] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)] dark:bg-[#1a1a1d]">
            <div className="flex items-center gap-3">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]">
                <Ico name="shield" size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[14.5px] font-bold text-[var(--ink)]">等待公司人员确认</div>
                <div className="mt-0.5 text-[12px] text-[var(--ink-3)]">
                  督导 / 客服 / 培训部确认通过后即可正常使用账号
                </div>
              </div>
            </div>

            {cert?.certNo ? (
              <div className="rounded-xl bg-[var(--neutral-3)]/65 px-3.5 py-2.5 text-[12.5px] text-[var(--ink-2)]">
                健康证编号：<span className="font-mono font-semibold text-[var(--ink)]">{cert.certNo}</span>
              </div>
            ) : null}

            {cert?.frontImageUrl || cert?.backImageUrl ? (
              <div className="grid grid-cols-2 gap-2.5">
                {cert.frontImageUrl ? (
                  <img
                    src={cert.frontImageUrl}
                    alt="健康证正面"
                    onClick={() => openGlobalImageLightbox([{ src: cert.frontImageUrl!, alt: '健康证正面' }], 0)}
                    className="h-24 w-full cursor-pointer rounded-xl object-cover"
                  />
                ) : null}
                {cert.backImageUrl ? (
                  <img
                    src={cert.backImageUrl}
                    alt="健康证反面"
                    onClick={() => openGlobalImageLightbox([{ src: cert.backImageUrl!, alt: '健康证反面' }], 0)}
                    className="h-24 w-full cursor-pointer rounded-xl object-cover"
                  />
                ) : null}
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setEditingPending(true)}
                className="h-11 rounded-xl bg-[var(--neutral-3)] text-[13px] font-semibold text-[var(--ink-2)] active:scale-[0.985]"
              >
                修改重传
              </button>
              <button
                type="button"
                onClick={onRefreshStatus}
                className="h-11 rounded-xl bg-[var(--primary)] text-[13px] font-semibold text-[var(--primary-foreground)] active:scale-[0.985]"
              >
                刷新审核状态
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 rounded-[22px] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)] dark:bg-[#1a1a1d]">
            {cert?.status === 'rejected' && cert.rejectReason ? (
              <div className="rounded-xl bg-[var(--min-coral-soft)] px-3.5 py-2.5 text-[12.5px] text-[var(--min-coral-ink)]">
                已退回：{cert.rejectReason}
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-3">
              <ImageUploadSlot
                label="健康证正面"
                value={frontUrl}
                uploading={uploadingSide === 'front'}
                onPick={(f) => void handlePick('front', f)}
                onClear={() => setFrontUrl('')}
              />
              <ImageUploadSlot
                label="健康证反面"
                value={backUrl}
                uploading={uploadingSide === 'back'}
                onPick={(f) => void handlePick('back', f)}
                onClear={() => setBackUrl('')}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] font-semibold text-[var(--ink-2)]">
                健康证编号（正反面图片或编号二选一即可）
              </label>
              <input
                value={certNo}
                onChange={(e) => setCertNo(e.target.value)}
                placeholder="请输入健康证编号"
                className="h-11 w-full rounded-xl bg-[var(--neutral-3)]/70 px-3.5 text-[15px] text-[var(--ink)] placeholder:text-[var(--ink-3)] outline-none dark:bg-white/[0.06]"
              />
            </div>

            <button
              type="button"
              disabled={uploadingSide !== null}
              onClick={handleSubmit}
              className="h-11 w-full rounded-xl bg-[var(--primary)] text-[14px] font-semibold text-[var(--primary-foreground)] active:scale-[0.985] disabled:opacity-60"
            >
              提交健康证审核
            </button>
          </div>
        )}
      </div>

      {onLogout ? (
        <div className="mx-auto mt-6 w-full max-w-[420px]">
          <button
            type="button"
            onClick={onLogout}
            className="h-11 w-full rounded-2xl bg-[var(--surface)] text-[13px] font-medium text-rose-500 shadow-[var(--shadow-sm)] active:scale-[0.985] dark:bg-[#1a1a1d]"
          >
            退出登录
          </button>
        </div>
      ) : null}
    </div>
  )
}

/** 每月初健康证复核提示弹窗 */
export function MonthlyHealthCertPromptModal({
  cert,
  onUploadNew,
  onClose
}: {
  cert: HealthCertRecord | null
  onUploadNew: () => void
  onClose: () => void
}) {
  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {cert ? (
        <motion.div
          key="hc-monthly-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          onClick={onClose}
          className="fixed inset-0 z-[125] flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <motion.div
            key="hc-monthly-panel"
            variants={MODAL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={SPRING_PANEL}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="月初健康证复核"
            className="w-full max-w-[400px] rounded-t-[24px] bg-[var(--surface)] px-5 pt-5 pb-[max(20px,env(safe-area-inset-bottom))] shadow-[0_24px_64px_-16px_rgba(15,23,42,0.32)] sm:rounded-[24px] sm:p-6 dark:bg-[#1a1a1d]"
          >
            <h3 className="text-[16px] font-bold text-[var(--ink)]">月初健康证复核</h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ink-2)]">
              如有换发新版健康证请重新上传，无更新直接确认即可继续使用。
            </p>
            {cert.certNo ? (
              <div className="mt-3 rounded-xl bg-[var(--neutral-3)]/65 px-3.5 py-2.5 text-[12px] text-[var(--ink-2)]">
                当前编号：<span className="font-mono font-semibold text-[var(--ink)]">{cert.certNo}</span>
              </div>
            ) : null}
            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  confirmMonthlyHealthCertNoChange(cert.id)
                  toast('已确认本月无需更换健康证', 'success')
                  onClose()
                }}
                className="h-11 flex-1 rounded-xl bg-[var(--neutral-3)] text-[13px] font-semibold text-[var(--ink)] active:scale-[0.985]"
              >
                无需更新
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onUploadNew()
                }}
                className="h-11 flex-[1.2] rounded-xl bg-[var(--primary)] text-[13px] font-semibold text-[var(--primary-foreground)] active:scale-[0.985]"
              >
                上传新版健康证
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}

/** 每月底门店人员盘点弹窗（仅店长/加盟商） */
export function MonthlyStaffInventoryModal({
  open,
  storeId,
  storeName,
  operatorName,
  operatorPhone,
  storeStaff,
  onClose
}: {
  open: boolean
  storeId: string
  storeName: string
  operatorName: string
  operatorPhone?: string
  storeStaff: StoreStaffAccount[]
  onClose: () => void
}) {
  const [resignedIds, setResignedIds] = useState<string[]>([])
  const [notes, setNotes] = useState<Record<string, string>>({})

  useEffect(() => {
    if (open) {
      setResignedIds([])
      setNotes({})
    }
  }, [open])

  if (typeof document === 'undefined') return null

  const toggleResigned = (id: string) => {
    setResignedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  function handleConfirm() {
    const resignedStaff = storeStaff
      .filter((s) => resignedIds.includes(s.id))
      .map((s) => ({
        staffId: s.id,
        staffName: s.name,
        staffPhone: s.phone,
        note: notes[s.id]
      }))

    submitMonthlyStaffInventory({
      storeId,
      storeName,
      confirmedBy: operatorName,
      confirmedByPhone: operatorPhone,
      totalCount: storeStaff.length,
      resignedStaff
    })

    toast(
      resignedStaff.length > 0
        ? `盘点完成，已将 ${resignedStaff.length} 名离职人员推送至总部处理`
        : '本月门店人员盘点已确认',
      'success'
    )
    onClose()
  }

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="inv-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          onClick={onClose}
          className="fixed inset-0 z-[128] flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <motion.div
            key="inv-panel"
            variants={MODAL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={SPRING_PANEL}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="月底门店人员盘点"
            className="flex max-h-[86dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-t-[24px] bg-[var(--surface)] px-5 pt-5 pb-[max(20px,env(safe-area-inset-bottom))] shadow-[0_24px_64px_-16px_rgba(15,23,42,0.32)] sm:rounded-[24px] sm:p-6 dark:bg-[#1a1a1d]"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-[16px] font-bold text-[var(--ink)]">门店人员盘点</h3>
                <p className="mt-0.5 text-[12px] text-[var(--ink-3)]">
                  {storeName} · 共 {storeStaff.length} 名阿蛮学院注册人员
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭"
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-[var(--ink-3)] active:scale-95"
              >
                <Ico name="plus" size={16} className="rotate-45" />
              </button>
            </div>

            <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto pr-0.5">
              {storeStaff.length === 0 ? (
                <div className="rounded-2xl bg-[var(--neutral-3)]/50 py-8 text-center text-[12.5px] text-[var(--ink-3)]">
                  本店暂无已注册阿蛮学院账号
                </div>
              ) : (
                storeStaff.map((staff) => {
                  const isResigned = resignedIds.includes(staff.id)
                  return (
                    <div
                      key={staff.id}
                      className="rounded-2xl bg-[var(--neutral-3)]/55 p-3.5 dark:bg-white/[0.05]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-[14px] font-bold text-[var(--ink)]">
                              {staff.name}
                            </span>
                            <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-2)] dark:bg-white/10">
                              {staff.role}
                            </span>
                          </div>
                          <div className="mt-0.5 font-mono text-[11.5px] tabular-nums text-[var(--ink-3)]">
                            {staff.phone}
                          </div>
                        </div>

                        <div className="inline-flex shrink-0 items-center rounded-full bg-[var(--surface)] p-0.5 text-[11.5px] font-semibold dark:bg-black/30">
                          <button
                            type="button"
                            onClick={() => {
                              if (isResigned) toggleResigned(staff.id)
                            }}
                            className={`rounded-full px-2.5 py-1 transition ${
                              !isResigned
                                ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                                : 'text-[var(--ink-3)]'
                            }`}
                          >
                            在职
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!isResigned) toggleResigned(staff.id)
                            }}
                            className={`rounded-full px-2.5 py-1 transition ${
                              isResigned
                                ? 'bg-rose-500 text-white'
                                : 'text-[var(--ink-3)]'
                            }`}
                          >
                            已离职
                          </button>
                        </div>
                      </div>

                      {isResigned ? (
                        <input
                          value={notes[staff.id] ?? ''}
                          onChange={(e) =>
                            setNotes((prev) => ({ ...prev, [staff.id]: e.target.value }))
                          }
                          placeholder="离职说明（选填，将推送至总部关闭权限或删除）"
                          className="mt-2.5 h-9 w-full rounded-xl bg-[var(--surface)] px-3 text-[13px] text-[var(--ink)] placeholder:text-[var(--ink-3)] outline-none dark:bg-black/25"
                        />
                      ) : null}
                    </div>
                  )
                })
              )}
            </div>

            <div className="mt-4 flex items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="h-11 flex-1 rounded-xl bg-[var(--neutral-3)] text-[13px] font-semibold text-[var(--ink-2)] active:scale-[0.985]"
              >
                稍后盘点
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="h-11 flex-[1.5] rounded-xl bg-[var(--primary)] text-[13px] font-semibold text-[var(--primary-foreground)] active:scale-[0.985]"
              >
                {resignedIds.length > 0
                  ? `确认盘点（推送 ${resignedIds.length} 人离职）`
                  : '确认全员在职'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}

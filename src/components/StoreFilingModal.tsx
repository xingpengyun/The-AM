import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import {
  getStoreFiling,
  saveStoreFilingDraft,
  submitStoreFilingToOnline,
  type FilingFileItem,
  type StoreFilingRecord
} from '@/data/kefu-filing'
import type { StoreRecord } from '@/data/stores'
import { toast } from '@/lib/toast'
import { getSession } from '@/utils/auth'

export interface StoreFilingModalProps {
  open: boolean
  store: StoreRecord | null
  onClose: () => void
  onSubmitted: (record: StoreFilingRecord) => void
}

function cleanPlaceholder(val?: string | null): string {
  const s = val?.trim() ?? ''
  if (!s || /^[-—–/]+$/.test(s)) return ''
  return s
}

function buildInitialRecord(store: StoreRecord): StoreFilingRecord {
  const existing = getStoreFiling(store.id)
  if (existing) return { ...existing }
  const addrParts = [
    cleanPlaceholder(store.province),
    cleanPlaceholder(store.city),
    cleanPlaceholder(store.address)
  ].filter(Boolean)
  const rawAddress = cleanPlaceholder(store.address)
  const fullAddress =
    rawAddress && (rawAddress.includes(store.province) || rawAddress.includes(store.city))
      ? rawAddress
      : addrParts.join('')

  return {
    storeId: store.id,
    status: 'draft',
    updatedAt: new Date().toISOString(),
    storeName: store.name,
    address: fullAddress,
    businessPhone: cleanPlaceholder(store.phone),
    businessHours: '10:00 - 22:00',
    openedAt:
      store.openedAt && /^\d{4}-\d{2}-\d{2}$/.test(store.openedAt.trim())
        ? store.openedAt.trim()
        : '',
    businessLicenseFile: null,
    legalBankAccountFile: null,
    legalIdFrontFile: null,
    legalIdBackFile: null,
    bankName: '',
    bankReservedPhone: '',
    authLoginPhone: cleanPlaceholder(store.phone)
  }
}

async function readUploadFile(file: File): Promise<FilingFileItem> {
  if (file.type.startsWith('image/')) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onerror = () => reject(new Error('文件读取失败'))
      reader.onload = () => {
        const src = String(reader.result ?? '')
        const img = new Image()
        img.onload = () => {
          const maxSide = 1280
          const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1))
          const w = Math.max(1, Math.round(img.width * scale))
          const h = Math.max(1, Math.round(img.height * scale))
          const canvas = document.createElement('canvas')
          canvas.width = w
          canvas.height = h
          const ctx = canvas.getContext('2d')
          if (!ctx) {
            resolve(src)
            return
          }
          ctx.drawImage(img, 0, 0, w, h)
          resolve(canvas.toDataURL('image/jpeg', 0.8))
        }
        img.onerror = () => resolve(src)
        img.src = src
      }
      reader.readAsDataURL(file)
    })
    return { name: file.name, size: file.size, type: file.type, dataUrl }
  }

  if (file.size > 2 * 1024 * 1024) {
    throw new Error('非图片文件请控制在 2MB 以内')
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('文件读取失败'))
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.readAsDataURL(file)
  })
  return { name: file.name, size: file.size, type: file.type || 'application/octet-stream', dataUrl }
}

function FileUploadField({
  label,
  value,
  onChange,
  onPreview
}: {
  label: string
  value: FilingFileItem | null
  onChange: (next: FilingFileItem | null) => void
  onPreview: (file: FilingFileItem) => void
}) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const isImage = Boolean(value?.type.startsWith('image/') || value?.dataUrl.startsWith('data:image/'))

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const item = await readUploadFile(file)
      onChange(item)
    } catch (err) {
      toast(err instanceof Error ? err.message : '文件上传失败', 'warning')
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="text-[11.5px] font-medium text-[var(--ink-2)]">{label}</div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,.pdf"
        onChange={handleFile}
        className="hidden"
      />
      {value ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--paper-2)] p-2">
          <button
            type="button"
            onClick={() => onPreview(value)}
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
          >
            {isImage ? (
              <img
                src={value.dataUrl}
                alt={value.name}
                className="h-9 w-9 shrink-0 rounded-lg border border-[var(--line)] object-cover"
              />
            ) : (
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[var(--surface)] text-[var(--ink-2)]">
                <Ico name="file" size={16} />
              </span>
            )}
            <span className="truncate text-[12px] font-medium text-[var(--ink)]">
              {value.name}
            </span>
          </button>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--ink-2)] transition-colors hover:text-[var(--ink)]"
            >
              更换
            </button>
            <button
              type="button"
              onClick={() => onChange(null)}
              className="rounded-md px-1.5 py-1 text-[11px] text-[var(--ink-3)] transition-colors hover:text-rose-500"
            >
              移除
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex h-[54px] w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--paper-2)] text-[12px] font-medium text-[var(--ink-2)] transition-colors hover:border-[var(--primary)] hover:text-[var(--ink)]"
        >
          <Ico name="file" size={14} />
          <span>点击上传文件</span>
        </button>
      )}
    </div>
  )
}

function ModalDateInput({
  value,
  onChange
}: {
  value: string
  onChange: (next: string) => void
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : null
  const [cursor, setCursor] = useState<Date>(() => parsed ?? new Date())

  useEffect(() => {
    if (open && parsed) setCursor(parsed)
  }, [open, value])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', onDown)
    return () => window.removeEventListener('pointerdown', onDown)
  }, [open])

  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const offset = (new Date(year, month, 1).getDay() + 6) % 7

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-3 text-left text-[12.5px] text-[var(--ink)] outline-none transition-colors hover:border-[var(--line-strong)] focus:border-[var(--primary)]"
      >
        <span className={value ? 'font-mono' : 'text-[var(--ink-3)]'}>
          {value || '选择开业日期'}
        </span>
        <Ico name="calendar" size={13} className="shrink-0 text-[var(--ink-3)]" />
      </button>

      {open ? (
        <div className="absolute left-0 top-[calc(100%+6px)] z-[170] w-[248px] rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2.5 shadow-[0_18px_40px_-12px_rgba(15,23,42,0.3)] dark:shadow-[0_18px_40px_-10px_rgba(0,0,0,0.7)]">
          <div className="mb-2 flex items-center justify-between px-1">
            <button
              type="button"
              className="grid h-6 w-6 place-items-center rounded-md text-[var(--ink-2)] hover:bg-[var(--paper-2)]"
              onClick={() => setCursor(new Date(year, month - 1, 1))}
            >
              <Ico name="chevron-left" size={13} />
            </button>
            <span className="text-[12px] font-bold text-[var(--ink)]">
              {year}年{month + 1}月
            </span>
            <button
              type="button"
              className="grid h-6 w-6 place-items-center rounded-md text-[var(--ink-2)] hover:bg-[var(--paper-2)]"
              onClick={() => setCursor(new Date(year, month + 1, 1))}
            >
              <Ico name="chevron-right" size={13} />
            </button>
          </div>
          <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-semibold text-[var(--ink-3)]">
            {['一', '二', '三', '四', '五', '六', '日'].map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: offset }).map((_, i) => (
              <span key={`e-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const d = idx + 1
              const formatted = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
              const selected = formatted === value
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    onChange(formatted)
                    setOpen(false)
                  }}
                  className={`grid h-7 place-items-center rounded-lg text-[11.5px] font-medium transition-colors ${
                    selected
                      ? 'bg-[var(--primary)] font-bold text-white'
                      : 'text-[var(--ink)] hover:bg-[var(--paper-2)]'
                  }`}
                >
                  {d}
                </button>
              )
            })}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function makeDemoFile(name: string, label: string): FilingFileItem {
  const canvas = document.createElement('canvas')
  canvas.width = 320
  canvas.height = 200
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#f1f5f9'
    ctx.fillRect(0, 0, 320, 200)
    ctx.strokeStyle = '#cbd5e1'
    ctx.strokeRect(8, 8, 304, 184)
    ctx.fillStyle = '#94a3b8'
    ctx.font = '16px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(label, 160, 96)
    ctx.font = '12px sans-serif'
    ctx.fillText('演示占位附件', 160, 122)
  }
  const dataUrl = canvas.toDataURL('image/jpeg', 0.7)
  return { name, size: Math.round(dataUrl.length * 0.75), type: 'image/jpeg', dataUrl }
}

export function StoreFilingModal({ open, store, onClose, onSubmitted }: StoreFilingModalProps) {
  const [form, setForm] = useState<StoreFilingRecord | null>(null)
  const [previewFile, setPreviewFile] = useState<FilingFileItem | null>(null)

  useEffect(() => {
    if (open && store) {
      setForm(buildInitialRecord(store))
    }
  }, [open, store])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (previewFile) {
        setPreviewFile(null)
        return
      }
      if (form) {
        saveStoreFilingDraft(form)
      }
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, form, previewFile, onClose])

  const handleSaveDraftAndClose = (showToast = true) => {
    if (form) {
      const ok = saveStoreFilingDraft(form)
      if (!ok) {
        toast('暂存失败：附件体积过大，请适当压缩后重试', 'warning')
        return
      }
      if (showToast) {
        toast(`已暂存「${form.storeName}」建档资料`, 'info')
      }
    }
    onClose()
  }

  const handleAutoFill = () => {
    if (!form) return
    const d = new Date()
    d.setDate(d.getDate() + 18)
    const openDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    setForm({
      ...form,
      storeName: form.storeName.trim() || '云阿蛮·昆明青年路店',
      address: form.address.trim() || '云南省昆明市五华区青年路 398 号',
      businessPhone: '0871-65328899',
      businessHours: form.businessHours.trim() || '10:00 - 22:00',
      openedAt: form.openedAt.trim() || openDate,
      bankName: '中国建设银行昆明青年路支行',
      bankReservedPhone: '13888776655',
      authLoginPhone: form.authLoginPhone.trim() || '13888776655',
      businessLicenseFile: form.businessLicenseFile ?? makeDemoFile('营业执照-演示.jpg', '营业执照'),
      legalBankAccountFile:
        form.legalBankAccountFile ?? makeDemoFile('法人银行账户-演示.jpg', '法人银行账户'),
      legalIdFrontFile: form.legalIdFrontFile ?? makeDemoFile('身份证正面-演示.jpg', '身份证正面'),
      legalIdBackFile: form.legalIdBackFile ?? makeDemoFile('身份证反面-演示.jpg', '身份证反面')
    })
    toast('已一键填写演示资料（含占位附件）', 'success')
  }

  const handleSubmit = () => {
    if (!form) return
    if (!form.storeName.trim()) {
      toast('请填写门店名称', 'warning')
      return
    }
    if (!form.address.trim()) {
      toast('请填写门店详细地址', 'warning')
      return
    }
    if (!form.businessPhone.trim()) {
      toast('请填写营业电话', 'warning')
      return
    }
    if (!form.businessHours.trim()) {
      toast('请填写营业时间', 'warning')
      return
    }
    if (!form.openedAt.trim()) {
      toast('请选择开业时间', 'warning')
      return
    }
    if (!form.businessLicenseFile) {
      toast('请上传营业执照', 'warning')
      return
    }
    if (!form.legalBankAccountFile) {
      toast('请上传法人银行卡账户', 'warning')
      return
    }
    if (!form.legalIdFrontFile || !form.legalIdBackFile) {
      toast('请上传法人身份证正反面', 'warning')
      return
    }
    if (!form.bankName.trim()) {
      toast('请填写开户行', 'warning')
      return
    }
    if (!form.bankReservedPhone.trim()) {
      toast('请填写银行预留电话', 'warning')
      return
    }
    if (!form.authLoginPhone.trim()) {
      toast('请填写门店授权登录手机号', 'warning')
      return
    }

    const session = getSession()
    const ok = submitStoreFilingToOnline(form, session?.displayName || session?.username || '客服部')
    if (!ok) {
      toast('提交失败：附件体积过大，请更换较小文件后重试', 'warning')
      return
    }
    onSubmitted(form)
    onClose()
  }

  return createPortal(
    <>
      <AnimatePresence>
        {open && form ? (
          <motion.div
            key="filing-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            role="dialog"
            aria-modal="true"
            aria-label="建档资料"
            onClick={() => handleSaveDraftAndClose(true)}
            className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[5px]"
          >
            <motion.div
              key="filing-card"
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[88vh] w-full max-w-[680px] flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-[0_24px_60px_-16px_rgba(15,23,42,0.35)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[var(--line-soft)] px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <h3 className="text-[15px] font-bold text-[var(--ink)]">建档资料</h3>
                  <span className="rounded-full bg-blue-500/12 px-2 py-0.5 text-[11px] font-medium text-blue-600 dark:text-blue-400">
                    提交至云南线上运营部
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAutoFill}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-500/10 px-2.5 py-1 text-[11.5px] font-medium text-blue-600 transition-colors hover:bg-blue-500/18 dark:text-blue-400"
                  >
                    <Ico name="sparkle" size={11} />
                    一键填写
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveDraftAndClose(true)}
                    className="rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--ink-2)] transition-colors hover:text-[var(--ink)]"
                  >
                    关闭 ×
                  </button>
                </div>
              </div>

              <div className="space-y-5 overflow-y-auto px-5 py-4">
                {/* 一、基础信息 */}
                <section className="space-y-3">
                  <div className="flex items-center gap-2 text-[13px] font-bold text-[var(--ink)]">
                    <span className="h-3.5 w-1 rounded-full bg-blue-500" />
                    <span>基础信息</span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1">
                      <span className="text-[11.5px] font-medium text-[var(--ink-2)]">门店名称</span>
                      <input
                        type="text"
                        value={form.storeName}
                        onChange={(e) => setForm({ ...form, storeName: e.target.value })}
                        className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-3 text-[12.5px] text-[var(--ink)] outline-none focus:border-[var(--primary)]"
                      />
                    </label>
                    <div className="space-y-1">
                      <span className="text-[11.5px] font-medium text-[var(--ink-2)]">开业时间</span>
                      <ModalDateInput
                        value={form.openedAt}
                        onChange={(val) => setForm({ ...form, openedAt: val })}
                      />
                    </div>
                    <label className="space-y-1">
                      <span className="text-[11.5px] font-medium text-[var(--ink-2)]">营业电话</span>
                      <input
                        type="tel"
                        value={form.businessPhone}
                        onChange={(e) => setForm({ ...form, businessPhone: e.target.value })}
                        placeholder="请输入营业电话"
                        className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-3 text-[12.5px] text-[var(--ink)] outline-none focus:border-[var(--primary)]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11.5px] font-medium text-[var(--ink-2)]">营业时间</span>
                      <input
                        type="text"
                        value={form.businessHours}
                        onChange={(e) => setForm({ ...form, businessHours: e.target.value })}
                        placeholder="例如：10:00 - 22:00"
                        className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-3 text-[12.5px] text-[var(--ink)] outline-none focus:border-[var(--primary)]"
                      />
                    </label>
                    <label className="space-y-1 sm:col-span-2">
                      <span className="text-[11.5px] font-medium text-[var(--ink-2)]">门店详细地址</span>
                      <input
                        type="text"
                        value={form.address}
                        onChange={(e) => setForm({ ...form, address: e.target.value })}
                        placeholder="请输入门店详细地址"
                        className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-3 text-[12.5px] text-[var(--ink)] outline-none focus:border-[var(--primary)]"
                      />
                    </label>
                  </div>
                </section>

                {/* 二、结算信息 */}
                <section className="space-y-3 border-t border-[var(--line-soft)] pt-4">
                  <div className="flex items-center gap-2 text-[13px] font-bold text-[var(--ink)]">
                    <span className="h-3.5 w-1 rounded-full bg-emerald-500" />
                    <span>结算信息</span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FileUploadField
                      label="营业执照"
                      value={form.businessLicenseFile}
                      onChange={(file) => setForm({ ...form, businessLicenseFile: file })}
                      onPreview={setPreviewFile}
                    />
                    <FileUploadField
                      label="法人银行卡账户"
                      value={form.legalBankAccountFile}
                      onChange={(file) => setForm({ ...form, legalBankAccountFile: file })}
                      onPreview={setPreviewFile}
                    />
                    <FileUploadField
                      label="法人身份证（正面）"
                      value={form.legalIdFrontFile}
                      onChange={(file) => setForm({ ...form, legalIdFrontFile: file })}
                      onPreview={setPreviewFile}
                    />
                    <FileUploadField
                      label="法人身份证（反面）"
                      value={form.legalIdBackFile}
                      onChange={(file) => setForm({ ...form, legalIdBackFile: file })}
                      onPreview={setPreviewFile}
                    />
                    <label className="space-y-1">
                      <span className="text-[11.5px] font-medium text-[var(--ink-2)]">开户行</span>
                      <input
                        type="text"
                        value={form.bankName}
                        onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                        placeholder="请输入开户银行及支行"
                        className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-3 text-[12.5px] text-[var(--ink)] outline-none focus:border-[var(--primary)]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11.5px] font-medium text-[var(--ink-2)]">银行预留电话</span>
                      <input
                        type="tel"
                        value={form.bankReservedPhone}
                        onChange={(e) => setForm({ ...form, bankReservedPhone: e.target.value })}
                        placeholder="请输入银行预留手机号"
                        className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-3 text-[12.5px] text-[var(--ink)] outline-none focus:border-[var(--primary)]"
                      />
                    </label>
                  </div>
                </section>

                {/* 三、授权信息 */}
                <section className="space-y-3 border-t border-[var(--line-soft)] pt-4">
                  <div className="flex items-center gap-2 text-[13px] font-bold text-[var(--ink)]">
                    <span className="h-3.5 w-1 rounded-full bg-amber-500" />
                    <span>授权信息</span>
                  </div>
                  <label className="block max-w-[320px] space-y-1">
                    <span className="text-[11.5px] font-medium text-[var(--ink-2)]">
                      门店授权登录手机号
                    </span>
                    <input
                      type="tel"
                      value={form.authLoginPhone}
                      onChange={(e) => setForm({ ...form, authLoginPhone: e.target.value })}
                      placeholder="请输入授权登录手机号"
                      className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-3 text-[12.5px] text-[var(--ink)] outline-none focus:border-[var(--primary)]"
                    />
                  </label>
                </section>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-[var(--line-soft)] px-5 py-3.5">
                <button
                  type="button"
                  onClick={() => handleSaveDraftAndClose(true)}
                  className="inline-flex h-8.5 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-4 text-[12px] font-medium text-[var(--ink)] transition-colors hover:bg-[var(--line-soft)]"
                >
                  暂存
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex h-8.5 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-3.5 text-[12px] font-medium text-[var(--ink-2)] transition-colors hover:text-[var(--ink)]"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmit}
                    className="inline-flex h-8.5 items-center justify-center rounded-lg bg-[var(--primary)] px-4 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
                  >
                    提交至云南线上运营部
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {previewFile ? (
          <motion.div
            key="filing-file-preview"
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
      </AnimatePresence>
    </>,
    document.body
  )
}

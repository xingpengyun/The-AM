import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import BouncyBookmarkButton from '@/components/BouncyBookmarkButton'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { HandoverDatePicker, HandoverSelect } from '@/components/HandoverPickers'
import { resetKefuStoreTasks } from '@/components/KefuStoreTaskBoard'
import Ico from '@/components/Ico'
import { Badge } from '@/components/ui/badge'
import {
  addStoreRecord,
  CITY_TIERS,
  COOPERATION_MODES,
  deleteStoreRecord,
  MENU_PRICING_OPTIONS,
  PROVINCE_CITIES,
  PROVINCE_LIST,
  STORE_STATUSES,
  toggleStorePin,
  updateStoreRecord,
  useStoresStore,
  WAREHOUSE_OPTIONS,
  type CityTier,
  type CooperationMode,
  type StoreRecord,
  type StoreStatus
} from '@/data/stores'
import { toast } from '@/lib/toast'
import { getSession, listAccounts, listQuyuAccounts, roleLabel, type Session } from '@/utils/auth'

const SPECIAL_POLICY_KEY = 'bonbon:store-special-info-policy'

interface SpecialInfoPolicy {
  allowDeptAdmin: boolean
  allowStaff: boolean
  blockedUsernames: string[]
}

const DEFAULT_SPECIAL_POLICY: SpecialInfoPolicy = {
  allowDeptAdmin: true,
  allowStaff: false,
  blockedUsernames: []
}

function readSpecialPolicy(): SpecialInfoPolicy {
  try {
    const raw = window.localStorage.getItem(SPECIAL_POLICY_KEY)
    if (!raw) return DEFAULT_SPECIAL_POLICY
    const parsed = JSON.parse(raw) as Partial<SpecialInfoPolicy>
    return {
      allowDeptAdmin: parsed.allowDeptAdmin ?? true,
      allowStaff: parsed.allowStaff ?? false,
      blockedUsernames: Array.isArray(parsed.blockedUsernames)
        ? parsed.blockedUsernames.filter((x): x is string => typeof x === 'string')
        : []
    }
  } catch {
    return DEFAULT_SPECIAL_POLICY
  }
}

function saveSpecialPolicy(policy: SpecialInfoPolicy): void {
  try {
    window.localStorage.setItem(SPECIAL_POLICY_KEY, JSON.stringify(policy))
  } catch {
    /* ignore */
  }
}

function canViewSpecialInfo(session: Session | null, policy: SpecialInfoPolicy): boolean {
  if (!session) return false
  if (session.role === 'admin') return true
  if (policy.blockedUsernames.includes(session.username)) return false
  if (session.role === 'dept_admin' || session.role === 'region_admin') {
    return policy.allowDeptAdmin
  }
  return policy.allowStaff
}

type ModeFilter = 'all' | CooperationMode
type TierFilter = 'all' | CityTier
type StatusFilter = 'all' | StoreStatus

interface StoreFormState {
  name: string
  status: StoreStatus
  province: string
  city: string
  address: string
  warehouse: string
  cooperationMode: CooperationMode | ''
  cityTier: CityTier | ''
  menuPricing: string
  openedAt: string
  franchiseeName: string
  phone: string
  email: string
  signDate: string
  coopTerm: string
  contractAmount: string
  deposit: string
  storeArea: string
  rent: string
  bizCircleType: string
  bizManager: string
  regionalManager: string
  remark: string
}

function createEmptyForm(): StoreFormState {
  const defaultProvince = PROVINCE_LIST[0] ?? '云南省'
  const defaultCity = PROVINCE_CITIES[defaultProvince]?.[0] ?? '昆明市'
  return {
    name: '',
    status: '营业中',
    province: defaultProvince,
    city: defaultCity,
    address: '',
    warehouse: WAREHOUSE_OPTIONS[0] ?? '昆明总仓',
    cooperationMode: '单店',
    cityTier: '二线',
    menuPricing: MENU_PRICING_OPTIONS[0] ?? 'A类一线标准价',
    openedAt: new Date().toISOString().slice(0, 10),
    franchiseeName: '',
    phone: '',
    email: '',
    signDate: '',
    coopTerm: '',
    contractAmount: '',
    deposit: '',
    storeArea: '',
    rent: '',
    bizCircleType: '',
    bizManager: '',
    regionalManager: '',
    remark: ''
  }
}

function buildDemoStoreForm(): StoreFormState {
  const samples: ReadonlyArray<{
    province: string
    city: string
    mall: string
    addr: string
    tier: CityTier
    owner: string
  }> = [
    { province: '四川省', city: '成都市', mall: '太古里店', addr: '锦江区中纱帽街 8 号 B1-106', tier: '新一线', owner: '陈思远' },
    { province: '浙江省', city: '杭州市', mall: '湖滨银泰店', addr: '上城区延安路 258 号 C 区 2F', tier: '新一线', owner: '林若曦' },
    { province: '江苏省', city: '南京市', mall: '新街口德基店', addr: '玄武区中山路 18 号负一层', tier: '新一线', owner: '周明轩' },
    { province: '云南省', city: '昆明市', mall: '顺城购物中心店', addr: '五华区东风西路 11 号 1F-18', tier: '二线', owner: '杨清欢' },
    { province: '广东省', city: '深圳市', mall: '万象天地店', addr: '南山区深南大道 9668 号 NL112', tier: '一线', owner: '许嘉豪' },
    { province: '湖北省', city: '武汉市', mall: '楚河汉街店', addr: '武昌区松竹路 28 号 1 层', tier: '新一线', owner: '赵知遥' }
  ]
  const pick = samples[Math.floor(Math.random() * samples.length)] ?? samples[0]
  const province = PROVINCE_LIST.includes(pick.province) ? pick.province : (PROVINCE_LIST[0] ?? '云南省')
  const cities = PROVINCE_CITIES[province] ?? []
  const city = cities.includes(pick.city) ? pick.city : (cities[0] ?? pick.city)
  const today = new Date()
  const openDay = new Date(today)
  openDay.setDate(today.getDate() + 14 + Math.floor(Math.random() * 25))
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const tail4 = String(1000 + Math.floor(Math.random() * 9000))
  return {
    ...createEmptyForm(),
    name: `${city.replace(/市$/, '')}${pick.mall}`,
    status: '筹备中',
    province,
    city,
    address: pick.addr,
    warehouse: WAREHOUSE_OPTIONS[Math.floor(Math.random() * WAREHOUSE_OPTIONS.length)] ?? '昆明总仓',
    cooperationMode: '单店',
    cityTier: pick.tier,
    menuPricing: MENU_PRICING_OPTIONS[0] ?? 'A类一线标准价',
    openedAt: fmt(openDay),
    franchiseeName: pick.owner,
    phone: `138${String(1000 + Math.floor(Math.random() * 9000))}${tail4}`,
    email: `store${tail4}@bonbon.cn`,
    signDate: fmt(today),
    coopTerm: '3年',
    contractAmount: '12.8万',
    deposit: '3万',
    storeArea: '68㎡',
    rent: '1.8万/月',
    bizCircleType: '核心商业综合体',
    bizManager: '王晨',
    regionalManager: '李明',
    remark: '测试一键生成门店'
  }
}

function formFromRecord(record: StoreRecord): StoreFormState {
  return {
    name: record.name,
    status: record.status ?? '营业中',
    province: record.province,
    city: record.city,
    address: record.address,
    warehouse: record.warehouse,
    cooperationMode: record.cooperationMode,
    cityTier: record.cityTier,
    menuPricing: record.menuPricing,
    openedAt: record.openedAt,
    franchiseeName: record.franchiseeName,
    phone: record.phone,
    email: record.email ?? '',
    signDate: record.signDate ?? '',
    coopTerm: record.coopTerm ?? '',
    contractAmount: record.contractAmount ?? '',
    deposit: record.deposit ?? '',
    storeArea: record.storeArea ?? '',
    rent: record.rent ?? '',
    bizCircleType: record.bizCircleType ?? '',
    bizManager: record.bizManager ?? '',
    regionalManager: record.regionalManager,
    remark: record.remark
  }
}

function modeBadgeVariant(mode: CooperationMode): 'sky' | 'lavender' {
  return mode === '单店' ? 'sky' : 'lavender'
}

function statusBadgeVariant(status: StoreStatus): 'mint' | 'lemon' | 'sakura' {
  if (status === '营业中') return 'mint'
  if (status === '筹备中') return 'lemon'
  return 'sakura'
}

function statusDotClass(status: StoreStatus): string {
  if (status === '营业中') return 'bg-[var(--candy-mint-ink)]'
  if (status === '筹备中') return 'bg-[var(--candy-lemon-ink)]'
  return 'bg-[var(--candy-sakura-ink)]'
}

function statusPillActiveClass(status: StoreStatus): string {
  if (status === '营业中') {
    return 'border-[var(--candy-mint-ink)]/35 bg-[var(--candy-mint)] text-[var(--candy-mint-ink)]'
  }
  if (status === '筹备中') {
    return 'border-[var(--candy-lemon-ink)]/35 bg-[var(--candy-lemon)] text-[var(--candy-lemon-ink)]'
  }
  return 'border-[var(--candy-sakura-ink)]/35 bg-[var(--candy-sakura)] text-[var(--candy-sakura-ink)]'
}

export default function StoresView() {
  const stores = useStoresStore()
  const [searchParams, setSearchParams] = useSearchParams()
  const session = getSession()
  const isRootAdmin = session?.role === 'admin'
  const canEditStore =
    session?.role === 'admin' ||
    session?.role === 'dept_admin' ||
    session?.role === 'region_admin'
  const [specialPolicy, setSpecialPolicy] = useState<SpecialInfoPolicy>(readSpecialPolicy)
  const [policyModalOpen, setPolicyModalOpen] = useState(false)
  const canSeeSpecial = canViewSpecialInfo(session, specialPolicy)
  const [showSpecialCols, setShowSpecialCols] = useState(false)
  const [openSections, setOpenSections] = useState<{
    general: boolean
    special: boolean
  }>({ general: true, special: false })
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null)

  const regionalManagerOptions = useMemo(() => {
    const names = new Set<string>()
    for (const acc of listQuyuAccounts()) {
      if (acc.role === 'region_admin' || acc.quyuRole === 'regional_manager') {
        names.add(acc.displayName)
      }
    }
    for (const s of stores) {
      const m = s.regionalManager?.trim()
      if (m && m !== '-') names.add(m)
    }
    return Array.from(names)
  }, [stores])

  const [query, setQuery] = useState('')
  const [provinceFilter, setProvinceFilter] = useState<string>('all')
  const [cityFilter, setCityFilter] = useState<string>('all')
  const [modeFilter, setModeFilter] = useState<ModeFilter>('all')
  const [tierFilter, setTierFilter] = useState<TierFilter>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [pinnedOnly, setPinnedOnly] = useState(false)

  const [modalOpen, setModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('view')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<StoreFormState>(createEmptyForm)
  const [pendingDeleteStore, setPendingDeleteStore] = useState<StoreRecord | null>(null)
  const isViewOnly = modalMode === 'view'
  const editingStore = useMemo(
    () => (editingId ? stores.find((s) => s.id === editingId) ?? null : null),
    [editingId, stores]
  )

  const filterCityOptions = useMemo(() => {
    if (provinceFilter === 'all') {
      return Array.from(new Set(stores.map((s) => s.city).filter(Boolean)))
    }
    const preset = PROVINCE_CITIES[provinceFilter] ?? []
    const existing = stores
      .filter((s) => s.province === provinceFilter)
      .map((s) => s.city)
      .filter(Boolean)
    return Array.from(new Set([...preset, ...existing]))
  }, [provinceFilter, stores])

  const formCityOptions = useMemo(() => {
    const preset = PROVINCE_CITIES[form.province] ?? []
    if (form.city && !preset.includes(form.city)) {
      return [form.city, ...preset]
    }
    return preset
  }, [form.province, form.city])

  const summary = useMemo(() => {
    const total = stores.length
    const singleCount = stores.filter((s) => s.cooperationMode === '单店').length
    const agencyCount = stores.filter((s) => s.cooperationMode === '代理').length
    const provinceCount = new Set(stores.map((s) => s.province).filter(Boolean)).size
    const warehouseCount = new Set(stores.map((s) => s.warehouse).filter(Boolean)).size
    return { total, singleCount, agencyCount, provinceCount, warehouseCount }
  }, [stores])

  const pinnedCount = useMemo(() => stores.filter((s) => s.pinned).length, [stores])

  const filteredStores = useMemo(() => {
    const q = query.trim().toLowerCase()
    const matched = stores.filter((s) => {
      if (pinnedOnly && !s.pinned) return false
      if (provinceFilter !== 'all' && s.province !== provinceFilter) return false
      if (cityFilter !== 'all' && s.city !== cityFilter) return false
      if (modeFilter !== 'all' && s.cooperationMode !== modeFilter) return false
      if (tierFilter !== 'all' && s.cityTier !== tierFilter) return false
      if (statusFilter !== 'all' && s.status !== statusFilter) return false
      if (!q) return true
      return (
        s.name.toLowerCase().includes(q) ||
        s.province.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        s.address.toLowerCase().includes(q) ||
        s.warehouse.toLowerCase().includes(q) ||
        s.franchiseeName.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        s.regionalManager.toLowerCase().includes(q) ||
        s.remark.toLowerCase().includes(q)
      )
    })
    return [...matched].sort((a, b) => {
      const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))
      if (pinDiff !== 0) return pinDiff
      if (a.pinned && b.pinned) {
        return (b.pinnedAt ?? '').localeCompare(a.pinnedAt ?? '')
      }
      return 0
    })
  }, [stores, pinnedOnly, query, provinceFilter, cityFilter, modeFilter, tierFilter, statusFilter])

  const hasFilters =
    pinnedOnly ||
    query.trim() !== '' ||
    provinceFilter !== 'all' ||
    cityFilter !== 'all' ||
    modeFilter !== 'all' ||
    tierFilter !== 'all' ||
    statusFilter !== 'all'

  function resetFilters(): void {
    setPinnedOnly(false)
    setQuery('')
    setProvinceFilter('all')
    setCityFilter('all')
    setModeFilter('all')
    setTierFilter('all')
    setStatusFilter('all')
  }

  function handleTogglePin(record: StoreRecord): void {
    const nextPinned = toggleStorePin(record.id)
    if (nextPinned) {
      toast(`已将「${record.name}」标注为提前置顶`, 'success')
    } else {
      toast(`已取消「${record.name}」提前标注`, 'info')
    }
  }

  function openCreateModal(): void {
    if (!canEditStore) {
      toast('仅管理员可新增门店档案', 'warning')
      return
    }
    setEditingId(null)
    setForm(createEmptyForm())
    setModalMode('create')
    setOpenSections({ general: true, special: false })
    setModalOpen(true)
  }

  function openViewModal(record: StoreRecord): void {
    setEditingId(record.id)
    setForm(formFromRecord(record))
    setModalMode('view')
    setOpenSections({ general: true, special: false })
    setModalOpen(true)
  }

  function openEditModal(record: StoreRecord): void {
    if (!canEditStore) {
      toast('仅管理员可编辑门店档案，已为你打开只读查看', 'warning')
      openViewModal(record)
      return
    }
    setEditingId(record.id)
    setForm(formFromRecord(record))
    setModalMode('edit')
    setOpenSections({ general: true, special: false })
    setModalOpen(true)
  }

  /* 跳转携带 ?editStore= 时自动打开对应门店详情/编辑弹窗 */
  useEffect(() => {
    const editStoreId = searchParams.get('editStore')
    if (!editStoreId) return
    const target = stores.find((s) => s.id === editStoreId)
    if (!target) return
    setEditingId(target.id)
    setForm(formFromRecord(target))
    setModalMode(canEditStore ? 'edit' : 'view')
    setOpenSections({ general: true, special: false })
    setModalOpen(true)
    const next = new URLSearchParams(searchParams)
    next.delete('editStore')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams, stores])

  function handleFormProvinceChange(nextProvince: string): void {
    const cities = PROVINCE_CITIES[nextProvince] ?? []
    setForm((prev) => ({
      ...prev,
      province: nextProvince,
      city: cities[0] ?? ''
    }))
  }

  function handleSaveStore(e: FormEvent): void {
    e.preventDefault()
    if (isViewOnly || !canEditStore) return
    if (!form.name.trim()) {
      toast('请填写门店名称', 'warning')
      return
    }
    if (!form.province || !form.city) {
      toast('请选择所属省市', 'warning')
      return
    }
    if (canSeeSpecial && !editingId && !form.franchiseeName.trim()) {
      setOpenSections((prev) => ({ ...prev, special: true }))
      toast('请在「特殊信息」中填写加盟商姓名', 'warning')
      return
    }

    const existing = editingId ? stores.find((s) => s.id === editingId) : undefined

    const payload: Omit<StoreRecord, 'id'> = {
      name: form.name.trim(),
      status: form.status,
      province: form.province,
      city: form.city,
      address: form.address.trim() || '-',
      warehouse: form.warehouse.trim() || '-',
      cooperationMode: form.cooperationMode,
      cityTier: form.cityTier,
      menuPricing: form.menuPricing.trim() || '-',
      marketingActivity: existing?.marketingActivity ?? '',
      managementFee: existing?.managementFee ?? '',
      openedAt: form.openedAt || '-',
      franchiseeName: form.franchiseeName.trim(),
      phone: form.phone.trim() || '-',
      email: form.email.trim(),
      signDate: form.signDate.trim(),
      coopTerm: form.coopTerm.trim(),
      contractAmount: form.contractAmount.trim(),
      deposit: form.deposit.trim(),
      storeArea: form.storeArea.trim(),
      rent: form.rent.trim(),
      bizCircleType: form.bizCircleType.trim(),
      bizManager: form.bizManager.trim(),
      regionalManager: form.regionalManager.trim() || '-',
      remark: form.remark.trim() || '-',
      drawings: existing?.drawings,
      trainingRecords: existing?.trainingRecords
    }

    if (editingId) {
      const prevStore = existing
      if (prevStore && prevStore.status !== '筹备中' && payload.status === '筹备中') {
        resetKefuStoreTasks(editingId)
      }
      updateStoreRecord(editingId, payload)
      toast(`已更新门店「${payload.name}」`, 'success')
    } else {
      addStoreRecord(payload)
      toast(`已新增门店「${payload.name}」`, 'success')
    }
    setModalOpen(false)
  }

  function handleDeleteStore(record: StoreRecord): void {
    setPendingDeleteStore(record)
  }

  function confirmDeleteStore(): void {
    if (!pendingDeleteStore) return
    const target = pendingDeleteStore
    setPendingDeleteStore(null)
    deleteStoreRecord(target.id)
    toast(`已移除门店「${target.name}」`, 'info')
  }

  return (
    <div className="space-y-5">
      {/* 页头：标题与操作 */}
      <header className="flex flex-col items-start gap-3 px-1 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-4">
        <div>
          <h1 className="text-[28px] font-bold tracking-[-0.03em] text-[var(--min-ink)]">
            全门店管理
          </h1>
          <p className="mt-1 text-[12.5px] text-[var(--min-ink-2)]">
            共 {summary.total} 家门店 · 覆盖 {summary.provinceCount} 个省市、{summary.warehouseCount} 个归属仓库
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canSeeSpecial ? (
            <button
              type="button"
              onClick={() => setShowSpecialCols((v) => !v)}
              className={`min-pill-btn ${showSpecialCols ? 'is-primary' : ''}`}
            >
              {showSpecialCols ? '收起特殊信息列' : '展开特殊信息列'}
            </button>
          ) : null}
          {isRootAdmin ? (
            <button
              type="button"
              onClick={() => setPolicyModalOpen(true)}
              className="min-pill-btn"
            >
              <Ico name="lock" size={13} />
              <span>特殊信息可见设置</span>
            </button>
          ) : null}
          {canEditStore ? (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-[var(--min-black)] px-4 py-1.5 text-[12px] font-semibold text-[var(--min-black-ink)] transition-opacity hover:opacity-90"
            >
              + 新增门店
            </button>
          ) : null}
        </div>
      </header>

      {/* 核心指标概览 */}
      <section className="min-frosted-card p-6">
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <div className="min-pod p-4">
            <span className="text-[11px] font-semibold text-[var(--min-ink-3)]">全部门店总数</span>
            <div className="mt-2 flex items-baseline gap-2">
              <b className="text-[28px] font-bold tracking-tight tabular-nums text-[var(--min-ink)]">
                {summary.total}
              </b>
              <span className="rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-blue-ink)]">
                {summary.provinceCount} 省市
              </span>
            </div>
          </div>

          <div className="min-pod p-4">
            <span className="text-[11px] font-semibold text-[var(--min-ink-3)]">单店合作模式</span>
            <div className="mt-2 flex items-baseline gap-2">
              <b className="text-[28px] font-bold tracking-tight tabular-nums text-[var(--min-ink)]">
                {summary.singleCount}
              </b>
              <span className="rounded-full bg-[var(--min-mint-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-mint-ink)]">
                单店签约
              </span>
            </div>
          </div>

          <div className="min-pod p-4">
            <span className="text-[11px] font-semibold text-[var(--min-ink-3)]">代理合作模式</span>
            <div className="mt-2 flex items-baseline gap-2">
              <b className="text-[28px] font-bold tracking-tight tabular-nums text-[var(--min-ink)]">
                {summary.agencyCount}
              </b>
              <span className="rounded-full bg-[var(--min-lavender-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-lavender-ink)]">
                区域代理
              </span>
            </div>
          </div>

          <div className="min-pod p-4">
            <span className="text-[11px] font-semibold text-[var(--min-ink-3)]">覆盖供货仓库</span>
            <div className="mt-2 flex items-baseline gap-2">
              <b className="text-[28px] font-bold tracking-tight tabular-nums text-[var(--min-ink)]">
                {summary.warehouseCount}
              </b>
              <span className="rounded-full bg-[var(--min-coral-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-coral-ink)]">
                协同配送
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 门店筛选与横向台账 */}
      <section className="min-frosted-card p-6">
        <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h2 className="text-[15.5px] font-bold text-[var(--min-ink)]">门店信息横向台账</h2>
            <p className="mt-0.5 text-[11.5px] text-[var(--min-ink-3)]">
              当前展示 {filteredStores.length} / {stores.length} 家门店 · 支持横向滚动查看全部字段与快速编辑
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="relative flex items-center">
              <Ico
                name="search"
                size={14}
                className="pointer-events-none absolute left-3 text-[var(--min-ink-3)]"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索店名、地址、加盟商、区域经理..."
                className="h-8 w-60 rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] pl-8 pr-3 text-[12px] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] focus:border-[var(--min-ink-2)] focus:outline-none"
              />
            </label>

            {/* 省市级联筛选 */}
            <HandoverSelect
              size="sm"
              className="min-w-[116px]"
              ariaLabel="按省份筛选"
              value={provinceFilter}
              options={[
                { value: 'all', label: '全部省份' },
                ...PROVINCE_LIST.map((prov) => ({ value: prov, label: prov }))
              ]}
              onChange={(val) => {
                setProvinceFilter(val)
                setCityFilter('all')
              }}
            />

            <HandoverSelect
              size="sm"
              className="min-w-[110px]"
              ariaLabel="按城市筛选"
              value={cityFilter}
              options={[
                { value: 'all', label: '全部城市' },
                ...filterCityOptions.map((city) => ({ value: city, label: city }))
              ]}
              onChange={(val) => setCityFilter(val)}
            />

            <HandoverSelect
              size="sm"
              className="min-w-[118px]"
              ariaLabel="按门店状态筛选"
              value={statusFilter}
              options={[
                { value: 'all', label: '全部门店状态' },
                ...STORE_STATUSES.map((st) => ({ value: st, label: st }))
              ]}
              onChange={(val) => setStatusFilter(val as StatusFilter)}
            />

            <HandoverSelect
              size="sm"
              className="min-w-[118px]"
              ariaLabel="按合作模式筛选"
              value={modeFilter}
              options={[
                { value: 'all', label: '全部合作模式' },
                ...COOPERATION_MODES.map((m) => ({ value: m, label: m }))
              ]}
              onChange={(val) => setModeFilter(val as ModeFilter)}
            />

            <HandoverSelect
              size="sm"
              className="min-w-[118px]"
              ariaLabel="按城市等级筛选"
              value={tierFilter}
              options={[
                { value: 'all', label: '全部城市等级' },
                ...CITY_TIERS.map((t) => ({ value: t, label: t }))
              ]}
              onChange={(val) => setTierFilter(val as TierFilter)}
            />

            <button
              type="button"
              aria-pressed={pinnedOnly}
              onClick={() => setPinnedOnly((prev) => !prev)}
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] border px-2.5 text-[12px] font-semibold transition-all active:scale-95 ${
                pinnedOnly
                  ? 'border-[var(--min-blue)] bg-[var(--min-blue)] text-white shadow-sm'
                  : 'border-[var(--min-frosted-border)] bg-[var(--min-pod)] text-[var(--min-ink)] hover:border-[var(--min-blue)] hover:text-[var(--min-blue)]'
              }`}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M5.5 4.2C5.5 2.71 6.71 1.5 8.2 1.5H15.8C17.29 1.5 18.5 2.71 18.5 4.2V20.55C18.5 21.48 17.43 22.01 16.69 21.44L12 17.85L7.31 21.44C6.57 22.01 5.5 21.48 5.5 20.55V4.2Z"
                  fill={pinnedOnly || pinnedCount > 0 ? 'currentColor' : 'transparent'}
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              </svg>
              <span>已标注门店</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10.5px] leading-none tabular-nums ${
                  pinnedOnly
                    ? 'bg-white/20 text-white'
                    : 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                }`}
              >
                {pinnedCount}
              </span>
            </button>

            {hasFilters ? (
              <button type="button" className="min-pill-btn" onClick={resetFilters}>
                重置
              </button>
            ) : null}
          </div>
        </div>

        {/* 横向全量字段表格 */}
        {filteredStores.length === 0 ? (
          <div className="min-pod flex flex-col items-center justify-center py-14 text-center">
            <Ico name="store" size={28} className="text-[var(--min-ink-3)]" />
            <p className="mt-3 text-[13.5px] font-semibold text-[var(--min-ink)]">
              暂无符合条件的门店记录
            </p>
            <p className="mt-1 text-[12px] text-[var(--min-ink-3)]">
              可尝试调整省市或合作模式筛选，或点击右上角新增门店
            </p>
          </div>
        ) : (
          <>
            {/* 移动端卡片式展示（< 768px 替代 26 列宽表格） */}
            <div className="space-y-3 md:hidden">
              {filteredStores.map((store) => (
                <article
                  key={store.id}
                  className="min-pod rounded-2xl border border-[var(--min-frosted-border)] p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <BouncyBookmarkButton
                        pinned={Boolean(store.pinned)}
                        onToggle={() => handleTogglePin(store)}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openViewModal(store)}
                            className="cursor-pointer truncate text-left text-[14.5px] font-bold text-[var(--min-ink)] hover:text-[var(--min-blue-ink)] hover:underline"
                          >
                            {store.name}
                          </button>
                          {store.pinned ? (
                            <span className="rounded bg-[var(--min-blue-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--min-blue-ink)]">
                              提前
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--min-ink-3)]">
                          {[store.province, store.city, store.cityTier].filter(Boolean).join(' · ') || '未填省市'}
                        </p>
                      </div>
                    </div>
                    <Badge variant={statusBadgeVariant(store.status)}>
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${statusDotClass(store.status)}`}
                      />
                      {store.status}
                    </Badge>
                  </div>

                  <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl bg-[var(--min-pod-soft)] p-3 text-[12px]">
                    <div>
                      <dt className="text-[10.5px] text-[var(--min-ink-3)]">区域经理</dt>
                      <dd className="mt-0.5 truncate font-medium text-[var(--min-ink)]">
                        {store.regionalManager || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10.5px] text-[var(--min-ink-3)]">归属仓库 / 模式</dt>
                      <dd className="mt-0.5 truncate text-[var(--min-ink-2)]">
                        {[store.warehouse, store.cooperationMode].filter(Boolean).join(' · ') || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10.5px] text-[var(--min-ink-3)]">开业时间</dt>
                      <dd className="mt-0.5 truncate tabular-nums text-[var(--min-ink-2)]">
                        {store.openedAt || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10.5px] text-[var(--min-ink-3)]">菜单定价</dt>
                      <dd className="mt-0.5 truncate text-[var(--min-ink-2)]">
                        {store.menuPricing || '—'}
                      </dd>
                    </div>
                    {canSeeSpecial ? (
                      <div className="col-span-2">
                        <dt className="text-[10.5px] text-[var(--min-ink-3)]">加盟商 / 电话（特殊信息）</dt>
                        <dd className="mt-0.5 truncate font-medium text-[var(--min-ink)]">
                          {store.franchiseeName || '—'} {store.phone ? `· ${store.phone}` : ''}
                        </dd>
                      </div>
                    ) : null}
                    {store.address ? (
                      <div className="col-span-2">
                        <dt className="text-[10.5px] text-[var(--min-ink-3)]">详细地址</dt>
                        <dd className="mt-0.5 text-[var(--min-ink-2)]">{store.address}</dd>
                      </div>
                    ) : null}
                  </dl>

                  <div className="mt-3 flex items-center justify-end gap-2">
                    {canEditStore ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(store)}
                          className="min-h-[44px] flex-1 rounded-xl bg-[var(--min-pod-soft)] px-3 text-[13px] font-semibold text-[var(--min-ink)] transition-colors active:opacity-80"
                        >
                          编辑 / 查看全部字段
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteStore(store)}
                          className="min-h-[44px] min-w-[76px] rounded-xl bg-[var(--min-coral-soft)] px-3 text-[13px] font-semibold text-[var(--min-coral-ink)] transition-opacity active:opacity-80"
                        >
                          删除
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openViewModal(store)}
                        className="min-h-[44px] flex-1 rounded-xl bg-[var(--min-pod-soft)] px-3 text-[13px] font-semibold text-[var(--min-ink)] transition-colors active:opacity-80"
                      >
                        查看详情
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>

            {/* 桌面端横向台账表格（默认仅展示一般信息，有权限时可展开特殊信息列） */}
            <div className="hidden overflow-x-auto rounded-[10px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] md:block">
            <table
              className={`stores-ledger-table w-full border-separate border-spacing-0 text-left text-[12.5px] ${
                canSeeSpecial && showSpecialCols ? 'min-w-[1480px]' : 'min-w-[980px]'
              }`}
            >
              <thead>
                <tr className="bg-[var(--min-pod-soft)] text-[11px] font-semibold whitespace-nowrap text-[var(--min-ink-3)]">
                  <th className="sticky left-0 z-10 bg-[var(--min-pod-soft)] px-4 py-3 shadow-[1px_0_0_var(--min-frosted-border)]">
                    门店名称
                  </th>
                  <th className="px-3 py-3">门店状态</th>
                  <th className="px-3 py-3">省份</th>
                  <th className="px-3 py-3">城市</th>
                  <th className="px-3 py-3">详细地址</th>
                  <th className="px-3 py-3">归属仓库</th>
                  <th className="px-3 py-3">合作模式</th>
                  <th className="px-3 py-3">城市等级</th>
                  <th className="px-3 py-3">菜单定价</th>
                  <th className="px-3 py-3">开业时间</th>
                  <th className="px-3 py-3">商圈类型</th>
                  <th className="px-3 py-3">区域经理</th>
                  {canSeeSpecial && showSpecialCols ? (
                    <>
                      <th className="px-3 py-3 text-[var(--min-amber-ink)]">加盟商姓名</th>
                      <th className="px-3 py-3 text-[var(--min-amber-ink)]">联系方式</th>
                      <th className="px-3 py-3 text-[var(--min-amber-ink)]">邮箱</th>
                      <th className="px-3 py-3 text-[var(--min-amber-ink)]">签约时间</th>
                      <th className="px-3 py-3 text-[var(--min-amber-ink)]">合作期限</th>
                      <th className="px-3 py-3 text-[var(--min-amber-ink)]">合同金额</th>
                      <th className="px-3 py-3 text-[var(--min-amber-ink)]">保证金</th>
                      <th className="px-3 py-3 text-[var(--min-amber-ink)]">门店面积</th>
                      <th className="px-3 py-3 text-[var(--min-amber-ink)]">租金</th>
                      <th className="px-3 py-3 text-[var(--min-amber-ink)]">招商经理</th>
                      <th className="px-3 py-3 text-[var(--min-amber-ink)]">备注</th>
                    </>
                  ) : null}
                  <th className="sticky right-0 z-10 bg-[var(--min-pod-soft)] px-4 py-3 text-right shadow-[-1px_0_0_var(--min-frosted-border)]">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredStores.map((store) => (
                  <tr
                    key={store.id}
                    onClick={() =>
                      setSelectedStoreId((prev) => (prev === store.id ? null : store.id))
                    }
                    className={
                      selectedStoreId === store.id
                        ? 'group is-selected cursor-pointer'
                        : 'group cursor-pointer'
                    }
                  >
                    <td className="stores-ledger-sticky sticky left-0 z-10 px-3 py-3 font-semibold whitespace-nowrap text-[var(--min-ink)] shadow-[1px_0_0_var(--min-frosted-border)]">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="inline-flex shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <BouncyBookmarkButton
                            pinned={Boolean(store.pinned)}
                            onToggle={() => handleTogglePin(store)}
                          />
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            openViewModal(store)
                          }}
                          className="cursor-pointer text-left hover:text-[var(--min-blue-ink)] hover:underline"
                          title="点击只读查看门店详情"
                        >
                          {store.name}
                        </button>
                        {store.pinned ? (
                          <span className="rounded bg-[var(--min-blue-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--min-blue-ink)]">
                            提前
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <Badge variant={statusBadgeVariant(store.status)}>
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full ${statusDotClass(store.status)}`}
                        />
                        {store.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-[var(--min-ink-2)]">
                      {store.province || '—'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-[var(--min-ink-2)]">
                      {store.city || '—'}
                    </td>
                    <td className="max-w-[220px] truncate px-3 py-3 text-[var(--min-ink-2)]" title={store.address}>
                      {store.address || '—'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-[var(--min-ink)]">
                      {store.warehouse || '—'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {store.cooperationMode ? (
                        <Badge variant={modeBadgeVariant(store.cooperationMode)}>
                          {store.cooperationMode}
                        </Badge>
                      ) : (
                        <span className="text-[var(--min-ink-3)]">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-[var(--min-ink-2)]">
                      {store.cityTier || '—'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-[var(--min-ink-2)]">
                      {store.menuPricing || '—'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap tabular-nums text-[var(--min-ink-2)]">
                      {store.openedAt || '—'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-[var(--min-ink-2)]">
                      {store.bizCircleType || '—'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-[var(--min-ink)]">
                      {store.regionalManager || '—'}
                    </td>
                    {canSeeSpecial && showSpecialCols ? (
                      <>
                        <td className="px-3 py-3 whitespace-nowrap font-medium text-[var(--min-ink)]">
                          {store.franchiseeName || '—'}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap font-mono text-[12px] text-[var(--min-ink-2)]">
                          {store.phone || '—'}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-[var(--min-ink-2)]">
                          {store.email || '—'}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap tabular-nums text-[var(--min-ink-2)]">
                          {store.signDate || '—'}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-[var(--min-ink-2)]">
                          {store.coopTerm || '—'}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap tabular-nums text-[var(--min-ink-2)]">
                          {store.contractAmount || '—'}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap tabular-nums text-[var(--min-ink-2)]">
                          {store.deposit || '—'}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap tabular-nums text-[var(--min-ink-2)]">
                          {store.storeArea || '—'}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap tabular-nums text-[var(--min-ink-2)]">
                          {store.rent || '—'}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-[var(--min-ink-2)]">
                          {store.bizManager || '—'}
                        </td>
                        <td
                          className="max-w-[200px] truncate px-3 py-3 text-[var(--min-ink-3)]"
                          title={store.remark}
                        >
                          {store.remark || '—'}
                        </td>
                      </>
                    ) : null}
                    <td className="stores-ledger-sticky sticky right-0 z-10 px-4 py-3 text-right whitespace-nowrap shadow-[-1px_0_0_var(--min-frosted-border)]">
                      <div className="inline-flex items-center gap-2">
                        {canEditStore ? (
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                openEditModal(store)
                              }}
                              className="rounded-[6px] bg-[var(--min-pod-soft)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--min-ink)] transition-colors hover:bg-[var(--min-frosted-border)]"
                            >
                              编辑
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleDeleteStore(store)
                              }}
                              className="rounded-[6px] bg-[var(--min-coral-soft)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--min-coral-ink)] transition-opacity hover:opacity-85"
                            >
                              删除
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              openViewModal(store)
                            }}
                            className="rounded-[6px] bg-[var(--min-pod-soft)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--min-ink)] transition-colors hover:bg-[var(--min-frosted-border)]"
                          >
                            查看
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      {/* 新增 / 编辑门店弹窗（含省市级联选择） */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="store-form-title"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSaveStore}
            onClick={(e) => e.stopPropagation()}
            className="min-frosted-card max-h-[90vh] w-full max-w-3xl overflow-y-auto p-6 shadow-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--min-frosted-border)] pb-3">
              <div>
                <h2 id="store-form-title" className="text-[18px] font-bold text-[var(--min-ink)]">
                  {editingId ? form.name || editingStore?.name || '门店档案' : '新增门店档案'}
                </h2>
                <p className="mt-0.5 text-[11.5px] text-[var(--min-ink-3)]">
                  {isViewOnly
                    ? '只读查看模式 · 如需修改门店信息请由管理员点击「编辑」'
                    : '省市支持级联选择，保存后将同步更新全门店横向台账'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!editingId && !isViewOnly ? (
                  <button
                    type="button"
                    className="min-pill-btn border-blue-500/30 bg-blue-500/10 text-blue-600 hover:bg-blue-500/15 dark:text-blue-300"
                    onClick={() => {
                      setForm(buildDemoStoreForm())
                      toast('已一键填写测试门店信息，可直接保存', 'success')
                    }}
                  >
                    ✨ 一键填写
                  </button>
                ) : null}
                <span
                  className={`inline-flex items-center gap-1.5 rounded-[8px] border px-3 py-1 text-[12px] font-semibold ${statusPillActiveClass(form.status)}`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${statusDotClass(form.status)}`}
                  />
                  {form.status}
                </span>
                <button
                  type="button"
                  className="min-pill-btn"
                  onClick={() => {
                    const allOpen =
                      openSections.general && (!canSeeSpecial || openSections.special)
                    setOpenSections({
                      general: !allOpen,
                      special: canSeeSpecial ? !allOpen : false
                    })
                  }}
                >
                  {openSections.general && (!canSeeSpecial || openSections.special)
                    ? '全部收起'
                    : '全部展开'}
                </button>
                <button
                  type="button"
                  className="min-pill-btn"
                  onClick={() => setModalOpen(false)}
                >
                  关闭 ×
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {/* 折叠分区一：一般信息（所有人可见） */}
              <div className="rounded-xl border border-[var(--min-frosted-border)] bg-[var(--min-pod)]">
                <button
                  type="button"
                  onClick={() => setOpenSections((p) => ({ ...p, general: !p.general }))}
                  className={`flex w-full items-center justify-between gap-2 bg-[var(--min-pod-soft)] px-4 py-3 text-left transition hover:opacity-90 ${
                    openSections.general ? 'rounded-t-xl' : 'rounded-xl'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Ico name="store" size={14} className="text-[var(--min-blue-ink)]" />
                      <span className="text-[13px] font-bold text-[var(--min-ink)]">一般信息</span>
                      <span className="rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--min-blue-ink)]">
                        所有人可见
                      </span>
                    </div>
                    {!openSections.general ? (
                      <p className="mt-0.5 truncate text-[11px] text-[var(--min-ink-3)]">
                        {[
                          form.name || '未填店名',
                          form.openedAt,
                          form.menuPricing,
                          form.status,
                          form.province,
                          form.city
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    ) : null}
                  </div>
                  <span className="shrink-0 text-[11.5px] font-semibold text-[var(--min-ink-3)]">
                    {openSections.general ? '收起 ▲' : '展开 ▼'}
                  </span>
                </button>

                {openSections.general ? (
                  <fieldset
                    disabled={isViewOnly}
                    className={`m-0 grid gap-3.5 border-0 p-4 sm:grid-cols-2 lg:grid-cols-3${
                      isViewOnly ? ' pointer-events-none opacity-90' : ''
                    }`}
                  >
                    <label className="space-y-1 sm:col-span-2 lg:col-span-1">
                      <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                        门店名称 *
                      </span>
                      <input
                        type="text"
                        required
                        value={form.name}
                        onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                        placeholder="例如：昆明南屏街旗舰店"
                        className="h-9 w-full rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--min-ink-2)] focus:outline-none"
                      />
                    </label>

                    <div className="space-y-1">
                      <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                        开业时间
                      </span>
                      <HandoverDatePicker
                        format="iso"
                        placeholder="选择开业日期"
                        value={form.openedAt}
                        onChange={(val) => setForm((p) => ({ ...p, openedAt: val }))}
                      />
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                        菜单定价
                      </span>
                      <HandoverSelect
                        value={form.menuPricing}
                        options={MENU_PRICING_OPTIONS}
                        placeholder="请选择菜单定价"
                        onChange={(val) => setForm((p) => ({ ...p, menuPricing: val }))}
                      />
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                        门店状态
                      </span>
                      <HandoverSelect
                        value={form.status}
                        options={STORE_STATUSES}
                        onChange={(val) =>
                          setForm((p) => ({ ...p, status: val as StoreStatus }))
                        }
                      />
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                        省份（可选） *
                      </span>
                      <HandoverSelect
                        value={form.province}
                        options={PROVINCE_LIST}
                        placeholder="请选择省份"
                        onChange={handleFormProvinceChange}
                      />
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                        城市（可选） *
                      </span>
                      <HandoverSelect
                        value={form.city}
                        options={formCityOptions}
                        placeholder="请选择城市"
                        onChange={(val) => setForm((p) => ({ ...p, city: val }))}
                      />
                    </div>

                    <label className="space-y-1 sm:col-span-2 lg:col-span-3">
                      <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                        详细地址
                      </span>
                      <input
                        type="text"
                        value={form.address}
                        onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                        placeholder="请输入区县、街道及门牌号"
                        className="h-9 w-full rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--min-ink-2)] focus:outline-none"
                      />
                    </label>

                    <div className="space-y-1">
                      <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                        归属仓库
                      </span>
                      <HandoverSelect
                        value={form.warehouse}
                        options={WAREHOUSE_OPTIONS}
                        placeholder="请选择归属仓库"
                        onChange={(val) => setForm((p) => ({ ...p, warehouse: val }))}
                      />
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                        合作模式
                      </span>
                      <HandoverSelect
                        value={form.cooperationMode}
                        options={COOPERATION_MODES}
                        placeholder="请选择合作模式"
                        onChange={(val) =>
                          setForm((p) => ({ ...p, cooperationMode: val as CooperationMode | '' }))
                        }
                      />
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                        城市等级
                      </span>
                      <HandoverSelect
                        value={form.cityTier}
                        options={CITY_TIERS}
                        placeholder="请选择城市等级"
                        onChange={(val) =>
                          setForm((p) => ({ ...p, cityTier: val as CityTier | '' }))
                        }
                      />
                    </div>

                    <label className="space-y-1">
                      <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                        商圈类型
                      </span>
                      <input
                        type="text"
                        value={form.bizCircleType}
                        onChange={(e) => setForm((p) => ({ ...p, bizCircleType: e.target.value }))}
                        placeholder="例如：商业综合体 / 街铺"
                        className="h-9 w-full rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--min-ink-2)] focus:outline-none"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                        区域经理
                      </span>
                      <input
                        type="text"
                        list="stores-regional-manager-options"
                        value={form.regionalManager}
                        onChange={(e) => setForm((p) => ({ ...p, regionalManager: e.target.value }))}
                        placeholder="请输入区域经理姓名"
                        className="h-9 w-full rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--min-ink-2)] focus:outline-none"
                      />
                      <datalist id="stores-regional-manager-options">
                        {regionalManagerOptions.map((name) => (
                          <option key={name} value={name} />
                        ))}
                      </datalist>
                    </label>
                  </fieldset>
                ) : null}
              </div>

              {/* 折叠分区二：特殊信息（可设置部分人不可见） */}
              <div className="rounded-xl border border-[var(--min-frosted-border)] bg-[var(--min-pod)]">
                <button
                  type="button"
                  disabled={!canSeeSpecial}
                  onClick={() => {
                    if (!canSeeSpecial) return
                    setOpenSections((p) => ({ ...p, special: !p.special }))
                  }}
                  className={`flex w-full items-center justify-between gap-2 bg-[var(--min-pod-soft)] px-4 py-3 text-left transition ${
                    openSections.special ? 'rounded-t-xl' : 'rounded-xl'
                  } ${canSeeSpecial ? 'hover:opacity-90' : 'cursor-not-allowed opacity-70'}`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Ico name="lock" size={14} className="text-[var(--min-amber-ink)]" />
                    <span className="text-[13px] font-bold text-[var(--min-ink)]">
                      特殊信息
                    </span>
                    <span className="rounded-full bg-[var(--min-amber-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--min-amber-ink)]">
                      {canSeeSpecial ? '受控可见' : '无权限查看'}
                    </span>
                  </div>
                  <span className="shrink-0 text-[11.5px] font-semibold text-[var(--min-ink-3)]">
                    {!canSeeSpecial ? '已隐藏' : openSections.special ? '收起 ▲' : '展开 ▼'}
                  </span>
                </button>

                {!canSeeSpecial ? (
                  <div className="px-4 py-3 text-[11.5px] text-[var(--min-ink-3)]">
                    当前账号未被授权查看加盟商联系方式、合同金额、租金等特殊信息（由总管理员在「特殊信息可见设置」中控制）。
                  </div>
                ) : openSections.special ? (
                  <fieldset
                    disabled={isViewOnly}
                    className={`m-0 grid gap-3.5 border-0 p-4 sm:grid-cols-2 lg:grid-cols-3${
                      isViewOnly ? ' pointer-events-none opacity-90' : ''
                    }`}
                  >
              <label className="space-y-1">
                <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                  加盟商姓名
                </span>
                <input
                  type="text"
                  value={form.franchiseeName}
                  onChange={(e) => setForm((p) => ({ ...p, franchiseeName: e.target.value }))}
                  placeholder="请输入加盟商姓名"
                  className="h-9 w-full rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--min-ink-2)] focus:outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                  联系方式
                </span>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="请输入手机号或座机"
                  className="h-9 w-full rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--min-ink-2)] focus:outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                  邮箱
                </span>
                <input
                  type="text"
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="请输入联系邮箱"
                  className="h-9 w-full rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--min-ink-2)] focus:outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                  签约时间
                </span>
                <input
                  type="text"
                  value={form.signDate}
                  onChange={(e) => setForm((p) => ({ ...p, signDate: e.target.value }))}
                  placeholder="例如：2026.12.02"
                  className="h-9 w-full rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--min-ink-2)] focus:outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                  合作期限
                </span>
                <input
                  type="text"
                  value={form.coopTerm}
                  onChange={(e) => setForm((p) => ({ ...p, coopTerm: e.target.value }))}
                  placeholder="例如：2026.12.02 至 2029.12.02"
                  className="h-9 w-full rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--min-ink-2)] focus:outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                  合同金额
                </span>
                <input
                  type="text"
                  value={form.contractAmount}
                  onChange={(e) => setForm((p) => ({ ...p, contractAmount: e.target.value }))}
                  placeholder="请输入合同金额"
                  className="h-9 w-full rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--min-ink-2)] focus:outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                  保证金
                </span>
                <input
                  type="text"
                  value={form.deposit}
                  onChange={(e) => setForm((p) => ({ ...p, deposit: e.target.value }))}
                  placeholder="请输入保证金"
                  className="h-9 w-full rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--min-ink-2)] focus:outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                  门店面积
                </span>
                <input
                  type="text"
                  value={form.storeArea}
                  onChange={(e) => setForm((p) => ({ ...p, storeArea: e.target.value }))}
                  placeholder="例如：85㎡"
                  className="h-9 w-full rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--min-ink-2)] focus:outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                  租金
                </span>
                <input
                  type="text"
                  value={form.rent}
                  onChange={(e) => setForm((p) => ({ ...p, rent: e.target.value }))}
                  placeholder="请输入门店租金"
                  className="h-9 w-full rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--min-ink-2)] focus:outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                  招商经理
                </span>
                <input
                  type="text"
                  value={form.bizManager}
                  onChange={(e) => setForm((p) => ({ ...p, bizManager: e.target.value }))}
                  placeholder="请输入招商经理姓名"
                  className="h-9 w-full rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--min-ink-2)] focus:outline-none"
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                  备注
                </span>
                <input
                  type="text"
                  value={form.remark}
                  onChange={(e) => setForm((p) => ({ ...p, remark: e.target.value }))}
                  placeholder="可填写门店特殊情况或补充说明"
                  className="h-9 w-full rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--min-ink-2)] focus:outline-none"
                />
              </label>
                  </fieldset>
                ) : null}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2 border-t border-[var(--min-frosted-border)] pt-4">
              {isViewOnly ? (
                <>
                  <button
                    type="button"
                    className="min-pill-btn"
                    onClick={() => setModalOpen(false)}
                  >
                    关闭
                  </button>
                  {canEditStore ? (
                    <button
                      type="button"
                      onClick={() => setModalMode('edit')}
                      className="rounded-[8px] bg-[var(--min-black)] px-5 py-1.5 text-[12px] font-semibold text-[var(--min-black-ink)] transition-opacity hover:opacity-90"
                    >
                      进入编辑
                    </button>
                  ) : null}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="min-pill-btn"
                    onClick={() => setModalOpen(false)}
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="rounded-[8px] bg-[var(--min-black)] px-5 py-1.5 text-[12px] font-semibold text-[var(--min-black-ink)] transition-opacity hover:opacity-90"
                  >
                    {editingId ? '保存修改' : '确认新增'}
                  </button>
                </>
              )}
            </div>
          </form>
        </div>
      ) : null}

      {/* 特殊信息可见范围配置弹窗（仅总管理员可见） */}
      {policyModalOpen && isRootAdmin ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="特殊信息可见范围设置"
          onClick={() => setPolicyModalOpen(false)}
        >
          <div
            className="min-frosted-card max-h-[85vh] w-full max-w-md space-y-4 overflow-y-auto p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--min-frosted-border)] pb-3">
              <div>
                <h2 className="text-[16px] font-bold text-[var(--min-ink)]">特殊信息可见设置</h2>
                <p className="mt-0.5 text-[11.5px] text-[var(--min-ink-3)]">
                  控制加盟商、联系方式、合同金额、租金等特殊信息的可见人员
                </p>
              </div>
              <button
                type="button"
                className="min-pill-btn"
                onClick={() => setPolicyModalOpen(false)}
              >
                关闭 ×
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between rounded-xl bg-[var(--min-pod-soft)] px-3.5 py-2.5 text-[12.5px]">
                <span className="font-semibold text-[var(--min-ink)]">总管理员（默认始终可见）</span>
                <span className="text-[11px] font-semibold text-[var(--min-mint-ink)]">已开启</span>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl bg-[var(--min-pod-soft)] px-3.5 py-2.5 text-[12.5px]">
                <span className="font-medium text-[var(--min-ink)]">允许「部门管理员」查看特殊信息</span>
                <input
                  type="checkbox"
                  checked={specialPolicy.allowDeptAdmin}
                  onChange={(e) => {
                    const next = { ...specialPolicy, allowDeptAdmin: e.target.checked }
                    setSpecialPolicy(next)
                    saveSpecialPolicy(next)
                  }}
                  className="h-4 w-4 accent-[var(--min-black)]"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded-xl bg-[var(--min-pod-soft)] px-3.5 py-2.5 text-[12.5px]">
                <span className="font-medium text-[var(--min-ink)]">允许「普通员工」查看特殊信息</span>
                <input
                  type="checkbox"
                  checked={specialPolicy.allowStaff}
                  onChange={(e) => {
                    const next = { ...specialPolicy, allowStaff: e.target.checked }
                    setSpecialPolicy(next)
                    saveSpecialPolicy(next)
                  }}
                  className="h-4 w-4 accent-[var(--min-black)]"
                />
              </label>
            </div>

            <div className="space-y-2">
              <div className="text-[12px] font-bold text-[var(--min-ink)]">
                单独屏蔽指定账号（勾选后该账号不可见特殊信息）
              </div>
              <div className="max-h-[200px] space-y-1.5 overflow-y-auto rounded-xl border border-[var(--min-frosted-border)] p-2">
                {listAccounts()
                  .filter((acc) => acc.role !== 'admin')
                  .map((acc) => {
                    const blocked = specialPolicy.blockedUsernames.includes(acc.username)
                    return (
                      <label
                        key={acc.username}
                        className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-[12px] hover:bg-[var(--min-pod-soft)]"
                      >
                        <span className="text-[var(--min-ink)]">
                          {acc.displayName}{' '}
                          <span className="text-[11px] text-[var(--min-ink-3)]">
                            ({roleLabel(acc.role)})
                          </span>
                        </span>
                        <input
                          type="checkbox"
                          checked={blocked}
                          onChange={(e) => {
                            const nextBlocked = e.target.checked
                              ? [...specialPolicy.blockedUsernames, acc.username]
                              : specialPolicy.blockedUsernames.filter((u) => u !== acc.username)
                            const next = { ...specialPolicy, blockedUsernames: nextBlocked }
                            setSpecialPolicy(next)
                            saveSpecialPolicy(next)
                          }}
                          className="h-4 w-4 accent-[var(--min-coral)]"
                        />
                      </label>
                    )
                  })}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                className="min-pill-btn is-primary"
                onClick={() => {
                  toast('特殊信息可见规则已保存', 'success')
                  setPolicyModalOpen(false)
                }}
              >
                完成
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <ConfirmDialog
        open={Boolean(pendingDeleteStore)}
        title="确认移除门店"
        description={
          pendingDeleteStore ? (
            <>
              确定移除门店「
              <span className="font-semibold text-[var(--ink)]">{pendingDeleteStore.name}</span>
              」吗？此操作不可撤销。
            </>
          ) : null
        }
        confirmText="确认移除"
        cancelText="取消"
        tone="danger"
        onConfirm={confirmDeleteStore}
        onCancel={() => setPendingDeleteStore(null)}
      />
    </div>
  )
}

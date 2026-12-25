import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import BouncyBookmarkButton from '@/components/BouncyBookmarkButton'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { HandoverDatePicker, HandoverSelect } from '@/components/HandoverPickers'
import {
  resetKefuStoreTasks,
  useKefuStoreProgress
} from '@/components/KefuStoreTaskBoard'
import StoreLocationPickerModal from '@/components/StoreLocationPickerModal'
import Ico from '@/components/Ico'
import { Badge } from '@/components/ui/badge'
import {
  addStoreRecord,
  CITY_TIERS,
  COOPERATION_MODES,
  deleteStoreRecord,
  MENU_PRICING_OPTIONS,
  notifyRegionalManagerForNewStore,
  PROVINCE_CITIES,
  PROVINCE_LIST,
  STORE_STATUSES,
  syncPushedDrawingsFromCases,
  toggleStorePin,
  updateStoreRecord,
  useStoresStore,
  WAREHOUSE_OPTIONS,
  type CityTier,
  type CooperationMode,
  type StoreRecord,
  type StoreStatus,
  type StoreTrainingResult
} from '@/data/stores'
import { openOrDownloadDrawingFile, saveDrawingFile } from '@/data/drawing-files'
import { toast } from '@/lib/toast'
import { useIsMobileViewport } from '@/lib/viewport'
import {
  findRegionalManagerByProvince,
  getSession,
  listAccounts,
  listRegionAdminAccounts,
  roleLabel,
  subscribeAccountsChanged,
  type Session
} from '@/utils/auth'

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

function countStoreDrawings(d?: StoreRecord['drawings'] | StoreFormState): number {
  if (!d) return 0
  return [d.constructionFile, d.floorplanFile, d.renderingFile, d.renderingLink].filter(
    (v) => typeof v === 'string' && v.trim() !== ''
  ).length
}

function trainingResultBadgeClass(result: StoreTrainingResult): string {
  if (result === '通过') {
    return 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
  }
  if (result === '补考通过') {
    return 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
  }
  return 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
}

type ModeFilter = 'all' | CooperationMode
type TierFilter = 'all' | CityTier
type StatusFilter = 'all' | StoreStatus

interface StoreFormState {
  name: string
  status: StoreStatus
  province: string
  city: string
  district: string
  town: string
  address: string
  checkInAddress: string
  lat?: number
  lng?: number
  checkInRadius: number
  warehouse: string
  cooperationMode: CooperationMode | ''
  cityTier: CityTier | ''
  menuPricing: string
  marketingActivity: string
  managementFee: string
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
  constructionFile: string
  floorplanFile: string
  renderingFile: string
  renderingLink: string
  drawingDate: string
  drawingPushedBy: string
  drawingPushedAt: string
  drawingSourceCaseId: string
}

function createEmptyForm(): StoreFormState {
  const defaultProvince = PROVINCE_LIST[0] ?? '云南省'
  const defaultCity = PROVINCE_CITIES[defaultProvince]?.[0] ?? '昆明市'
  return {
    name: '',
    status: '营业中',
    province: defaultProvince,
    city: defaultCity,
    district: '',
    town: '',
    address: '',
    checkInAddress: '',
    lat: undefined,
    lng: undefined,
    checkInRadius: 1000,
    warehouse: WAREHOUSE_OPTIONS[0] ?? '广州仓',
    cooperationMode: '单店',
    cityTier: '二线',
    menuPricing: MENU_PRICING_OPTIONS[0] ?? '新一线',
    marketingActivity: '',
    managementFee: '',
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
    remark: '',
    constructionFile: '',
    floorplanFile: '',
    renderingFile: '',
    renderingLink: '',
    drawingDate: '',
    drawingPushedBy: '',
    drawingPushedAt: '',
    drawingSourceCaseId: ''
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
  const regionAdmins = listRegionAdminAccounts()
  const pickedRegionAdmin =
    regionAdmins.length > 0
      ? regionAdmins[Math.floor(Math.random() * regionAdmins.length)]?.displayName ?? ''
      : getSession()?.displayName ?? '系统管理员'
  return {
    ...createEmptyForm(),
    name: `${city.replace(/市$/, '')}${pick.mall}`,
    status: '筹备中',
    province,
    city,
    address: pick.addr,
    warehouse: WAREHOUSE_OPTIONS[Math.floor(Math.random() * WAREHOUSE_OPTIONS.length)] ?? '广州仓',
    cooperationMode: '单店',
    cityTier: pick.tier,
    menuPricing: MENU_PRICING_OPTIONS[0] ?? '新一线',
    marketingActivity: '开业满 38 减 8 + 收藏打卡赠饮',
    managementFee: '3%',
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
    regionalManager: pickedRegionAdmin,
    remark: '测试一键生成门店'
  }
}

function formFromRecord(record: StoreRecord): StoreFormState {
  return {
    name: record.name,
    status: record.status ?? '营业中',
    province: record.province,
    city: record.city,
    district: record.district ?? '',
    town: record.town ?? '',
    address: record.address,
    checkInAddress: record.checkInAddress ?? '',
    lat: record.lat,
    lng: record.lng,
    checkInRadius: record.checkInRadius ?? 1000,
    warehouse: record.warehouse,
    cooperationMode: record.cooperationMode,
    cityTier: record.cityTier,
    menuPricing: record.menuPricing,
    marketingActivity: record.marketingActivity,
    managementFee: record.managementFee.replace(/元\/天(?:\/店)?$/, ''),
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
    regionalManager: record.regionalManager === '-' ? '' : record.regionalManager,
    remark: record.remark,
    constructionFile: record.drawings?.constructionFile ?? '',
    floorplanFile: record.drawings?.floorplanFile ?? '',
    renderingFile: record.drawings?.renderingFile ?? '',
    renderingLink: record.drawings?.renderingLink ?? '',
    drawingDate: record.drawings?.drawingDate ?? '',
    drawingPushedBy: record.drawings?.pushedBy ?? '',
    drawingPushedAt: record.drawings?.pushedAt ?? '',
    drawingSourceCaseId: record.drawings?.sourceCaseId ?? ''
  }
}

function modeBadgeVariant(mode: CooperationMode): 'sky' | 'lavender' {
  return mode === '单店' ? 'sky' : 'lavender'
}

function statusBadgeVariant(status: StoreStatus): 'mint' | 'lemon' | 'peach' | 'sakura' {
  if (status === '营业中') return 'mint'
  if (status === '筹备中') return 'lemon'
  if (status === '异常') return 'peach'
  return 'sakura'
}

function statusPillActiveClass(status: StoreStatus): string {
  if (status === '营业中') {
    return 'border-[var(--candy-mint-ink)]/35 bg-[var(--candy-mint)] text-[var(--candy-mint-ink)]'
  }
  if (status === '筹备中') {
    return 'border-[var(--candy-lemon-ink)]/35 bg-[var(--candy-lemon)] text-[var(--candy-lemon-ink)]'
  }
  if (status === '异常') {
    return 'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300'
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
  const [locationPickerOpen, setLocationPickerOpen] = useState(false)
  const canSeeSpecial = canViewSpecialInfo(session, specialPolicy)
  const [showSpecialCols, setShowSpecialCols] = useState(false)
  const [openSections, setOpenSections] = useState<{
    general: boolean
    location: boolean
    drawings: boolean
    training: boolean
    special: boolean
  }>({ general: true, location: true, drawings: false, training: false, special: false })
  const [accountsVersion, setAccountsVersion] = useState(0)

  useEffect(() => subscribeAccountsChanged(() => setAccountsVersion((v) => v + 1)), [])

  const regionAdminAccounts = useMemo(() => listRegionAdminAccounts(), [accountsVersion])

  const [query, setQuery] = useState('')
  const [provinceFilter, setProvinceFilter] = useState<string>('all')
  const [cityFilter, setCityFilter] = useState<string>('all')
  const [modeFilter, setModeFilter] = useState<ModeFilter>('all')
  const [tierFilter, setTierFilter] = useState<TierFilter>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [regionalManagerFilter, setRegionalManagerFilter] = useState<string>('all')
  const [pinnedOnly, setPinnedOnly] = useState(false)
  const [ledgerMode, setLedgerMode] = useState<'normal' | 'abnormal' | 'closed'>('normal')
  const isMobileViewport = useIsMobileViewport()
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)
  const activeDropdownFilterCount = [
    provinceFilter !== 'all',
    cityFilter !== 'all',
    modeFilter !== 'all',
    tierFilter !== 'all',
    statusFilter !== 'all',
    regionalManagerFilter !== 'all'
  ].filter(Boolean).length

  const [modalOpen, setModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('view')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<StoreFormState>(createEmptyForm)
  const [initialFormSnapshot, setInitialFormSnapshot] = useState<string>('')
  const [pendingDeleteStore, setPendingDeleteStore] = useState<StoreRecord | null>(null)
  const isViewOnly = modalMode === 'view'
  const isFormDirty = useMemo(
    () => !editingId || JSON.stringify(form) !== initialFormSnapshot,
    [editingId, form, initialFormSnapshot]
  )

  const regionalManagerSelectOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string }> = regionAdminAccounts.map((acc) => ({
      value: acc.displayName,
      label: acc.displayName
    }))
    const current = form.regionalManager.trim()
    if (
      current &&
      current !== '-' &&
      !regionAdminAccounts.some((acc) => acc.displayName === current)
    ) {
      opts.push({
        value: current,
        label: `${current}（原记录 · 非当前区域管理）`
      })
    }
    return opts
  }, [regionAdminAccounts, form.regionalManager])
  const editingStore = useMemo(
    () => (editingId ? stores.find((s) => s.id === editingId) ?? null : null),
    [editingId, stores]
  )
  const kefuProgress = useKefuStoreProgress(
    editingStore && form.status === '筹备中' ? editingStore : null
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
    // 顶部概览仅统计开业（营业中）与筹备中门店，不包含闭店
    const activeStores = stores.filter((s) => s.status === '营业中' || s.status === '筹备中')
    const total = activeStores.length
    const singleCount = activeStores.filter((s) => s.cooperationMode === '单店').length
    const agencyCount = activeStores.filter((s) => s.cooperationMode === '代理').length
    const preparingCount = activeStores.filter((s) => s.status === '筹备中').length
    const provinceCount = new Set(activeStores.map((s) => s.province).filter(Boolean)).size
    return { total, singleCount, agencyCount, preparingCount, provinceCount }
  }, [stores])

  const pinnedCount = useMemo(
    () =>
      stores.filter((s) => s.pinned && (s.status === '营业中' || s.status === '筹备中')).length,
    [stores]
  )
  const abnormalCount = useMemo(
    () => stores.filter((s) => s.status === '异常').length,
    [stores]
  )
  const closedCount = useMemo(
    () => stores.filter((s) => s.status === '闭店').length,
    [stores]
  )

  const filteredStores = useMemo(() => {
    const q = query.trim().toLowerCase()
    const matched = stores.filter((s) => {
      // 常规台账仅显示营业中与筹备中；异常与闭店分别在专属入口查看
      if (ledgerMode === 'normal') {
        if (s.status !== '营业中' && s.status !== '筹备中') return false
        if (pinnedOnly && !s.pinned) return false
        if (statusFilter !== 'all' && s.status !== statusFilter) return false
      } else if (ledgerMode === 'abnormal') {
        if (s.status !== '异常') return false
      } else if (ledgerMode === 'closed') {
        if (s.status !== '闭店') return false
      }
      if (provinceFilter !== 'all' && s.province !== provinceFilter) return false
      if (cityFilter !== 'all' && s.city !== cityFilter) return false
      if (modeFilter !== 'all' && s.cooperationMode !== modeFilter) return false
      if (tierFilter !== 'all' && s.cityTier !== tierFilter) return false
      if (regionalManagerFilter !== 'all' && s.regionalManager !== regionalManagerFilter) {
        return false
      }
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
  }, [
    stores,
    ledgerMode,
    pinnedOnly,
    query,
    provinceFilter,
    cityFilter,
    modeFilter,
    tierFilter,
    statusFilter,
    regionalManagerFilter
  ])

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState<number>(20)

  const totalPages = Math.max(1, Math.ceil(filteredStores.length / pageSize))
  const safePage = Math.min(page, totalPages)

  useEffect(() => {
    setPage(1)
  }, [
    pinnedOnly,
    query,
    provinceFilter,
    cityFilter,
    modeFilter,
    tierFilter,
    statusFilter,
    regionalManagerFilter,
    pageSize
  ])

  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const pagedStores = useMemo(
    () => filteredStores.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredStores, safePage, pageSize]
  )

  const pageNumbers = useMemo(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1)
    }
    const items: Array<number | 'ellipsis'> = [1]
    const left = Math.max(2, safePage - 1)
    const right = Math.min(totalPages - 1, safePage + 1)
    if (left > 2) items.push('ellipsis')
    for (let p = left; p <= right; p += 1) items.push(p)
    if (right < totalPages - 1) items.push('ellipsis')
    items.push(totalPages)
    return items
  }, [safePage, totalPages])

  const hasFilters =
    pinnedOnly ||
    ledgerMode !== 'normal' ||
    query.trim() !== '' ||
    provinceFilter !== 'all' ||
    cityFilter !== 'all' ||
    modeFilter !== 'all' ||
    tierFilter !== 'all' ||
    statusFilter !== 'all' ||
    regionalManagerFilter !== 'all'

  function resetFilters(): void {
    setPinnedOnly(false)
    setLedgerMode('normal')
    setQuery('')
    setProvinceFilter('all')
    setCityFilter('all')
    setModeFilter('all')
    setTierFilter('all')
    setStatusFilter('all')
    setRegionalManagerFilter('all')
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
    const empty = createEmptyForm()
    const matchedByProvince = findRegionalManagerByProvince(empty.province)?.displayName ?? ''
    const nextForm: StoreFormState = {
      ...empty,
      regionalManager: matchedByProvince || regionAdminAccounts[0]?.displayName || ''
    }
    setForm(nextForm)
    setInitialFormSnapshot(JSON.stringify(nextForm))
    setModalMode('create')
    setOpenSections({ general: true, location: true, drawings: false, training: false, special: false })
    setModalOpen(true)
  }

  function openViewModal(record: StoreRecord): void {
    setEditingId(record.id)
    const nextForm = formFromRecord(record)
    setForm(nextForm)
    setInitialFormSnapshot(JSON.stringify(nextForm))
    setModalMode('view')
    setOpenSections({ general: true, location: true, drawings: false, training: false, special: false })
    setModalOpen(true)
  }

  function openEditModal(record: StoreRecord): void {
    if (!canEditStore) {
      openViewModal(record)
      return
    }
    setEditingId(record.id)
    const nextForm = formFromRecord(record)
    setForm(nextForm)
    setInitialFormSnapshot(JSON.stringify(nextForm))
    setModalMode('edit')
    setOpenSections({ general: true, location: true, drawings: false, training: false, special: false })
    setModalOpen(true)
  }

  function openStoreModal(record: StoreRecord): void {
    openViewModal(record)
  }

  /* 挂载时自动将营建空间设计部已推送的图纸同步至对应门店 */
  useEffect(() => {
    syncPushedDrawingsFromCases()
  }, [])

  /* 从通知跳转携带 ?editStore=... 时，自动打开对应门店弹窗（图纸推送展开图纸区，门店分配展开基础信息区） */
  useEffect(() => {
    const editStoreId = searchParams.get('editStore')
    if (!editStoreId) return
    const target = stores.find((s) => s.id === editStoreId)
    if (!target) return
    const focusGeneral = searchParams.get('focus') === 'general'
    setEditingId(target.id)
    const nextForm = formFromRecord(target)
    setForm(nextForm)
    setInitialFormSnapshot(JSON.stringify(nextForm))
    setModalMode(canEditStore ? 'edit' : 'view')
    setOpenSections(
      focusGeneral
        ? { general: true, location: true, drawings: false, training: false, special: false }
        : { general: false, location: false, drawings: true, training: false, special: false }
    )
    setModalOpen(true)
    const next = new URLSearchParams(searchParams)
    next.delete('editStore')
    next.delete('focus')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams, stores])

  function handleFormProvinceChange(nextProvince: string): void {
    const cities = PROVINCE_CITIES[nextProvince] ?? []
    const matchedManager = !editingId
      ? findRegionalManagerByProvince(nextProvince)?.displayName
      : undefined
    setForm((prev) => ({
      ...prev,
      province: nextProvince,
      city: cities[0] ?? '',
      regionalManager: matchedManager ?? prev.regionalManager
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
    if (
      regionAdminAccounts.length > 0 &&
      (!form.regionalManager.trim() || form.regionalManager.trim() === '-')
    ) {
      toast('请选择区域管理', 'warning')
      return
    }
    if (canSeeSpecial && !editingId && !form.franchiseeName.trim()) {
      setOpenSections((prev) => ({ ...prev, special: true }))
      toast('请在「特殊信息」中填写加盟商姓名', 'warning')
      return
    }

    const existing = editingId ? stores.find((s) => s.id === editingId) : undefined

    const feeRaw = form.managementFee.trim()
    const formattedFee = !feeRaw
      ? ''
      : /元\/天$/.test(feeRaw)
        ? `${feeRaw}/店`
        : /(?:元\/|%|\/天|\/月|\/年)/.test(feeRaw)
          ? feeRaw
          : `${feeRaw}元/天/店`

    const payload: Omit<StoreRecord, 'id'> = {
      name: form.name.trim(),
      status: form.status,
      province: form.province,
      city: form.city,
      district: form.district || undefined,
      town: form.town || undefined,
      address: form.address.trim() || '-',
      checkInAddress: form.checkInAddress.trim() || undefined,
      lat: form.lat,
      lng: form.lng,
      checkInRadius: 1000,
      warehouse: form.warehouse.trim() || '-',
      cooperationMode: form.cooperationMode,
      cityTier: form.cityTier,
      menuPricing: form.menuPricing.trim() || '-',
      marketingActivity: form.marketingActivity.trim() || '暂无活动',
      managementFee: formattedFee || '-',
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
      regionalManager: form.regionalManager.trim() || '待分配',
      remark: form.remark.trim() || '-',
      drawings:
        form.constructionFile.trim() ||
        form.floorplanFile.trim() ||
        form.renderingFile.trim() ||
        form.renderingLink.trim() ||
        form.drawingDate.trim()
          ? {
              constructionFile: form.constructionFile.trim() || undefined,
              floorplanFile: form.floorplanFile.trim() || undefined,
              renderingFile: form.renderingFile.trim() || undefined,
              renderingLink: form.renderingLink.trim() || undefined,
              drawingDate: form.drawingDate.trim() || undefined,
              pushedBy: form.drawingPushedBy || undefined,
              pushedAt: form.drawingPushedAt || undefined,
              sourceCaseId: form.drawingSourceCaseId || undefined
            }
          : undefined,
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
      const created = addStoreRecord(payload)
      const notifiedManager = notifyRegionalManagerForNewStore(created)
      toast(
        notifiedManager
          ? `已新增门店「${created.name}」，并已分配并推送给区域经理「${notifiedManager}」`
          : `已新增门店「${created.name}」`,
        'success'
      )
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
    <div className={isMobileViewport ? 'mx-auto w-full max-w-2xl space-y-4 px-4 pt-4 pb-8' : 'space-y-5'}>
      {/* 页头：标题与操作 */}
      <header className="flex flex-col items-start gap-3 px-1 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-4">
        <div>
          <h1 className={isMobileViewport ? 'text-[22px] font-bold tracking-[-0.03em] text-[var(--min-ink)]' : 'text-[28px] font-bold tracking-[-0.03em] text-[var(--min-ink)]'}>
            全门店管理
          </h1>
          <p className="mt-1 text-[12.5px] text-[var(--min-ink-2)]">
            共 {summary.total} 家开业与筹备门店 · 覆盖 {summary.provinceCount} 个省市
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canSeeSpecial && !isMobileViewport ? (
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
              <span>{isMobileViewport ? '可见设置' : '特殊信息可见设置'}</span>
            </button>
          ) : null}
          {canEditStore ? (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--min-black)] px-4 py-1.5 text-[12px] font-semibold text-[var(--min-black-ink)] transition-opacity hover:opacity-90 active:scale-95"
            >
              + 新增门店
            </button>
          ) : null}
        </div>
      </header>

      {/* 核心指标概览 */}
      {isMobileViewport ? (
        <section className="grid grid-cols-4 divide-x divide-black/[0.06] rounded-[22px] bg-[var(--surface)] py-3.5 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.08)] dark:divide-white/[0.06] dark:bg-[#1a1a1d]">
          <div className="px-2 text-center">
            <b className="block text-[20px] font-bold leading-none tracking-tight tabular-nums text-[var(--min-ink)]">
              {summary.total}
            </b>
            <span className="mt-1.5 block text-[10.5px] text-[var(--min-ink-3)]">全部</span>
          </div>
          <div className="px-2 text-center">
            <b className="block text-[20px] font-bold leading-none tracking-tight tabular-nums text-[var(--min-ink)]">
              {summary.singleCount}
            </b>
            <span className="mt-1.5 block text-[10.5px] text-[var(--min-ink-3)]">单店</span>
          </div>
          <div className="px-2 text-center">
            <b className="block text-[20px] font-bold leading-none tracking-tight tabular-nums text-[var(--min-ink)]">
              {summary.agencyCount}
            </b>
            <span className="mt-1.5 block text-[10.5px] text-[var(--min-ink-3)]">代理</span>
          </div>
          <div className="px-2 text-center">
            <b className="block text-[20px] font-bold leading-none tracking-tight tabular-nums text-[var(--min-ink)]">
              {summary.preparingCount}
            </b>
            <span className="mt-1.5 block text-[10.5px] text-[var(--min-ink-3)]">筹备</span>
          </div>
        </section>
      ) : (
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
            <span className="text-[11px] font-semibold text-[var(--min-ink-3)]">筹备门店</span>
            <div className="mt-2 flex items-baseline gap-2">
              <b className="text-[28px] font-bold tracking-tight tabular-nums text-[var(--min-ink)]">
                {summary.preparingCount}
              </b>
              <span className="rounded-full bg-[var(--min-lemon-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-lemon-ink)]">
                筹建推进
              </span>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* 门店筛选与横向台账 */}
      <section className={isMobileViewport ? 'space-y-3' : 'min-frosted-card p-6'}>
        {isMobileViewport ? (
          <div className="space-y-2.5">
            {/* 移动端搜索 + 筛选开关 */}
            <div className="flex items-center gap-2">
              <label className="relative flex min-w-0 flex-1 items-center">
                <Ico
                  name="search"
                  size={15}
                  className="pointer-events-none absolute left-3.5 text-[var(--min-ink-3)]"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索店名、地址、加盟商…"
                  className="h-10 w-full rounded-2xl bg-[var(--surface)] pl-9 pr-3 text-[13.5px] text-[var(--min-ink)] shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)] outline-none placeholder:text-[var(--min-ink-3)] dark:bg-[#1C222D]"
                />
              </label>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-2xl px-3.5 text-[12.5px] font-semibold shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)] transition-all active:scale-95 ${
                  mobileFiltersOpen || activeDropdownFilterCount > 0
                    ? 'bg-[var(--primary)] text-white'
                    : 'bg-[var(--surface)] text-[var(--min-ink)] dark:bg-[#1C222D]'
                }`}
              >
                <Ico name="sliders" size={14} />
                <span>筛选</span>
                {activeDropdownFilterCount > 0 ? (
                  <span className="rounded-full bg-white/25 px-1.5 py-0.5 text-[10px] leading-none tabular-nums">
                    {activeDropdownFilterCount}
                  </span>
                ) : null}
              </button>
            </div>

            {/* 移动端横向模式胶囊 */}
            <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={() => {
                  setLedgerMode('normal')
                  setPinnedOnly(false)
                }}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-all active:scale-95 ${
                  ledgerMode === 'normal' && !pinnedOnly
                    ? 'bg-[var(--primary)] text-white shadow-sm'
                    : 'bg-[var(--surface)] text-[var(--min-ink-2)] dark:bg-white/[0.07]'
                }`}
              >
                全部 {summary.total}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLedgerMode('normal')
                  setPinnedOnly((prev) => (ledgerMode === 'normal' ? !prev : true))
                }}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-all active:scale-95 ${
                  pinnedOnly && ledgerMode === 'normal'
                    ? 'bg-[var(--min-blue)] text-white shadow-sm'
                    : 'bg-[var(--surface)] text-[var(--min-ink-2)] dark:bg-white/[0.07]'
                }`}
              >
                已标注 {pinnedCount}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPinnedOnly(false)
                  setStatusFilter('all')
                  setLedgerMode((prev) => (prev === 'abnormal' ? 'normal' : 'abnormal'))
                }}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-all active:scale-95 ${
                  ledgerMode === 'abnormal'
                    ? 'bg-amber-500 text-white shadow-sm'
                    : 'bg-[var(--surface)] text-[var(--min-ink-2)] dark:bg-white/[0.07]'
                }`}
              >
                异常 {abnormalCount}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPinnedOnly(false)
                  setStatusFilter('all')
                  setLedgerMode((prev) => (prev === 'closed' ? 'normal' : 'closed'))
                }}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-all active:scale-95 ${
                  ledgerMode === 'closed'
                    ? 'bg-rose-500 text-white shadow-sm'
                    : 'bg-[var(--surface)] text-[var(--min-ink-2)] dark:bg-white/[0.07]'
                }`}
              >
                闭店 {closedCount}
              </button>
              {hasFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="shrink-0 rounded-full bg-black/[0.06] px-3 py-1.5 text-[12px] font-medium text-[var(--min-ink-2)] dark:bg-white/[0.1]"
                >
                  重置
                </button>
              ) : null}
            </div>

            {/* 展开的高级筛选面板 */}
            {mobileFiltersOpen ? (
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[var(--surface)] p-3.5 shadow-[0_8px_24px_-8px_rgba(15,23,42,0.10)] dark:bg-[#141820]">
                <HandoverSelect
                  size="sm"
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
                  ariaLabel="按城市筛选"
                  value={cityFilter}
                  options={[
                    { value: 'all', label: '全部城市' },
                    ...filterCityOptions.map((city) => ({ value: city, label: city }))
                  ]}
                  onChange={(val) => setCityFilter(val)}
                />
                {ledgerMode === 'normal' ? (
                  <HandoverSelect
                    size="sm"
                    ariaLabel="按门店状态筛选"
                    value={statusFilter}
                    options={[
                      { value: 'all', label: '全部门店状态' },
                      { value: '营业中', label: '营业中' },
                      { value: '筹备中', label: '筹备中' }
                    ]}
                    onChange={(val) => setStatusFilter(val as StatusFilter)}
                  />
                ) : null}
                <HandoverSelect
                  size="sm"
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
                  ariaLabel="按城市等级筛选"
                  value={tierFilter}
                  options={[
                    { value: 'all', label: '全部城市等级' },
                    ...CITY_TIERS.map((t) => ({ value: t, label: t }))
                  ]}
                  onChange={(val) => setTierFilter(val as TierFilter)}
                />
                <HandoverSelect
                  size="sm"
                  ariaLabel="按区域管理筛选"
                  value={regionalManagerFilter}
                  options={[
                    { value: 'all', label: '全部区域管理' },
                    ...regionAdminAccounts.map((acc) => ({
                      value: acc.displayName,
                      label: acc.displayName
                    }))
                  ]}
                  onChange={setRegionalManagerFilter}
                />
              </div>
            ) : null}

            <div className="px-0.5 text-[11.5px] text-[var(--min-ink-3)]">
              当前展示 {filteredStores.length} 家门店
            </div>
          </div>
        ) : (
        <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h2 className="text-[15.5px] font-semibold tracking-tight text-[var(--min-ink)]">门店信息台账</h2>
            <p className="mt-0.5 text-[11.5px] text-[var(--min-ink-3)]">
              {ledgerMode === 'abnormal'
                ? `异常门店 · 当前展示 ${filteredStores.length} / ${abnormalCount} 家（签约未启动 / 待重选址）`
                : ledgerMode === 'closed'
                  ? `闭店门店 · 当前展示 ${filteredStores.length} / ${closedCount} 家`
                  : `当前展示 ${filteredStores.length} / ${summary.total} 家门店 · 点击门店或右侧图标查看完整档案`}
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
                placeholder="搜索店名、地址、加盟商、区域管理..."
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

            {ledgerMode === 'normal' ? (
              <HandoverSelect
                size="sm"
                className="min-w-[118px]"
                ariaLabel="按门店状态筛选"
                value={statusFilter}
                options={[
                  { value: 'all', label: '全部门店状态' },
                  { value: '营业中', label: '营业中' },
                  { value: '筹备中', label: '筹备中' }
                ]}
                onChange={(val) => setStatusFilter(val as StatusFilter)}
              />
            ) : null}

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

            <HandoverSelect
              size="sm"
              className="min-w-[132px]"
              ariaLabel="按区域管理筛选"
              value={regionalManagerFilter}
              options={[
                { value: 'all', label: '全部区域管理' },
                ...regionAdminAccounts.map((acc) => ({
                  value: acc.displayName,
                  label: acc.displayName
                }))
              ]}
              onChange={setRegionalManagerFilter}
            />

            <button
              type="button"
              aria-pressed={pinnedOnly && ledgerMode === 'normal'}
              onClick={() => {
                setLedgerMode('normal')
                setPinnedOnly((prev) => (ledgerMode === 'normal' ? !prev : true))
              }}
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] border px-2.5 text-[12px] font-semibold transition-all active:scale-95 ${
                pinnedOnly && ledgerMode === 'normal'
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
                  pinnedOnly && ledgerMode === 'normal'
                    ? 'bg-white/20 text-white'
                    : 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                }`}
              >
                {pinnedCount}
              </span>
            </button>

            <button
              type="button"
              title="签约未启动、不确定是否开业或闭店后重新选址待开的门店"
              aria-pressed={ledgerMode === 'abnormal'}
              onClick={() => {
                setPinnedOnly(false)
                setStatusFilter('all')
                setLedgerMode((prev) => (prev === 'abnormal' ? 'normal' : 'abnormal'))
              }}
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] border px-2.5 text-[12px] font-semibold transition-all active:scale-95 ${
                ledgerMode === 'abnormal'
                  ? 'border-amber-500 bg-amber-500 text-white shadow-sm'
                  : 'border-[var(--min-frosted-border)] bg-[var(--min-pod)] text-[var(--min-ink)] hover:border-amber-500/60 hover:text-amber-600 dark:hover:text-amber-400'
              }`}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
              <span>异常门店</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10.5px] leading-none tabular-nums ${
                  ledgerMode === 'abnormal'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                }`}
              >
                {abnormalCount}
              </span>
            </button>

            <button
              type="button"
              aria-pressed={ledgerMode === 'closed'}
              onClick={() => {
                setPinnedOnly(false)
                setStatusFilter('all')
                setLedgerMode((prev) => (prev === 'closed' ? 'normal' : 'closed'))
              }}
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] border px-2.5 text-[12px] font-semibold transition-all active:scale-95 ${
                ledgerMode === 'closed'
                  ? 'border-rose-500 bg-rose-500 text-white shadow-sm'
                  : 'border-[var(--min-frosted-border)] bg-[var(--min-pod)] text-[var(--min-ink)] hover:border-rose-500/60 hover:text-rose-600 dark:hover:text-rose-400'
              }`}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <line x1="9" y1="9" x2="15" y2="15" />
                <line x1="15" y1="9" x2="9" y2="15" />
              </svg>
              <span>闭店门店</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10.5px] leading-none tabular-nums ${
                  ledgerMode === 'closed'
                    ? 'bg-white/20 text-white'
                    : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                }`}
              >
                {closedCount}
              </span>
            </button>

            {hasFilters ? (
              <button type="button" className="min-pill-btn" onClick={resetFilters}>
                重置
              </button>
            ) : null}
          </div>
        </div>
        )}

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
        ) : isMobileViewport ? (
          <>
            {/* 移动端与 iPad 卡片式展示：留白舒展、3 层信息呼吸感，点击整卡查看完整详情 */}
            <div className="grid gap-3.5 sm:grid-cols-2">
              {pagedStores.map((store) => (
                <article
                  key={store.id}
                  onClick={() => (canEditStore ? openEditModal(store) : openViewModal(store))}
                  className="cursor-pointer rounded-[22px] bg-[var(--surface)] p-4.5 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.09)] transition-transform active:scale-[0.985] dark:bg-[#1a1a1d] dark:shadow-[0_12px_28px_-14px_rgba(0,0,0,0.65)]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className="flex min-w-0 items-center gap-2.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <BouncyBookmarkButton
                        pinned={Boolean(store.pinned)}
                        onToggle={() => handleTogglePin(store)}
                      />
                      <div
                        className="min-w-0"
                        onClick={() => (canEditStore ? openEditModal(store) : openViewModal(store))}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[15.5px] font-semibold tracking-tight text-[var(--min-ink)]">
                            {store.name}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-[12px] text-[var(--min-ink-3)]">
                          {[store.province, store.city, store.regionalManager && store.regionalManager !== '-' ? store.regionalManager : '']
                            .filter(Boolean)
                            .join(' · ') || '未填省市'}
                          {store.openedAt ? ` · ${store.openedAt}` : ''}
                        </p>
                      </div>
                    </div>
                    <Badge variant={statusBadgeVariant(store.status)} className="shrink-0">
                      {store.status}
                    </Badge>
                  </div>

                  {/* 精简核心元信息（最多展示 2 项关键标签，去掉冗余标签墙） */}
                  {store.cooperationMode || store.warehouse ? (
                    <div className="mt-3.5 flex items-center gap-2 text-[11.5px]">
                      {store.cooperationMode ? (
                        <span className="rounded-lg bg-black/[0.04] px-2.5 py-1 font-medium text-[var(--min-ink-2)] dark:bg-white/[0.06]">
                          {store.cooperationMode}
                        </span>
                      ) : null}
                      {store.warehouse ? (
                        <span className="rounded-lg bg-black/[0.04] px-2.5 py-1 text-[var(--min-ink-2)] dark:bg-white/[0.06]">
                          {store.warehouse}
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  {store.address || (canSeeSpecial && store.franchiseeName) || canEditStore ? (
                    <div className="mt-3 flex items-center justify-between gap-3 border-t border-black/[0.05] pt-3 text-[12px] text-[var(--min-ink-3)] dark:border-white/[0.06]">
                      <span className="truncate">
                        {canSeeSpecial && store.franchiseeName
                          ? `${store.franchiseeName}${store.phone ? ` · ${store.phone}` : ''}`
                          : store.address || '—'}
                      </span>
                      {canEditStore ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleDeleteStore(store)
                          }}
                          className="shrink-0 rounded-lg px-2 py-0.5 text-[11.5px] font-medium text-[var(--min-coral-ink)] active:bg-[var(--min-coral-soft)]"
                        >
                          删除
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              ))}
            </div>

            {/* 移动端简洁分页 */}
            {totalPages > 1 ? (
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-9 items-center rounded-full bg-[var(--surface)] px-4 text-[12.5px] font-semibold text-[var(--min-ink)] shadow-sm disabled:opacity-40 dark:bg-[#141820]"
                >
                  上一页
                </button>
                <span className="text-[12.5px] font-medium tabular-nums text-[var(--min-ink-3)]">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex h-9 items-center rounded-full bg-[var(--surface)] px-4 text-[12.5px] font-semibold text-[var(--min-ink)] shadow-sm disabled:opacity-40 dark:bg-[#141820]"
                >
                  下一页
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <>
            {/* 桌面端可展开追踪式台账（默认紧凑摘要行，点击行下拉展开完整一般信息与特殊档案） */}
            <div className="overflow-hidden rounded-[12px] border border-[var(--border-default)] bg-[var(--surface)]">
              <table className="w-full border-collapse text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)]/80 text-[11.5px] font-medium whitespace-nowrap text-[var(--text-muted)]">
                    <th className="px-4 py-3">门店名称</th>
                    <th className="px-3 py-3">状态</th>
                    <th className="px-3 py-3">开业时间</th>
                    <th className="px-3 py-3">所在区域</th>
                    <th className="px-3 py-3">合作 / 等级</th>
                    <th className="px-3 py-3">归属仓库</th>
                    <th className="px-3 py-3">区域管理</th>
                    <th className="px-4 py-3 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-default)]">
                  {pagedStores.map((store) => (
                    <tr
                      key={store.id}
                      onClick={() => openStoreModal(store)}
                      className="group cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]/55"
                    >
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span
                                className="inline-flex shrink-0"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <BouncyBookmarkButton
                                  pinned={Boolean(store.pinned)}
                                  onToggle={() => handleTogglePin(store)}
                                />
                              </span>
                              <span className="font-semibold text-[var(--text-primary)]">
                                {store.name}
                              </span>
                              {store.pinned ? (
                                <span className="rounded bg-[var(--min-blue-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--min-blue-ink)]">
                                  提前
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 whitespace-nowrap">
                            <Badge variant={statusBadgeVariant(store.status)}>
                              {store.status}
                            </Badge>
                          </td>
                          <td className="px-3 py-3.5 whitespace-nowrap tabular-nums text-[var(--text-secondary)]">
                            {store.openedAt || '—'}
                          </td>
                          <td className="max-w-[210px] px-3 py-3.5">
                            <div className="truncate font-medium text-[var(--text-primary)]">
                              {[store.province, store.city].filter(Boolean).join(' · ') || '—'}
                            </div>
                            <div
                              className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]"
                              title={store.address}
                            >
                              {store.address || '未填写详细地址'}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 whitespace-nowrap">
                            {store.cooperationMode ? (
                              <Badge variant={modeBadgeVariant(store.cooperationMode)}>
                                {store.cooperationMode}
                              </Badge>
                            ) : (
                              <div className="font-medium text-[var(--text-primary)]">—</div>
                            )}
                            <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                              {store.cityTier || '—'}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 whitespace-nowrap text-[var(--text-secondary)]">
                            {store.warehouse || '—'}
                          </td>
                          <td className="px-3 py-3.5 whitespace-nowrap text-[var(--text-primary)]">
                            {store.regionalManager && store.regionalManager !== '-'
                              ? store.regionalManager
                              : '—'}
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  openStoreModal(store)
                                }}
                                className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                              >
                                <svg
                                  viewBox="0 0 16 16"
                                  width={13}
                                  height={13}
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8Z" />
                                  <circle cx="8" cy="8" r="2" />
                                </svg>
                                <span>查看</span>
                              </button>
                              {canEditStore ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleDeleteStore(store)
                                  }}
                                  className="inline-flex items-center gap-1 rounded-[7px] border border-transparent px-2 py-1 text-[11.5px] font-medium text-[var(--min-coral-ink)] transition-colors hover:bg-[var(--min-coral-soft)]"
                                >
                                  <span>删除</span>
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 分页与每页条数控制栏 */}
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-default)] bg-[var(--surface)] px-4 py-2.5 text-[12px]">
              <div className="flex flex-wrap items-center gap-3 text-[var(--text-secondary)]">
                <span className="tabular-nums">
                  第 <b className="font-semibold text-[var(--text-primary)]">{(safePage - 1) * pageSize + 1}</b>–
                  <b className="font-semibold text-[var(--text-primary)]">
                    {Math.min(safePage * pageSize, filteredStores.length)}
                  </b>{' '}
                  条，共 <b className="font-semibold text-[var(--text-primary)]">{filteredStores.length}</b> 条
                </span>
                <div className="w-[104px]">
                  <HandoverSelect
                    value={String(pageSize)}
                    onChange={(val) => {
                      const next = Number.parseInt(val, 10)
                      if (Number.isFinite(next) && next > 0) setPageSize(next)
                    }}
                    options={[
                      { value: '10', label: '10 条/页' },
                      { value: '20', label: '20 条/页' },
                      { value: '50', label: '50 条/页' },
                      { value: '100', label: '100 条/页' }
                    ]}
                    placeholder="20 条/页"
                    ariaLabel="每页显示条数"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-8 items-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  上一页
                </button>
                <div className="flex items-center gap-1">
                  {pageNumbers.map((item, idx) =>
                    item === 'ellipsis' ? (
                      <span
                        key={`ellipsis-${idx}`}
                        className="px-1.5 text-[var(--text-muted)] select-none"
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        aria-current={item === safePage ? 'page' : undefined}
                        onClick={() => setPage(item)}
                        className={`grid h-8 min-w-8 place-items-center rounded-lg px-2 font-mono text-[12px] font-medium tabular-nums transition ${
                          item === safePage
                            ? 'bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold'
                            : 'border border-transparent text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:bg-[var(--bg-canvas)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {item}
                      </button>
                    )
                  )}
                </div>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex h-8 items-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  下一页
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* 新增 / 编辑门店弹窗（含省市级联选择） */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-[4px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="store-form-title"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSaveStore}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-t-[26px] bg-[var(--paper)] p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] text-[var(--ink)] shadow-2xl sm:max-h-[90vh] sm:rounded-[22px] sm:p-6 dark:bg-[#121215]"
          >
            {/* 移动端顶部小拉手 */}
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-black/15 sm:hidden dark:bg-white/20" />
            <div className="flex flex-col gap-3 border-b border-black/[0.06] pb-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.08]">
              <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h2
                    id="store-form-title"
                    className="truncate text-[18px] font-bold tracking-tight text-[var(--ink)]"
                  >
                    {editingId ? form.name || editingStore?.name || '门店档案' : '新增门店档案'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="关闭"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-black/[0.06] text-[15px] text-[var(--ink-2)] active:scale-90 sm:hidden dark:bg-white/[0.08]"
                >
                  ×
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:justify-end">

                {kefuProgress ? (
                  <div
                    className="min-w-[190px] max-w-[270px] flex-1"
                    title={`客服部任务管理 · 当前阶段：${kefuProgress.currentStage}${kefuProgress.currentTaskTitle ? `（待办：${kefuProgress.currentTaskTitle}）` : ''}，已完成 ${kefuProgress.doneCount}/${kefuProgress.totalCount} 项（${kefuProgress.pct}%）`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className="inline-flex items-center gap-1.5 truncate rounded-full px-2 py-0.5 font-semibold"
                        style={{
                          backgroundColor: kefuProgress.stagePillBg,
                          color: kefuProgress.stagePillInk
                        }}
                      >
                        <span className="truncate">{kefuProgress.currentStage}</span>
                      </span>
                      <span
                        className="shrink-0 font-semibold tabular-nums"
                        style={{ color: kefuProgress.stageColor }}
                      >
                        {kefuProgress.doneCount}/{kefuProgress.totalCount} · {kefuProgress.pct}%
                      </span>
                    </div>
                    {(() => {
                      const reachedColors = kefuProgress.steps
                        .filter((s) => s.done || s.isCurrent)
                        .map((s) => s.color)
                      const gradientBg =
                        reachedColors.length >= 2
                          ? `linear-gradient(90deg, ${reachedColors.join(', ')})`
                          : kefuProgress.stageColor
                      return (
                        <div
                          className="relative mt-2 h-[5px] w-full rounded-full bg-[var(--min-pod-soft)]"
                          role="progressbar"
                          aria-valuenow={kefuProgress.pct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`客服任务管理进度 ${kefuProgress.pct}%`}
                        >
                          <div
                            className="relative h-full rounded-full transition-all duration-500 ease-out"
                            style={{
                              width: kefuProgress.pct > 0 ? `${kefuProgress.pct}%` : '8px',
                              background: gradientBg,
                              boxShadow: `0 0 8px ${kefuProgress.stageColor}40`
                            }}
                          >
                            <span
                              aria-hidden="true"
                              className="absolute right-0 top-1/2 h-[9px] w-[9px] -translate-y-1/2 translate-x-1/2 rounded-full"
                              style={{
                                backgroundColor: kefuProgress.stageColor,
                                boxShadow: `0 0 0 2px var(--min-card), 0 0 6px ${kefuProgress.stageColor}66`
                              }}
                            />
                          </div>
                        </div>
                      )
                    })()}
                  </div>
                ) : null}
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
                  className={`inline-flex items-center rounded-[8px] border px-3 py-1 text-[12px] font-semibold ${statusPillActiveClass(form.status)}`}
                >
                  {form.status}
                </span>
                <button
                  type="button"
                  className="min-pill-btn"
                  onClick={() => {
                    const allOpen =
                      openSections.general &&
                      openSections.location &&
                      openSections.drawings &&
                      openSections.training &&
                      (!canSeeSpecial || openSections.special)
                    setOpenSections({
                      general: !allOpen,
                      location: !allOpen,
                      drawings: !allOpen,
                      training: !allOpen,
                      special: canSeeSpecial ? !allOpen : false
                    })
                  }}
                >
                  {openSections.general &&
                  openSections.drawings &&
                  openSections.training &&
                  (!canSeeSpecial || openSections.special)
                    ? '全部收起'
                    : '全部展开'}
                </button>
                <button
                  type="button"
                  className="min-pill-btn hidden sm:inline-flex"
                  onClick={() => setModalOpen(false)}
                >
                  关闭 ×
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {/* 折叠分区一：一般信息（所有人可见） */}
              <div className="overflow-hidden rounded-[18px] bg-[var(--surface)] shadow-[0_6px_20px_-10px_rgba(24,24,27,0.08)] dark:bg-[#1a1a1d] dark:shadow-none">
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
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                          详细地址
                        </span>
                        {form.address && form.address !== '-' ? (
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(form.address)
                              toast('已复制门店详细地址', 'success')
                            }}
                            className="text-[11px] font-semibold text-[var(--primary)] hover:underline"
                          >
                            复制地址
                          </button>
                        ) : null}
                      </div>
                      <input
                        type="text"
                        value={form.address}
                        onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                        placeholder="请输入区县、街道、商场楼层及门牌号（方便复制使用）"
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
                        营销活动
                      </span>
                      <input
                        type="text"
                        value={form.marketingActivity}
                        onChange={(e) => setForm((p) => ({ ...p, marketingActivity: e.target.value }))}
                        placeholder="例如：新品买一送一"
                        className="h-9 w-full rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--min-ink-2)] focus:outline-none"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                        管理费
                      </span>
                      <div className="flex h-9 items-center gap-2 rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 focus-within:border-[var(--min-ink-2)]">
                        <input
                          type="text"
                          value={form.managementFee}
                          onChange={(e) => setForm((p) => ({ ...p, managementFee: e.target.value }))}
                          placeholder="请输入数字，如：30"
                          className="w-full min-w-0 border-0 bg-transparent text-[12.5px] text-[var(--min-ink)] shadow-none outline-none focus:outline-none"
                        />
                        <span className="shrink-0 text-[11.5px] text-[var(--min-ink-3)]">
                          元/天/店
                        </span>
                      </div>
                    </label>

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

                    <div className="space-y-1">
                      <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                        区域管理 <b className="text-[var(--min-coral-ink)]">*</b>
                      </span>
                      <HandoverSelect
                        ariaLabel="选择区域管理"
                        disabled={isViewOnly}
                        value={form.regionalManager === '-' ? '' : form.regionalManager}
                        options={regionalManagerSelectOptions}
                        placeholder={
                          regionAdminAccounts.length > 0
                            ? '请选择区域管理'
                            : '请先在人员权限创建区域管理'
                        }
                        onChange={(val) => setForm((p) => ({ ...p, regionalManager: val }))}
                      />
                    </div>
                  </fieldset>
                ) : null}
              </div>

              {/* 独立折叠分区：门店定位 */}
              <div className="overflow-hidden rounded-[18px] bg-[var(--surface)] shadow-[0_6px_20px_-10px_rgba(24,24,27,0.08)] dark:bg-[#1a1a1d] dark:shadow-none">
                <button
                  type="button"
                  onClick={() => setOpenSections((p) => ({ ...p, location: !p.location }))}
                  className={`flex w-full items-center justify-between gap-2 bg-[var(--min-pod-soft)] px-4 py-3 text-left transition hover:opacity-90 ${
                    openSections.location ? 'rounded-t-xl' : 'rounded-xl'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Ico name="pin" size={14} className="text-[var(--primary)]" />
                    <span className="text-[13px] font-bold text-[var(--min-ink)]">
                      门店定位
                    </span>
                    {typeof form.lat === 'number' && typeof form.lng === 'number' ? (
                      <span className="rounded-full bg-[var(--min-mint-soft)] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--min-mint-ink)]">
                        已定位 · 半径 {form.checkInRadius >= 1000 ? `${form.checkInRadius / 1000}km` : `${form.checkInRadius}m`}
                      </span>
                    ) : (
                      <span className="rounded-full bg-[var(--min-amber-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--min-amber-ink)]">
                        待设置定位
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 text-[11.5px] font-semibold text-[var(--min-ink-3)]">
                    {openSections.location ? '收起 ▲' : '展开 ▼'}
                  </span>
                </button>

                {openSections.location ? (
                  <div className="space-y-3 p-4">
                    <p className="text-[11px] leading-relaxed text-[var(--min-ink-3)]">
                      与基础信息的文本地址分离（互不覆盖）；可按省/市/区县/镇街道定位到所在商场，并设置周边打卡半径（如 1 公里内即可打卡）。
                    </p>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isViewOnly}
                        onClick={() => setLocationPickerOpen(true)}
                        className="flex h-9 min-w-[220px] flex-1 items-center justify-between gap-2 rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod-soft)] px-3 text-left text-[12.5px] transition hover:border-[var(--primary)] disabled:cursor-default disabled:opacity-80"
                      >
                        <span
                          className={`truncate ${
                            form.checkInAddress
                              ? 'text-[var(--min-ink)]'
                              : 'text-[var(--min-ink-3)]'
                          }`}
                        >
                          {form.checkInAddress || '点击选择省/市/区县/镇街道并落点到门店或所在商场'}
                        </span>
                        <Ico name="pin" size={14} className="shrink-0 text-[var(--primary)]" />
                      </button>
                      {!isViewOnly ? (
                        <button
                          type="button"
                          onClick={() => setLocationPickerOpen(true)}
                          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[8px] bg-[var(--primary)] px-3.5 text-[12px] font-semibold text-[var(--primary-foreground)] transition active:scale-[0.985]"
                        >
                          <Ico name="pin" size={13} />
                          地图选点 / 设半径
                        </button>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[var(--min-ink-2)]">打卡半径：</span>
                        <span className="rounded-full bg-[var(--primary)] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--primary-foreground)]">
                          1km
                        </span>
                      </div>
                      {typeof form.lat === 'number' && typeof form.lng === 'number' ? (
                        <span className="tabular-nums text-[11px] text-[var(--min-ink-3)]">
                          坐标：{form.lat}, {form.lng}
                        </span>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>

              {/* 折叠分区二：图纸信息（所有人可见） */}
              <div className="overflow-hidden rounded-[18px] bg-[var(--surface)] shadow-[0_6px_20px_-10px_rgba(24,24,27,0.08)] dark:bg-[#1a1a1d] dark:shadow-none">
                <button
                  type="button"
                  onClick={() => setOpenSections((p) => ({ ...p, drawings: !p.drawings }))}
                  className={`flex w-full items-center justify-between gap-2 bg-[var(--min-pod-soft)] px-4 py-3 text-left transition hover:opacity-90 ${
                    openSections.drawings ? 'rounded-t-xl' : 'rounded-xl'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Ico name="file" size={14} className="text-[var(--min-blue-ink)]" />
                    <span className="text-[13px] font-bold text-[var(--min-ink)]">
                      图纸信息
                    </span>
                    <span className="rounded-full bg-[var(--min-mint-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--min-mint-ink)]">
                      {countStoreDrawings(form) > 0
                        ? `已上传 ${countStoreDrawings(form)} 项`
                        : '暂无图纸'}
                    </span>
                  </div>
                  <span className="shrink-0 text-[11.5px] font-semibold text-[var(--min-ink-3)]">
                    {openSections.drawings ? '收起 ▲' : '展开 ▼'}
                  </span>
                </button>

                {openSections.drawings ? (
                  <fieldset className="m-0 space-y-3 border-0 p-4">
                    {form.drawingPushedBy || form.drawingPushedAt ? (
                      <div className="text-[11px] text-[var(--min-ink-3)]">
                        {[
                          form.drawingPushedBy ? `推送人：${form.drawingPushedBy}` : '',
                          form.drawingPushedAt
                            ? `同步时间：${form.drawingPushedAt.slice(0, 16).replace('T', ' ')}`
                            : ''
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    ) : null}

                    <div className="grid gap-3 sm:grid-cols-2">
                      {(
                        [
                          { key: 'constructionFile', label: '施工图文件', placeholder: '未上传施工图' },
                          { key: 'floorplanFile', label: '平面图文件', placeholder: '未上传平面图' },
                          { key: 'renderingFile', label: '效果图文件', placeholder: '未上传效果图' }
                        ] as const
                      ).map((item) => {
                        const fileName = form[item.key].trim()
                        const scopeKey = editingId ? `${editingId}:${item.key}` : undefined
                        return (
                          <div key={item.key} className="space-y-1">
                            <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                              {item.label}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                readOnly={isViewOnly}
                                value={form[item.key]}
                                onChange={(e) => {
                                  if (isViewOnly) return
                                  setForm((p) => ({ ...p, [item.key]: e.target.value }))
                                }}
                                placeholder={item.placeholder}
                                className={`h-9 min-w-0 flex-1 rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-2.5 text-[12px] text-[var(--min-ink)] focus:outline-none ${
                                  isViewOnly ? 'cursor-default opacity-90' : 'focus:border-[var(--min-ink-2)]'
                                }`}
                              />
                              {fileName ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const ok = await openOrDownloadDrawingFile(fileName, scopeKey)
                                    if (!ok) {
                                      toast(
                                        '该文件为升级前仅记录文件名的旧数据，请点击「上传」重新选择一次即可打开/下载',
                                        'warning'
                                      )
                                    }
                                  }}
                                  className="inline-flex h-9 shrink-0 items-center rounded-[8px] bg-[var(--min-blue-soft)] px-2.5 text-[11.5px] font-semibold text-[var(--min-blue-ink)] transition hover:opacity-85"
                                >
                                  打开
                                </button>
                              ) : null}
                              {!isViewOnly ? (
                                <label className="inline-flex h-9 shrink-0 cursor-pointer items-center rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod-soft)] px-2.5 text-[11px] font-semibold text-[var(--min-ink-2)] hover:text-[var(--min-ink)]">
                                  上传
                                  <input
                                    type="file"
                                    className="hidden"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0]
                                      if (file) {
                                        void saveDrawingFile(file, scopeKey)
                                        setForm((p) => ({ ...p, [item.key]: file.name }))
                                        toast(`已保存${item.label}：${file.name}`, 'info')
                                      }
                                      e.target.value = ''
                                    }}
                                  />
                                </label>
                              ) : null}
                            </div>
                          </div>
                        )
                      })}

                      <div className="space-y-1">
                        <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                          出图时间
                        </span>
                        <input
                          type="text"
                          readOnly={isViewOnly}
                          value={form.drawingDate}
                          onChange={(e) => {
                            if (isViewOnly) return
                            setForm((p) => ({ ...p, drawingDate: e.target.value }))
                          }}
                          placeholder="例如：2026-12-06"
                          className={`h-9 w-full rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-2.5 text-[12px] text-[var(--min-ink)] focus:outline-none ${
                            isViewOnly ? 'cursor-default opacity-90' : 'focus:border-[var(--min-ink-2)]'
                          }`}
                        />
                      </div>

                      <div className="space-y-1 sm:col-span-2">
                        <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                          效果图在线链接
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            readOnly={isViewOnly}
                            value={form.renderingLink}
                            onChange={(e) => {
                              if (isViewOnly) return
                              setForm((p) => ({ ...p, renderingLink: e.target.value }))
                            }}
                            placeholder="效果图云盘 / 预览链接"
                            className={`h-9 min-w-0 flex-1 rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-2.5 text-[12px] text-[var(--min-ink)] focus:outline-none ${
                              isViewOnly ? 'cursor-default opacity-90' : 'focus:border-[var(--min-ink-2)]'
                            }`}
                          />
                          {/^https?:\/\//i.test(form.renderingLink.trim()) ? (
                            <a
                              href={form.renderingLink.trim()}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex h-9 shrink-0 items-center rounded-[8px] bg-[var(--min-blue-soft)] px-3 text-[11.5px] font-semibold text-[var(--min-blue-ink)] hover:opacity-85"
                            >
                              打开链接 ↗
                            </a>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </fieldset>
                ) : null}
              </div>

              {/* 折叠分区三：门店培训信息（培训时间 · 培训结果 · 个人考核成绩） */}
              <div className="overflow-hidden rounded-[18px] bg-[var(--surface)] shadow-[0_6px_20px_-10px_rgba(24,24,27,0.08)] dark:bg-[#1a1a1d] dark:shadow-none">
                <button
                  type="button"
                  onClick={() => setOpenSections((p) => ({ ...p, training: !p.training }))}
                  className={`flex w-full items-center justify-between gap-2 bg-[var(--min-pod-soft)] px-4 py-3 text-left transition hover:opacity-90 ${
                    openSections.training ? 'rounded-t-xl' : 'rounded-xl'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Ico name="graduation" size={14} className="text-[var(--min-blue-ink)]" />
                    <span className="text-[13px] font-bold text-[var(--min-ink)]">
                      培训信息
                    </span>
                    <span className="rounded bg-[var(--min-blue-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-blue-ink)]">
                      {editingStore?.trainingRecords && editingStore.trainingRecords.length > 0
                        ? `共 ${editingStore.trainingRecords.length} 条归档`
                        : '暂无记录'}
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-[var(--min-blue-ink)]">
                    {openSections.training ? '收起 ▲' : '展开 ▼'}
                  </span>
                </button>

                {openSections.training ? (
                  <div className="space-y-3 border-t border-[var(--min-frosted-border)] p-4">
                    {!editingStore?.trainingRecords || editingStore.trainingRecords.length === 0 ? (
                      <div className="rounded-xl bg-[var(--min-pod-soft)] px-4 py-6 text-center text-[12px] text-[var(--min-ink-3)]">
                        暂无培训考核归档记录。培训最后一天到期后，可在「培训交付 / 加盟商赋能培训规划」下方提交考核时间、结果与个人成绩并归档至此。
                      </div>
                    ) : (
                      editingStore.trainingRecords.map((rec) => (
                        <div
                          key={rec.id}
                          className="space-y-2.5 rounded-xl bg-[var(--min-pod-soft)] p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`rounded px-2 py-0.5 text-[11px] font-bold ${trainingResultBadgeClass(
                                  rec.result
                                )}`}
                              >
                                {rec.result}
                              </span>
                              <span className="text-[12.5px] font-bold text-[var(--min-ink)]">
                                {rec.trainingStoreName}
                              </span>
                              <span className="tabular-nums text-[12px] text-[var(--min-ink-2)]">
                                培训时间：{rec.startDate} ~ {rec.endDate}
                              </span>
                            </div>
                            <span className="text-[11px] text-[var(--min-ink-3)]">
                              {rec.submittedBy ? `提交人 ${rec.submittedBy} · ` : ''}
                              {rec.submittedAt.slice(0, 10)}
                            </span>
                          </div>

                          {rec.trainees.length > 0 ? (
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {rec.trainees.map((t, idx) => (
                                <div
                                  key={`${rec.id}-${t.staffId ?? idx}`}
                                  className="flex items-center justify-between gap-2 rounded-lg bg-[var(--min-pod)] px-3 py-2 text-[12px]"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-semibold text-[var(--min-ink)]">
                                        {t.name}
                                      </span>
                                      <span className="text-[11px] text-[var(--min-ink-3)]">
                                        {t.role}
                                      </span>
                                    </div>
                                    {t.remark ? (
                                      <p className="mt-0.5 truncate text-[11px] text-[var(--min-ink-3)]">
                                        {t.remark}
                                      </p>
                                    ) : null}
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    <span className="tabular-nums text-[13px] font-bold text-[var(--min-ink)]">
                                      {t.score}分
                                    </span>
                                    <span
                                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                        t.passed
                                          ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                                          : 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                                      }`}
                                    >
                                      {t.passed ? '合格' : '不合格'}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="text-[11.5px] text-[var(--min-ink-3)]">
                              本次仅提交了门店整体培训结果，未单独录入个人成绩。
                            </div>
                          )}

                          {rec.summary ? (
                            <p className="rounded-lg bg-[var(--min-pod)] px-3 py-2 text-[11.5px] text-[var(--min-ink-2)]">
                              总结备注：{rec.summary}
                            </p>
                          ) : null}
                        </div>
                      ))
                    )}
                  </div>
                ) : null}
              </div>

              {/* 折叠分区四：特殊信息（可设置部分人不可见） */}
              <div className="overflow-hidden rounded-[18px] bg-[var(--surface)] shadow-[0_6px_20px_-10px_rgba(24,24,27,0.08)] dark:bg-[#1a1a1d] dark:shadow-none">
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

            <div className="mt-5 flex items-center justify-between gap-2 border-t border-[var(--min-frosted-border)] pt-4">
              <div>
                {editingId && canEditStore ? (
                  <button
                    type="button"
                    onClick={() => {
                      const target = stores.find((s) => s.id === editingId)
                      if (!target) return
                      setModalOpen(false)
                      handleDeleteStore(target)
                    }}
                    className="rounded-[8px] px-3 py-1.5 text-[12px] font-medium text-[var(--min-coral-ink)] transition-colors hover:bg-[var(--min-coral-soft)]"
                  >
                    删除门店
                  </button>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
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
                      编辑
                    </button>
                  ) : null}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="min-pill-btn"
                    onClick={() => {
                      if (editingId && initialFormSnapshot) {
                        setForm(JSON.parse(initialFormSnapshot) as StoreFormState)
                        setModalMode('view')
                      } else {
                        setModalOpen(false)
                      }
                    }}
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={Boolean(editingId) && !isFormDirty}
                    className="rounded-[8px] bg-[var(--min-black)] px-5 py-1.5 text-[12px] font-semibold text-[var(--min-black-ink)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {editingId ? '保存' : '确认新增'}
                  </button>
                </>
              )}
              </div>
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
                <span className="font-medium text-[var(--min-ink)]">允许「部门管理」查看特殊信息</span>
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
      <StoreLocationPickerModal
        open={locationPickerOpen}
        storeName={form.name}
        province={form.province}
        city={form.city}
        district={form.district}
        town={form.town}
        initialAddress={form.checkInAddress}
        initialLat={form.lat}
        initialLng={form.lng}
        initialRadius={form.checkInRadius}
        onClose={() => setLocationPickerOpen(false)}
        onConfirm={(picked) => {
          setForm((prev) => ({
            ...prev,
            district: picked.district,
            town: picked.town,
            checkInAddress: picked.address,
            lat: picked.lat,
            lng: picked.lng,
            checkInRadius: picked.checkInRadius
          }))
          setLocationPickerOpen(false)
          toast(`已保存巡店打卡定位与 ${picked.checkInRadius} 米围栏范围`, 'success')
        }}
      />
    </div>
  )
}

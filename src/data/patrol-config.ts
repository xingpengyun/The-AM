import { useSyncExternalStore } from 'react'
import { QSC_CHECK_ITEMS, type QscCheckItemDef } from '@/data/offline-qsc-items'
import {
  DEFAULT_OFFLINE_CHECKLIST,
  DEFAULT_ONLINE_CHECKLIST,
  type PatrolChecklistItem
} from '@/data/patrol-reports'
import { DEFAULT_CHECKIN_RADIUS_METERS } from '@/data/mobile-inspection-tasks'

export type PatrolTemplateKey = 'offline' | 'online' | 'self_check'

export type OpeningSectionKey =
  | 'pre_basic'
  | 'pre_material'
  | 'pre_notice'
  | 'day1_ops'
  | 'day1_mgmt'
  | 'day2_ops'
  | 'day2_mgmt'
  | 'day3_ops'
  | 'day3_mgmt'
  | 'wrap_ops'
  | 'wrap_mgmt'

export interface OpeningCheckTemplateItem {
  id: string
  title: string
  defaultText: string
  placeholder?: string
  warning?: boolean
}

export interface SpecialFocusDishDef {
  id: string
  name: string
}

export type OfflineOpportunityGroupKey = 'cost' | 'decline' | 'dish' | 'marketing'

export interface OfflineOpportunityDef {
  id: string
  groupKey: OfflineOpportunityGroupKey
  group: string
  title: string
  desc: string
}

export const OFFLINE_OPPORTUNITY_GROUPS: Array<{
  key: OfflineOpportunityGroupKey
  num: string
  title: string
  badge: string
  bar: string
}> = [
  {
    key: 'cost',
    num: '01',
    title: '成本机会点',
    badge: 'bg-[#E3F2FF] text-[#0087FF] dark:bg-[#0087FF]/18 dark:text-[#7cc4ff]',
    bar: 'bg-[#0087FF]'
  },
  {
    key: 'decline',
    num: '02',
    title: '环比下滑机会点',
    badge: 'bg-[#FFE6D4] text-[#FF9142] dark:bg-[#FF9142]/18 dark:text-[#ffb884]',
    bar: 'bg-[#FF9142]'
  },
  {
    key: 'dish',
    num: '03',
    title: '菜品售卖机会点',
    badge: 'bg-[#E5F7F0] text-[#10B981] dark:bg-[#10B981]/18 dark:text-[#6ee7b7]',
    bar: 'bg-[#10B981]'
  },
  {
    key: 'marketing',
    num: '04',
    title: '营销机会点',
    badge: 'bg-[#EDE4FF] text-[#9260F4] dark:bg-[#9260F4]/18 dark:text-[#c4b5fd]',
    bar: 'bg-[#5F33E1]'
  }
]

export const DEFAULT_OFFLINE_OPPORTUNITIES: OfflineOpportunityDef[] = [
  { id: 'opp-c1', groupKey: 'cost', group: '成本机会点', title: '人效', desc: '高峰时段人手堆在前厅、后厨单岗超负荷，人均出餐效率偏低；低峰期人员闲置' },
  { id: 'opp-c2', groupKey: 'cost', group: '成本机会点', title: '租金坪效', desc: '单位面积营业额偏低，前厅可用面积未充分利用，坪效不达标' },
  { id: 'opp-c3', groupKey: 'cost', group: '成本机会点', title: '能耗', desc: '空调/照明/排风全天候开启，燃气与电费偏高，无能耗台账' },
  { id: 'opp-c4', groupKey: 'cost', group: '成本机会点', title: '食材成本率', desc: '食材成本率偏高，出成率低，边角料与损耗未统计' },
  { id: 'opp-c5', groupKey: 'cost', group: '成本机会点', title: '物料损耗', desc: '一次性耗材、包材、小料浪费明显，领用无记录' },
  { id: 'opp-c6', groupKey: 'cost', group: '成本机会点', title: '采购价格', desc: '部分食材采购价高于市场价，未做比价' },
  { id: 'opp-d1', groupKey: 'decline', group: '环比下滑机会点', title: '营业额环比', desc: '营业额较上一周期下滑，未定位下滑来源（客流/客单/时段）' },
  { id: 'opp-d2', groupKey: 'decline', group: '环比下滑机会点', title: '客流环比', desc: '进店客流下滑，周边商圈或竞品分流未跟踪' },
  { id: 'opp-d3', groupKey: 'decline', group: '环比下滑机会点', title: '客单价环比', desc: '客单价下滑，套餐搭配与加购推荐未执行' },
  { id: 'opp-d4', groupKey: 'decline', group: '环比下滑机会点', title: '复购/会员环比', desc: '老客复购下滑，无会员沉淀与回访动作' },
  { id: 'opp-d5', groupKey: 'decline', group: '环比下滑机会点', title: '外卖单量环比', desc: '外卖单量下滑，评分或出餐时长影响曝光' },
  { id: 'opp-d6', groupKey: 'decline', group: '环比下滑机会点', title: '时段环比', desc: '某时段（早餐/下午茶/夜宵）营业额明显下滑或空白' },
  { id: 'opp-s1', groupKey: 'dish', group: '菜品售卖机会点', title: '爆品集中度', desc: '销量过度集中在少数菜品，其余菜品动销低、备料浪费' },
  { id: 'opp-s2', groupKey: 'dish', group: '菜品售卖机会点', title: '滞销菜品', desc: '存在长期滞销菜品，占菜单位置且拉低出餐效率' },
  { id: 'opp-s3', groupKey: 'dish', group: '菜品售卖机会点', title: '毛利结构', desc: '高毛利菜品推荐不足，整体毛利被低毛利菜品拉低' },
  { id: 'opp-s4', groupKey: 'dish', group: '菜品售卖机会点', title: '套餐转化', desc: '套餐核销与转化偏低，顾客不清楚套餐内容' },
  { id: 'opp-s5', groupKey: 'dish', group: '菜品售卖机会点', title: '新品上市', desc: '新品未上市或上市后无推广，顾客不知道' },
  { id: 'opp-s6', groupKey: 'dish', group: '菜品售卖机会点', title: '沽清与缺货', desc: '高峰期出现沽清，影响顾客体验与营业额' },
  { id: 'opp-m1', groupKey: 'marketing', group: '营销机会点', title: '线上平台运营', desc: '美团/抖音店铺信息不完整，图片老旧，活动未更新' },
  { id: 'opp-m2', groupKey: 'marketing', group: '营销机会点', title: '团购与套餐', desc: '团购套餐结构不合理，核销低或亏损' },
  { id: 'opp-m3', groupKey: 'marketing', group: '营销机会点', title: '评价与口碑', desc: '差评未及时回复，评分偏低影响进店转化' },
  { id: 'opp-m4', groupKey: 'marketing', group: '营销机会点', title: '达人探店', desc: '本地达人未对接，缺乏本地曝光' },
  { id: 'opp-m5', groupKey: 'marketing', group: '营销机会点', title: '私域社群', desc: '未建顾客社群，活动无法直达老客' },
  { id: 'opp-m6', groupKey: 'marketing', group: '营销机会点', title: '门店活动', desc: '无常态化门店活动，缺乏到店理由' }
]

export const DEFAULT_SPECIAL_FOCUS_DISHES: SpecialFocusDishDef[] = [
  { id: 'sf-1', name: '薄荷炸排骨' },
  { id: 'sf-2', name: '版纳薄荷洋芋' },
  { id: 'sf-3', name: '鸡枞菌香肠' },
  { id: 'sf-4', name: '米线（口味未指明）' },
  { id: 'sf-5', name: '肉酱' },
  { id: 'sf-6', name: '柠檬蘸水' },
  { id: 'sf-7', name: '小酥肉' },
  { id: 'sf-8', name: '黄辣蘸' },
  { id: 'sf-9', name: '牛骨汤' },
  { id: 'sf-10', name: '生烫牛肉' }
]

export interface PatrolTemplateItem {
  id: string
  group: string
  title: string
}

export interface PatrolRuleConfig {
  defaultCheckInRadiusMeters: number
  passingScore: number
  selfCheckCycleDays: number
  requireWatermarkPhoto: boolean
  allowBypassApply: boolean
  guideNotice: string
}

export interface PatrolConfigState {
  openingSections: Partial<Record<OpeningSectionKey, OpeningCheckTemplateItem[]>>
  offlineOpportunities: OfflineOpportunityDef[]
  offlineQscItems: QscCheckItemDef[]
  offlineSpecialDishes: SpecialFocusDishDef[]
  offlineChecklist: PatrolTemplateItem[]
  onlineChecklist: PatrolTemplateItem[]
  selfCheckChecklist: PatrolTemplateItem[]
  rules: PatrolRuleConfig
  updatedAt: string
}

const STORAGE_KEY = 'bonbon:patrol-config:v1'
const listeners = new Set<() => void>()

export const DEFAULT_SELF_CHECK_CHECKLIST: PatrolTemplateItem[] = [
  { id: 'self-q1', group: '出品品质', title: '当日备料效期标签齐全，鲜度与存储温度符合标准' },
  { id: 'self-q2', group: '出品品质', title: '首杯/首份出品克重、温度及口感自检合格' },
  { id: 'self-s1', group: '门店服务', title: '当班伙伴着装整洁、佩戴工牌及帽罩规范' },
  { id: 'self-c1', group: '卫生食安', title: '前厅桌椅、收银台、后厨操作台及地面清洁无积水' },
  { id: 'self-c2', group: '卫生食安', title: '消毒柜、冷藏冷冻设备运行正常且留有当日温度记录' },
  { id: 'self-m1', group: '设备安全', title: '水电气阀门与消防通道畅通，营业前设备点检无异常' }
]

function nowLabel(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function createDefaultPatrolConfig(): PatrolConfigState {
  return {
    openingSections: {},
    offlineOpportunities: DEFAULT_OFFLINE_OPPORTUNITIES.map((item) => ({ ...item })),
    offlineQscItems: QSC_CHECK_ITEMS.map((item) => ({ ...item })),
    offlineSpecialDishes: DEFAULT_SPECIAL_FOCUS_DISHES.map((item) => ({ ...item })),
    offlineChecklist: DEFAULT_OFFLINE_CHECKLIST.map(({ id, group, title }) => ({
      id,
      group,
      title
    })),
    onlineChecklist: DEFAULT_ONLINE_CHECKLIST.map(({ id, group, title }) => ({
      id,
      group,
      title
    })),
    selfCheckChecklist: DEFAULT_SELF_CHECK_CHECKLIST.map((item) => ({ ...item })),
    rules: {
      defaultCheckInRadiusMeters: DEFAULT_CHECKIN_RADIUS_METERS,
      passingScore: 80,
      selfCheckCycleDays: 7,
      requireWatermarkPhoto: true,
      allowBypassApply: true,
      guideNotice: '现场巡检需先完成定位打卡或免定位审批，异常项请补充现场说明与整改建议。'
    },
    updatedAt: '默认配置'
  }
}

let cachedRaw: string | null = null
let cachedConfig: PatrolConfigState = createDefaultPatrolConfig()

function sanitizeItems(
  raw: unknown,
  fallback: PatrolTemplateItem[]
): PatrolTemplateItem[] {
  if (!Array.isArray(raw)) return fallback.map((i) => ({ ...i }))
  const cleaned: PatrolTemplateItem[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const r = row as Partial<PatrolTemplateItem>
    const title = typeof r.title === 'string' ? r.title.trim() : ''
    if (!title) continue
    cleaned.push({
      id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `tpl-${Date.now()}-${cleaned.length}`,
      group: typeof r.group === 'string' && r.group.trim() ? r.group.trim() : '基础项',
      title
    })
  }
  return cleaned.length > 0 ? cleaned : fallback.map((i) => ({ ...i }))
}

function readConfig(): PatrolConfigState {
  if (typeof window === 'undefined') return cachedConfig
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === cachedRaw) return cachedConfig
    cachedRaw = raw
    if (!raw) {
      cachedConfig = createDefaultPatrolConfig()
      return cachedConfig
    }
    const parsed = JSON.parse(raw) as Partial<PatrolConfigState> | null
    if (!parsed || typeof parsed !== 'object') {
      cachedConfig = createDefaultPatrolConfig()
      return cachedConfig
    }
    const def = createDefaultPatrolConfig()
    const rawRules: Partial<PatrolRuleConfig> = parsed.rules ?? {}
    const rawOpening: Partial<Record<OpeningSectionKey, OpeningCheckTemplateItem[]>> =
      parsed.openingSections && typeof parsed.openingSections === 'object'
        ? parsed.openingSections
        : {}
    const rawOpportunities =
      Array.isArray(parsed.offlineOpportunities) && parsed.offlineOpportunities.length > 0
        ? parsed.offlineOpportunities.filter(
            (x) => x && typeof x.title === 'string' && x.title.trim()
          )
        : def.offlineOpportunities
    const rawQsc =
      Array.isArray(parsed.offlineQscItems) && parsed.offlineQscItems.length > 0
        ? parsed.offlineQscItems.filter((x) => x && typeof x.title === 'string' && x.title.trim())
        : def.offlineQscItems
    const rawDishes =
      Array.isArray(parsed.offlineSpecialDishes) && parsed.offlineSpecialDishes.length > 0
        ? parsed.offlineSpecialDishes.filter((x) => x && typeof x.name === 'string' && x.name.trim())
        : def.offlineSpecialDishes

    cachedConfig = {
      openingSections: rawOpening,
      offlineOpportunities: rawOpportunities,
      offlineQscItems: rawQsc,
      offlineSpecialDishes: rawDishes,
      offlineChecklist: sanitizeItems(parsed.offlineChecklist, def.offlineChecklist),
      onlineChecklist: sanitizeItems(parsed.onlineChecklist, def.onlineChecklist),
      selfCheckChecklist: sanitizeItems(parsed.selfCheckChecklist, def.selfCheckChecklist),
      rules: {
        defaultCheckInRadiusMeters:
          typeof rawRules.defaultCheckInRadiusMeters === 'number' &&
          rawRules.defaultCheckInRadiusMeters >= 100 &&
          rawRules.defaultCheckInRadiusMeters <= 5000
            ? Math.round(rawRules.defaultCheckInRadiusMeters)
            : def.rules.defaultCheckInRadiusMeters,
        passingScore:
          typeof rawRules.passingScore === 'number' &&
          rawRules.passingScore >= 50 &&
          rawRules.passingScore <= 100
            ? Math.round(rawRules.passingScore)
            : def.rules.passingScore,
        selfCheckCycleDays:
          typeof rawRules.selfCheckCycleDays === 'number' &&
          rawRules.selfCheckCycleDays >= 1 &&
          rawRules.selfCheckCycleDays <= 30
            ? Math.round(rawRules.selfCheckCycleDays)
            : def.rules.selfCheckCycleDays,
        requireWatermarkPhoto:
          typeof rawRules.requireWatermarkPhoto === 'boolean'
            ? rawRules.requireWatermarkPhoto
            : def.rules.requireWatermarkPhoto,
        allowBypassApply:
          typeof rawRules.allowBypassApply === 'boolean'
            ? rawRules.allowBypassApply
            : def.rules.allowBypassApply,
        guideNotice:
          typeof rawRules.guideNotice === 'string'
            ? rawRules.guideNotice
            : def.rules.guideNotice
      },
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : def.updatedAt
    }
    return cachedConfig
  } catch {
    return cachedConfig
  }
}

function emit(): void {
  listeners.forEach((fn) => fn())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      cachedRaw = null
      listener()
    }
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage)
  }
  return () => {
    listeners.delete(listener)
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage)
    }
  }
}

export function getPatrolConfig(): PatrolConfigState {
  return readConfig()
}

export function usePatrolConfig(): PatrolConfigState {
  return useSyncExternalStore(subscribe, readConfig, () => cachedConfig)
}

export function savePatrolConfig(next: Omit<PatrolConfigState, 'updatedAt'>): PatrolConfigState {
  const stamped: PatrolConfigState = {
    ...next,
    updatedAt: nowLabel()
  }
  cachedConfig = stamped
  if (typeof window !== 'undefined') {
    try {
      const raw = JSON.stringify(stamped)
      cachedRaw = raw
      window.localStorage.setItem(STORAGE_KEY, raw)
    } catch {
      /* ignore quota */
    }
  }
  emit()
  return stamped
}

export function resetPatrolConfig(): PatrolConfigState {
  const def = createDefaultPatrolConfig()
  return savePatrolConfig({
    openingSections: {},
    offlineOpportunities: def.offlineOpportunities,
    offlineQscItems: def.offlineQscItems,
    offlineSpecialDishes: def.offlineSpecialDishes,
    offlineChecklist: def.offlineChecklist,
    onlineChecklist: def.onlineChecklist,
    selfCheckChecklist: def.selfCheckChecklist,
    rules: def.rules
  })
}

export function getOpeningSectionItems<T extends OpeningCheckTemplateItem>(
  key: OpeningSectionKey,
  fallback: T[]
): T[] {
  const custom = readConfig().openingSections[key]
  if (Array.isArray(custom) && custom.length > 0) {
    return custom.map((item) => ({ ...item }) as T)
  }
  return fallback.map((item) => ({ ...item }))
}

export function buildChecklistFromConfig(
  key: PatrolTemplateKey
): PatrolChecklistItem[] {
  const cfg = readConfig()
  const list =
    key === 'online'
      ? cfg.onlineChecklist
      : key === 'self_check'
        ? cfg.selfCheckChecklist
        : cfg.offlineChecklist
  return list.map((item) => ({
    id: item.id,
    group: item.group,
    title: item.title,
    passed: true
  }))
}

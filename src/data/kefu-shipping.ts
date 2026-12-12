export type ShippingGroupKey = 'food' | 'other'

export interface ShippingMaterialItem {
  key: string
  label: string
  short: string // 已发货后堆积显示的单字简称
  color: string // 圆形单字徽章底色
  group: ShippingGroupKey
}

/* 食材分支下的物料项 */
export const SHIPPING_FOOD_ITEMS: ReadonlyArray<ShippingMaterialItem> = [
  { key: 'ambient', label: '常温', short: '常', color: '#f59e0b', group: 'food' },
  { key: 'frozen', label: '冻品', short: '冻', color: '#0ea5e9', group: 'food' }
]

/* 其他分支下的物料项 */
export const SHIPPING_OTHER_ITEMS: ReadonlyArray<ShippingMaterialItem> = [
  { key: 'yunnan', label: '云南仓', short: '云', color: '#6366f1', group: 'other' },
  { key: 'tableware', label: '餐具', short: '餐', color: '#10b981', group: 'other' },
  { key: 'softDecor', label: '软装', short: '软', color: '#ec4899', group: 'other' },
  { key: 'uniform', label: '工服', short: '工', color: '#8b5cf6', group: 'other' },
  { key: 'cctv', label: '监控', short: '监', color: '#64748b', group: 'other' },
  { key: 'lighting', label: '灯具', short: '灯', color: '#eab308', group: 'other' },
  { key: 'furniture', label: '桌椅', short: '桌', color: '#f97316', group: 'other' }
]

export const ALL_SHIPPING_ITEMS: ReadonlyArray<ShippingMaterialItem> = [
  ...SHIPPING_FOOD_ITEMS,
  ...SHIPPING_OTHER_ITEMS
]

export function shippingItemsOfBranch(branchKey: string): ReadonlyArray<ShippingMaterialItem> {
  if (branchKey === 'food') return SHIPPING_FOOD_ITEMS
  if (branchKey === 'other') return SHIPPING_OTHER_ITEMS
  return []
}

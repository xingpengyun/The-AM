import { useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT, flushCloudSyncNow } from '@/api/cloud-sync'
import {
  QSC_CATEGORIES,
  QSC_CHECK_ITEMS,
  STANDARD_QSC_42_ITEMS,
  type QscCategoryDef,
  type QscCheckItemDef
} from '@/data/offline-qsc-items'
import {
  DEFAULT_OFFLINE_CHECKLIST,
  DEFAULT_ONLINE_CHECKLIST,
  type PatrolChecklistItem
} from '@/data/patrol-reports'
import { DEFAULT_CHECKIN_RADIUS_METERS } from '@/data/mobile-inspection-tasks'

export type PatrolTemplateKey = 'offline' | 'online' | 'self_check' | 'self_check_open' | 'self_check_close'

export type SelfCheckShift = 'open' | 'close'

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
  requirePhoto?: boolean
  photoCount?: number
  scoreOptions?: number[]
  scoreMode?: 'score' | 'pass_fail'
  allowNotApplicable?: boolean
  rectifyHours?: number
}

export interface SpecialFocusDishDef {
  id: string
  name: string
  requirePhoto?: boolean
  photoCount?: number
  scoreOptions?: number[]
  scoreMode?: 'score' | 'pass_fail'
  allowNotApplicable?: boolean
  rectifyHours?: number
}

export type OfflineOpportunityGroupKey = 'cost' | 'decline' | 'dish' | 'marketing'

export interface OfflineOpportunityDef {
  id: string
  groupKey: string
  group: string
  subCategory?: string
  title: string
  desc: string
  requirePhoto?: boolean
  photoCount?: number
  scoreOptions?: number[]
  scoreMode?: 'score' | 'pass_fail'
  allowNotApplicable?: boolean
  rectifyHours?: number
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
  /** 是否需要拍摄现场照片 */
  requirePhoto?: boolean
  /** 需拍摄照片张数（1-9） */
  photoCount?: number
  /** 可选打分按钮（支持正分、0 分与负分，如 [0, -1, -2]） */
  scoreOptions?: number[]
  /** 打分方式：纯打分按钮 或 对错按钮（可设分值） */
  scoreMode?: 'score' | 'pass_fail'
  /** 是否允许门店选择「不适用」（免拍照、不计分） */
  allowNotApplicable?: boolean
  /** 整改时效（小时），默认 48 小时 */
  rectifyHours?: number
  /** 整改拍照指引（仅企业红线配置，整改时展示给门店如何拍摄整改照片） */
  rectifyPhotoGuide?: string
  /** 所属一级分类 key（门店自检/周清使用，可选） */
  majorCategory?: string
  /** 所属二级副标题 key（可选） */
  subCategory?: string
}

export type NonQscOfflineTabKey =
  | 'storage'
  | 'food_safety'
  | 'redline'
  | 'ledger'
  | 'food_safety_risk'

export const DEFAULT_OFFLINE_MAJOR_CATEGORIES: QscCategoryDef[] = [
  { key: 'qsc', label: 'QSC管控' },
  { key: 'storage', label: '储存规范' },
  { key: 'food_safety', label: '食安管理' },
  { key: 'redline', label: '企业红线' },
  { key: 'ledger', label: '台账' },
  { key: 'food_safety_risk', label: '食安风险' }
]

export const DEFAULT_OFFLINE_SUB_CATEGORIES: Record<NonQscOfflineTabKey, QscCategoryDef[]> = {
  storage: [
    { key: 'st-ambient', label: '常温归类' },
    { key: 'st-chilled', label: '冷藏归类' },
    { key: 'st-frozen', label: '冷冻归类' }
  ],
  food_safety: [
    { key: 'fs-material', label: '原材料管理' },
    { key: 'fs-process', label: '加工与效期' }
  ],
  redline: [
    { key: 'rl-food', label: '食安红线' },
    { key: 'rl-ops', label: '运营与监控' }
  ],
  ledger: [
    { key: 'lg-license', label: '证照台账' },
    { key: 'lg-daily', label: '日常记录' }
  ],
  food_safety_risk: [
    { key: 'fsr-expiry', label: '效期与污染' },
    { key: 'fsr-env', label: '虫害与冷链' }
  ]
}

export const DIRECT_SUB_CATEGORY = '__direct__'
export type SelfCheckTabKey = 'self_open' | 'self_close'
export type StoreMajorTabKey = 'qsc' | 'food_safety' | 'redline' | 'hygiene' | 'equipment'

export const DEFAULT_OPENING_MAJOR_CATEGORIES: QscCategoryDef[] = [
  { key: 'pre', label: '前置' },
  { key: 'day1', label: '下店前' },
  { key: 'day2', label: '开业' },
  { key: 'day3', label: '第二天' },
  { key: 'wrap', label: '离店收尾' }
]

export const DEFAULT_OPENING_SUB_CATEGORIES: Record<string, QscCategoryDef[]> = {
  pre: [
    { key: 'pre_basic', label: '01 基础事项确认' },
    { key: 'pre_material', label: '02 物料清单确认' },
    { key: 'pre_notice', label: '03 注意事项确认' }
  ],
  day1: [
    { key: 'day1_ops', label: '运营执行项' },
    { key: 'day1_mgmt', label: '管理核查项' }
  ],
  day2: [
    { key: 'day2_ops', label: '开业运营项' },
    { key: 'day2_mgmt', label: '开业管理项' }
  ],
  day3: [
    { key: 'day3_ops', label: '第二天运营项' },
    { key: 'day3_mgmt', label: '第二天管理项' }
  ],
  wrap: [
    { key: 'wrap_ops', label: '离店运营收尾' },
    { key: 'wrap_mgmt', label: '离店管理交接' }
  ]
}

export const DEFAULT_ONLINE_MAJOR_CATEGORIES: QscCategoryDef[] = [
  { key: 'online_base', label: '常规核查' }
]

export const DEFAULT_OPPORTUNITY_MAJOR_CATEGORIES: QscCategoryDef[] =
  OFFLINE_OPPORTUNITY_GROUPS.map((g) => ({ key: g.key, label: g.title }))

export const DEFAULT_SELF_CHECK_MAJOR_CATEGORIES: Record<SelfCheckTabKey, QscCategoryDef[]> = {
  self_open: [
    { key: 'qsc', label: 'QSC' },
    { key: 'food_safety', label: '食安管理' },
    { key: 'redline', label: '企业红线' }
  ],
  self_close: [
    { key: 'hygiene', label: '卫生' },
    { key: 'equipment', label: '设备工器具' }
  ]
}

export const DEFAULT_SELF_CHECK_SUB_CATEGORIES: Record<
  SelfCheckTabKey,
  Record<string, QscCategoryDef[]>
> = {
  self_open: {
    qsc: [],
    food_safety: [],
    redline: []
  },
  self_close: {
    hygiene: [],
    equipment: []
  }
}

const LEGACY_PLACEHOLDER_SUB_TO_MAJOR: Record<string, string> = {
  'sc-open-qsc-base': 'qsc',
  'sc-open-fs-base': 'food_safety',
  'sc-open-rl-base': 'redline',
  'sc-close-hygiene-base': 'hygiene',
  'sc-close-equip-base': 'equipment'
}

export interface PatrolRuleConfig {
  defaultCheckInRadiusMeters: number
  passingScore: number
  selfCheckCycleDays: number
  requireWatermarkPhoto: boolean
  allowBypassApply: boolean
  guideNotice: string
}

export const DEFAULT_OFFLINE_FOOD_SAFETY: PatrolTemplateItem[] = [
  { id: 'fs-1', group: '人员卫生-着装及防护用品', title: '员工着装规范，未佩戴任何首饰，不留长指甲、工作服保持干净；员工头套、口罩、手套佩戴规范', requirePhoto: true, photoCount: 1, scoreOptions: [3, 0], allowNotApplicable: true },
  { id: 'fs-2', group: '人员卫生-个人物品', title: '个人物品不得出现在食品处理区', requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true },
  { id: 'fs-3', group: '设备维护-洗碗机与餐具消毒', title: '洗碗机设置正确，运转正常；餐具按标准要求清洗消毒', requirePhoto: true, photoCount: 1, scoreOptions: [3, 0], allowNotApplicable: true },
  { id: 'fs-4', group: '原材料管理-先进先出与加膜加盖', title: '所有原料须做好先进先出，防护，加膜加盖，冰箱物料随手做好覆盖，高峰期常温部分原料可以揭开', requirePhoto: true, photoCount: 1, scoreOptions: [3, 0], allowNotApplicable: true },
  { id: 'fs-5', group: '原材料管理-临期物料优先使用', title: '所有临期物料单独放置，优先使用', requirePhoto: true, photoCount: 1, scoreOptions: [2, 0], allowNotApplicable: true },
  { id: 'fs-6', group: '原材料管理-原料离地放置', title: '所有原料离地放置，不得落地摆放', requirePhoto: true, photoCount: 1, scoreOptions: [2, 0], allowNotApplicable: true },
  { id: 'fs-7', group: '原材料管理-煎炸用油更换记录', title: '门店煎炸用油须定期更换并保留记录', requirePhoto: true, photoCount: 1, scoreOptions: [2, 0], allowNotApplicable: true },
  { id: 'fs-8', group: '化学品管控-单独存放与标签', title: '化学物品单独存放并正确储存使用，标签信息完整', requirePhoto: true, photoCount: 1, scoreOptions: [3, 0], allowNotApplicable: true },
  { id: 'fs-9', group: '化学品管控-消毒水配置与消毒桶专用', title: '消毒水正确配置并定期更换，盛器必须单纯使用消毒桶', requirePhoto: true, photoCount: 1, scoreOptions: [3, 0], allowNotApplicable: true },
  { id: 'fs-10', group: '交叉污染-操作过程与纸箱泡沫', title: '食品操作过程中无交叉污染现象；纸箱、泡沫不得出现在食品处理区', requirePhoto: true, photoCount: 1, scoreOptions: [3, 0], allowNotApplicable: true },
  { id: 'fs-11', group: '交叉污染-刀具砧板与工器具', title: '刀具、砧板区分使用；工器具（如刀具、剪刀、计量勺等）保持干净', requirePhoto: true, photoCount: 1, scoreOptions: [2, 0], allowNotApplicable: true },
  { id: 'fs-12', group: '虫害管理-控制装置与第三方消杀', title: '虫害控制装置（如灭蝇灯、风幕机）运转正常并定期维护（粘蝇纸更换），门店定期第三方进行消杀服务（消杀记录）', requirePhoto: true, photoCount: 1, scoreOptions: [2, 0], allowNotApplicable: true },
  { id: 'fs-13', group: '虫害管理-垃圾桶加盖', title: '垃圾桶保持加盖状态，远离加工区域', requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true },
  { id: 'fs-14', group: '消防-灭火器与灭火毯', title: '灭火器压力正确、灭火毯正确存放、悬挂不可在旁堆放物品，且在有效期内', requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true },
  { id: 'fs-15', group: '消防-疏散通道与安全出口', title: '疏散通道、安全出口保持畅通，不得堵塞、上锁、堆放杂物', requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true },
  { id: 'fs-16', group: '效期贴是否执行', title: '门店所有物料（含预包装食材、二次效期食材、开封/分装物料、半成品、酱料等）均执行效期贴；效期贴标注品名及实际到期日，标注效期与物料真实效期一致，并随物料存放位置同步张贴，遵守先进先出', requirePhoto: true, photoCount: 1, scoreOptions: [3, 0], allowNotApplicable: true },
  { id: 'fs-17', group: '净水器滤芯是否按期更换', title: '净水器滤芯是否按期更换', requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true }
]

export const DEFAULT_OFFLINE_REDLINE: PatrolTemplateItem[] = [
  { id: 'rl-1', group: '健康证', title: '门店全员必须持有有效健康证（建议老证未到期前一周、新证已经办理好）', requirePhoto: true, photoCount: 1, scoreOptions: [0], allowNotApplicable: true },
  { id: 'rl-2', group: '食材过期', title: '食品：预包装食材、二次效期食材（过期食材未使用且不超过30分钟不算红线，使用或者超过30分钟算红线）', requirePhoto: true, photoCount: 1, scoreOptions: [0], allowNotApplicable: true },
  { id: 'rl-3', group: '食材变质', title: '食材变质拆包使用红线，未拆包使用不处罚（蔬菜：毛菜不稽核提醒为主，稽核以清洗、切配过后的蔬菜为主，如台面、冰箱、外场使用中的算红线）', requirePhoto: true, photoCount: 1, scoreOptions: [0], allowNotApplicable: true },
  { id: 'rl-4', group: '污染：工器具设备、食材、包材被明显污染继续使用', title: '（1）虫害污染后的食材（包材、餐具），裸露食材掉落地上继续使用；（2）化学品污染（禁止私自购买使用杀虫剂或灭鼠药；解冻清洗食材时保持水池卫生、不得出现洗涤液）；（3）与食材直接接触设备、工器具（制冰机、搅拌机、刨肉机）等明显污染继续使用', requirePhoto: true, photoCount: 1, scoreOptions: [0], allowNotApplicable: true },
  { id: 'rl-5', group: '三无原料', title: '门店不得出现无标签（品名、生产日期、保质期）等三无原料', requirePhoto: true, photoCount: 1, scoreOptions: [0], allowNotApplicable: true },
  { id: 'rl-6', group: '门店食材按照储存标准储存', title: '（1）食材储存方式冷冻、冷藏、常温三种，冷冻、冷藏食材常温储存不得高于30分钟（包浆豆腐、牛小串、春卷、糍粑常温不得超过2小时）（冷藏原料高峰期不得一次性拿取过多、遵守少量多次原则）；（2）冷冻储存期间不得化冻', requirePhoto: true, photoCount: 1, scoreOptions: [0], allowNotApplicable: true },
  { id: 'rl-7', group: '所有原料需按标准SOP进行解冻，且解冻后不可复冻', title: '（1）解冻方式只有冷藏（特殊食材：包浆豆腐、牛小串、春卷、糍粑四种可常温解冻）；（2）解冻后的食材不可复冻（特殊食材：牛大脊除外）', requirePhoto: true, photoCount: 1, scoreOptions: [0], allowNotApplicable: true },
  { id: 'rl-8', group: '食材加热煮开煮沸与熟透标准', title: '按照SOP操作要求食材需加热到煮开煮沸，产品出品不得有未熟透现象，出品食材需完全熟透', requirePhoto: true, photoCount: 1, scoreOptions: [0], allowNotApplicable: true },
  { id: 'rl-9', group: '员工伤口不裸露与疾病管控', title: '有发烧腹泻等有碍食品卫生的疾病情况不得加工食品；有伤口需及时创口贴包扎伤口不暴露', requirePhoto: true, photoCount: 1, scoreOptions: [0], allowNotApplicable: true },
  { id: 'rl-10', group: '手部伤口接触食材防护', title: '手部有伤口不可直接接触食材（轻微伤口带上两层手套可正常操作）', requirePhoto: true, photoCount: 1, scoreOptions: [0], allowNotApplicable: true },
  { id: 'rl-11', group: '冷冻原料验收与入库时效', title: '冷冻原料验收、储存期间不得化冻，冷冻、冷藏原料接货到收纳冰箱不得超过1小时；来货边角轻微化冻可以让步接收，来货化冻严重（汤汤水水）不得接收', requirePhoto: true, photoCount: 1, scoreOptions: [0], allowNotApplicable: true },
  { id: 'rl-12', group: '生熟（荤素）分开存放', title: '生熟（荤素）要分开存放（生熟制品见包装标签）；肉串、肉酱原料冷藏储存时需单独放置在物料盒内', requirePhoto: true, photoCount: 1, scoreOptions: [0], allowNotApplicable: true },
  { id: 'rl-13', group: '食材自采', title: '不得采购除公司订货系统上的食材（蔬菜类除外）', requirePhoto: true, photoCount: 1, scoreOptions: [0], allowNotApplicable: true },
  { id: 'rl-14', group: '监控设备保持开启状态且正常工作', title: '监控设备24小时保持开启状态，非人为导致当日需报备（设备损坏、停电）', requirePhoto: true, photoCount: 1, scoreOptions: [0], allowNotApplicable: true },
  { id: 'rl-15', group: '监控角度不得擅自调整、遮挡', title: '监控角度不得擅自调整（如需调整需提前报备、审批）', requirePhoto: true, photoCount: 1, scoreOptions: [0], allowNotApplicable: true }
]

export const DEFAULT_OFFLINE_STORAGE: PatrolTemplateItem[] = [
  { id: 'st-1', group: '常温归类-分区明确', title: '按物料类别划分区域：调味品区、干货区、酱料区、清洁用品区、备用耗材区等', requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true },
  { id: 'st-2', group: '常温归类-同类物品集中存放', title: '同类物品集中存放，避免混放（如：所有瓶装酱料放一层，所有袋装调料放另一层）', requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true },
  { id: 'st-3', group: '常温归类-垂直分层', title: '重物在下底层：放置较重、体积大的容器（如5L桶装液体、大袋米线饵丝、整箱整袋包装）；中层：放置常用物品（如每日使用的酱料瓶、小包装调料）；上层：放置轻量、不常用或备用物品（如备用塑料筐、纸箱、季节性物料）', requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true },
  { id: 'st-4', group: '常温归类-标签可视', title: '标签可视，一目了然，每层货架前端或侧面张贴分类标签，字体清晰、防水耐油；透明收纳箱外贴标签，注明内容物及保质期（如“蒜油 - 2025.06.01”）', requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true },
  { id: 'st-5', group: '常温归类-酱料桶复用标签', title: '酱料桶使用完毕储存其他物品时需去原标签，张贴对应储存物品标签', requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true },
  { id: 'st-6', group: '冷藏冰箱归类-分区隔离（上熟下生）', title: '分区隔离（防污染）上熟下生：熟食、即食品放上层；生肉、水产放下层或底层，防止血水滴落污染；怕串味的放门侧，不要放在冷气直吹处', requirePhoto: true, photoCount: 1, scoreOptions: [3, 0], allowNotApplicable: true },
  { id: 'st-7', group: '冷藏冰箱归类-密封贴标（防变质）', title: '必须封口：所有东西必须加盖、覆膜或用密封盒装好，禁止裸露；先进先出：盒子外贴标签（品名+日期），旧的在前，新的在后，先产先用', requirePhoto: true, photoCount: 1, scoreOptions: [2, 0], allowNotApplicable: true },
  { id: 'st-8', group: '冷藏冰箱归类-温度达标', title: '冷藏0-8℃，冷冻-18℃以下；每天早晚看一眼温度计并记录，坏了马上报修', requirePhoto: true, photoCount: 1, scoreOptions: [3, 0], allowNotApplicable: true },
  { id: 'st-9', group: '冷藏冰箱归类-清洁整理（无死角）', title: '每周除霜、擦内壁，不放私人物品和杂物；食品容器离后壁5cm，离地10cm，保证冷气循环', requirePhoto: true, photoCount: 1, scoreOptions: [2, 0], allowNotApplicable: true },
  { id: 'st-10', group: '冷冻冰箱归类-分区明确，生熟严格分离', title: '上层：熟食、即食品（卤牛肉、酱料）→ 胶盒密封，贴标签（品名+时间）；中层：半成品（切好的牛肉、蔬菜、调制料）→ 分盒装，标注“品名”+日期；下层/底层：生肉、海鲜、禽类 → 密封袋/盒装，贴“生”+日期，远离熟食；抽屉区：绿叶菜、菌菇 → 保持透气，避免挤压', requirePhoto: true, photoCount: 1, scoreOptions: [3, 0], allowNotApplicable: true }
]

export const DEFAULT_OFFLINE_LEDGER: PatrolTemplateItem[] = [
  { id: 'lg-1', group: '证照与健康证台账', title: '营业执照、食品经营许可证及全员健康证在有效期内，台账登记齐全且现场公示', requirePhoto: true, photoCount: 1, scoreOptions: [2, 0], allowNotApplicable: true },
  { id: 'lg-2', group: '进货查验与索证索票', title: '原料进货台账、供应商资质及批次检验报告归档完整，可追溯', requirePhoto: true, photoCount: 1, scoreOptions: [2, 0], allowNotApplicable: true },
  { id: 'lg-3', group: '晨检与消毒记录台账', title: '每日员工晨检、餐具消毒、冰箱测温及废油处置台账记录规范无漏填', requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true },
  { id: 'lg-4', group: '耗材与报损台账', title: '食材损耗、退换货及物料领用台账登记清晰准确', requirePhoto: false, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true }
]

export const DEFAULT_OFFLINE_FOOD_SAFETY_RISK: PatrolTemplateItem[] = [
  { id: 'fsr-1', group: '临期/过期原料风险', title: '严查库房、冰箱及操作台临期与过期原料，无涂改效期标签或超期使用风险', requirePhoto: true, photoCount: 1, scoreOptions: [3, 0], allowNotApplicable: true },
  { id: 'fsr-2', group: '生熟交叉污染风险', title: '砧板、刀具、抹布及容器色标清晰、生熟严格分开，无交叉污染隐患', requirePhoto: true, photoCount: 1, scoreOptions: [3, 0], allowNotApplicable: true },
  { id: 'fsr-3', group: '虫害与异物混入风险', title: '灭蝇灯、挡鼠板、防虫帘完好，无虫害踪迹及钢丝球/碎屑等异物落入风险', requirePhoto: true, photoCount: 1, scoreOptions: [2, 0], allowNotApplicable: true },
  { id: 'fsr-4', group: '冷链断链与复温风险', title: '冷藏冷冻设备温度稳定达标，食材无长时间常温暴露或反复解冻风险', requirePhoto: true, photoCount: 1, scoreOptions: [2, 0], allowNotApplicable: true }
]

export interface SpecialDishDispatchConfig {
  /** 是否已执行下发 */
  dispatched: boolean
  /** 指定下发的门店 ID 列表 */
  targetStoreIds: string[]
  /** 指定下发的门店名称列表（用于跨源兼容匹配） */
  targetStoreNames?: string[]
  /** 最近一次执行下发的时间 */
  dispatchedAt?: string
}

export interface PatrolConfigState {
  openingSections: Record<string, OpeningCheckTemplateItem[]>
  openingMajorCategories: QscCategoryDef[]
  openingSubCategories: Record<string, QscCategoryDef[]>
  offlineOpportunities: OfflineOpportunityDef[]
  opportunityMajorCategories: QscCategoryDef[]
  opportunitySubCategories: Record<string, QscCategoryDef[]>
  offlineMajorCategories: QscCategoryDef[]
  offlineQscCategories: QscCategoryDef[]
  offlineSubCategories: Record<string, QscCategoryDef[]>
  offlineQscItems: QscCheckItemDef[]
  offlineSpecialDishes: SpecialFocusDishDef[]
  specialDishDispatch: SpecialDishDispatchConfig
  offlineFoodSafety: PatrolTemplateItem[]
  offlineRedline: PatrolTemplateItem[]
  offlineStorage: PatrolTemplateItem[]
  offlineLedger: PatrolTemplateItem[]
  offlineFoodSafetyRisk: PatrolTemplateItem[]
  offlineCustomChecklists: Record<string, PatrolTemplateItem[]>
  offlineChecklist: PatrolTemplateItem[]
  onlineChecklist: PatrolTemplateItem[]
  onlineMajorCategories: QscCategoryDef[]
  onlineSubCategories: Record<string, QscCategoryDef[]>
  selfCheckChecklist: PatrolTemplateItem[]
  selfCheckOpenChecklist: PatrolTemplateItem[]
  selfCheckCloseChecklist: PatrolTemplateItem[]
  selfCheckMajorCategories: Record<SelfCheckTabKey, QscCategoryDef[]>
  selfCheckSubCategories: Record<SelfCheckTabKey, Record<string, QscCategoryDef[]>>
  rules: PatrolRuleConfig
  updatedAt: string
}

const STORAGE_KEY = 'bonbon:patrol-config:v1'
const listeners = new Set<() => void>()

export const DEFAULT_SELF_CHECK_OPEN_CHECKLIST: PatrolTemplateItem[] = [
  { id: 'self-open-1', group: '开档备料', title: '当日备料效期标签齐全，鲜度与冷藏冷冻温度符合标准', requirePhoto: true, photoCount: 1, scoreOptions: [0, -1, -2], allowNotApplicable: true },
  { id: 'self-open-2', group: '开档品控', title: '首份/首杯出品克重、温度及口感开档试吃合格', requirePhoto: true, photoCount: 1, scoreOptions: [0, -1, -2], allowNotApplicable: true },
  { id: 'self-open-3', group: '前厅环境', title: '前厅桌椅、收银台、灯箱招牌及地面清洁无积水', requirePhoto: true, photoCount: 1, scoreOptions: [0, -1, -2], allowNotApplicable: true },
  { id: 'self-open-4', group: '后厨设备', title: '核心设备预热正常、水电气开启点检无异常', requirePhoto: false, photoCount: 1, scoreOptions: [0, -1, -2], allowNotApplicable: true },
  { id: 'self-open-5', group: '人员仪容', title: '当班伙伴着装整洁、佩戴工牌及帽罩规范，健康证有效', requirePhoto: true, photoCount: 1, scoreOptions: [0, -1, -2], allowNotApplicable: true }
]

export const DEFAULT_SELF_CHECK_CLOSE_CHECKLIST: PatrolTemplateItem[] = [
  { id: 'self-close-1', majorCategory: 'hygiene', group: '食材封存', title: '剩余食材按标准分类加盖封存、张贴效期并归位冷藏', requirePhoto: true, photoCount: 1, scoreOptions: [0, 0], scoreMode: 'pass_fail', allowNotApplicable: true },
  { id: 'self-close-2', majorCategory: 'hygiene', group: '后厨清洁', title: '操作台、灶具、滤网、地沟及地面彻底刷洗无油污残留', requirePhoto: true, photoCount: 2, scoreOptions: [0, 0], scoreMode: 'pass_fail', allowNotApplicable: true },
  { id: 'self-close-3', majorCategory: 'hygiene', group: '器具消毒', title: '餐具、刀具、砧板清洗消毒归位，垃圾清运并更换垃圾袋', requirePhoto: true, photoCount: 1, scoreOptions: [0, 0], scoreMode: 'pass_fail', allowNotApplicable: true },
  { id: 'self-close-4', majorCategory: 'equipment', group: '水电安全', title: '燃气总阀、非必开电源及空调照明全部关闭确认', requirePhoto: true, photoCount: 1, scoreOptions: [0, 0], scoreMode: 'pass_fail', allowNotApplicable: true },
  { id: 'self-close-5', majorCategory: 'equipment', group: '门窗收银', title: '收银日结对账完成，门窗锁闭与消防通道检查无异常', requirePhoto: false, photoCount: 1, scoreOptions: [0, 0], scoreMode: 'pass_fail', allowNotApplicable: true }
]

export const DEFAULT_SELF_CHECK_CHECKLIST: PatrolTemplateItem[] = [
  ...DEFAULT_SELF_CHECK_OPEN_CHECKLIST
]

function nowLabel(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function createDefaultPatrolConfig(): PatrolConfigState {
  return {
    openingSections: {},
    openingMajorCategories: DEFAULT_OPENING_MAJOR_CATEGORIES.map((c) => ({ ...c })),
    openingSubCategories: Object.fromEntries(
      Object.entries(DEFAULT_OPENING_SUB_CATEGORIES).map(([k, list]) => [
        k,
        list.map((c) => ({ ...c }))
      ])
    ),
    offlineOpportunities: DEFAULT_OFFLINE_OPPORTUNITIES.map((item) => ({ ...item })),
    opportunityMajorCategories: DEFAULT_OPPORTUNITY_MAJOR_CATEGORIES.map((c) => ({ ...c })),
    opportunitySubCategories: Object.fromEntries(
      DEFAULT_OPPORTUNITY_MAJOR_CATEGORIES.map((m) => [m.key, []])
    ),
    offlineMajorCategories: DEFAULT_OFFLINE_MAJOR_CATEGORIES.map((c) => ({ ...c })),
    offlineQscCategories: QSC_CATEGORIES.map((cat) => ({ ...cat })),
    offlineSubCategories: {
      storage: DEFAULT_OFFLINE_SUB_CATEGORIES.storage.map((c) => ({ ...c })),
      food_safety: DEFAULT_OFFLINE_SUB_CATEGORIES.food_safety.map((c) => ({ ...c })),
      redline: DEFAULT_OFFLINE_SUB_CATEGORIES.redline.map((c) => ({ ...c })),
      ledger: DEFAULT_OFFLINE_SUB_CATEGORIES.ledger.map((c) => ({ ...c })),
      food_safety_risk: DEFAULT_OFFLINE_SUB_CATEGORIES.food_safety_risk.map((c) => ({ ...c }))
    },
    offlineQscItems: QSC_CHECK_ITEMS.map((item) => ({ ...item })),
    offlineSpecialDishes: DEFAULT_SPECIAL_FOCUS_DISHES.map((item) => ({ ...item })),
    specialDishDispatch: {
      dispatched: false,
      targetStoreIds: [],
      targetStoreNames: []
    },
    offlineFoodSafety: DEFAULT_OFFLINE_FOOD_SAFETY.map((item) => ({ ...item })),
    offlineRedline: DEFAULT_OFFLINE_REDLINE.map((item) => ({ ...item })),
    offlineStorage: DEFAULT_OFFLINE_STORAGE.map((item) => ({ ...item })),
    offlineLedger: DEFAULT_OFFLINE_LEDGER.map((item) => ({ ...item })),
    offlineFoodSafetyRisk: DEFAULT_OFFLINE_FOOD_SAFETY_RISK.map((item) => ({ ...item })),
    offlineCustomChecklists: {},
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
    onlineMajorCategories: DEFAULT_ONLINE_MAJOR_CATEGORIES.map((c) => ({ ...c })),
    onlineSubCategories: Object.fromEntries(
      DEFAULT_ONLINE_MAJOR_CATEGORIES.map((m) => [m.key, []])
    ),
    selfCheckChecklist: DEFAULT_SELF_CHECK_CHECKLIST.map((item) => ({ ...item })),
    selfCheckOpenChecklist: DEFAULT_SELF_CHECK_OPEN_CHECKLIST.map((item) => ({ ...item })),
    selfCheckCloseChecklist: DEFAULT_SELF_CHECK_CLOSE_CHECKLIST.map((item) => ({ ...item })),
    selfCheckMajorCategories: {
      self_open: DEFAULT_SELF_CHECK_MAJOR_CATEGORIES.self_open.map((c) => ({ ...c })),
      self_close: DEFAULT_SELF_CHECK_MAJOR_CATEGORIES.self_close.map((c) => ({ ...c }))
    },
    selfCheckSubCategories: {
      self_open: {
        qsc: DEFAULT_SELF_CHECK_SUB_CATEGORIES.self_open.qsc.map((c) => ({ ...c })),
        food_safety: DEFAULT_SELF_CHECK_SUB_CATEGORIES.self_open.food_safety.map((c) => ({ ...c })),
        redline: DEFAULT_SELF_CHECK_SUB_CATEGORIES.self_open.redline.map((c) => ({ ...c }))
      },
      self_close: {
        hygiene: DEFAULT_SELF_CHECK_SUB_CATEGORIES.self_close.hygiene.map((c) => ({ ...c })),
        equipment: DEFAULT_SELF_CHECK_SUB_CATEGORIES.self_close.equipment.map((c) => ({ ...c }))
      }
    },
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
  fallback: PatrolTemplateItem[],
  allowEmpty = false
): PatrolTemplateItem[] {
  if (!Array.isArray(raw)) return fallback.map((i) => ({ ...i }))
  const cleaned: PatrolTemplateItem[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const r = row as Partial<PatrolTemplateItem>
    const title = typeof r.title === 'string' ? r.title.trim() : ''
    if (!title) continue
    const finiteScores = Array.isArray(r.scoreOptions)
      ? r.scoreOptions.map((v) => Number(v)).filter((v) => Number.isFinite(v))
      : undefined
    const rawScores = finiteScores
      ? finiteScores.length >= 2 && finiteScores.every((v) => v === 0)
        ? [0, 0]
        : Array.from(new Set(finiteScores))
      : undefined
    const rawPhotoCount =
      typeof r.photoCount === 'number' && Number.isFinite(r.photoCount)
        ? Math.min(9, Math.max(1, Math.round(r.photoCount)))
        : undefined
    cleaned.push({
      id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `tpl-${Date.now()}-${cleaned.length}`,
      group: typeof r.group === 'string' && r.group.trim() ? r.group.trim() : '基础项',
      title,
      ...(typeof r.requirePhoto === 'boolean' ? { requirePhoto: r.requirePhoto } : {}),
      ...(rawPhotoCount !== undefined ? { photoCount: rawPhotoCount } : {}),
      ...(rawScores && rawScores.length > 0 ? { scoreOptions: rawScores } : {}),
      ...(r.scoreMode === 'score' || r.scoreMode === 'pass_fail'
        ? { scoreMode: r.scoreMode }
        : {}),
      ...(typeof r.allowNotApplicable === 'boolean'
        ? { allowNotApplicable: r.allowNotApplicable }
        : {}),
      ...(typeof r.rectifyHours === 'number' &&
      Number.isFinite(r.rectifyHours) &&
      r.rectifyHours >= 0
        ? { rectifyHours: Math.round(r.rectifyHours) }
        : {}),
      ...(typeof r.rectifyPhotoGuide === 'string' && r.rectifyPhotoGuide.trim()
        ? { rectifyPhotoGuide: r.rectifyPhotoGuide.trim() }
        : {}),
      ...(typeof r.majorCategory === 'string' && r.majorCategory.trim()
        ? { majorCategory: r.majorCategory.trim() }
        : {}),
      ...(typeof r.subCategory === 'string' && r.subCategory.trim()
        ? { subCategory: r.subCategory.trim() }
        : {})
    })
  }
  return cleaned.length > 0 || allowEmpty ? cleaned : fallback.map((i) => ({ ...i }))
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
    const rawOpening: Record<string, OpeningCheckTemplateItem[]> =
      parsed.openingSections && typeof parsed.openingSections === 'object'
        ? (parsed.openingSections as Record<string, OpeningCheckTemplateItem[]>)
        : {}
    const rawOpportunities =
      Array.isArray(parsed.offlineOpportunities) && parsed.offlineOpportunities.length > 0
        ? parsed.offlineOpportunities.filter(
            (x) => x && typeof x.title === 'string' && x.title.trim()
          )
        : def.offlineOpportunities
    const sanitizeCatList = (arr: unknown): QscCategoryDef[] =>
      Array.isArray(arr)
        ? arr
            .filter(
              (c): c is QscCategoryDef =>
                Boolean(c) &&
                typeof c.key === 'string' &&
                Boolean(c.key.trim()) &&
                typeof c.label === 'string' &&
                Boolean(c.label.trim())
            )
            .map((c) => ({ key: c.key.trim(), label: c.label.trim() }))
        : []

    const rawOfflineMajorCategories: QscCategoryDef[] = (() => {
      const valid = sanitizeCatList(parsed.offlineMajorCategories)
      return valid.length > 0 ? valid : def.offlineMajorCategories.map((c) => ({ ...c }))
    })()

    const rawQscCategories: QscCategoryDef[] = Array.isArray(parsed.offlineQscCategories)
      ? sanitizeCatList(parsed.offlineQscCategories)
      : def.offlineQscCategories
    const stdQscMap = new Map(STANDARD_QSC_42_ITEMS.map((item) => [item.id, item]))
    const legacyQscIdRe = /^qsc-(r|q|s|c|o)\d+$/
    const validQscCats = new Set(rawQscCategories.map((c) => c.key))
    const hasSavedQscArray = Array.isArray(parsed.offlineQscItems)
    const rawQsc = hasSavedQscArray
      ? (() => {
          const validRows = parsed.offlineQscItems!.filter(
            (x) =>
              x &&
              typeof x.title === 'string' &&
              x.title.trim() &&
              (!x.category ||
                x.category === DIRECT_SUB_CATEGORY ||
                rawQscCategories.length === 0 ||
                validQscCats.has(x.category)) &&
              !legacyQscIdRe.test(x.id)
          )
          /* 仅当旧缓存里全部是已废弃的 legacy id（过滤后为空且原数组非空）时才回落默认 42 项；其余情况严格尊重用户的删除与编辑 */
          if (validRows.length === 0 && parsed.offlineQscItems!.length > 0) {
            return def.offlineQscItems
          }
          return validRows.map((x) => {
            const std = stdQscMap.get(x.id)
            if (std && !x.standard && x.title.includes('：')) {
              return { ...x, title: std.title, standard: std.standard }
            }
            return x
          })
        })()
      : def.offlineQscItems
    const rawDishes =
      Array.isArray(parsed.offlineSpecialDishes) && parsed.offlineSpecialDishes.length > 0
        ? parsed.offlineSpecialDishes.filter((x) => x && typeof x.name === 'string' && x.name.trim())
        : def.offlineSpecialDishes

    const rawDispatch = parsed.specialDishDispatch
    const specialDishDispatch: SpecialDishDispatchConfig =
      rawDispatch && typeof rawDispatch === 'object'
        ? {
            dispatched: Boolean(rawDispatch.dispatched),
            targetStoreIds: Array.isArray(rawDispatch.targetStoreIds)
              ? rawDispatch.targetStoreIds.filter((x): x is string => typeof x === 'string' && Boolean(x.trim()))
              : [],
            targetStoreNames: Array.isArray(rawDispatch.targetStoreNames)
              ? rawDispatch.targetStoreNames.filter((x): x is string => typeof x === 'string' && Boolean(x.trim()))
              : [],
            dispatchedAt: typeof rawDispatch.dispatchedAt === 'string' ? rawDispatch.dispatchedAt : undefined
          }
        : { dispatched: false, targetStoreIds: [], targetStoreNames: [] }

    const rawSubCategories: Record<string, QscCategoryDef[]> = {
      storage: def.offlineSubCategories.storage.map((c) => ({ ...c })),
      food_safety: def.offlineSubCategories.food_safety.map((c) => ({ ...c })),
      redline: def.offlineSubCategories.redline.map((c) => ({ ...c })),
      ledger: def.offlineSubCategories.ledger.map((c) => ({ ...c })),
      food_safety_risk: def.offlineSubCategories.food_safety_risk.map((c) => ({ ...c }))
    }
    for (const m of rawOfflineMajorCategories) {
      if (!(m.key in rawSubCategories) && m.key !== 'qsc') {
        rawSubCategories[m.key] = []
      }
    }
    if (parsed.offlineSubCategories && typeof parsed.offlineSubCategories === 'object') {
      for (const [ek, ev] of Object.entries(parsed.offlineSubCategories as Record<string, unknown>)) {
        if (!Array.isArray(ev)) continue
        rawSubCategories[ek] = sanitizeCatList(ev)
      }
    }

    const rawOfflineCustomChecklists: Record<string, PatrolTemplateItem[]> = {}
    if (parsed.offlineCustomChecklists && typeof parsed.offlineCustomChecklists === 'object') {
      for (const [ck, cv] of Object.entries(parsed.offlineCustomChecklists)) {
        if (!Array.isArray(cv)) continue
        rawOfflineCustomChecklists[ck] = sanitizeItems(cv, [], true)
      }
    }

    const rawSelfCheckMajorCategories: Record<SelfCheckTabKey, QscCategoryDef[]> = {
      self_open: def.selfCheckMajorCategories.self_open.map((c) => ({ ...c })),
      self_close: def.selfCheckMajorCategories.self_close.map((c) => ({ ...c }))
    }
    if (parsed.selfCheckMajorCategories && typeof parsed.selfCheckMajorCategories === 'object') {
      for (const k of ['self_open', 'self_close'] as SelfCheckTabKey[]) {
        const valid = sanitizeCatList(
          (parsed.selfCheckMajorCategories as Record<string, unknown>)[k]
        )
        if (valid.length > 0) rawSelfCheckMajorCategories[k] = valid
      }
    }

    const rawSelfCheckSubCategories: Record<SelfCheckTabKey, Record<string, QscCategoryDef[]>> = {
      self_open: Object.fromEntries(
        rawSelfCheckMajorCategories.self_open.map((m) => [m.key, []])
      ),
      self_close: Object.fromEntries(
        rawSelfCheckMajorCategories.self_close.map((m) => [m.key, []])
      )
    }
    if (parsed.selfCheckSubCategories && typeof parsed.selfCheckSubCategories === 'object') {
      const normalizeSubList = (arr: unknown): QscCategoryDef[] => {
        const valid = sanitizeCatList(arr)
        if (
          valid.length === 1 &&
          valid[0].key in LEGACY_PLACEHOLDER_SUB_TO_MAJOR &&
          valid[0].label === '常规项'
        ) {
          return []
        }
        return valid
      }
      for (const k of ['self_open', 'self_close'] as SelfCheckTabKey[]) {
        const entry = (parsed.selfCheckSubCategories as Record<string, unknown>)[k]
        if (Array.isArray(entry)) {
          const valid = normalizeSubList(entry)
          const firstKey = rawSelfCheckMajorCategories[k][0]?.key
          if (firstKey) rawSelfCheckSubCategories[k][firstKey] = valid
        } else if (entry && typeof entry === 'object') {
          for (const [ek, ev] of Object.entries(entry as Record<string, unknown>)) {
            if (!Array.isArray(ev)) continue
            rawSelfCheckSubCategories[k][ek] = normalizeSubList(ev)
          }
        }
      }
    }

    const migrateSelfCheckItems = (
      list: PatrolTemplateItem[],
      subs: Record<string, QscCategoryDef[]>
    ): PatrolTemplateItem[] => {
      const subToMajor = new Map<string, string>()
      for (const [mk, cats] of Object.entries(subs)) {
        for (const c of cats) {
          subToMajor.set(c.key, mk)
        }
      }
      return list.map((item) => {
        if (item.subCategory && item.subCategory in LEGACY_PLACEHOLDER_SUB_TO_MAJOR) {
          if (!subToMajor.has(item.subCategory)) {
            const { subCategory, ...rest } = item
            return {
              ...rest,
              majorCategory: rest.majorCategory || LEGACY_PLACEHOLDER_SUB_TO_MAJOR[subCategory]
            }
          }
        }
        if (!item.majorCategory && item.subCategory) {
          const mappedMajor = subToMajor.get(item.subCategory)
          if (mappedMajor) {
            return { ...item, majorCategory: mappedMajor }
          }
        }
        return item
      })
    }

    const rawOpeningMajorCategories: QscCategoryDef[] = (() => {
      const valid = sanitizeCatList(parsed.openingMajorCategories)
      return valid.length > 0 ? valid : def.openingMajorCategories.map((c) => ({ ...c }))
    })()

    const rawOpeningSubCategories: Record<string, QscCategoryDef[]> = Object.fromEntries(
      Object.entries(def.openingSubCategories).map(([k, list]) => [k, list.map((c) => ({ ...c }))])
    )
    for (const m of rawOpeningMajorCategories) {
      if (!(m.key in rawOpeningSubCategories)) rawOpeningSubCategories[m.key] = []
    }
    if (parsed.openingSubCategories && typeof parsed.openingSubCategories === 'object') {
      for (const [ek, ev] of Object.entries(parsed.openingSubCategories as Record<string, unknown>)) {
        if (!Array.isArray(ev)) continue
        rawOpeningSubCategories[ek] = sanitizeCatList(ev)
      }
    }

    const rawOnlineMajorCategories: QscCategoryDef[] = (() => {
      const valid = sanitizeCatList(parsed.onlineMajorCategories)
      return valid.length > 0 ? valid : def.onlineMajorCategories.map((c) => ({ ...c }))
    })()

    const rawOnlineSubCategories: Record<string, QscCategoryDef[]> = Object.fromEntries(
      rawOnlineMajorCategories.map((m) => [m.key, []])
    )
    if (parsed.onlineSubCategories && typeof parsed.onlineSubCategories === 'object') {
      for (const [ek, ev] of Object.entries(parsed.onlineSubCategories as Record<string, unknown>)) {
        if (!Array.isArray(ev)) continue
        rawOnlineSubCategories[ek] = sanitizeCatList(ev)
      }
    }

    const rawOpportunityMajorCategories: QscCategoryDef[] = (() => {
      const valid = sanitizeCatList(parsed.opportunityMajorCategories)
      return valid.length > 0 ? valid : def.opportunityMajorCategories.map((c) => ({ ...c }))
    })()

    const rawOpportunitySubCategories: Record<string, QscCategoryDef[]> = Object.fromEntries(
      rawOpportunityMajorCategories.map((m) => [m.key, []])
    )
    if (parsed.opportunitySubCategories && typeof parsed.opportunitySubCategories === 'object') {
      for (const [ek, ev] of Object.entries(parsed.opportunitySubCategories as Record<string, unknown>)) {
        if (!Array.isArray(ev)) continue
        rawOpportunitySubCategories[ek] = sanitizeCatList(ev)
      }
    }

    cachedConfig = {
      openingSections: rawOpening,
      openingMajorCategories: rawOpeningMajorCategories,
      openingSubCategories: rawOpeningSubCategories,
      offlineOpportunities: rawOpportunities,
      opportunityMajorCategories: rawOpportunityMajorCategories,
      opportunitySubCategories: rawOpportunitySubCategories,
      offlineMajorCategories: rawOfflineMajorCategories,
      offlineQscCategories: rawQscCategories,
      offlineSubCategories: rawSubCategories,
      offlineQscItems: rawQsc,
      offlineSpecialDishes: rawDishes,
      specialDishDispatch,
      offlineFoodSafety: sanitizeItems(parsed.offlineFoodSafety, def.offlineFoodSafety),
      offlineRedline: sanitizeItems(parsed.offlineRedline, def.offlineRedline),
      offlineStorage: sanitizeItems(parsed.offlineStorage, def.offlineStorage),
      offlineLedger: sanitizeItems(parsed.offlineLedger, def.offlineLedger),
      offlineFoodSafetyRisk: sanitizeItems(
        parsed.offlineFoodSafetyRisk,
        def.offlineFoodSafetyRisk
      ),
      offlineCustomChecklists: rawOfflineCustomChecklists,
      offlineChecklist: sanitizeItems(parsed.offlineChecklist, def.offlineChecklist),
      onlineChecklist: sanitizeItems(parsed.onlineChecklist, def.onlineChecklist),
      onlineMajorCategories: rawOnlineMajorCategories,
      onlineSubCategories: rawOnlineSubCategories,
      selfCheckChecklist: sanitizeItems(parsed.selfCheckChecklist, def.selfCheckChecklist),
      selfCheckOpenChecklist: migrateSelfCheckItems(
        sanitizeItems(
          parsed.selfCheckOpenChecklist ?? parsed.selfCheckChecklist,
          def.selfCheckOpenChecklist
        ),
        rawSelfCheckSubCategories.self_open
      ),
      selfCheckCloseChecklist: migrateSelfCheckItems(
        sanitizeItems(parsed.selfCheckCloseChecklist, def.selfCheckCloseChecklist),
        rawSelfCheckSubCategories.self_close
      ),
      selfCheckMajorCategories: rawSelfCheckMajorCategories,
      selfCheckSubCategories: rawSelfCheckSubCategories,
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
  const onHydrated = () => {
    cachedRaw = null
    listener()
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage)
    window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, onHydrated)
  }
  return () => {
    listeners.delete(listener)
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener(CLOUD_STATE_HYDRATED_EVENT, onHydrated)
    }
  }
}

export function getPatrolConfig(): PatrolConfigState {
  return readConfig()
}

export function getPatrolPassingScore(): number {
  const score = readConfig().rules.passingScore
  return typeof score === 'number' && Number.isFinite(score) ? score : 80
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
      void flushCloudSyncNow()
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
    openingMajorCategories: def.openingMajorCategories,
    openingSubCategories: def.openingSubCategories,
    offlineOpportunities: def.offlineOpportunities,
    opportunityMajorCategories: def.opportunityMajorCategories,
    opportunitySubCategories: def.opportunitySubCategories,
    offlineMajorCategories: def.offlineMajorCategories,
    offlineQscCategories: def.offlineQscCategories,
    offlineSubCategories: def.offlineSubCategories,
    offlineQscItems: def.offlineQscItems,
    offlineSpecialDishes: def.offlineSpecialDishes,
    specialDishDispatch: def.specialDishDispatch,
    offlineFoodSafety: def.offlineFoodSafety,
    offlineRedline: def.offlineRedline,
    offlineStorage: def.offlineStorage,
    offlineLedger: def.offlineLedger,
    offlineFoodSafetyRisk: def.offlineFoodSafetyRisk,
    offlineCustomChecklists: {},
    offlineChecklist: def.offlineChecklist,
    onlineChecklist: def.onlineChecklist,
    onlineMajorCategories: def.onlineMajorCategories,
    onlineSubCategories: def.onlineSubCategories,
    selfCheckChecklist: def.selfCheckChecklist,
    selfCheckOpenChecklist: def.selfCheckOpenChecklist,
    selfCheckCloseChecklist: def.selfCheckCloseChecklist,
    selfCheckMajorCategories: def.selfCheckMajorCategories,
    selfCheckSubCategories: def.selfCheckSubCategories,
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
      : key === 'self_check_open'
        ? cfg.selfCheckOpenChecklist
        : key === 'self_check_close'
          ? cfg.selfCheckCloseChecklist
          : key === 'self_check'
            ? cfg.selfCheckOpenChecklist
            : cfg.offlineChecklist
  return list.map((item) => ({
    id: item.id,
    group: item.group,
    title: item.title,
    passed: true,
    ...(item.requirePhoto ? { requirePhoto: true, photoCount: item.photoCount ?? 1 } : {}),
    ...(item.scoreOptions && item.scoreOptions.length > 0
      ? { scoreOptions: [...item.scoreOptions] }
      : {}),
    ...(item.scoreMode ? { scoreMode: item.scoreMode } : {}),
    ...(item.allowNotApplicable ? { allowNotApplicable: true } : {}),
    ...(item.majorCategory ? { majorCategory: item.majorCategory } : {}),
    ...(item.subCategory ? { subCategory: item.subCategory } : {}),
    ...(typeof item.rectifyHours === 'number' ? { rectifyHours: item.rectifyHours } : {}),
    ...(item.rectifyPhotoGuide ? { rectifyPhotoGuide: item.rectifyPhotoGuide } : {})
  }))
}

export function buildSelfCheckChecklistFromConfig(
  shift: SelfCheckShift
): PatrolChecklistItem[] {
  return buildChecklistFromConfig(shift === 'close' ? 'self_check_close' : 'self_check_open')
}

/** 判断指定门店是否可在线下巡检中看到「专项重点菜品」表（必须已执行下发且命中指定门店） */
export function isSpecialDishVisibleForStore(
  cfg: PatrolConfigState,
  storeId?: string,
  storeName?: string
): boolean {
  const dispatch = cfg.specialDishDispatch
  if (!dispatch?.dispatched) return false
  if (storeId && dispatch.targetStoreIds.includes(storeId)) return true
  if (storeName && dispatch.targetStoreNames?.includes(storeName)) return true
  return false
}

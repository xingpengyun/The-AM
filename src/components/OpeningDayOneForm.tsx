import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import MobileGlassDateTimePicker from '@/components/MobileGlassDateTimePicker'
import { getOpeningSectionItems } from '@/data/patrol-config'
import type { OpeningFormSnapshot } from '@/data/patrol-reports'

interface CheckItem {
  id: string
  title: string
  defaultText: string
  placeholder?: string
  checked: boolean
  text: string
}

export const DEFAULT_OPS_ITEMS: Omit<CheckItem, 'checked' | 'text'>[] = [
  {
    id: 'd1-o1',
    title: '1. 门店环境与证照',
    defaultText:
      '门店环境与证照：试做物料到位、灯光/绿植/陈列调整、品牌形象合规；营业执照、卫生许可证、健康证齐备情况'
  },
  {
    id: 'd1-o2',
    title: '2. 物料与出品验收',
    defaultText: '物料与出品验收：开锅确认、全菜品试菜、操作与出品标准校正确认'
  },
  {
    id: 'd1-o3',
    title: '3. 备货标准检查',
    defaultText: '备货标准检查：米线/汤/牛肉等核心物料备货量与储存核查'
  },
  {
    id: 'd1-o4',
    title: '4. 线上菜单核对与基础答疑',
    defaultText:
      '线上菜单核对与基础答疑：核对线上菜单信息，讲解菜品特殊点（口味/忌口/做法差异），确保员工答得上顾客提问'
  },
  {
    id: 'd1-o5',
    title: '5. 设备与导航调试',
    defaultText:
      '设备与导航调试：新风/排风/空调/电磁炉调试与电压稳定；高德、腾讯/微信、百度导航定位开通情况'
  },
  {
    id: 'd1-o6',
    title: '6. 预估明日营业额',
    defaultText: '预估明日营业额：{turnover}（按商圈预估的开业首日目标，用于提前分配备料）'
  },
  {
    id: 'd1-o7',
    title: '7. 营运动线调整',
    defaultText:
      '营运动线调整：按图纸核查前厅/厨房运营动线，发现堵点现场调整（含出餐口、备餐区、传菜路径）'
  },
  {
    id: 'd1-o8',
    title: '8. 经营待解决事项',
    defaultText: '无',
    placeholder: '经营待解决事项（未完成项 + 到货/完成时间），无则填"无"'
  }
]

export const DEFAULT_MGMT_ITEMS: Omit<CheckItem, 'checked' | 'text'>[] = [
  {
    id: 'd1-m1',
    title: '1. 线上工具与营业准备',
    defaultText:
      '线上工具与营业准备：线上活动核查、验码 App 下载与验券核销培训；门迎岗、叫号机、收银系统（打印机+小票测试）到位'
  },
  {
    id: 'd1-m2',
    title: '2. 软件下载',
    defaultText: '软件下载：抖音来客、经营宝、美团外卖商家版、淘宝闪购商家版'
  },
  {
    id: 'd1-m3',
    title: '3. 团购资料提交',
    defaultText: '团购资料提交：告知加盟商联系本店运营客服；大众点评、抖音团购资料当日提交'
  },
  {
    id: 'd1-m4',
    title: '4. 安全物料与消防培训',
    defaultText:
      '安全物料与消防培训：灭火器、灭火毯、消防栓定点；医药箱备防水创可贴、烫伤膏等外用药；组织全员消防器材使用培训'
  },
  {
    id: 'd1-m5',
    title: '5. 专项培训',
    defaultText:
      '专项培训：食品安全、人身安全、仪容仪表；协助店长合理排班、物料储存、食品储存规范'
  },
  {
    id: 'd1-m6',
    title: '6. 开业前培训与备料',
    defaultText:
      '开业前培训与备料：人员盘点、按商圈预估营业额并分配备料，覆盖备货/出餐标准/定岗/高峰注意事项'
  },
  {
    id: 'd1-m7',
    title: '7. 管理待跟进事项',
    defaultText: '无',
    placeholder: '管理待跟进事项，无则填"无"'
  }
]

export const DEFAULT_DAY2_OPS_ITEMS: Omit<CheckItem, 'checked' | 'text'>[] = [
  {
    id: 'd2-o1',
    title: '1. 当日营业额',
    defaultText: '当日营业额：{turnover}（含堂食/团购核销；请填写实际金额）'
  },
  {
    id: 'd2-o2',
    title: '2. 核心物料用量预估',
    defaultText: '核心物料用量预估：牛骨汤、米线、牛肉当日实际使用量复盘，结合客流预估次日用量'
  },
  {
    id: 'd2-o3',
    title: '3. 小料核算',
    defaultText: '小料核算：核算小料使用占比，超标的排查用量与损耗'
  },
  {
    id: 'd2-o4',
    title: '4. 设备复调',
    defaultText: '设备复调：开业首日用到的设备逐台复调，确认可正常运转'
  },
  {
    id: 'd2-o5',
    title: '5. 营运高峰动线',
    defaultText: '营运高峰动线：关注前厅后厨动线及操作标准，高峰后及时微调'
  },
  {
    id: 'd2-o6',
    title: '6. 经营存在问题点',
    defaultText: '无',
    placeholder: '经营存在问题点（现场问题 + 影响），无则填"无"'
  }
]

export const DEFAULT_DAY2_MGMT_ITEMS: Omit<CheckItem, 'checked' | 'text'>[] = [
  {
    id: 'd2-m1',
    title: '1. 收铺与次日备货',
    defaultText: '收铺与次日备货：检查收铺标准、次日备货量及储存条件'
  },
  {
    id: 'd2-m2',
    title: '2. 晚间复盘与客诉培训',
    defaultText: '晚间复盘与客诉培训：开会复盘当日问题点并提出改进；培训客诉处理流程与话术'
  },
  {
    id: 'd2-m3',
    title: '3. 管理待跟进事项',
    defaultText: '无',
    placeholder: '管理待跟进事项，无则填"无"'
  }
]

export const DEFAULT_DAY3_OPS_ITEMS: Omit<CheckItem, 'checked' | 'text'>[] = [
  {
    id: 'd3-o1',
    title: '1. 当日营业额',
    defaultText: '当日营业额：{turnover}（含堂食/团购核销；对比首日变化）'
  },
  {
    id: 'd3-o2',
    title: '2. 首日事项跟进',
    defaultText: '首日事项跟进：逐项核对开业第一天遗留事项，继续检查辅导'
  },
  {
    id: 'd3-o3',
    title: '3. 突发处理与高峰状态',
    defaultText:
      '突发处理与高峰状态：营业期间突发事件协助店长解决；关注高峰期各岗位员工独立操作状态并跟进标准'
  },
  {
    id: 'd3-o4',
    title: '4. 经营存在问题点',
    defaultText: '无',
    placeholder: '经营存在问题点（现场问题 + 影响），无则填"无"'
  }
]

export const DEFAULT_DAY3_MGMT_ITEMS: Omit<CheckItem, 'checked' | 'text'>[] = [
  {
    id: 'd3-m1',
    title: '1. 表单与 4D 定位',
    defaultText: '表单与 4D 定位：库存盘点表、日清表张贴或文件夹留存；4D 定位、汤料配比表上墙'
  },
  {
    id: 'd3-m2',
    title: '2. 开收档培训',
    defaultText: '开收档培训：培训店长使用巡店易开收档流程，现场实操一遍'
  },
  {
    id: 'd3-m3',
    title: '3. 晚间复盘',
    defaultText: '晚间复盘：开会复盘当日问题点并提出改进'
  },
  {
    id: 'd3-m4',
    title: '4. 管理待跟进事项',
    defaultText: '无',
    placeholder: '管理待跟进事项，无则填"无"'
  }
]

export const DEFAULT_WRAP_OPS_ITEMS: Omit<CheckItem, 'checked' | 'text'>[] = [
  {
    id: 'w-o1',
    title: '1. 当日营业额',
    defaultText: '当日营业额：{turnover}（扶持期最后一天实际营业数据）'
  },
  {
    id: 'w-o2',
    title: '2. 独立开档复盘',
    defaultText: '独立开档复盘：检查独立开档后的问题点，做复盘培训'
  },
  {
    id: 'w-o3',
    title: '3. 盈亏平衡与商圈分析',
    defaultText: '盈亏平衡与商圈分析：和加盟商核算盈亏平衡点，做商圈分析'
  },
  {
    id: 'w-o4',
    title: '4. 推流与外卖节点',
    defaultText: '推流与外卖节点：沟通线上推流、外卖上线的具体时间节点'
  }
]

export const DEFAULT_WRAP_MGMT_ITEMS: Omit<CheckItem, 'checked' | 'text'>[] = [
  {
    id: 'w-m1',
    title: '1. 流程培训',
    defaultText: '流程培训：培训加盟商与店长订货流程、周期及二次订货操作'
  },
  {
    id: 'w-m2',
    title: '2. 移交与收尾',
    defaultText: '移交与收尾：需跟进事项对接给区域督导；完成开业报告'
  },
  {
    id: 'w-m3',
    title: '3. 管理待跟进事项',
    defaultText: '无',
    placeholder: '管理待跟进事项，无则填"无"'
  }
]

const DEFAULT_WRAP_INFLUENCER_TEXT =
  '达人对接交底：已告知加盟商自主寻找本地探店达人，洽谈合作，整理意向达人名单提交线上运营；线上运营协助筛选本地高核销精准达人。优先纯佣金模式，核销才结算。'

function makeItems(
  defs: Omit<CheckItem, 'checked' | 'text'>[],
  defaultCheckedIds: Set<string>
): CheckItem[] {
  return defs.map((d) => ({
    ...d,
    checked: defaultCheckedIds.has(d.id),
    text: d.defaultText
  }))
}

function buildTomorrowPlan(opsItems: CheckItem[], mgmtItems: CheckItem[]): string {
  const pendingOps = opsItems.find((i) => i.id === 'd1-o8')?.text.trim()
  const pendingMgmt = mgmtItems.find((i) => i.id === 'd1-m7')?.text.trim()
  const unchecked = [...opsItems, ...mgmtItems]
    .filter((i) => !i.checked && i.id !== 'd1-o8' && i.id !== 'd1-m7')
    .map((i) => i.title.replace(/^\d+\.\s*/, ''))

  const notes: string[] = []
  if (unchecked.length > 0) notes.push(`待补齐项：${unchecked.join('、')}`)
  if (pendingOps && pendingOps !== '无') notes.push(`经营待解决：${pendingOps}`)
  if (pendingMgmt && pendingMgmt !== '无') notes.push(`管理待跟进：${pendingMgmt}`)

  return [
    '【明日计划】',
    '明日正式开业，重点抓 3 件事：',
    '1. 出餐效率：开业首日客流集中，提前按商圈预估分配备料，盯高峰出餐节奏，避免等餐过久。',
    '2. 服务流程：门迎迎客、验券核销、叫号取餐逐环节走顺，首日务必亲自站高峰。',
    '3. 数据记录：记录当日营业额、客流、团购核销与顾客反馈，晚间复盘当日问题。',
    '',
    notes.length > 0
      ? `需重点跟进：\n${notes.map((n) => `· ${n}`).join('\n')}`
      : '今日筹备项已基本闭环，明日按上述 3 件事推进。'
  ].join('\n')
}

function buildDayTwoPlan(opsItems: CheckItem[], mgmtItems: CheckItem[]): string {
  const turnoverText = opsItems.find((i) => i.id === 'd2-o1')?.text ?? ''
  const matchedTurnover = turnoverText.match(/(\d+(?:\.\d+)?)\s*元/)
  const pendingOps = opsItems.find((i) => i.id === 'd2-o6')?.text.trim()
  const pendingMgmt = mgmtItems.find((i) => i.id === 'd2-m3')?.text.trim()

  const issues: string[] = []
  if (pendingOps && pendingOps !== '无') issues.push(`经营问题：${pendingOps}`)
  if (pendingMgmt && pendingMgmt !== '无') issues.push(`管理待跟进：${pendingMgmt}`)

  return [
    '【当日追踪】',
    matchedTurnover
      ? `营业额：${matchedTurnover[1]} 元，已记录并同步复核经营节奏。`
      : '营业额：____元，请尽快补填后复核经营节奏。',
    '',
    issues.length > 0
      ? `今日记录问题项：\n${issues.map((x) => `· ${x}`).join('\n')}`
      : '今日未记录问题项，维持现有标准，明日（开业第2天）继续按此节奏推进。',
    '',
    '明日（开业第2天）动作：',
    '1. 逐项核对今日遗留事项，继续检查辅导，不重复出现同类问题；',
    '2. 高峰关注各岗位员工独立操作状态，跟进操作标准；',
    '3. 补全表单与 4D 定位上墙；培训店长使用巡店易开收档流程；',
    '4. 晚间复盘当日问题，继续巩固客诉处理与食品安全规范。'
  ].join('\n')
}

function buildDayThreePlan(opsItems: CheckItem[], mgmtItems: CheckItem[]): string {
  const turnoverText = opsItems.find((i) => i.id === 'd3-o1')?.text ?? ''
  const matchedTurnover = turnoverText.match(/(\d+(?:\.\d+)?)\s*元/)
  const pendingOps = opsItems.find((i) => i.id === 'd3-o4')?.text.trim()
  const pendingMgmt = mgmtItems.find((i) => i.id === 'd3-m4')?.text.trim()

  const issues: string[] = []
  if (pendingOps && pendingOps !== '无') issues.push(`经营问题：${pendingOps}`)
  if (pendingMgmt && pendingMgmt !== '无') issues.push(`管理待跟进：${pendingMgmt}`)

  return [
    '【当日追踪】',
    matchedTurnover
      ? `营业额：${matchedTurnover[1]} 元，已记录并同步复核经营节奏。`
      : '营业额：____元，请尽快补填后复核经营节奏。',
    '',
    issues.length > 0
      ? `今日记录问题项：\n${issues.map((x) => `· ${x}`).join('\n')}`
      : '今日未记录问题项，维持现有标准，明日（开业第3天）继续按此节奏推进。',
    '',
    '明日（开业第3天）动作：',
    '1. 检查独立开档后的问题点，做复盘培训；',
    '2. 和加盟商核算盈亏平衡点，做商圈分析；',
    '3. 沟通推流与外卖上线时间节点；培训订货流程与二次订货；',
    '4. 需跟进事项对接区域督导，完成开业报告。'
  ].join('\n')
}

function buildWrapPlan(opsItems: CheckItem[], mgmtItems: CheckItem[]): string {
  const turnoverText = opsItems.find((i) => i.id === 'w-o1')?.text ?? ''
  const matchedTurnover = turnoverText.match(/(\d+(?:\.\d+)?)\s*元/)
  const pendingMgmt = mgmtItems.find((i) => i.id === 'w-m3')?.text.trim()

  return [
    '【扶持期营业复盘】',
    matchedTurnover
      ? `· 当日营业额：${matchedTurnover[1]} 元（扶持期最后一天实际数据）。`
      : '· 当日营业额：____元（扶持期最后一天实际数据）。',
    pendingMgmt && pendingMgmt !== '无'
      ? `· 管理待跟进事项：${pendingMgmt}`
      : '· 扶持期内问题已基本闭环，门店具备独立运营能力。',
    '',
    '移交事项：门店管理标准已移交加盟商（订货流程、日常自查）；后续督导与线上运营跟进食品证、达人提报进度。'
  ].join('\n')
}

export interface OpeningDayOneFormProps {
  variant?: 'day1' | 'day2' | 'day3' | 'wrap'
  storeName: string
  inspectorName: string
  defaultDate: string
  onSnapshotChange?: (snapshot: Omit<OpeningFormSnapshot, 'day' | 'dayLabel'>) => void
}

export function OpeningDayOneForm({
  variant = 'day1',
  storeName,
  inspectorName,
  defaultDate,
  onSnapshotChange
}: OpeningDayOneFormProps) {
  const isDay2 = variant === 'day2'
  const isDay3 = variant === 'day3'
  const isWrap = variant === 'wrap'
  const opsDefs = isWrap
    ? getOpeningSectionItems('wrap_ops', DEFAULT_WRAP_OPS_ITEMS)
    : isDay3
      ? getOpeningSectionItems('day3_ops', DEFAULT_DAY3_OPS_ITEMS)
      : isDay2
        ? getOpeningSectionItems('day2_ops', DEFAULT_DAY2_OPS_ITEMS)
        : getOpeningSectionItems('day1_ops', DEFAULT_OPS_ITEMS)
  const mgmtDefs = isWrap
    ? getOpeningSectionItems('wrap_mgmt', DEFAULT_WRAP_MGMT_ITEMS)
    : isDay3
      ? getOpeningSectionItems('day3_mgmt', DEFAULT_DAY3_MGMT_ITEMS)
      : isDay2
        ? getOpeningSectionItems('day2_mgmt', DEFAULT_DAY2_MGMT_ITEMS)
        : getOpeningSectionItems('day1_mgmt', DEFAULT_MGMT_ITEMS)
  const defaultOpsChecked = isWrap
    ? new Set(['w-o1', 'w-o2', 'w-o3', 'w-o4'])
    : isDay3
      ? new Set(['d3-o1', 'd3-o2', 'd3-o3'])
      : isDay2
        ? new Set(['d2-o1', 'd2-o2', 'd2-o3', 'd2-o4', 'd2-o5'])
        : new Set(['d1-o1', 'd1-o2', 'd1-o3', 'd1-o4', 'd1-o5', 'd1-o6', 'd1-o7'])
  const defaultMgmtChecked = isWrap
    ? new Set(['w-m1', 'w-m2'])
    : isDay3
      ? new Set(['d3-m1', 'd3-m2', 'd3-m3'])
      : isDay2
        ? new Set(['d2-m1', 'd2-m2'])
        : new Set(['d1-m1', 'd1-m2', 'd1-m3', 'd1-m4', 'd1-m5', 'd1-m6'])
  const buildPlan = isWrap
    ? buildWrapPlan
    : isDay3
      ? buildDayThreePlan
      : isDay2
        ? buildDayTwoPlan
        : buildTomorrowPlan

  const [bizAreaType, setBizAreaType] = useState('')
  const [marketingBudget, setMarketingBudget] = useState('')
  const [foodLicenseEta, setFoodLicenseEta] = useState('')
  const [influencerNote, setInfluencerNote] = useState(DEFAULT_WRAP_INFLUENCER_TEXT)

  const [fillDate, setFillDate] = useState(defaultDate)
  const [datePickerOpen, setDatePickerOpen] = useState(false)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set())
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    () => new Set(['ops', 'photos'])
  )

  const [opsItems, setOpsItems] = useState<CheckItem[]>(() =>
    makeItems(opsDefs, defaultOpsChecked)
  )
  const [mgmtItems, setMgmtItems] = useState<CheckItem[]>(() =>
    makeItems(mgmtDefs, defaultMgmtChecked)
  )
  const [planText, setPlanText] = useState<string>(() =>
    buildPlan(makeItems(opsDefs, defaultOpsChecked), makeItems(mgmtDefs, defaultMgmtChecked))
  )
  const [photos, setPhotos] = useState<string[]>([])
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const toggleSection = (key: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  useEffect(() => {
    const noticeItems = isWrap
      ? [
          { id: 'w-mk1', title: '商圈类型', checked: Boolean(bizAreaType.trim()), text: bizAreaType || '待填写' },
          { id: 'w-mk2', title: '探店营销预算（元）', checked: Boolean(marketingBudget.trim()), text: marketingBudget || '待填写' },
          { id: 'w-mk3', title: '食品证预计下发时间', checked: Boolean(foodLicenseEta.trim()), text: foodLicenseEta || '待填写' },
          { id: 'w-mk4', title: '达人对接交底', checked: Boolean(influencerNote.trim()), text: influencerNote }
        ]
      : []
    onSnapshotChange?.({
      fillDate,
      basicItems: opsItems.map(({ id, title, checked, text }) => ({ id, title, checked, text })),
      materialItems: mgmtItems.map(({ id, title, checked, text }) => ({ id, title, checked, text })),
      noticeItems,
      planText,
      photos
    })
  }, [
    fillDate,
    opsItems,
    mgmtItems,
    planText,
    photos,
    isWrap,
    bizAreaType,
    marketingBudget,
    foodLicenseEta,
    influencerNote,
    onSnapshotChange
  ])

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    if (files.length === 0) return
    const remain = Math.max(0, 99 - photos.length)
    files.slice(0, remain).forEach((file) => {
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPhotos((prev) => (prev.length >= 99 ? prev : [...prev, reader.result as string]))
        }
      }
      reader.readAsDataURL(file)
    })
    e.target.value = ''
  }

  const renderSection = (
    sectionKey: 'ops' | 'mgmt',
    num: string,
    title: string,
    items: CheckItem[],
    setItems: React.Dispatch<React.SetStateAction<CheckItem[]>>,
    accent: { badge: string; bar: string; pill: string }
  ) => {
    const checkedCount = items.filter((i) => i.checked).length
    const allChecked = checkedCount === items.length
    const pct = items.length > 0 ? Math.round((checkedCount / items.length) * 100) : 0
    const sectionOpen = expandedSections.has(sectionKey)

    return (
      <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
        <button
          type="button"
          aria-expanded={sectionOpen}
          onClick={() => toggleSection(sectionKey)}
          className="flex min-h-[68px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-opacity active:opacity-80"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-[12px] font-mono text-[13px] font-bold tabular-nums ${accent.badge}`}
            >
              {num}
            </span>
            <div className="min-w-0 flex-1">
              <h4 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#24252C] dark:text-white">
                {title}
              </h4>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-[5px] flex-1 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
                  <div
                    style={{ width: `${pct}%` }}
                    className={`h-full rounded-full transition-all duration-300 ${accent.bar}`}
                  />
                </div>
                <span className="shrink-0 font-mono text-[10.5px] font-semibold tabular-nums text-[#6E6A7C] dark:text-white/50">
                  {checkedCount}/{items.length}
                </span>
              </div>
            </div>
          </div>

          <motion.span
            animate={{ rotate: sectionOpen ? 180 : 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#F4F3FA] text-[#6E6A7C] dark:bg-white/[0.06] dark:text-white/60"
            aria-hidden="true"
          >
            <svg viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="m4 6 4 4 4-4" />
            </svg>
          </motion.span>
        </button>

        <AnimatePresence initial={false}>
          {sectionOpen ? (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden border-t border-black/[0.05] dark:border-white/[0.06]"
            >
              <div className="flex items-center justify-between bg-black/[0.015] px-4 py-2 dark:bg-white/[0.02]">
                <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${accent.pill}`}>
                  已选 {checkedCount} / {items.length} 项
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setItems((prev) => prev.map((i) => ({ ...i, checked: !allChecked })))
                  }
                  className="text-[12px] font-semibold text-[#5F33E1] active:opacity-60 dark:text-[#c4b5fd]"
                >
                  {allChecked ? '清空勾选' : '全选'}
                </button>
              </div>

              <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {items.map((item) => {
                  const isOpen = expandedIds.has(item.id)
                  return (
                    <div key={item.id}>
                      <div className="flex min-h-[50px] w-full items-center gap-3 px-4 py-2.5">
                        <button
                          type="button"
                          aria-label={item.checked ? `取消勾选 ${item.title}` : `勾选 ${item.title}`}
                          aria-pressed={item.checked}
                          onClick={(e) => {
                            e.stopPropagation()
                            setItems((prev) =>
                              prev.map((x) => (x.id === item.id ? { ...x, checked: !x.checked } : x))
                            )
                          }}
                          className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full transition-all active:scale-90 ${
                            item.checked
                              ? 'bg-[#5F33E1] text-white shadow-[0_4px_10px_-2px_rgba(95,51,225,0.55)]'
                              : 'bg-black/[0.06] dark:bg-white/[0.1]'
                          }`}
                        >
                          {item.checked ? (
                            <svg viewBox="0 0 14 14" width={12} height={12} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M2.8 7.3 5.7 10.2 11.4 4.2" />
                            </svg>
                          ) : null}
                        </button>

                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => toggleExpand(item.id)}
                          className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left active:opacity-70"
                        >
                          <span
                            className={`min-w-0 truncate text-[13.5px] leading-snug transition-colors ${
                              item.checked
                                ? 'font-semibold text-[#24252C] dark:text-white'
                                : 'font-normal text-[#6E6A7C] dark:text-white/65'
                            }`}
                          >
                            {item.title}
                          </span>
                          <motion.svg
                            animate={{ rotate: isOpen ? 180 : 0 }}
                            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                            viewBox="0 0 16 16"
                            width={14}
                            height={14}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.75"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="shrink-0 text-[#6E6A7C]/70 dark:text-white/40"
                            aria-hidden="true"
                          >
                            <path d="m4 6 4 4 4-4" />
                          </motion.svg>
                        </button>
                      </div>

                      <AnimatePresence initial={false}>
                        {isOpen ? (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                            className="overflow-hidden"
                          >
                            <div className="px-4 pb-3.5 pt-0.5">
                              <textarea
                                rows={Math.min(6, Math.max(2, item.text.split('\n').length))}
                                value={item.text}
                                placeholder={item.placeholder}
                                onChange={(e) =>
                                  setItems((prev) =>
                                    prev.map((x) => (x.id === item.id ? { ...x, text: e.target.value } : x))
                                  )
                                }
                                className="w-full resize-none rounded-[14px] bg-[#F5F4FA] px-3.5 py-2.5 text-[12.5px] leading-[1.65] text-[#24252C] placeholder:text-[#6E6A7C]/70 focus:outline-none dark:bg-[#242428] dark:text-white/90 dark:placeholder:text-white/40"
                              />
                            </div>
                          </motion.div>
                        ) : null}
                      </AnimatePresence>
                    </div>
                  )
                })}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </section>
    )
  }

  const marketingOpen = expandedSections.has('marketing')
  const planOpen = expandedSections.has('plan')
  const photosOpen = expandedSections.has('photos')

  return (
    <div className="space-y-3.5">
      {/* 巡检信息 */}
      <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
        <div className="flex min-h-[48px] items-center justify-between gap-3 px-4 py-2.5">
          <span className="text-[13px] text-[#6E6A7C] dark:text-white/55">门店名称</span>
          <span className="truncate text-[14px] font-semibold text-[#24252C] dark:text-white">
            {storeName}
          </span>
        </div>
        <div className="flex min-h-[48px] items-center justify-between gap-3 border-t border-black/[0.05] px-4 py-2.5 dark:border-white/[0.06]">
          <span className="text-[13px] text-[#6E6A7C] dark:text-white/55">负责督导</span>
          <span className="truncate text-[14px] font-semibold text-[#24252C] dark:text-white">
            {inspectorName}
          </span>
        </div>
        <div className="border-t border-black/[0.05] dark:border-white/[0.06]">
          <button
            type="button"
            onClick={() => setDatePickerOpen((v) => !v)}
            className="flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors active:opacity-80"
          >
            <span className="text-[13px] text-[#6E6A7C] dark:text-white/55">填报日期</span>
            <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold tabular-nums text-[#5F33E1] dark:text-[#c4b5fd]">
              <span>{fillDate}</span>
              <svg viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`transition-transform ${datePickerOpen ? 'rotate-90' : ''}`} aria-hidden="true">
                <path d="m6 4 4 4-4 4" />
              </svg>
            </span>
          </button>
          <AnimatePresence initial={false}>
            {datePickerOpen ? (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.18 }}
                className="overflow-hidden px-3 pb-3"
              >
                <MobileGlassDateTimePicker
                  date={fillDate}
                  onChangeDate={(nextDate) => {
                    setFillDate(nextDate)
                    setDatePickerOpen(false)
                  }}
                />
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </section>

      {renderSection('ops', '01', isDay2 || isDay3 || isWrap ? '门店经营总结' : '门店经营准备', opsItems, setOpsItems, {
        badge: 'bg-[#FFE4F2] text-[#F478B8] dark:bg-[#F478B8]/18 dark:text-[#F478B8]',
        bar: 'bg-[#F478B8]',
        pill: 'bg-[#FFE4F2] text-[#F478B8] dark:bg-[#F478B8]/20 dark:text-[#f9a8d4]'
      })}

      {renderSection('mgmt', '02', '门店管理总结', mgmtItems, setMgmtItems, {
        badge: 'bg-[#EDE4FF] text-[#9260F4] dark:bg-[#9260F4]/18 dark:text-[#c4b5fd]',
        bar: 'bg-[#5F33E1]',
        pill: 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/22 dark:text-[#c4b5fd]'
      })}

      {/* 离店收尾专属：03 开业营销信息对齐 */}
      {isWrap ? (
        <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
          <button
            type="button"
            aria-expanded={marketingOpen}
            onClick={() => toggleSection('marketing')}
            className="flex min-h-[68px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-opacity active:opacity-80"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-[#FFE6D4] font-mono text-[13px] font-bold tabular-nums text-[#FF9142] dark:bg-[#FF9142]/18 dark:text-[#ffb884]">
                03
              </span>
              <div className="min-w-0 flex-1">
                <h4 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#24252C] dark:text-white">
                  开业营销信息对齐
                </h4>
                <p className="mt-0.5 truncate text-[11.5px] text-[#6E6A7C] dark:text-white/50">
                  商圈类型 · 探店预算 · 食品证下发 · 达人交底
                </p>
              </div>
            </div>

            <motion.span
              animate={{ rotate: marketingOpen ? 180 : 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#F4F3FA] text-[#6E6A7C] dark:bg-white/[0.06] dark:text-white/60"
              aria-hidden="true"
            >
              <svg viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="m4 6 4 4 4-4" />
              </svg>
            </motion.span>
          </button>

          <AnimatePresence initial={false}>
            {marketingOpen ? (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden border-t border-black/[0.05] dark:border-white/[0.06]"
              >
                <div className="space-y-3 p-4">
                  <div className="space-y-1">
                    <label className="block text-[12px] font-medium text-[#6E6A7C] dark:text-white/55">
                      商圈类型
                    </label>
                    <input
                      type="text"
                      value={bizAreaType}
                      onChange={(e) => setBizAreaType(e.target.value)}
                      placeholder="待填写"
                      className="h-10 w-full rounded-[12px] bg-[#F5F4FA] px-3.5 text-[13px] text-[#24252C] placeholder:text-[#6E6A7C]/60 focus:outline-none dark:bg-[#242428] dark:text-white dark:placeholder:text-white/35"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[12px] font-medium text-[#6E6A7C] dark:text-white/55">
                      加盟商开业探店营销预算（元）
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={marketingBudget}
                      onChange={(e) => setMarketingBudget(e.target.value)}
                      placeholder="待填写"
                      className="h-10 w-full rounded-[12px] bg-[#F5F4FA] px-3.5 text-[13px] tabular-nums text-[#24252C] placeholder:text-[#6E6A7C]/60 focus:outline-none dark:bg-[#242428] dark:text-white dark:placeholder:text-white/35"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[12px] font-medium text-[#6E6A7C] dark:text-white/55">
                      食品经营许可证预计下发时间
                    </label>
                    <input
                      type="text"
                      value={foodLicenseEta}
                      onChange={(e) => setFoodLicenseEta(e.target.value)}
                      placeholder="待填写"
                      className="h-10 w-full rounded-[12px] bg-[#F5F4FA] px-3.5 text-[13px] text-[#24252C] placeholder:text-[#6E6A7C]/60 focus:outline-none dark:bg-[#242428] dark:text-white dark:placeholder:text-white/35"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[12px] font-medium text-[#6E6A7C] dark:text-white/55">
                      达人对接交底
                    </label>
                    <textarea
                      rows={4}
                      value={influencerNote}
                      onChange={(e) => setInfluencerNote(e.target.value)}
                      className="w-full resize-none rounded-[12px] bg-[#F5F4FA] px-3.5 py-2.5 text-[12.5px] leading-[1.65] text-[#24252C] focus:outline-none dark:bg-[#242428] dark:text-white/90"
                    />
                  </div>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </section>
      ) : null}

      {/* 明日自动追踪 / 当日追踪与明日动作 / 扶持期营业复盘 */}
      <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
        <button
          type="button"
          aria-expanded={planOpen}
          onClick={() => toggleSection('plan')}
          className="flex min-h-[68px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-opacity active:opacity-80"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-[#E3F2FF] font-mono text-[13px] font-bold tabular-nums text-[#0087FF] dark:bg-[#0087FF]/18 dark:text-[#7cc4ff]">
              {isWrap ? '04' : '03'}
            </span>
            <div className="min-w-0 flex-1">
              <h4 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#24252C] dark:text-white">
                {isWrap ? '扶持期营业复盘' : isDay2 || isDay3 ? '当日追踪与明日动作' : '明日自动追踪'}
              </h4>
              <p className="mt-0.5 truncate text-[11.5px] text-[#6E6A7C] dark:text-white/50">
                {planOpen
                  ? '可按当前填写重新生成复盘内容'
                  : isWrap
                    ? '已生成扶持期营业复盘与移交说明，点击展开'
                    : isDay2 || isDay3
                      ? '已生成当日追踪与明日动作，点击展开编辑'
                      : '已生成开业首日明日计划，点击展开编辑'}
              </p>
            </div>
          </div>

          <motion.span
            animate={{ rotate: planOpen ? 180 : 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#F4F3FA] text-[#6E6A7C] dark:bg-white/[0.06] dark:text-white/60"
            aria-hidden="true"
          >
            <svg viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="m4 6 4 4 4-4" />
            </svg>
          </motion.span>
        </button>

        <AnimatePresence initial={false}>
          {planOpen ? (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden border-t border-black/[0.05] dark:border-white/[0.06]"
            >
              <div className="space-y-2.5 p-4">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setPlanText(buildPlan(opsItems, mgmtItems))}
                    className="rounded-full bg-[#EDE8FF] px-3 py-1 text-[11.5px] font-semibold text-[#5F33E1] active:scale-95 dark:bg-[#5F33E1]/22 dark:text-[#c4b5fd]"
                  >
                    按当前填写重新生成
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPlanText(
                        buildPlan(
                          makeItems(opsDefs, defaultOpsChecked),
                          makeItems(mgmtDefs, defaultMgmtChecked)
                        )
                      )
                    }
                    className="text-[11.5px] font-medium text-[#6E6A7C] active:opacity-60 dark:text-white/50"
                  >
                    恢复默认
                  </button>
                </div>
                <textarea
                  rows={8}
                  value={planText}
                  onChange={(e) => setPlanText(e.target.value)}
                  className="w-full resize-none rounded-[14px] bg-[#F5F4FA] px-3.5 py-3 text-[12.5px] leading-[1.68] text-[#24252C] focus:outline-none dark:bg-[#242428] dark:text-white/90"
                />
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </section>

      {/* 04 现场照片 */}
      <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
        <button
          type="button"
          aria-expanded={photosOpen}
          onClick={() => toggleSection('photos')}
          className="flex min-h-[68px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-opacity active:opacity-80"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-[#E5F7F0] font-mono text-[13px] font-bold tabular-nums text-[#10B981] dark:bg-[#10B981]/18 dark:text-[#6ee7b7]">
              {isWrap ? '05' : '04'}
            </span>
            <div className="min-w-0 flex-1">
              <h4 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#24252C] dark:text-white">
                现场照片
              </h4>
              <p className="mt-0.5 truncate font-mono text-[11.5px] tabular-nums text-[#6E6A7C] dark:text-white/50">
                已上传 {photos.length} / 99
              </p>
            </div>
          </div>

          <motion.span
            animate={{ rotate: photosOpen ? 180 : 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#F4F3FA] text-[#6E6A7C] dark:bg-white/[0.06] dark:text-white/60"
            aria-hidden="true"
          >
            <svg viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="m4 6 4 4 4-4" />
            </svg>
          </motion.span>
        </button>

        <AnimatePresence initial={false}>
          {photosOpen ? (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden border-t border-black/[0.05] dark:border-white/[0.06]"
            >
              <div className="space-y-3 p-4">
                {photos.length > 0 ? (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setPhotos([])}
                      className="text-[12px] font-semibold text-rose-500 active:opacity-60"
                    >
                      清空照片
                    </button>
                  </div>
                ) : null}
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl bg-[#F5F4FA] text-[11.5px] font-medium text-[#6E6A7C] transition-transform active:scale-[0.97] dark:bg-[#242428] dark:text-white/60"
                  >
                    <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                    <span>拍照/上传</span>
                  </button>
                  {photos.map((src, idx) => (
                    <div key={idx} className="relative aspect-square overflow-hidden rounded-2xl">
                      <img src={src} alt={`现场照片 ${idx + 1}`} className="h-full w-full object-cover" />
                      <button
                        type="button"
                        aria-label="删除照片"
                        onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-1.5 right-1.5 grid h-5 w-5 place-items-center rounded-full bg-black/65 text-[11px] text-white backdrop-blur-sm"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handlePhotoSelect}
                />
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </section>
    </div>
  )
}

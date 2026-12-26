import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import MobileGlassDateTimePicker from '@/components/MobileGlassDateTimePicker'
import { getOpeningSectionItems } from '@/data/patrol-config'
import type { OpeningFormSnapshot } from '@/data/patrol-reports'

export interface OpeningPreCheckItem {
  id: string
  title: string
  defaultText: string
  checked: boolean
  text: string
  warning?: boolean
}

export const DEFAULT_BASIC_ITEMS: Omit<OpeningPreCheckItem, 'checked' | 'text'>[] = [
  {
    id: 'b1',
    title: '1. 公司配发物料、设备到货',
    defaultText: '公司配发物料、设备到货：核对数量与质量，签收单留存'
  },
  {
    id: 'b2',
    title: '2. 自采食材、厨杂工具',
    defaultText: '自采食材、厨杂工具：按清单自查有无缺漏，缺的今天补齐'
  },
  {
    id: 'b3',
    title: '3. 收银系统、叫号系统',
    defaultText: '收银系统、叫号系统：调试完成，小票打印与验券核销当场试一遍'
  },
  {
    id: 'b4',
    title: '4. 设备全功率试运行',
    defaultText: '设备全功率试运行：排查电压负荷，进行开锅操作并注意开锅隐患'
  },
  {
    id: 'b5',
    title: '5. 证照齐全',
    defaultText: '证照齐全：营业执照、食品经营许可证、全员健康证全部办理到位'
  },
  {
    id: 'b6',
    title: '6. 人员到位确认',
    defaultText: '人员到位确认：总部受训人员已在岗待命'
  },
  {
    id: 'b7',
    title: '7. 基础事项待到货/待办',
    defaultText: '无'
  }
]

export const DEFAULT_MATERIAL_ITEMS: Omit<OpeningPreCheckItem, 'checked' | 'text'>[] = [
  {
    id: 'm1',
    title: '1. 自采物料 26 项',
    defaultText: [
      '自采物料 26 项（蔬菜冻品按公斤，血糯米按罐）：',
      '· 土豆 5 公斤',
      '· 小米椒 0.5 公斤',
      '· 老缅香菜 0.5 公斤',
      '· 薄荷叶 1.5 公斤',
      '· 蒜米 0.5 公斤',
      '· 香葱 0.5 公斤',
      '· 香菜 0.5 公斤',
      '· 芹菜 1.5 公斤',
      '· 香柳 0.5 公斤',
      '· 豌豆尖 2 公斤',
      '· 平菇 1 公斤',
      '· 西葫芦 1 公斤',
      '· 泡椒 1 公斤',
      '· 椒盐 0.5 公斤',
      '· 大豆油 20 公斤',
      '· 汤圆（三全黑芝麻）2 公斤',
      '· 火腿肠 2 公斤',
      '· 鸡精（麦莎）0.5 公斤',
      '· 玫瑰花碎 0.5 公斤',
      '· 血糯米（罐装）2 罐',
      '· 黑千层肚 2 公斤',
      '· 冷冻核桃仁 1 公斤',
      '· 菠菜 0.5 公斤',
      '· 韭菜 0.5 公斤',
      '· 西红柿 0.5 公斤',
      '· 山胡椒根及小刀 1 份'
    ].join('\n')
  },
  {
    id: 'm2',
    title: '2. 解冻缓化并分装 10 项',
    defaultText: [
      '解冻缓化并分装 10 项（单位：包）：',
      '· 牛大脊 5 包（切割刨片并分装）',
      '· 菌汤汤底 1 包（解冻分装）',
      '· 卤牛肉 1 包（解冻分装）',
      '· 牛小串 1 包（解冻）',
      '· 杂酱 1 包（解冻）',
      '· 七彩菌 1 包（解冻）',
      '· 包浆豆腐 3 包（解冻）',
      '· 春卷 2 包（解冻）',
      '· 大牛肉串 1 包（解冻）',
      '· 鸡枞菌肠 1 包（解冻并花刀）'
    ].join('\n')
  },
  {
    id: 'm3',
    title: '3. 冷水泡发 2 项',
    defaultText: [
      '冷水泡发 2 项（单位：把）：',
      '· 泡干米线 2 把',
      '· 泡干饵丝 1 把'
    ].join('\n')
  },
  {
    id: 'm4',
    title: '4. 备制物料 3 项',
    defaultText: [
      '备制物料 3 项（单位：份）：',
      '· 酸角汁 20 份（含咖啡袋、橡皮筋、量杯、吸管）',
      '· 豆花 30 份（1 包）',
      '· 泡鲁达汁 5 份'
    ].join('\n')
  },
  {
    id: 'm5',
    title: '5. 物料缺漏项',
    warning: true,
    defaultText: '物料缺漏项（名称 + 数量 + 单位 + 到货时间），无则填"无"'
  }
]

export const DEFAULT_NOTICE_ITEMS: Omit<OpeningPreCheckItem, 'checked' | 'text'>[] = [
  {
    id: 'n1',
    title: '1. 费用说明',
    defaultText: '费用说明：督导下店期间的吃、住、行费用由门店承担，人走账清'
  },
  {
    id: 'n2',
    title: '2. 服务周期',
    defaultText: '服务周期：总部免费扶持 3 天；如需延长，从第 4 天起按 600 元/天另付（直接打入公司账户）'
  },
  {
    id: 'n3',
    title: '3. 风险提示',
    defaultText: '风险提示：若因门店准备不足导致无法如期开业，督导下店产生的往返车费、住宿费、改签费及餐费等由门店承担'
  },
  {
    id: 'n4',
    title: '4. 需总部/督导支持或待确认事项',
    warning: true,
    defaultText: '需总部/督导支持或待确认事项，无则填"无"'
  }
]

function buildDefaultPlan(
  basic: OpeningPreCheckItem[],
  materials: OpeningPreCheckItem[],
  notices: OpeningPreCheckItem[]
): string {
  const uncheckedBasic = basic.filter((i) => !i.checked).map((i) => i.title.replace(/^\d+\.\s*/, ''))
  const missingItem = materials.find((i) => i.id === 'm5')
  const supportItem = notices.find((i) => i.id === 'n4')
  const hasMissing =
    missingItem?.checked &&
    missingItem.text.trim() !== '' &&
    missingItem.text.trim() !== missingItem.defaultText &&
    missingItem.text.trim() !== '无'
  const hasSupport =
    supportItem?.checked &&
    supportItem.text.trim() !== '' &&
    supportItem.text.trim() !== supportItem.defaultText &&
    supportItem.text.trim() !== '无'

  const statusLines: string[] = []
  if (uncheckedBasic.length > 0) {
    statusLines.push(`⚠️ 待确认基础事项：${uncheckedBasic.join('、')}。`)
  }
  if (hasMissing && missingItem) {
    statusLines.push(`⚠️ 物料缺漏：${missingItem.text.trim()}`)
  }
  if (hasSupport && supportItem) {
    statusLines.push(`⚠️ 待协调事项：${supportItem.text.trim()}`)
  }
  const summaryLine =
    statusLines.length > 0
      ? statusLines.join('\n')
      : '✅ 基础事项与物料核对无遗留，明日按上述 4 步推进即可。'

  return [
    '【明日下店安排】',
    '督导明日到店，按以下顺序推进：',
    '1. 复核对货：对照今日核对结果，逐项确认配发物料/设备、自采物料与厨杂工具有无缺漏，缺的当场列清单给到货时间。',
    '2. 试菜定型：全菜品试菜，校正汤底盐度、米线克重、牛肉切配与出品标准。',
    '3. 设备复调：收银/叫号/小票、电磁炉与排风逐台复调，确认电压负荷与开锅操作安全。',
    '4. 培训交底：食品安全、人身安全、仪容仪表专项培训，明确排班、储存与备料标准。',
    '',
    summaryLine,
    '',
    '提醒：督导下店期间食宿交通由门店承担、人走账清；若需延期驻店，按 600 元/天另计。'
  ].join('\n')
}

function makeItems(
  defs: Omit<OpeningPreCheckItem, 'checked' | 'text'>[],
  defaultCheckedIds: Set<string>
): OpeningPreCheckItem[] {
  return defs.map((d) => ({
    ...d,
    checked: defaultCheckedIds.has(d.id),
    text: d.defaultText
  }))
}

interface OpeningPreFormProps {
  storeName: string
  inspectorName: string
  defaultDate: string
  onSnapshotChange?: (snapshot: Omit<OpeningFormSnapshot, 'day' | 'dayLabel'>) => void
}

export function OpeningPreForm({
  storeName,
  inspectorName,
  defaultDate,
  onSnapshotChange
}: OpeningPreFormProps) {
  const [fillDate, setFillDate] = useState(defaultDate)
  const [datePickerOpen, setDatePickerOpen] = useState(false)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set())
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    () => new Set(['basic', 'photos'])
  )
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
  const [basicItems, setBasicItems] = useState<OpeningPreCheckItem[]>(() =>
    makeItems(
      getOpeningSectionItems('pre_basic', DEFAULT_BASIC_ITEMS),
      new Set(['b1', 'b3', 'b4', 'b5', 'b6'])
    )
  )
  const [materialItems, setMaterialItems] = useState<OpeningPreCheckItem[]>(() =>
    makeItems(
      getOpeningSectionItems('pre_material', DEFAULT_MATERIAL_ITEMS),
      new Set(['m1', 'm2', 'm3', 'm4', 'm5'])
    )
  )
  const [noticeItems, setNoticeItems] = useState<OpeningPreCheckItem[]>(() =>
    makeItems(
      getOpeningSectionItems('pre_notice', DEFAULT_NOTICE_ITEMS),
      new Set(['n1', 'n2', 'n3'])
    )
  )
  const [planText, setPlanText] = useState<string>(() =>
    buildDefaultPlan(
      makeItems(
        getOpeningSectionItems('pre_basic', DEFAULT_BASIC_ITEMS),
        new Set(['b1', 'b3', 'b4', 'b5', 'b6'])
      ),
      makeItems(
        getOpeningSectionItems('pre_material', DEFAULT_MATERIAL_ITEMS),
        new Set(['m1', 'm2', 'm3', 'm4', 'm5'])
      ),
      makeItems(
        getOpeningSectionItems('pre_notice', DEFAULT_NOTICE_ITEMS),
        new Set(['n1', 'n2', 'n3'])
      )
    )
  )
  const [photos, setPhotos] = useState<string[]>([])
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    onSnapshotChange?.({
      fillDate,
      basicItems: basicItems.map(({ id, title, checked, text }) => ({ id, title, checked, text })),
      materialItems: materialItems.map(({ id, title, checked, text }) => ({
        id,
        title,
        checked,
        text
      })),
      noticeItems: noticeItems.map(({ id, title, checked, text }) => ({ id, title, checked, text })),
      planText,
      photos
    })
  }, [fillDate, basicItems, materialItems, noticeItems, planText, photos, onSnapshotChange])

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

  const SECTION_STYLES: Record<
    string,
    { badge: string; bar: string; pill: string; num: string }
  > = {
    basic: {
      badge: 'bg-[#FFE4F2] text-[#F478B8] dark:bg-[#F478B8]/18 dark:text-[#F478B8]',
      bar: 'bg-[#F478B8]',
      pill: 'bg-[#FFE4F2] text-[#F478B8] dark:bg-[#F478B8]/20 dark:text-[#f9a8d4]',
      num: '01'
    },
    material: {
      badge: 'bg-[#EDE4FF] text-[#9260F4] dark:bg-[#9260F4]/18 dark:text-[#c4b5fd]',
      bar: 'bg-[#5F33E1]',
      pill: 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/22 dark:text-[#c4b5fd]',
      num: '02'
    },
    notice: {
      badge: 'bg-[#FFE6D4] text-[#FF9142] dark:bg-[#FF9142]/18 dark:text-[#ffb884]',
      bar: 'bg-[#FF9142]',
      pill: 'bg-[#FFE9E1] text-[#FF7D53] dark:bg-[#FF7D53]/20 dark:text-[#ffb499]',
      num: '03'
    }
  }

  const renderSection = (
    sectionKey: string,
    title: string,
    items: OpeningPreCheckItem[],
    setItems: React.Dispatch<React.SetStateAction<OpeningPreCheckItem[]>>
  ) => {
    const checkedCount = items.filter((i) => i.checked).length
    const allChecked = checkedCount === items.length
    const pct = items.length > 0 ? Math.round((checkedCount / items.length) * 100) : 0
    const sectionOpen = expandedSections.has(sectionKey)
    const style = SECTION_STYLES[sectionKey] ?? SECTION_STYLES.basic

    return (
      <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
        {/* 卡片头部：点击整行展开 / 收起 */}
        <button
          type="button"
          aria-expanded={sectionOpen}
          onClick={() => toggleSection(sectionKey)}
          className="flex min-h-[68px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-opacity active:opacity-80"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-[12px] font-mono text-[13px] font-bold tabular-nums ${style.badge}`}
            >
              {style.num}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h4 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#24252C] dark:text-white">
                  {title}
                </h4>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-[5px] flex-1 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
                  <div
                    style={{ width: `${pct}%` }}
                    className={`h-full rounded-full transition-all duration-300 ${style.bar}`}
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
            <svg
              viewBox="0 0 16 16"
              width={14}
              height={14}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m4 6 4 4 4-4" />
            </svg>
          </motion.span>
        </button>

        {/* 展开区域：轻量操作条 + 可单独展开的子项清单 */}
        <AnimatePresence initial={false}>
          {sectionOpen ? (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="border-t border-black/[0.05] dark:border-white/[0.06]">
                <div className="flex items-center justify-between bg-black/[0.015] px-4 py-2 dark:bg-white/[0.02]">
                  <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${style.pill}`}>
                    已勾选 {checkedCount} / {items.length}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setItems((prev) => prev.map((i) => ({ ...i, checked: !allChecked })))
                    }
                    className="text-[12px] font-semibold text-[#5F33E1] active:opacity-60 dark:text-[#c4b5fd]"
                  >
                    {allChecked ? '取消全选' : '全部勾选'}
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
                              <svg
                                viewBox="0 0 14 14"
                                width={12}
                                height={12}
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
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
                                  rows={Math.min(8, Math.max(2, item.text.split('\n').length))}
                                  value={item.text}
                                  onChange={(e) =>
                                    setItems((prev) =>
                                      prev.map((x) => (x.id === item.id ? { ...x, text: e.target.value } : x))
                                    )
                                  }
                                  className="w-full resize-none rounded-[14px] bg-[#F5F4FA] px-3.5 py-2.5 text-[12.5px] leading-[1.65] text-[#24252C] focus:outline-none dark:bg-[#242428] dark:text-white/90"
                                />
                              </div>
                            </motion.div>
                          ) : null}
                        </AnimatePresence>
                      </div>
                    )
                  })}
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </section>
    )
  }

  const planOpen = expandedSections.has('plan')
  const photosOpen = expandedSections.has('photos')

  return (
    <div className="space-y-3.5">
      {/* 巡检信息：无边框圆角分组卡 */}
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
              <svg
                viewBox="0 0 16 16"
                width={14}
                height={14}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={`transition-transform ${datePickerOpen ? 'rotate-90' : ''}`}
                aria-hidden="true"
              >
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

      {renderSection('basic', '基础事项确认', basicItems, setBasicItems)}
      {renderSection('material', '物料准备核对', materialItems, setMaterialItems)}
      {renderSection('notice', '督导下店说明', noticeItems, setNoticeItems)}

      {/* 04 明日下店安排：可折叠独立圆角卡（默认收起，拒绝大段文字堆屏） */}
      <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
        <button
          type="button"
          aria-expanded={planOpen}
          onClick={() => toggleSection('plan')}
          className="flex min-h-[68px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-opacity active:opacity-80"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-[#E3F2FF] font-mono text-[13px] font-bold tabular-nums text-[#0087FF] dark:bg-[#0087FF]/18 dark:text-[#7cc4ff]">
              04
            </span>
            <div className="min-w-0 flex-1">
              <h4 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#24252C] dark:text-white">
                明日下店安排
              </h4>
              <p className="mt-0.5 truncate text-[11.5px] text-[#6E6A7C] dark:text-white/50">
                {planOpen ? '点击编辑或按核对项自动生成' : '已生成明日执行清单，点击展开编辑'}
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
                    onClick={() => setPlanText(buildDefaultPlan(basicItems, materialItems, noticeItems))}
                    className="rounded-full bg-[#EDE8FF] px-3 py-1 text-[11.5px] font-semibold text-[#5F33E1] active:scale-95 dark:bg-[#5F33E1]/22 dark:text-[#c4b5fd]"
                  >
                    按核对重新生成
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPlanText(
                        buildDefaultPlan(
                          makeItems(DEFAULT_BASIC_ITEMS, new Set(['b1', 'b3', 'b4', 'b5', 'b6'])),
                          makeItems(DEFAULT_MATERIAL_ITEMS, new Set(['m1', 'm2', 'm3', 'm4', 'm5'])),
                          makeItems(DEFAULT_NOTICE_ITEMS, new Set(['n1', 'n2', 'n3']))
                        )
                      )
                    }
                    className="text-[11.5px] font-medium text-[#6E6A7C] active:opacity-60 dark:text-white/50"
                  >
                    恢复模板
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

      {/* 05 现场照片：可折叠独立圆角卡 */}
      <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
        <button
          type="button"
          aria-expanded={photosOpen}
          onClick={() => toggleSection('photos')}
          className="flex min-h-[68px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-opacity active:opacity-80"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-[#E5F7F0] font-mono text-[13px] font-bold tabular-nums text-[#10B981] dark:bg-[#10B981]/18 dark:text-[#6ee7b7]">
              05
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
                    <svg
                      viewBox="0 0 24 24"
                      width={20}
                      height={20}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                    <span>添加照片</span>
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

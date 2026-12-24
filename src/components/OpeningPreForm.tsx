import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import MobileGlassDateTimePicker from '@/components/MobileGlassDateTimePicker'
import type { OpeningFormSnapshot } from '@/data/patrol-reports'

export interface OpeningPreCheckItem {
  id: string
  title: string
  defaultText: string
  checked: boolean
  text: string
  warning?: boolean
}

const DEFAULT_BASIC_ITEMS: Omit<OpeningPreCheckItem, 'checked' | 'text'>[] = [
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
  }
]

const DEFAULT_MATERIAL_ITEMS: Omit<OpeningPreCheckItem, 'checked' | 'text'>[] = [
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

const DEFAULT_NOTICE_ITEMS: Omit<OpeningPreCheckItem, 'checked' | 'text'>[] = [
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
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () => new Set(['b1', 'm1', 'n1'])
  )
  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const [basicItems, setBasicItems] = useState<OpeningPreCheckItem[]>(() =>
    makeItems(DEFAULT_BASIC_ITEMS, new Set(['b1', 'b3', 'b4', 'b5', 'b6']))
  )
  const [materialItems, setMaterialItems] = useState<OpeningPreCheckItem[]>(() =>
    makeItems(DEFAULT_MATERIAL_ITEMS, new Set(['m1', 'm2', 'm3', 'm4', 'm5']))
  )
  const [noticeItems, setNoticeItems] = useState<OpeningPreCheckItem[]>(() =>
    makeItems(DEFAULT_NOTICE_ITEMS, new Set(['n1', 'n2', 'n3']))
  )
  const [planText, setPlanText] = useState<string>(() =>
    buildDefaultPlan(
      makeItems(DEFAULT_BASIC_ITEMS, new Set(['b1', 'b3', 'b4', 'b5', 'b6'])),
      makeItems(DEFAULT_MATERIAL_ITEMS, new Set(['m1', 'm2', 'm3', 'm4', 'm5'])),
      makeItems(DEFAULT_NOTICE_ITEMS, new Set(['n1', 'n2', 'n3']))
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

  const renderSection = (
    title: string,
    items: OpeningPreCheckItem[],
    setItems: React.Dispatch<React.SetStateAction<OpeningPreCheckItem[]>>
  ) => {
    const checkedCount = items.filter((i) => i.checked).length
    const allChecked = checkedCount === items.length
    return (
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex min-w-0 items-center gap-2">
            <h4 className="truncate text-[12.5px] font-semibold tracking-tight text-[var(--ios-ink-2)]">
              {title}
            </h4>
            <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-[var(--ios-orange)]">
              {checkedCount}/{items.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              setItems((prev) => prev.map((i) => ({ ...i, checked: !allChecked })))
            }
            className="shrink-0 text-[12px] font-medium text-[var(--ios-orange)] transition-opacity active:opacity-60"
          >
            {allChecked ? '取消全选' : '全部勾选'}
          </button>
        </div>

        <div className="overflow-hidden rounded-[18px] border border-[var(--ios-border)] bg-[var(--ios-surface)] shadow-[0_6px_18px_-8px_rgba(0,0,0,0.18)]">
          {items.map((item, idx) => {
            const isOpen = expandedIds.has(item.id)
            return (
              <div
                key={item.id}
                className={idx > 0 ? 'border-t border-[var(--ios-border)]' : ''}
              >
                <div className="flex min-h-[48px] w-full items-center gap-3 px-3.5 py-2.5">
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
                        ? 'bg-[var(--ios-lime)] text-[var(--ios-lime-ink,#090b14)] shadow-sm'
                        : 'border border-[var(--ios-border)] bg-[var(--ios-surface-2)]'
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
                          ? 'font-medium text-[var(--ios-ink)]'
                          : 'font-normal text-[var(--ios-ink-2)]'
                      }`}
                    >
                      {item.title}
                    </span>
                    <motion.svg
                      animate={{ rotate: isOpen ? 180 : 0 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      viewBox="0 0 16 16"
                      width={15}
                      height={15}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="shrink-0 text-[var(--ios-ink-3)]"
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
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="px-3.5 pb-3.5 pt-0.5">
                        <textarea
                          rows={Math.min(10, Math.max(2, item.text.split('\n').length))}
                          value={item.text}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x) => (x.id === item.id ? { ...x, text: e.target.value } : x))
                            )
                          }
                          className="w-full resize-none rounded-xl border border-[var(--ios-border)] bg-[var(--ios-surface-2)] px-3 py-2.5 text-[12.5px] leading-[1.65] text-[var(--ios-ink)] focus:outline-none"
                        />
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      </section>
    )
  }

  return (
    <div className="space-y-5">
      {/* 基础信息：单卡片 iOS Inset Grouped 列表 */}
      <section className="space-y-2">
        <h4 className="px-1 text-[12.5px] font-semibold tracking-tight text-[var(--ios-ink-2)]">
          巡检信息
        </h4>
        <div className="overflow-hidden rounded-[18px] border border-[var(--ios-border)] bg-[var(--ios-surface)] shadow-[0_6px_18px_-8px_rgba(0,0,0,0.18)]">
          <div className="flex min-h-[46px] items-center justify-between gap-3 px-4 py-2.5">
            <span className="text-[13px] text-[var(--ios-ink-3)]">门店名称</span>
            <span className="truncate text-[13.5px] font-semibold text-[var(--ios-ink)]">
              {storeName}
            </span>
          </div>
          <div className="flex min-h-[46px] items-center justify-between gap-3 border-t border-[var(--ios-border)] px-4 py-2.5">
            <span className="text-[13px] text-[var(--ios-ink-3)]">负责督导</span>
            <span className="truncate text-[13.5px] font-semibold text-[var(--ios-ink)]">
              {inspectorName}
            </span>
          </div>
          <div className="border-t border-[var(--ios-border)]">
            <button
              type="button"
              onClick={() => setDatePickerOpen((v) => !v)}
              className="flex min-h-[46px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors active:opacity-80"
            >
              <span className="text-[13px] text-[var(--ios-ink-3)]">填报日期</span>
              <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold tabular-nums text-[var(--ios-orange)]">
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
        </div>
      </section>

      {renderSection('一、基础事项确认', basicItems, setBasicItems)}
      {renderSection('二、物料准备（对照《开业物料汇总表》）', materialItems, setMaterialItems)}
      {renderSection('三、督导下店说明', noticeItems, setNoticeItems)}

      {/* 四、明日下店安排 */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <h4 className="text-[12.5px] font-semibold tracking-tight text-[var(--ios-ink-2)]">
            四、明日下店安排
          </h4>
          <button
            type="button"
            onClick={() => setPlanText(buildDefaultPlan(basicItems, materialItems, noticeItems))}
            className="text-[12px] font-medium text-[var(--ios-orange)] active:opacity-60"
          >
            按核对重新生成
          </button>
        </div>
        <div className="overflow-hidden rounded-[18px] border border-[var(--ios-border)] bg-[var(--ios-surface)] shadow-[0_6px_18px_-8px_rgba(0,0,0,0.18)]">
          <textarea
            rows={9}
            value={planText}
            onChange={(e) => setPlanText(e.target.value)}
            className="w-full resize-none bg-transparent px-4 py-3.5 text-[12.5px] leading-[1.68] text-[var(--ios-ink)] focus:outline-none"
          />
          <div className="flex items-center justify-end border-t border-[var(--ios-border)] px-4 py-2">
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
              className="text-[12px] font-medium text-[var(--ios-ink-3)] active:opacity-60"
            >
              恢复默认模板
            </button>
          </div>
        </div>
      </section>

      {/* 现场照片 */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <h4 className="text-[12.5px] font-semibold tracking-tight text-[var(--ios-ink-2)]">
              五、现场照片
            </h4>
            <span className="font-mono text-[11px] tabular-nums text-[var(--ios-ink-3)]">
              {photos.length}/99
            </span>
          </div>
          {photos.length > 0 ? (
            <button
              type="button"
              onClick={() => setPhotos([])}
              className="text-[12px] font-medium text-rose-500 active:opacity-60"
            >
              清空照片
            </button>
          ) : null}
        </div>
        <div className="rounded-[18px] border border-[var(--ios-border)] bg-[var(--ios-surface)] p-3.5 shadow-[0_6px_18px_-8px_rgba(0,0,0,0.18)]">
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[var(--ios-border)] bg-[var(--ios-surface-2)] text-[11.5px] font-medium text-[var(--ios-ink-3)] transition-colors active:scale-[0.97]"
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
                  className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-black/65 text-[11px] text-white backdrop-blur-sm"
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
      </section>
    </div>
  )
}

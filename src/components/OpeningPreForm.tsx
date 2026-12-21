import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import MobileGlassDateTimePicker from '@/components/MobileGlassDateTimePicker'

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
}

export function OpeningPreForm({
  storeName,
  inspectorName,
  defaultDate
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
    return (
      <section className="space-y-2 rounded-2xl bg-[var(--ios-surface-2)]/70 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="flex items-center gap-1.5 text-[12.5px] font-bold text-[var(--ios-ink)]">
            <span className="inline-block h-3.5 w-1 rounded-full bg-[var(--primary,#2B7FD6)]" />
            {title}
          </h4>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setItems((prev) => prev.map((i) => ({ ...i, checked: true })))}
              className="rounded-full bg-[var(--ios-surface)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--primary,#2B7FD6)] active:scale-95"
            >
              全选
            </button>
            <button
              type="button"
              onClick={() => setItems((prev) => prev.map((i) => ({ ...i, checked: false })))}
              className="rounded-full bg-[var(--ios-surface)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--ios-ink-2)] active:scale-95"
            >
              清空
            </button>
            <span className="text-[10.5px] tabular-nums text-[var(--ios-ink-3)]">
              已选 {checkedCount}/{items.length}
            </span>
          </div>
        </div>

        <div className="divide-y divide-[var(--border-default,rgba(24,24,27,0.08))] overflow-hidden rounded-xl border border-[var(--border-default,rgba(24,24,27,0.09))] bg-[var(--ios-surface)]">
          {items.map((item) => {
            const isOpen = expandedIds.has(item.id)
            return (
              <div
                key={item.id}
                className={`transition-colors ${item.checked ? '' : 'bg-[var(--ios-surface-2)]/30'}`}
              >
                <div className="flex w-full items-center gap-2 px-3 py-2.5">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleExpand(item.id)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left active:scale-[0.99]"
                  >
                    <span
                      className={`min-w-0 truncate text-[12px] font-semibold transition-colors ${
                        item.checked ? 'text-[var(--ios-ink)]' : 'text-[var(--ios-ink-2)]'
                      }`}
                    >
                      {item.warning ? '⚠️ ' : ''}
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
                      className="shrink-0 text-[var(--ios-ink-3)]"
                      aria-hidden="true"
                    >
                      <path d="m4 6 4 4 4-4" />
                    </motion.svg>
                  </button>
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
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold transition active:scale-90 ${
                      item.checked
                        ? 'bg-[var(--primary,#2563EB)] text-white shadow-sm'
                        : 'bg-[var(--ios-surface-2)] text-transparent'
                    }`}
                  >
                    ✓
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
                      <div className="px-3 pb-3 pt-0.5">
                        <textarea
                          rows={Math.min(12, Math.max(2, item.text.split('\n').length))}
                          value={item.text}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x) => (x.id === item.id ? { ...x, text: e.target.value } : x))
                            )
                          }
                          className="w-full resize-none rounded-lg bg-[var(--ios-surface-2)]/75 px-2.5 py-2 text-[11.5px] leading-relaxed text-[var(--ios-ink)] focus:outline-none"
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
    <div className="space-y-3">
      {/* 基础信息：店名与督导来自运营部排班，只读不可改；日期可填 */}
      <section className="grid grid-cols-1 gap-2 rounded-2xl bg-[var(--ios-surface-2)]/70 p-3">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-[var(--ios-surface)] px-2.5 py-2">
            <span className="block text-[10px] font-medium text-[var(--ios-ink-3)]">门店名称</span>
            <input
              type="text"
              value={storeName}
              readOnly
              disabled
              className="mt-0.5 w-full cursor-not-allowed bg-transparent text-[12px] font-semibold text-[var(--ios-ink)] focus:outline-none"
            />
          </div>
          <div className="rounded-xl bg-[var(--ios-surface)] px-2.5 py-2">
            <span className="block text-[10px] font-medium text-[var(--ios-ink-3)]">督导姓名</span>
            <input
              type="text"
              value={inspectorName}
              readOnly
              disabled
              className="mt-0.5 w-full cursor-not-allowed bg-transparent text-[12px] font-semibold text-[var(--ios-ink)] focus:outline-none"
            />
          </div>
        </div>
        <div>
          <button
            type="button"
            onClick={() => setDatePickerOpen((v) => !v)}
            className="flex w-full items-center justify-between rounded-xl bg-[var(--ios-surface)] px-2.5 py-2 text-left active:scale-[0.99]"
          >
            <div>
              <span className="block text-[10px] font-medium text-[var(--ios-ink-3)]">
                填写日期（前置）
              </span>
              <span className="mt-0.5 block text-[12px] font-semibold tabular-nums text-[var(--ios-ink)]">
                {fillDate}
              </span>
            </div>
            <span className="rounded-full bg-[var(--min-blue-soft,#EAF3FC)] px-2.5 py-1 text-[10.5px] font-semibold text-[var(--min-blue-ink,#2270C4)]">
              {datePickerOpen ? '收起' : '选择日期'}
            </span>
          </button>
          <AnimatePresence initial={false}>
            {datePickerOpen ? (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.18 }}
                className="overflow-hidden pt-2"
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

      {renderSection('一、基础事项确认', basicItems, setBasicItems)}
      {renderSection('二、物料准备（对照《开业物料汇总表》）', materialItems, setMaterialItems)}
      {renderSection('三、督导下店说明', noticeItems, setNoticeItems)}

      {/* 四、明日下店安排 */}
      <section className="space-y-2 rounded-2xl bg-[var(--min-blue-soft,#EAF3FC)]/70 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-[12.5px] font-bold text-[var(--ios-ink)]">
            四、明日下店安排
          </h4>
          <span className="rounded-full bg-[var(--ios-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--min-blue-ink,#2270C4)]">
            按今日核对结果生成
          </span>
        </div>
        <textarea
          rows={10}
          value={planText}
          onChange={(e) => setPlanText(e.target.value)}
          className="w-full resize-none rounded-xl bg-[var(--ios-surface)] px-3 py-2.5 text-[11.5px] leading-relaxed text-[var(--ios-ink)] focus:outline-none"
        />
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setPlanText(buildDefaultPlan(basicItems, materialItems, noticeItems))}
            className="rounded-xl bg-[var(--ios-surface)] py-2 text-[11.5px] font-semibold text-[var(--min-blue-ink,#2270C4)] active:scale-[0.98]"
          >
            按当前填写重新生成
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
            className="rounded-xl bg-[var(--ios-surface)] py-2 text-[11.5px] font-semibold text-[var(--ios-ink-2)] active:scale-[0.98]"
          >
            恢复默认
          </button>
        </div>
      </section>

      {/* 现场照片 */}
      <section className="space-y-2 rounded-2xl bg-[var(--ios-surface-2)]/70 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <h4 className="text-[12.5px] font-bold text-[var(--ios-ink)]">现场照片</h4>
            <span className="rounded-full bg-[var(--ios-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--ios-ink-3)]">
              最多 99 张 · {photos.length}
            </span>
          </div>
          {photos.length > 0 ? (
            <button
              type="button"
              onClick={() => setPhotos([])}
              className="rounded-full bg-[var(--ios-surface)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--ios-ink-2)] active:scale-95"
            >
              清空
            </button>
          ) : null}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[var(--ios-border)] bg-[var(--ios-surface)] text-[11px] font-medium text-[var(--ios-ink-3)] active:scale-[0.97]"
          >
            <span className="text-[18px] leading-none">+</span>
            <span>拍照/上传</span>
          </button>
          {photos.map((src, idx) => (
            <div key={idx} className="relative aspect-square overflow-hidden rounded-xl">
              <img src={src} alt={`现场照片 ${idx + 1}`} className="h-full w-full object-cover" />
              <button
                type="button"
                aria-label="删除照片"
                onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/60 text-[11px] text-white"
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
      </section>
    </div>
  )
}

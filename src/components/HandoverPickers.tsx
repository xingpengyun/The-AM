import { useEffect, useMemo, useRef, useState } from 'react'
import Ico from '@/components/Ico'

const CHINA_REGIONS: Array<{ province: string; cities: string[] }> = [
  { province: '云南省', cities: ['昆明市', '大理市', '丽江市', '曲靖市', '玉溪市', '红河州', '西双版纳州', '保山市', '昭通市', '楚雄州'] },
  { province: '湖北省', cities: ['武汉市', '宜昌市', '襄阳市', '荆州市', '十堰市', '黄石市', '孝感市', '黄冈市'] },
  { province: '四川省', cities: ['成都市', '绵阳市', '德阳市', '宜宾市', '南充市', '泸州市', '乐山市', '达州市'] },
  { province: '广东省', cities: ['广州市', '深圳市', '佛山市', '东莞市', '珠海市', '中山市', '惠州市', '江门市'] },
  { province: '浙江省', cities: ['杭州市', '宁波市', '温州市', '嘉兴市', '绍兴市', '金华市', '台州市', '湖州市'] },
  { province: '江苏省', cities: ['南京市', '苏州市', '无锡市', '常州市', '南通市', '徐州市', '扬州市', '盐城市'] },
  { province: '北京市', cities: ['朝阳区', '海淀区', '东城区', '西城区', '丰台区', '通州区', '大兴区', '昌平区'] },
  { province: '上海市', cities: ['黄浦区', '静安区', '徐汇区', '浦东新区', '长宁区', '普陀区', '虹口区', '闵行区'] },
  { province: '重庆市', cities: ['渝中区', '江北区', '南岸区', '沙坪坝区', '渝北区', '九龙坡区', '巴南区', '万州区'] },
  { province: '贵州省', cities: ['贵阳市', '遵义市', '六盘水市', '安顺市', '毕节市', '铜仁市'] },
  { province: '广西壮族自治区', cities: ['南宁市', '柳州市', '桂林市', '北海市', '玉林市', '百色市'] },
  { province: '湖南省', cities: ['长沙市', '株洲市', '湘潭市', '衡阳市', '岳阳市', '常德市', '郴州市'] },
  { province: '福建省', cities: ['福州市', '厦门市', '泉州市', '漳州市', '莆田市', '龙岩市'] },
  { province: '陕西省', cities: ['西安市', '宝鸡市', '咸阳市', '渭南市', '榆林市', '延安市'] },
  { province: '河南省', cities: ['郑州市', '洛阳市', '新乡市', '南阳市', '开封市', '许昌市'] },
  { province: '山东省', cities: ['济南市', '青岛市', '烟台市', '潍坊市', '临沂市', '济宁市'] },
  { province: '安徽省', cities: ['合肥市', '芜湖市', '蚌埠市', '马鞍山市', '安庆市', '阜阳市'] },
  { province: '江西省', cities: ['南昌市', '赣州市', '九江市', '上饶市', '宜春市'] }
]

const triggerCls =
  'flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-[var(--line-strong)] bg-[var(--min-pod)] px-3 text-left text-[13px] text-[var(--min-ink)] outline-none transition hover:border-[var(--min-ink-3)] focus:border-[var(--min-ink)] focus:shadow-[0_0_0_3px_var(--min-neutral-soft)]'

const popoverCls =
  'absolute left-0 top-[calc(100%+6px)] z-50 rounded-xl border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] p-2.5 shadow-[var(--elevation-pop)]'

function useClickOutside(ref: React.RefObject<HTMLElement | null>, open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose, ref])
}

function fmtDotDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}.${m}.${day}`
}

function parseDotDate(val: string): Date | null {
  const m = val.trim().match(/^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})$/)
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return Number.isNaN(d.getTime()) ? null : d
}

/* 1. 自定义风格下拉选择器 */
export function HandoverSelect({
  value,
  options,
  placeholder = '请选择',
  onChange
}: {
  value: string
  options: string[]
  placeholder?: string
  onChange: (next: string) => void
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  useClickOutside(wrapRef, open, () => setOpen(false))

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        className={triggerCls}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className={value ? 'truncate text-[var(--min-ink)]' : 'truncate text-[var(--min-ink-3)]'}>
          {value || placeholder}
        </span>
        <Ico name="chevron-down" size={13} className="shrink-0 text-[var(--min-ink-3)]" />
      </button>

      {open ? (
        <div className={`${popoverCls} min-w-full`}>
          <div className="max-h-[210px] space-y-0.5 overflow-y-auto">
            {options.map((opt) => {
              const selected = opt === value
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    onChange(opt)
                    setOpen(false)
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] transition ${
                    selected
                      ? 'bg-[var(--min-blue-soft)] font-semibold text-[var(--min-blue-ink)]'
                      : 'text-[var(--min-ink)] hover:bg-[var(--min-pod-soft)]'
                  }`}
                >
                  <span>{opt}</span>
                  {selected ? <Ico name="check" size={12} /> : null}
                </button>
              )
            })}
          </div>
        </div>
      ) : null}
    </div>
  )
}

/* 2. 自定义单日历选择器 */
export function HandoverDatePicker({
  value,
  placeholder = '选择签约日期',
  onChange
}: {
  value: string
  placeholder?: string
  onChange: (next: string) => void
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  useClickOutside(wrapRef, open, () => setOpen(false))

  const parsed = useMemo(() => parseDotDate(value), [value])
  const [cursor, setCursor] = useState<Date>(() => parsed ?? new Date())

  useEffect(() => {
    if (open && parsed) setCursor(parsed)
  }, [open, parsed])

  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const offset = (new Date(year, month, 1).getDay() + 6) % 7

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        className={triggerCls}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className={value ? 'truncate font-mono text-[12.5px] text-[var(--min-ink)]' : 'truncate text-[var(--min-ink-3)]'}>
          {value || placeholder}
        </span>
        <Ico name="calendar" size={13} className="shrink-0 text-[var(--min-ink-3)]" />
      </button>

      {open ? (
        <div className={`${popoverCls} w-[256px]`}>
          <div className="mb-2 flex items-center justify-between px-1">
            <button
              type="button"
              className="grid h-6 w-6 place-items-center rounded-md text-[var(--min-ink-2)] hover:bg-[var(--min-pod-soft)]"
              onClick={() => setCursor(new Date(year, month - 1, 1))}
            >
              <Ico name="chevron-left" size={13} />
            </button>
            <span className="text-[12.5px] font-bold text-[var(--min-ink)]">
              {year}年{month + 1}月
            </span>
            <button
              type="button"
              className="grid h-6 w-6 place-items-center rounded-md text-[var(--min-ink-2)] hover:bg-[var(--min-pod-soft)]"
              onClick={() => setCursor(new Date(year, month + 1, 1))}
            >
              <Ico name="chevron-right" size={13} />
            </button>
          </div>

          <div className="mb-1 grid grid-cols-7 text-center text-[10.5px] font-semibold text-[var(--min-ink-3)]">
            {['一', '二', '三', '四', '五', '六', '日'].map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: offset }).map((_, i) => (
              <span key={`e-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const d = new Date(year, month, idx + 1)
              const formatted = fmtDotDate(d)
              const selected = formatted === value
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    onChange(formatted)
                    setOpen(false)
                  }}
                  className={`grid h-7 place-items-center rounded-lg text-[11.5px] font-medium transition ${
                    selected
                      ? 'bg-[var(--min-blue)] font-bold text-white'
                      : 'text-[var(--min-ink)] hover:bg-[var(--min-pod-soft)]'
                  }`}
                >
                  {idx + 1}
                </button>
              )
            })}
          </div>

          {value ? (
            <div className="mt-2 flex justify-end border-t border-[var(--line-soft)] pt-1.5">
              <button
                type="button"
                className="text-[11px] font-medium text-[var(--min-ink-3)] hover:text-[var(--min-ink)]"
                onClick={() => {
                  onChange('')
                  setOpen(false)
                }}
              >
                清除日期
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

/* 3. 自定义日期范围选择器（合作期限） */
export function HandoverDateRangePicker({
  value,
  placeholder = '选择合作起止日期范围',
  onChange
}: {
  value: string
  placeholder?: string
  onChange: (next: string) => void
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  useClickOutside(wrapRef, open, () => setOpen(false))

  const [startDate, setStartDate] = useState<Date | null>(null)
  const [endDate, setEndDate] = useState<Date | null>(null)
  const [cursor, setCursor] = useState<Date>(() => new Date())

  useEffect(() => {
    if (!open) return
    const parts = value.split('-').map((s) => parseDotDate(s))
    setStartDate(parts[0] ?? null)
    setEndDate(parts[1] ?? null)
    if (parts[0]) setCursor(parts[0])
  }, [open, value])

  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const offset = (new Date(year, month, 1).getDay() + 6) % 7

  const applyRange = (s: Date, e: Date) => {
    const [a, b] = s.getTime() <= e.getTime() ? [s, e] : [e, s]
    onChange(`${fmtDotDate(a)}-${fmtDotDate(b)}`)
    setOpen(false)
  }

  const pickQuickYears = (years: number) => {
    const base = startDate ?? new Date()
    const end = new Date(base.getFullYear() + years, base.getMonth(), base.getDate() - 1)
    applyRange(base, end)
  }

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        className={triggerCls}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className={value ? 'truncate font-mono text-[12.5px] text-[var(--min-ink)]' : 'truncate text-[var(--min-ink-3)]'}>
          {value || placeholder}
        </span>
        <Ico name="calendar" size={13} className="shrink-0 text-[var(--min-ink-3)]" />
      </button>

      {open ? (
        <div className={`${popoverCls} w-[272px]`}>
          <div className="mb-2 flex items-center justify-between px-1">
            <button
              type="button"
              className="grid h-6 w-6 place-items-center rounded-md text-[var(--min-ink-2)] hover:bg-[var(--min-pod-soft)]"
              onClick={() => setCursor(new Date(year, month - 1, 1))}
            >
              <Ico name="chevron-left" size={13} />
            </button>
            <span className="text-[12.5px] font-bold text-[var(--min-ink)]">
              {year}年{month + 1}月
            </span>
            <button
              type="button"
              className="grid h-6 w-6 place-items-center rounded-md text-[var(--min-ink-2)] hover:bg-[var(--min-pod-soft)]"
              onClick={() => setCursor(new Date(year, month + 1, 1))}
            >
              <Ico name="chevron-right" size={13} />
            </button>
          </div>

          <div className="mb-2 flex items-center gap-1.5 px-0.5">
            {[1, 2, 3].map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => pickQuickYears(yr)}
                className="flex-1 rounded-md border border-[var(--line-soft)] bg-[var(--min-pod-soft)] py-1 text-[11px] font-semibold text-[var(--min-ink-2)] hover:border-[var(--min-blue)] hover:text-[var(--min-blue-ink)]"
              >
                {yr} 年期
              </button>
            ))}
          </div>

          <div className="mb-1 grid grid-cols-7 text-center text-[10.5px] font-semibold text-[var(--min-ink-3)]">
            {['一', '二', '三', '四', '五', '六', '日'].map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: offset }).map((_, i) => (
              <span key={`e-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const d = new Date(year, month, idx + 1)
              const t = d.getTime()
              const st = startDate?.getTime()
              const et = endDate?.getTime()
              const isEdge = (st !== undefined && t === st) || (et !== undefined && t === et)
              const inRange =
                st !== undefined && et !== undefined && t > Math.min(st, et) && t < Math.max(st, et)
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    if (!startDate || (startDate && endDate)) {
                      setStartDate(d)
                      setEndDate(null)
                    } else {
                      setEndDate(d)
                      applyRange(startDate, d)
                    }
                  }}
                  className={`grid h-7 place-items-center rounded-lg text-[11.5px] font-medium transition ${
                    isEdge
                      ? 'bg-[var(--min-blue)] font-bold text-white'
                      : inRange
                        ? 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                        : 'text-[var(--min-ink)] hover:bg-[var(--min-pod-soft)]'
                  }`}
                >
                  {idx + 1}
                </button>
              )
            })}
          </div>

          <div className="mt-2 flex items-center justify-between border-t border-[var(--line-soft)] pt-1.5 text-[11px] text-[var(--min-ink-3)]">
            <span>{startDate && !endDate ? '请再点选结束日期' : '点选起止日期或快捷年限'}</span>
            {value ? (
              <button
                type="button"
                className="font-medium hover:text-[var(--min-ink)]"
                onClick={() => {
                  setStartDate(null)
                  setEndDate(null)
                  onChange('')
                  setOpen(false)
                }}
              >
                清除
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

/* 4. 自定义省市地区选择器（签约区域） */
export function HandoverRegionPicker({
  value,
  placeholder = '请选择签约省市地区',
  onChange
}: {
  value: string
  placeholder?: string
  onChange: (next: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [activeProvince, setActiveProvince] = useState(CHINA_REGIONS[0].province)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  useClickOutside(wrapRef, open, () => setOpen(false))

  useEffect(() => {
    if (!open || !value) return
    const matched = CHINA_REGIONS.find((r) => value.startsWith(r.province))
    if (matched) setActiveProvince(matched.province)
  }, [open, value])

  const cities = useMemo(
    () => CHINA_REGIONS.find((r) => r.province === activeProvince)?.cities ?? [],
    [activeProvince]
  )

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        className={triggerCls}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className={value ? 'truncate text-[var(--min-ink)]' : 'truncate text-[var(--min-ink-3)]'}>
          {value || placeholder}
        </span>
        <Ico name="map" size={13} className="shrink-0 text-[var(--min-ink-3)]" />
      </button>

      {open ? (
        <div className={`${popoverCls} w-[300px]`}>
          <div className="grid grid-cols-2 gap-2">
            <div className="max-h-[210px] space-y-0.5 overflow-y-auto border-r border-[var(--line-soft)] pr-1.5">
              {CHINA_REGIONS.map((reg) => {
                const active = reg.province === activeProvince
                return (
                  <button
                    key={reg.province}
                    type="button"
                    onClick={() => setActiveProvince(reg.province)}
                    className={`w-full truncate rounded-lg px-2 py-1.5 text-left text-[12px] transition ${
                      active
                        ? 'bg-[var(--min-blue-soft)] font-semibold text-[var(--min-blue-ink)]'
                        : 'text-[var(--min-ink-2)] hover:bg-[var(--min-pod-soft)]'
                    }`}
                  >
                    {reg.province}
                  </button>
                )
              })}
            </div>
            <div className="max-h-[210px] space-y-0.5 overflow-y-auto pl-0.5">
              {cities.map((city) => {
                const full = `${activeProvince} · ${city}`
                const selected = value === full
                return (
                  <button
                    key={city}
                    type="button"
                    onClick={() => {
                      onChange(full)
                      setOpen(false)
                    }}
                    className={`flex w-full items-center justify-between gap-1 rounded-lg px-2 py-1.5 text-left text-[12px] transition ${
                      selected
                        ? 'bg-[var(--min-blue)] font-semibold text-white'
                        : 'text-[var(--min-ink)] hover:bg-[var(--min-pod-soft)]'
                    }`}
                  >
                    <span className="truncate">{city}</span>
                    {selected ? <Ico name="check" size={11} /> : null}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

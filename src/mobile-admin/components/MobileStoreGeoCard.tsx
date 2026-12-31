import { useEffect, useMemo, useRef, useState } from 'react'
import { echarts, type EChartsCoreOption } from '@/lib/echarts'
import { normalizeProvinceName } from '@/data/china-regions'
import { useStoresStore } from '@/data/stores'
import { useWorkspaceTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import type { GeoCollection } from '@/types/domain'

const CHINA_ASPECT_SCALE = Math.cos((35 * Math.PI) / 180)
const MOBILE_MAP_NAME = 'china-mainland-mobile'

type GeoMetric = 'all' | 'operating' | 'preparing'

interface ProvinceStat {
  province: string
  total: number
  operating: number
  preparing: number
}

let cachedMobileGeo: GeoCollection | null = null

async function loadMobileGeo(): Promise<GeoCollection> {
  if (cachedMobileGeo) return cachedMobileGeo
  const mod = await import('@/assets/china.json?raw')
  const geo = JSON.parse(mod.default) as GeoCollection
  const ringMaxLat = (ring: number[][]): number => {
    let max = -Infinity
    for (const pt of ring) if (pt[1] > max) max = pt[1]
    return max
  }
  const features = (geo.features ?? [])
    .filter((f) => {
      const name = (f.properties as { name?: string } | undefined)?.name ?? ''
      return Boolean(name) && !name.includes('南海')
    })
    .map((f) => {
      if (f.geometry?.type === 'MultiPolygon') {
        const kept = (f.geometry.coordinates as number[][][][]).filter(
          (poly) => poly[0] && ringMaxLat(poly[0]) >= 17.5
        )
        if (kept.length > 0) {
          return { ...f, geometry: { ...f.geometry, coordinates: kept } }
        }
      }
      return f
    })
  cachedMobileGeo = { ...geo, features }
  return cachedMobileGeo
}

export default function MobileStoreGeoCard() {
  const isDark = useWorkspaceTheme() === 'dark'
  const stores = useStoresStore()
  const [metric, setMetric] = useState<GeoMetric>('all')
  const [mapReady, setMapReady] = useState(false)
  const mapElRef = useRef<HTMLDivElement | null>(null)
  const chartRef = useRef<ReturnType<typeof echarts.init> | null>(null)

  /* 同步 PC 首页的门店省级分布数据 */
  const { provinceStats, activeProvinceCount, totalMetricStores } = useMemo(() => {
    const map = new Map<string, ProvinceStat>()
    for (const s of stores) {
      if (s.status === '闭店') continue
      const prov = normalizeProvinceName(s.province)
      if (!prov) continue
      const prev = map.get(prov) ?? { province: prov, total: 0, operating: 0, preparing: 0 }
      prev.total += 1
      if (s.status === '营业中') prev.operating += 1
      else prev.preparing += 1
      map.set(prov, prev)
    }
    const list = Array.from(map.values())
    let activeCount = 0
    let sum = 0
    for (const p of list) {
      const v = metric === 'operating' ? p.operating : metric === 'preparing' ? p.preparing : p.total
      if (v > 0) {
        activeCount += 1
        sum += v
      }
    }
    return { provinceStats: list, activeProvinceCount: activeCount, totalMetricStores: sum }
  }, [stores, metric])

  useEffect(() => {
    let cancelled = false
    let ro: ResizeObserver | null = null
    const el = mapElRef.current
    if (!el) return

    void loadMobileGeo().then((geo) => {
      if (cancelled || !mapElRef.current) return
      echarts.registerMap(
        MOBILE_MAP_NAME,
        geo as unknown as Parameters<typeof echarts.registerMap>[1]
      )
      echarts.getInstanceByDom(el)?.dispose()
      const chart = echarts.init(el)
      chartRef.current = chart
      setMapReady(true)

      ro = new ResizeObserver(() => chart.resize())
      ro.observe(el)
    })

    return () => {
      cancelled = true
      ro?.disconnect()
      setMapReady(false)
      chartRef.current?.dispose()
      chartRef.current = null
    }
  }, [])

  useEffect(() => {
    const chart = chartRef.current
    if (!mapReady || !chart) return

    const valueOf = (p: ProvinceStat) =>
      metric === 'operating' ? p.operating : metric === 'preparing' ? p.preparing : p.total
    const maxVal = Math.max(...provinceStats.map(valueOf), 1)

    const dataByFullName: Array<{
      name: string
      value: number
      province: string
      operating: number
      preparing: number
      total: number
    }> = []
    const geoFeatures = cachedMobileGeo?.features ?? []
    const statByNorm = new Map(provinceStats.map((p) => [p.province, p]))
    for (const f of geoFeatures) {
      const fullName = (f.properties as { name?: string } | undefined)?.name ?? ''
      if (!fullName) continue
      const norm = normalizeProvinceName(fullName)
      const stat = norm ? statByNorm.get(norm) : undefined
      dataByFullName.push({
        name: fullName,
        value: stat ? valueOf(stat) : 0,
        province: norm || fullName,
        operating: stat?.operating ?? 0,
        preparing: stat?.preparing ?? 0,
        total: stat?.total ?? 0
      })
    }

    const option: EChartsCoreOption = {
      animationDurationUpdate: 280,
      tooltip: {
        trigger: 'item',
        triggerOn: 'mousemove|click',
        confine: true,
        backgroundColor: isDark ? 'rgba(15, 21, 36, 0.92)' : 'rgba(255, 255, 255, 0.96)',
        borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.08)',
        borderWidth: 1,
        padding: [8, 12],
        textStyle: {
          color: isDark ? '#F8FAFC' : '#0F172A',
          fontSize: 12
        },
        formatter: (params: unknown) => {
          const p = params as {
            data?: { province: string; total: number; operating: number; preparing: number; value: number }
            name?: string
          }
          const d = p.data
          if (!d || d.total === 0) {
            return `<span style="opacity:.65">${d?.province ?? p.name ?? ''} · 暂无门店</span>`
          }
          return `<div style="font-weight:700;margin-bottom:2px">${d.province} · ${d.total} 店</div><div style="font-size:11px;opacity:.8">营业 ${d.operating} · 筹备 ${d.preparing}</div>`
        }
      },
      visualMap: {
        show: false,
        min: 0,
        max: maxVal,
        inRange: {
          color: isDark
            ? ['#1A1D2E', '#312E81', '#4F46E5', '#637BFF']
            : ['#EEF2FF', '#C7D2FE', '#818CF8', '#4F46E5']
        }
      },
      series: [
        {
          type: 'map',
          map: MOBILE_MAP_NAME,
          aspectScale: CHINA_ASPECT_SCALE,
          layoutCenter: ['50%', '52%'],
          layoutSize: '118%',
          roam: false,
          labelLayout: { hideOverlap: true },
          label: {
            show: true,
            formatter: (params: unknown) => {
              const p = params as { value?: number }
              return typeof p.value === 'number' && p.value > 0 ? String(p.value) : ''
            },
            color: '#FFFFFF',
            fontSize: 10,
            fontWeight: 700,
            textShadowBlur: 4,
            textShadowColor: isDark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(15, 23, 42, 0.55)'
          },
          emphasis: {
            label: {
              show: true,
              color: '#FFFFFF',
              fontSize: 11,
              fontWeight: 700
            },
            itemStyle: {
              areaColor: isDark ? '#637BFF' : '#4338CA',
              shadowBlur: 12,
              shadowColor: isDark ? 'rgba(99,123,255,0.45)' : 'rgba(79,70,229,0.28)'
            }
          },
          select: { disabled: true },
          itemStyle: {
            areaColor: isDark ? '#1A2030' : '#EBF0F8',
            borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.92)',
            borderWidth: 0.9
          },
          data: dataByFullName
        }
      ]
    }

    chart.setOption(option, true)
  }, [mapReady, provinceStats, metric, isDark])

  return (
    <section
      data-no-pull-refresh="true"
      className={cn(
        'overflow-hidden rounded-[26px] p-4 backdrop-blur-2xl',
        isDark
          ? 'bg-white/[0.045] shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_18px_40px_-18px_rgba(0,0,0,0.82)]'
          : 'bg-white/78 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_16px_36px_-20px_rgba(15,23,42,0.14)]'
      )}
    >
      {/* 顶部极简单行：标题 + 三档紧凑胶囊 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h2 className="text-[14px] font-bold tracking-[-0.01em]">门店地理分布</h2>
          <span
            className={cn(
              'font-mono text-[11px] font-medium tabular-nums',
              isDark ? 'text-[#7C88A1]' : 'text-[#64748B]'
            )}
          >
            {activeProvinceCount}省 · {totalMetricStores}店
          </span>
        </div>

        <div
          className={cn(
            'inline-flex items-center rounded-full p-0.5 text-[11px] font-semibold',
            isDark ? 'bg-white/[0.06]' : 'bg-slate-900/[0.05]'
          )}
        >
          {(
            [
              { key: 'all', label: '全部' },
              { key: 'operating', label: '营业' },
              { key: 'preparing', label: '筹备' }
            ] as const
          ).map((item) => {
            const active = metric === item.key
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setMetric(item.key)}
                className={cn(
                  'cursor-pointer rounded-full px-2.5 py-0.5 transition active:scale-95',
                  active
                    ? isDark
                      ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                      : 'bg-white text-[#0F172A] shadow-xs'
                    : isDark
                      ? 'text-[#94A3B8]'
                      : 'text-[#64748B]'
                )}
              >
                {item.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* 纯净热力版图：直接显示各省门店数字，点击浮层查看营业/筹备明细 */}
      <div ref={mapElRef} className="mt-1 h-[248px] w-full" aria-label="全国门店省级热力分布地图" />
    </section>
  )
}

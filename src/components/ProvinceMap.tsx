import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { echarts, type EChartsCoreOption } from '@/lib/echarts'
import Ico from '@/components/Ico'
import { SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'
import { fmtNum } from '@/data/business'
import { useStoresStore, type StoreRecord } from '@/data/stores'
import { useWorkspaceTheme, type Theme } from '@/lib/theme'
import type { GeoCollection, MapState } from '@/types/domain'

/* 城市纬度的中国地图比例，避免高纬度被纵向拉伸 */
const CHINA_ASPECT_SCALE = Math.cos((35 * Math.PI) / 180)
/* 不用 "china" 注册名：ECharts 会为它自动追加南海诸岛插图，导致主图偏移 */
const CHINA_MAP_NAME = 'china-mainland'

type MetricKey = 'all' | 'operating' | 'preparing'

const METRICS: { key: MetricKey; label: string }[] = [
  { key: 'all', label: '在营+筹备' },
  { key: 'operating', label: '营业中' },
  { key: 'preparing', label: '筹备中' }
]

/* 供应链枢纽与默认色板 */
type HubProvince = '北京' | '上海' | '广东'

const HUB_COLORS: Record<HubProvince, string> = {
  北京: '#B7A6F8',
  上海: '#7DD3E8',
  广东: '#93E4BF'
}

const LEAF_COLOR = '#7DD3E8'

/* 各省会坐标：一个省一个节点，枢纽节点加大 */
interface ProvinceSeed {
  province: string
  city: string
  lng: number
  lat: number
  hub?: HubProvince
}

const PROVINCE_SEEDS: ProvinceSeed[] = [
  { province: '北京', city: '北京', lng: 116.407, lat: 39.904, hub: '北京' },
  { province: '天津', city: '天津', lng: 117.2, lat: 39.084 },
  { province: '河北', city: '石家庄', lng: 114.514, lat: 38.042 },
  { province: '山西', city: '太原', lng: 112.549, lat: 37.857 },
  { province: '内蒙古', city: '呼和浩特', lng: 111.749, lat: 40.842 },
  { province: '辽宁', city: '沈阳', lng: 123.431, lat: 41.805 },
  { province: '吉林', city: '长春', lng: 125.324, lat: 43.887 },
  { province: '黑龙江', city: '哈尔滨', lng: 126.535, lat: 45.803 },
  { province: '上海', city: '上海', lng: 121.473, lat: 31.23, hub: '上海' },
  { province: '江苏', city: '南京', lng: 118.797, lat: 32.06 },
  { province: '浙江', city: '杭州', lng: 120.155, lat: 30.274 },
  { province: '安徽', city: '合肥', lng: 117.227, lat: 31.821 },
  { province: '福建', city: '福州', lng: 119.296, lat: 26.074 },
  { province: '江西', city: '南昌', lng: 115.858, lat: 28.683 },
  { province: '山东', city: '济南', lng: 117.12, lat: 36.651 },
  { province: '河南', city: '郑州', lng: 113.625, lat: 34.746 },
  { province: '湖北', city: '武汉', lng: 114.305, lat: 30.593 },
  { province: '湖南', city: '长沙', lng: 112.939, lat: 28.228 },
  { province: '广东', city: '佛山', lng: 113.121, lat: 23.021, hub: '广东' },
  { province: '广西', city: '南宁', lng: 108.366, lat: 22.817 },
  { province: '海南', city: '海口', lng: 110.331, lat: 20.032 },
  { province: '重庆', city: '重庆', lng: 106.551, lat: 29.563 },
  { province: '四川', city: '成都', lng: 104.066, lat: 30.572 },
  { province: '贵州', city: '贵阳', lng: 106.63, lat: 26.647 },
  { province: '云南', city: '昆明', lng: 102.833, lat: 24.88 },
  { province: '西藏', city: '拉萨', lng: 91.14, lat: 29.645 },
  { province: '陕西', city: '西安', lng: 108.939, lat: 34.341 },
  { province: '甘肃', city: '兰州', lng: 103.834, lat: 36.061 },
  { province: '青海', city: '西宁', lng: 101.778, lat: 36.617 },
  { province: '宁夏', city: '银川', lng: 106.231, lat: 38.487 },
  { province: '新疆', city: '乌鲁木齐', lng: 87.617, lat: 43.792 },
  { province: '台湾', city: '台北', lng: 121.565, lat: 25.033 },
  { province: '香港', city: '香港', lng: 114.169, lat: 22.319 },
  { province: '澳门', city: '澳门', lng: 113.549, lat: 22.199 }
]

/* 供应链拓扑：枢纽 → 末端，可直接替换为真实线路数据 */
interface SupplyRoute {
  from: HubProvince
  to: string[]
}

const SUPPLY_ROUTES: SupplyRoute[] = [
  {
    from: '北京',
    to: ['黑龙江', '吉林', '内蒙古', '新疆', '青海', '宁夏', '甘肃', '山东', '天津']
  },
  {
    from: '上海',
    to: ['湖北', '河南', '湖南', '西藏', '重庆', '贵州', '江西', '福建', '浙江', '安徽', '江苏', '陕西', '四川']
  },
  { from: '广东', to: ['广西'] }
]

interface ProvinceNode {
  name: string
  value: [number, number, number]
  city: string
  province: string
  role: 'hub' | 'leaf'
  stores: number
  operating: number
  preparing: number
  closed: number
  color: string
  symbolSize: number
  itemStyle: { color: string; borderColor: string; borderWidth: number; shadowColor: string; shadowBlur: number }
}

interface SupplyEdge {
  source: string
  target: string
  lineStyle: { color: string; width: number; opacity: number; curveness: number }
}

function fadeColor(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return `rgba(${r},${g},${b},${alpha})`
}

function normalizeProvName(raw: string): string {
  return raw.replace(/(省|市|自治区|特别行政区|维吾尔|回族|壮族)/g, '').trim()
}

/* 基于「全门店管理」台账统计各省份门店数量，并生成地图节点 */
function buildNodesFromStores(allStores: StoreRecord[], metric: MetricKey): ProvinceNode[] {
  const stats = new Map<string, { operating: number; preparing: number; closed: number }>()
  for (const st of allStores) {
    const prov = normalizeProvName(st.province || '')
    if (!prov) continue
    const cur = stats.get(prov) ?? { operating: 0, preparing: 0, closed: 0 }
    if (st.status === '营业中') cur.operating += 1
    else if (st.status === '筹备中') cur.preparing += 1
    else if (st.status === '闭店') cur.closed += 1
    stats.set(prov, cur)
  }

  return PROVINCE_SEEDS.map((seed) => {
    const st = stats.get(seed.province) ?? { operating: 0, preparing: 0, closed: 0 }
    const activeTotal = st.operating + st.preparing
    const count =
      metric === 'operating'
        ? st.operating
        : metric === 'preparing'
          ? st.preparing
          : activeTotal
    const role: 'hub' | 'leaf' = seed.hub ? 'hub' : 'leaf'
    const color = seed.hub ? HUB_COLORS[seed.hub] : LEAF_COLOR
    const size =
      count === 0
        ? role === 'hub'
          ? 7
          : 4.5
        : Math.max(role === 'hub' ? 11 : 8, Math.min(20, 6 + Math.sqrt(count) * 2.6))
    return {
      name: seed.province,
      value: [seed.lng, seed.lat, count],
      city: seed.city,
      province: seed.province,
      role,
      stores: count,
      operating: st.operating,
      preparing: st.preparing,
      closed: st.closed,
      color,
      symbolSize: size,
      itemStyle: {
        color,
        borderColor: '#FFFFFF',
        borderWidth: role === 'hub' ? 1.8 : 1.2,
        shadowColor: fadeColor(color, count > 0 ? 0.42 : 0.18),
        shadowBlur: count > 0 ? 8 : 3
      }
    }
  })
}

function buildEdges(): SupplyEdge[] {
  return SUPPLY_ROUTES.flatMap((route) =>
    route.to.map((target) => ({
      source: route.from,
      target,
      lineStyle: {
        color: fadeColor(HUB_COLORS[route.from], 0.68),
        width: 1.25,
        opacity: 0.85,
        curveness: 0.12
      }
    }))
  )
}

const edges = buildEdges()
const hubCount = PROVINCE_SEEDS.filter((n) => n.hub).length
const routeCount = edges.length

function metricRow(
  label: string,
  value: string,
  active: boolean,
  color: string,
  muted: string,
  strong: string
): string {
  return (
    `<div style="display:flex;justify-content:space-between;gap:16px;margin-top:3px;font-size:10.5px;color:${muted};">` +
    `<span>${label}</span>` +
    `<b style="color:${active ? color : strong};font-variant-numeric:tabular-nums;">${value}</b></div>`
  )
}

interface MapInk {
  tooltipBg: string
  tooltipBorder: string
  tooltipShadow: string
  muted: string
  strong: string
  area: string
  border: string
  shadow: string
  emphasisArea: string
  emphasisBorder: string
  emphasisLabel: string
  mapLabel: string
  nodeBorder: string
}

/* 地图配色：深色下压暗陆块、提亮描边与文字，保证省级标签可读 */
function mapInk(theme: Theme): MapInk {
  const dark = theme === 'dark'
  return {
    tooltipBg: dark ? 'rgba(13,14,23,.98)' : 'rgba(255,255,255,.98)',
    tooltipBorder: dark ? 'rgba(255,255,255,.1)' : '#E7E8EE',
    tooltipShadow: dark ? 'rgba(0,0,0,.7)' : 'rgba(23,24,28,.14)',
    muted: dark ? '#B7B3BE' : '#5B5F6B',
    strong: dark ? '#F2F0F5' : '#17181C',
    area: dark ? '#0B0D15' : '#EEF2F7',
    border: dark ? '#2E3244' : '#CBD5E1',
    shadow: dark ? 'rgba(0,0,0,.55)' : 'rgba(23,24,28,.06)',
    emphasisArea: dark ? '#181A25' : '#E8EDFF',
    emphasisBorder: dark ? '#7D96FF' : '#C9D5FF',
    emphasisLabel: dark ? '#C3D0FF' : '#3E63DD',
    mapLabel: dark ? '#94A3B8' : '#64748B',
    nodeBorder: dark ? '#05060E' : '#FFFFFF'
  }
}

function tooltipHtml(
  metric: MetricKey,
  params: { dataType?: string; data?: unknown },
  ink: MapInk
): string {
  if (params.dataType === 'edge') {
    const edge = params.data as SupplyEdge
    return (
      `<div style="display:flex;align-items:center;gap:5px;font-size:11.5px;font-weight:700;">` +
      `<i style="width:5px;height:5px;border-radius:99px;background:${edge.lineStyle.color};"></i>` +
      `${edge.source} → ${edge.target}</div>` +
      `<div style="margin-top:4px;font-size:10.5px;color:${ink.muted};">供应链线路</div>`
    )
  }
  const node = params.data as ProvinceNode
  const roleText = node.role === 'hub' ? '供应链枢纽' : '末端节点'
  const activeCount = node.operating + node.preparing
  return (
    `<div style="display:flex;align-items:center;gap:5px;font-size:11.5px;font-weight:700;">` +
    `<i style="width:5px;height:5px;border-radius:99px;background:${node.color};"></i>${node.province}</div>` +
    `<div style="display:flex;justify-content:space-between;gap:16px;margin-top:5px;font-size:10.5px;color:${ink.muted};">` +
    `<span>省会 / 角色</span><b style="color:${ink.strong};">${node.city} · ${roleText}</b></div>` +
    metricRow('在营+筹备', `${fmtNum(activeCount)} 家`, metric === 'all', node.color, ink.muted, ink.strong) +
    metricRow('营业中', `${fmtNum(node.operating)} 家`, metric === 'operating', node.color, ink.muted, ink.strong) +
    metricRow('筹备中', `${fmtNum(node.preparing)} 家`, metric === 'preparing', node.color, ink.muted, ink.strong) +
    metricRow('闭店', `${fmtNum(node.closed)} 家`, false, node.color, ink.muted, ink.strong)
  )
}

type MapSizeTier = 'sm' | 'md' | 'lg'

function getMapSizeTier(width: number): MapSizeTier {
  if (width < 640) return 'sm'
  if (width < 960) return 'md'
  return 'lg'
}

function getGeoLayout(tier: MapSizeTier): { layoutCenter: [string, string]; layoutSize: string } {
  if (tier === 'sm') return { layoutCenter: ['50%', '45%'], layoutSize: '96%' }
  if (tier === 'md') return { layoutCenter: ['50%', '49%'], layoutSize: '112%' }
  return { layoutCenter: ['50%', '52%'], layoutSize: '128%' }
}

function buildOption(
  getMetric: () => MetricKey,
  liveNodes: ProvinceNode[],
  theme: Theme,
  tier: MapSizeTier
): EChartsCoreOption {
  const ink = mapInk(theme)
  const dark = theme === 'dark'
  const { layoutCenter, layoutSize } = getGeoLayout(tier)
  const isCompact = tier === 'sm'
  return {
    backgroundColor: 'transparent',
    animationDuration: 600,
    textStyle: { fontFamily: 'inherit' },
    tooltip: {
      trigger: 'item',
      confine: true,
      padding: [9, 11],
      backgroundColor: ink.tooltipBg,
      borderColor: ink.tooltipBorder,
      borderWidth: 1,
      extraCssText: `border-radius:9px;box-shadow:0 16px 32px -24px ${ink.tooltipShadow};`,
      formatter: (params: { dataType?: string; data?: unknown }) =>
        tooltipHtml(getMetric(), params, ink)
    },
    geo: {
      map: CHINA_MAP_NAME,
      roam: false,
      aspectScale: CHINA_ASPECT_SCALE,
      layoutCenter,
      layoutSize,
      itemStyle: {
        areaColor: ink.area,
        borderColor: ink.border,
        borderWidth: 1,
        shadowColor: ink.shadow,
        shadowBlur: 12
      },
      emphasis: {
        itemStyle: { areaColor: ink.emphasisArea, borderColor: ink.emphasisBorder },
        label: { show: true, color: ink.emphasisLabel, fontSize: 10, fontWeight: 600 }
      },
      select: { disabled: true },
      label: { show: false }
    },
    series: [
      {
        type: 'graph',
        coordinateSystem: 'geo',
        geoIndex: 0,
        symbol: 'circle',
        label: {
          show: true,
          position: 'top',
          distance: 4,
          formatter: (params: { data?: unknown }) => {
            const node = params.data as ProvinceNode | undefined
            if (!node) return ''
            return node.stores > 0 ? `${node.province} ${node.stores}` : ''
          },
          color: dark ? '#E2E8F0' : '#1E293B',
          fontSize: isCompact ? 9 : 10.5,
          fontWeight: 600,
          backgroundColor: dark ? 'rgba(15,23,42,0.78)' : 'rgba(255,255,255,0.88)',
          borderRadius: 6,
          padding: isCompact ? [1, 4] : [2, 5]
        },
        labelLayout: {
          hideOverlap: true
        },
        emphasis: {
          scale: 1.3,
          label: { show: true, color: ink.emphasisLabel, fontSize: 11, fontWeight: 700 }
        },
        edgeSymbol: ['none', 'arrow'],
        edgeSymbolSize: 5,
        data: liveNodes.map((node) => ({
          ...node,
          itemStyle: { ...node.itemStyle, borderColor: ink.nodeBorder }
        })),
        edges
      }
    ]
  }
}

function onChartClick(params: { dataType?: string; componentType?: string; name?: string; data?: unknown }): void {
  if (params.dataType === 'node') {
    const node = params.data as ProvinceNode
    toast(`${node.province} · ${node.city} · ${fmtNum(node.stores)} 家门店`, 'info', 1800)
  }
}

function pointLatitude(point: unknown): number {
  if (Array.isArray(point)) return Number(point[1])
  if (typeof point === 'string') return Number(point.split(' ')[1])
  return Number.NaN
}

let cachedGeo: GeoCollection | null = null

async function loadGeo(): Promise<GeoCollection> {
  if (cachedGeo) return cachedGeo
  const mod = await import('@/assets/china.json?raw')
  const geo = JSON.parse(mod.default) as GeoCollection
  if (!geo.features?.length) throw new Error('geo empty')

  /* 去掉南海诸岛要素，并剔除海南三沙等纬度低于 17.5° 的离岛，
     让主图包围盒只覆盖大陆与海南主岛，才能在卡片里上下居中 */
  geo.features = geo.features.filter((f) => f.properties?.name !== '南海诸岛')
  geo.features.forEach((f) => {
    if (f.geometry?.type !== 'MultiPolygon') return
    const polys = f.geometry.coordinates as unknown as unknown[][][]
    const kept = polys.filter((poly) => {
      const ring = (poly[0] || []) as unknown[]
      return ring.some((pt) => pointLatitude(pt) >= 17.5)
    })
    f.geometry.coordinates = kept as unknown as number[][][][]
  })
  cachedGeo = geo
  return geo
}

/* 等容器有真实宽高后再初始化，避免在 0 尺寸容器上画成空白 */
function waitForSize(el: HTMLElement): Promise<void> {
  return new Promise((resolve) => {
    if (el.clientWidth > 0 && el.clientHeight > 0) {
      resolve()
      return
    }
    let done = false
    const finish = (): void => {
      if (done) return
      done = true
      observer.disconnect()
      resolve()
    }
    const observer = new ResizeObserver(() => {
      if (el.clientWidth > 0 && el.clientHeight > 0) finish()
    })
    observer.observe(el)
    /* 兜底：即使 ResizeObserver 没有回调，也在一帧后继续 */
    requestAnimationFrame(() => requestAnimationFrame(finish))
  })
}

export default function ProvinceMap() {
  const mapEl = useRef<HTMLDivElement | null>(null)
  const chartRef = useRef<ReturnType<typeof echarts.init> | null>(null)
  const resizeObserverRef = useRef<ResizeObserver | null>(null)
  const theme = useWorkspaceTheme()
  const [mapState, setMapState] = useState<MapState>('loading')
  const [mapError, setMapError] = useState('')
  const [metric, setMetric] = useState<MetricKey>('all')
  const metricRef = useRef<MetricKey>('all')
  const sizeTierRef = useRef<MapSizeTier>('lg')
  const allStores = useStoresStore()
  const liveNodes = useMemo(
    () => buildNodesFromStores(allStores, metric),
    [allStores, metric]
  )
  const liveNodesRef = useRef<ProvinceNode[]>(liveNodes)
  liveNodesRef.current = liveNodes

  function changeMetric(next: MetricKey): void {
    metricRef.current = next
    setMetric(next)
  }

  useEffect(() => {
    let cancelled = false

    async function initMap(): Promise<void> {
      setMapState('loading')
      try {
        const el = mapEl.current
        if (!el) return

        await waitForSize(el)
        if (cancelled) return

        const geo = await loadGeo()
        if (cancelled) return

        echarts.registerMap(
          CHINA_MAP_NAME,
          geo as unknown as Parameters<typeof echarts.registerMap>[1]
        )
        /* HMR 或重复挂载时清掉旧实例，避免 canvas 叠加/初始化失败 */
        echarts.getInstanceByDom(el)?.dispose()
        const instance = echarts.init(el)
        chartRef.current = instance
        const initialTier = getMapSizeTier(el.clientWidth)
        sizeTierRef.current = initialTier
        instance.setOption(buildOption(() => metricRef.current, liveNodesRef.current, theme, initialTier))
        instance.on('click', onChartClick)

        const observer = new ResizeObserver((entries) => {
          const width = entries[0]?.contentRect.width ?? el.clientWidth
          const nextTier = getMapSizeTier(width)
          if (nextTier !== sizeTierRef.current) {
            sizeTierRef.current = nextTier
            instance.setOption({ geo: getGeoLayout(nextTier) })
          }
          instance.resize()
        })
        observer.observe(el)
        resizeObserverRef.current = observer
        instance.resize()
        setMapState('ready')
      } catch (err) {
        setMapState('error')
        setMapError('地图数据加载失败，请刷新页面重试')
        console.error(err)
      }
    }

    initMap()

    return () => {
      cancelled = true
      resizeObserverRef.current?.disconnect()
      resizeObserverRef.current = null
      chartRef.current?.dispose()
      chartRef.current = null
    }
  }, [theme])

  useEffect(() => {
    const chart = chartRef.current
    if (!chart || mapState !== 'ready') return
    chart.setOption(buildOption(() => metricRef.current, liveNodes, theme, sizeTierRef.current), {
      notMerge: false
    })
  }, [liveNodes, metric, theme, mapState])

  const { liveStoreCount, liveProvinceCount } = useMemo(() => {
    const activeNodes = liveNodes.filter((n) => n.stores > 0)
    return {
      liveStoreCount: activeNodes.reduce((s, n) => s + n.stores, 0),
      liveProvinceCount: activeNodes.length
    }
  }, [liveNodes])

  const metricTotalText =
    metric === 'operating'
      ? `营业中 ${fmtNum(liveStoreCount)} 家`
      : metric === 'preparing'
        ? `筹备中 ${fmtNum(liveStoreCount)} 家`
        : `共 ${fmtNum(liveStoreCount)} 家`

  return (
    <section className="panel map-card">
      <div className="card-head map-head">
        <div className="title-row">
          <span className="card-ico">
            <Ico name="map" size={16} />
          </span>
          <div>
            <div className="card-title-line">
              <span className="card-title">门店地理分布</span>
              <span className="count-pill">{metricTotalText}</span>
            </div>
            <div className="card-sub">省会节点 · 北京 / 上海 / 广东（佛山）供应链枢纽 · 悬停查看门店</div>
          </div>
        </div>
        <div className="map-tabs" role="tablist" aria-label="地图指标">
          {METRICS.map((m) => (
            <button
              key={m.key}
              type="button"
              role="tab"
              aria-selected={metric === m.key}
              className={metric === m.key ? 'on' : ''}
              onClick={() => changeMetric(m.key)}
            >
              {metric === m.key ? (
                <motion.span
                  layoutId="province-map-tab-pill"
                  className="map-tab-pill"
                  transition={SPRING_PILL}
                  aria-hidden="true"
                />
              ) : null}
              <span className="map-tab-label">{m.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="map-body">
        <div className="map-plot">
          <div ref={mapEl} className="map-canvas" role="img" aria-label="中国省级门店分布与供应链线路地图"></div>

          <div className="map-stats">
            <div>
              <span>覆盖省份</span>
              <b>{liveProvinceCount}</b>
            </div>
            <div>
              <span>供应枢纽</span>
              <b>{hubCount}</b>
            </div>
            <div>
              <span>供应链路</span>
              <b>{routeCount}</b>
            </div>
          </div>

          <div className="map-legend">
            <span className="map-legend-dot hub"></span>
            <span>枢纽</span>
            <span className="map-legend-dot leaf"></span>
            <span>末端</span>
            <span className="map-legend-arrow">→</span>
            <span>供应链线路</span>
          </div>

          {mapState !== 'ready' ? (
            <div className="map-overlay">
              {mapState === 'error' ? (
                <>
                  <span className="map-overlay-art">
                    <Ico name="map" size={16} />
                  </span>
                  <b>地图无法绘制</b>
                  <span>{mapError}</span>
                </>
              ) : (
                <>
                  <div className="boot-dots">
                    <i></i>
                    <i></i>
                    <i></i>
                    <i></i>
                  </div>
                  <span>正在绘制省级地图…</span>
                </>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

/*
 * L2b 位置距离查询：OpenStreetMap 方案
 * - 地点搜索：Nominatim（主）/ Photon（OSM 备用），支持商场、写字楼等具体 POI
 * - 底图：OpenStreetMap France（OSM 数据）
 * - 标注两点、绘制虚线并计算球面直线距离
 */

interface Place {
  id: string
  name: string
  label: string
  lat: number
  lon: number
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] }
  properties?: {
    osm_type?: string
    osm_id?: number
    name?: string
    street?: string
    city?: string
    district?: string
    country?: string
  }
}

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'
const PHOTON_URL = 'https://photon.komoot.io/api/'
const TILE_URL = 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png'
const TILE_ATTR =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors · OSM France'

const START_COLOR = '#3E63DD'
const END_COLOR = '#299764'

const cache = new Map<string, { list: Place[]; source: 'nominatim' | 'photon' }>()
/* Nominatim 连续不可达时短暂跳过，避免每次检索都等待超时 */
let nominatimBlockedUntil = 0
const NOMINATIM_COOLDOWN = 5 * 60 * 1000

function isPlace(p: Place): boolean {
  return Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90
}

async function searchNominatim(q: string, signal: AbortSignal): Promise<Place[]> {
  const url = `${NOMINATIM_URL}?format=jsonv2&addressdetails=1&limit=6&accept-language=zh-CN&q=${encodeURIComponent(q)}`
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`nominatim ${res.status}`)
  const data = (await res.json()) as Array<{
    place_id?: number
    name?: string
    display_name?: string
    lat: string
    lon: string
  }>
  return data
    .map((item, i) => {
      const label = item.display_name ?? item.name ?? q
      return {
        id: `n${item.place_id ?? i}`,
        name: (item.name || label.split(',')[0] || q).trim(),
        label,
        lat: Number(item.lat),
        lon: Number(item.lon)
      }
    })
    .filter(isPlace)
}

async function searchPhoton(q: string, signal: AbortSignal): Promise<Place[]> {
  const res = await fetch(`${PHOTON_URL}?q=${encodeURIComponent(q)}&limit=8`, { signal })
  if (!res.ok) throw new Error(`photon ${res.status}`)
  const data = (await res.json()) as { features?: PhotonFeature[] }
  return (data.features ?? [])
    .map((f) => {
      const p = f.properties ?? {}
      const coords = f.geometry?.coordinates
      if (!coords) return null
      const [lon, lat] = coords
      const name = (p.name || p.street || q).trim()
      const bits = Array.from(
        new Set([p.city, p.district, p.street, p.country].filter(Boolean) as string[])
      )
      return {
        id: `p${p.osm_type ?? ''}${p.osm_id ?? `${lon},${lat}`}`,
        name,
        label: bits.join(' · ') || name,
        lat,
        lon
      }
    })
    .filter((p): p is Place => Boolean(p) && isPlace(p as Place))
}

function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`
  if (km < 100) return `${km.toFixed(1)} km`
  return `${Math.round(km).toLocaleString('zh-CN')} km`
}

function haversineKm(a: Place, b: Place): number {
  const R = 6371
  const rad = (v: number): number => (v * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lon - a.lon)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

function pinIcon(tone: 'start' | 'end'): L.DivIcon {
  return L.divIcon({
    className: `min-map-pin is-${tone}`,
    html: '<span></span>',
    iconSize: [18, 18],
    iconAnchor: [9, 9]
  })
}

/* 单侧地点搜索 + 候选列表 */
function PlacePicker({
  label,
  tone,
  value,
  onChange
}: {
  label: string
  tone: 'start' | 'end'
  value: Place | null
  onChange: (p: Place | null) => void
}) {
  const [text, setText] = useState(value?.name ?? '')
  const [items, setItems] = useState<Place[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [source, setSource] = useState<'nominatim' | 'photon' | ''>('')
  const seq = useRef(0)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (value) setText(value.name)
  }, [value?.id])

  useEffect(() => {
    if (!open) return
    const q = text.trim()
    if (q.length < 2) {
      setItems([])
      setError('')
      setLoading(false)
      return
    }
    if (value && q === value.name) {
      setItems([])
      return
    }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      void run(q)
    }, 550)
    return () => window.clearTimeout(timer.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, open])

  async function run(q: string): Promise<void> {
    const key = q.toLowerCase()
    const id = ++seq.current
    setLoading(true)
    setError('')

    const cached = cache.get(key)
    if (cached) {
      setItems(cached.list)
      setSource(cached.source)
      if (cached.list.length === 0) setError('未找到相关地点，试试加上城市名')
      setLoading(false)
      setOpen(true)
      return
    }

    try {
      let list: Place[] = []
      let used: 'nominatim' | 'photon' = 'nominatim'
      if (Date.now() >= nominatimBlockedUntil) {
        try {
          const ctrl = new AbortController()
          const t = window.setTimeout(() => ctrl.abort(), 3200)
          list = await searchNominatim(q, ctrl.signal)
          window.clearTimeout(t)
        } catch {
          nominatimBlockedUntil = Date.now() + NOMINATIM_COOLDOWN
          used = 'photon'
        }
      } else {
        used = 'photon'
      }
      if (used === 'photon') {
        const ctrl = new AbortController()
        const t = window.setTimeout(() => ctrl.abort(), 7000)
        list = await searchPhoton(q, ctrl.signal)
        window.clearTimeout(t)
      }
      if (id !== seq.current) return
      cache.set(key, { list, source: used })
      setItems(list)
      setSource(used)
      setOpen(true)
      if (list.length === 0) setError('未找到相关地点，试试加上城市名')
    } catch {
      if (id !== seq.current) return
      setItems([])
      setSource('')
      setError('地点搜索暂不可用，请检查网络后重试')
      setOpen(true)
    } finally {
      if (id === seq.current) setLoading(false)
    }
  }

  function choose(p: Place): void {
    onChange(p)
    setText(p.name)
    setItems([])
    setOpen(false)
    setError('')
  }

  return (
    <div className="min-place-field">
      <label className="block">
        <span className="mb-1 block text-[10.5px] font-semibold text-[var(--min-ink-3)]">
          {label}
        </span>
        <input
          className={`min-distance-input${text ? ' has-clear' : ''}`}
          value={text}
          placeholder={tone === 'start' ? '输入起点，如：昆明恒隆广场' : '输入终点，如：昆明南亚风情第壹城'}
          onChange={(e) => {
            const v = e.target.value
            setText(v)
            setOpen(true)
            if (value) onChange(null)
          }}
          onFocus={() => {
            if (text.trim().length >= 2) setOpen(true)
          }}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 150)
          }}
        />
      </label>

      {text ? (
        <button
          type="button"
          className="min-distance-clear"
          aria-label={`清空${label}`}
          onClick={() => {
            setText('')
            setItems([])
            setError('')
            setOpen(false)
            onChange(null)
          }}
        >
          ×
        </button>
      ) : null}

      {open && (loading || error || items.length > 0) ? (
        <div className="min-place-menu" onMouseDown={(e) => e.preventDefault()}>
          {loading ? <div className="min-place-tip">正在搜索地点…</div> : null}
          {error ? <div className="min-place-tip is-error">{error}</div> : null}
          {items.map((p) => (
            <button
              key={p.id}
              type="button"
              className="min-place-item"
              onMouseDown={(e) => {
                e.preventDefault()
                choose(p)
              }}
            >
              <b>
                <i className={`min-place-dot is-${tone}`} />
                {p.name}
              </b>
              <span>{p.label}</span>
            </button>
          ))}
          {!loading && items.length > 0 ? (
            <div className="min-place-source">
              {source === 'photon' ? 'Photon · OpenStreetMap 备用检索' : 'Nominatim · OpenStreetMap'}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export default function DistanceMap() {
  const [start, setStart] = useState<Place | null>(null)
  const [end, setEnd] = useState<Place | null>(null)
  const boxRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerRef = useRef<L.LayerGroup | null>(null)
  const [tilesReady, setTilesReady] = useState(false)

  const km = useMemo(() => (start && end ? haversineKm(start, end) : null), [start, end])

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    setTilesReady(false)
    const map = L.map(el, {
      center: [34, 105],
      zoom: 3,
      minZoom: 2,
      maxZoom: 19,
      zoomControl: true,
      attributionControl: true,
      scrollWheelZoom: false
    })
    const tileLayer = L.tileLayer(TILE_URL, {
      maxZoom: 19,
      attribution: TILE_ATTR
    }).addTo(map)
    let settled = false
    const markReady = () => {
      if (settled) return
      settled = true
      setTilesReady(true)
    }
    tileLayer.once('load', markReady)
    const fallbackTimer = window.setTimeout(markReady, 4500)
    layerRef.current = L.layerGroup().addTo(map)
    mapRef.current = map
    const ro = new ResizeObserver(() => map.invalidateSize())
    ro.observe(el)
    const t = window.setTimeout(() => map.invalidateSize(), 60)
    return () => {
      settled = true
      window.clearTimeout(fallbackTimer)
      window.clearTimeout(t)
      ro.disconnect()
      map.remove()
      mapRef.current = null
      layerRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    const layer = layerRef.current
    if (!map || !layer) return
    layer.clearLayers()

    if (start) {
      L.marker([start.lat, start.lon], { icon: pinIcon('start') })
        .bindTooltip(start.name, {
          permanent: true,
          direction: 'top',
          offset: [0, -10],
          className: 'min-map-tip is-start'
        })
        .addTo(layer)
    }
    if (end) {
      L.marker([end.lat, end.lon], { icon: pinIcon('end') })
        .bindTooltip(end.name, {
          permanent: true,
          direction: 'top',
          offset: [0, -10],
          className: 'min-map-tip is-end'
        })
        .addTo(layer)
    }
    if (start && end) {
      L.polyline(
        [
          [start.lat, start.lon],
          [end.lat, end.lon]
        ],
        { color: START_COLOR, weight: 2.5, dashArray: '8 7', opacity: 0.9 }
      ).addTo(layer)
      map.fitBounds(
        [
          [start.lat, start.lon],
          [end.lat, end.lon]
        ],
        { padding: [46, 46], maxZoom: 16, animate: true }
      )
    } else if (start) {
      map.setView([start.lat, start.lon], 15)
    } else if (end) {
      map.setView([end.lat, end.lon], 15)
    } else {
      map.setView([34, 105], 3)
    }
  }, [start, end])

  return (
    <section className="min-frosted-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-[13.5px] font-bold text-[var(--min-ink)]">位置距离查询</h3>
          <p className="mt-0.5 text-[11px] text-[var(--min-ink-3)]">
            搜索商场、写字楼等具体地点，地图标注两点并计算直线距离
          </p>
        </div>
        <span className="min-distance-pill">
          {km == null ? '待选择地点' : `约 ${formatDistance(km)}`}
        </span>
      </div>

      <div className="relative z-[5] mt-3 grid gap-2 sm:grid-cols-2">
        <PlacePicker label="起点" tone="start" value={start} onChange={setStart} />
        <PlacePicker label="终点" tone="end" value={end} onChange={setEnd} />
      </div>

      <div className="relative mt-3">
        <div
          ref={boxRef}
          className="min-distance-map h-[260px] w-full overflow-hidden rounded-xl border border-[var(--min-frosted-border)]"
        />
        <div
          aria-hidden={tilesReady}
          className={`pointer-events-none absolute inset-0 z-[400] flex flex-col items-center justify-center gap-2.5 overflow-hidden rounded-xl border border-[var(--min-frosted-border)] bg-[var(--min-pod-soft)]/92 backdrop-blur-[2px] transition-opacity duration-300 ${
            tilesReady ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <div className="relative grid h-11 w-11 place-items-center">
            <span
              className="absolute inset-0 animate-ping rounded-full bg-[var(--primary)]/20"
              style={{ animationDuration: '1.6s' }}
            />
            <span className="h-9 w-9 animate-spin rounded-full border-2 border-[var(--min-frosted-border)] border-t-[var(--primary)]" />
            <span className="absolute h-2.5 w-2.5 rounded-full bg-[var(--primary)]" />
          </div>
          <span className="text-[12px] font-medium text-[var(--min-ink-2)]">
            地图加载中…
          </span>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--min-ink-3)]">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <i className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: START_COLOR }} />
          <span className="truncate">起点 · {start?.name ?? '未选择'}</span>
        </span>
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <i className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: END_COLOR }} />
          <span className="truncate">终点 · {end?.name ?? '未选择'}</span>
        </span>
        <span>坐标来自 OpenStreetMap</span>
      </div>
    </section>
  )
}

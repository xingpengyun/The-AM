import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

export interface MobileCheckInMapProps {
  storeName: string
  storeLat?: number
  storeLng?: number
  userLat?: number
  userLng?: number
  radiusMeters?: number
  onPickPoint?: (lat: number, lng: number) => void
}

/* WGS-84 (GPS) -> GCJ-02 (高德底图坐标系) 纠偏，消除国内 100~500m 偏移 */
function outOfChina(lat: number, lng: number): boolean {
  return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271
}

function transformLat(x: number, y: number): number {
  let ret =
    -100.0 +
    2.0 * x +
    3.0 * y +
    0.2 * y * y +
    0.1 * x * y +
    0.2 * Math.sqrt(Math.abs(x))
  ret += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0
  ret += ((20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin((y / 3.0) * Math.PI)) * 2.0) / 3.0
  ret += ((160.0 * Math.sin((y / 12.0) * Math.PI) + 320 * Math.sin((y * Math.PI) / 30.0)) * 2.0) / 3.0
  return ret
}

function transformLng(x: number, y: number): number {
  let ret =
    300.0 +
    x +
    2.0 * y +
    0.1 * x * x +
    0.1 * x * y +
    0.1 * Math.sqrt(Math.abs(x))
  ret += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0
  ret += ((20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin((x / 3.0) * Math.PI)) * 2.0) / 3.0
  ret += ((150.0 * Math.sin((x / 12.0) * Math.PI) + 300.0 * Math.sin((x / 30.0) * Math.PI)) * 2.0) / 3.0
  return ret
}

export function wgs84ToGcj02(lat: number, lng: number): [number, number] {
  if (outOfChina(lat, lng)) return [lat, lng]
  const a = 6378245.0
  const ee = 0.00669342162296594323
  let dLat = transformLat(lng - 105.0, lat - 35.0)
  let dLng = transformLng(lng - 105.0, lat - 35.0)
  const radLat = (lat / 180.0) * Math.PI
  let magic = Math.sin(radLat)
  magic = 1 - ee * magic * magic
  const sqrtMagic = Math.sqrt(magic)
  dLat = (dLat * 180.0) / (((a * (1 - ee)) / (magic * sqrtMagic)) * Math.PI)
  dLng = (dLng * 180.0) / ((a / sqrtMagic) * Math.cos(radLat) * Math.PI)
  return [lat + dLat, lng + dLng]
}

/* 默认中心点（昆明） */
const FALLBACK_CENTER: [number, number] = [25.0406, 102.7123]

const AMAP_TILE_URL =
  'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}'

export default function MobileCheckInMap({
  storeName,
  storeLat,
  storeLng,
  userLat,
  userLng,
  radiusMeters = 500,
  onPickPoint
}: MobileCheckInMapProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerGroupRef = useRef<L.LayerGroup | null>(null)
  const onPickRef = useRef(onPickPoint)
  onPickRef.current = onPickPoint

  useEffect(() => {
    const el = hostRef.current
    if (!el || mapRef.current) return

    const map = L.map(el, {
      center: FALLBACK_CENTER,
      zoom: 15,
      zoomControl: false,
      attributionControl: false
    })

    L.tileLayer(AMAP_TILE_URL, {
      subdomains: ['1', '2', '3', '4'],
      maxZoom: 18,
      minZoom: 4
    }).addTo(map)

    const group = L.layerGroup().addTo(map)
    mapRef.current = map
    layerGroupRef.current = group

    map.on('click', (e: L.LeafletMouseEvent) => {
      onPickRef.current?.(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)))
    })

    /* 弹窗动画结束后刷新尺寸，防止瓦片灰块 */
    const timer = window.setTimeout(() => {
      map.invalidateSize()
    }, 240)

    return () => {
      window.clearTimeout(timer)
      map.remove()
      mapRef.current = null
      layerGroupRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    const group = layerGroupRef.current
    if (!map || !group) return

    group.clearLayers()

    const hasStore =
      typeof storeLat === 'number' &&
      typeof storeLng === 'number' &&
      Number.isFinite(storeLat) &&
      Number.isFinite(storeLng)
    const hasUser =
      typeof userLat === 'number' &&
      typeof userLng === 'number' &&
      Number.isFinite(userLat) &&
      Number.isFinite(userLng)

    const storePt: [number, number] | null = hasStore ? [storeLat, storeLng] : null
    const userPt: [number, number] | null = hasUser ? wgs84ToGcj02(userLat, userLng) : null

    if (storePt) {
      L.circle(storePt, {
        radius: radiusMeters,
        color: '#4F46E5',
        weight: 1.5,
        fillColor: '#4F46E5',
        fillOpacity: 0.14
      }).addTo(group)

      L.circleMarker(storePt, {
        radius: 7,
        color: '#FFFFFF',
        weight: 2.5,
        fillColor: '#4F46E5',
        fillOpacity: 1
      })
        .bindTooltip(storeName, { direction: 'top', offset: [0, -8] })
        .addTo(group)
    }

    if (userPt) {
      L.circleMarker(userPt, {
        radius: 13,
        color: 'transparent',
        fillColor: '#10B981',
        fillOpacity: 0.24
      }).addTo(group)

      L.circleMarker(userPt, {
        radius: 6,
        color: '#FFFFFF',
        weight: 2.5,
        fillColor: '#10B981',
        fillOpacity: 1
      })
        .bindTooltip('我的位置', { direction: 'top', offset: [0, -8] })
        .addTo(group)
    }

    if (storePt && userPt) {
      L.polyline([storePt, userPt], {
        color: '#4F46E5',
        weight: 2,
        dashArray: '5 5',
        opacity: 0.78
      }).addTo(group)
      const bounds = L.latLngBounds([storePt, userPt])
      map.fitBounds(bounds, { padding: [32, 32], maxZoom: 16 })
    } else if (userPt) {
      map.setView(userPt, 16)
    } else if (storePt) {
      map.setView(storePt, 16)
    } else {
      map.setView(FALLBACK_CENTER, 13)
    }
  }, [storeName, storeLat, storeLng, userLat, userLng, radiusMeters])

  return (
    <div className="relative overflow-hidden rounded-[16px] border border-[var(--ios-border)]">
      <div ref={hostRef} className="h-[168px] w-full bg-[var(--ios-surface-2)]" />
      <div className="pointer-events-none absolute bottom-2 left-2 z-[400] flex items-center gap-2 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-medium text-white backdrop-blur-md">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#10B981]" />
          我的位置
        </span>
        {typeof storeLat === 'number' && typeof storeLng === 'number' ? (
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#4F46E5]" />
            门店({radiusMeters}m)
          </span>
        ) : null}
      </div>
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import Ico from '@/components/Ico'

export interface PickedLocation {
  mallName: string
  address: string
  province: string
  city: string
  lng: number
  lat: number
}

interface AmapPoiItem {
  id: string
  name: string
  address: string
  pname?: string
  cityname?: string
  adname?: string
  location: { lng: number; lat: number }
}

interface AmapNamespace {
  Map: new (
    el: HTMLElement,
    opts: { zoom: number; center: [number, number]; viewMode?: string }
  ) => {
    setCenter: (center: [number, number]) => void
    setZoomAndCenter: (zoom: number, center: [number, number]) => void
    add: (overlay: unknown) => void
    remove: (overlay: unknown) => void
    on: (
      event: string,
      cb: (e: { lnglat: { getLng: () => number; getLat: () => number } }) => void
    ) => void
    destroy: () => void
  }
  Marker: new (opts: { position: [number, number]; title?: string }) => {
    setPosition: (pos: [number, number]) => void
    setTitle: (title: string) => void
  }
  PlaceSearch: new (opts: { pageSize?: number; type?: string; extensions?: string }) => {
    search: (
      keyword: string,
      cb: (status: string, result: { poiList?: { pois?: AmapPoiItem[] } }) => void
    ) => void
  }
  Geocoder: new (opts?: { radius?: number }) => {
    getAddress: (
      lnglat: [number, number],
      cb: (
        status: string,
        result: {
          regeocode?: {
            formattedAddress?: string
            addressComponent?: { province?: string; city?: string; district?: string }
          }
        }
      ) => void
    ) => void
  }
}

let amapPromise: Promise<AmapNamespace> | null = null

function hasAmapKey(): boolean {
  const key = import.meta.env.VITE_AMAP_KEY as string | undefined
  return Boolean(key && key.trim())
}

function loadAmapSdk(): Promise<AmapNamespace> {
  const existing = (window as unknown as { AMap?: AmapNamespace }).AMap
  if (existing) return Promise.resolve(existing)
  if (amapPromise) return amapPromise

  const key = (import.meta.env.VITE_AMAP_KEY as string | undefined)?.trim()
  const securityJsCode = (import.meta.env.VITE_AMAP_SECURITY_CODE as string | undefined)?.trim()

  if (!key) {
    return Promise.reject(new Error('NO_KEY'))
  }

  if (securityJsCode) {
    ;(window as unknown as { _AMapSecurityConfig?: { securityJsCode: string } })._AMapSecurityConfig = {
      securityJsCode
    }
  }

  amapPromise = new Promise<AmapNamespace>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(
      key
    )}&plugin=AMap.PlaceSearch,AMap.Geocoder`
    script.async = true
    script.onload = () => {
      const amap = (window as unknown as { AMap?: AmapNamespace }).AMap
      if (amap) resolve(amap)
      else reject(new Error('高德地图 SDK 加载失败'))
    }
    script.onerror = () => {
      amapPromise = null
      reject(new Error('无法连接到高德地图服务'))
    }
    document.head.appendChild(script)
  })

  return amapPromise
}

function createPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'bonbon-map-pin',
    html: `<div style="width:28px;height:28px;border-radius:9999px;background:#4F46E5;border:3px solid #FFFFFF;box-shadow:0 6px 16px rgba(79,70,229,0.45);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#FFFFFF;"></div></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14]
  })
}

async function searchNominatim(keyword: string): Promise<AmapPoiItem[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&accept-language=zh-CN&countrycodes=cn&limit=8&addressdetails=1&q=${encodeURIComponent(
    keyword
  )}`
  const res = await fetch(url, { headers: { Accept: 'application/json' } })
  if (!res.ok) return []
  const list = (await res.json()) as Array<{
    place_id: number
    name?: string
    display_name?: string
    lat: string
    lon: string
    address?: {
      state?: string
      province?: string
      city?: string
      town?: string
      county?: string
      district?: string
      road?: string
      suburb?: string
    }
  }>
  return list.map((item) => {
    const addr = item.address ?? {}
    const pname = addr.state || addr.province || ''
    const cityname = addr.city || addr.town || addr.county || ''
    const adname = addr.district || addr.suburb || ''
    const shortName =
      item.name?.trim() || (item.display_name ? item.display_name.split(',')[0].trim() : keyword)
    return {
      id: String(item.place_id),
      name: shortName,
      address: item.display_name || shortName,
      pname,
      cityname,
      adname,
      location: {
        lng: Number(item.lon),
        lat: Number(item.lat)
      }
    }
  })
}

async function reverseGeocodeNominatim(
  lng: number,
  lat: number
): Promise<{ province: string; city: string; district: string; address: string }> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=zh-CN&lat=${lat}&lon=${lng}`
    const res = await fetch(url, { headers: { Accept: 'application/json' } })
    if (!res.ok) {
      return { province: '', city: '', district: '', address: `${lng.toFixed(5)}, ${lat.toFixed(5)}` }
    }
    const data = (await res.json()) as {
      display_name?: string
      address?: {
        state?: string
        province?: string
        city?: string
        town?: string
        county?: string
        district?: string
        suburb?: string
      }
    }
    const addr = data.address ?? {}
    return {
      province: addr.state || addr.province || '',
      city: addr.city || addr.town || addr.county || '',
      district: addr.district || addr.suburb || '',
      address: data.display_name || `${lng.toFixed(5)}, ${lat.toFixed(5)}`
    }
  } catch {
    return { province: '', city: '', district: '', address: `${lng.toFixed(5)}, ${lat.toFixed(5)}` }
  }
}

export interface AmapLocationPickerProps {
  value: PickedLocation | null
  readOnly?: boolean
  heightClass?: string
  onChange?: (next: PickedLocation) => void
}

export default function AmapLocationPicker({
  value,
  readOnly = false,
  heightClass = 'h-[240px]',
  onChange
}: AmapLocationPickerProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<InstanceType<AmapNamespace['Map']> | null>(null)
  const markerRef = useRef<InstanceType<AmapNamespace['Marker']> | null>(null)
  const amapRef = useRef<AmapNamespace | null>(null)

  const leafletMapRef = useRef<L.Map | null>(null)
  const leafletMarkerRef = useRef<L.Marker | null>(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const keywordRef = useRef('')
  const valueRef = useRef(value)
  valueRef.current = value

  const [keyword, setKeyword] = useState('')
  keywordRef.current = keyword
  const [searching, setSearching] = useState(false)
  const [pois, setPois] = useState<AmapPoiItem[]>([])
  const [searchEmpty, setSearchEmpty] = useState(false)
  const [engine, setEngine] = useState<'loading' | 'amap' | 'leaflet'>('loading')

  useEffect(() => {
    let cancelled = false
    const el = mapElRef.current
    if (!el) return

    const initLeafletFallback = () => {
      if (cancelled || !mapElRef.current) return
      const defaultLat = valueRef.current?.lat ?? 25.040609
      const defaultLng = valueRef.current?.lng ?? 102.712251
      const map = L.map(mapElRef.current, {
        center: [defaultLat, defaultLng],
        zoom: valueRef.current ? 15 : 12,
        zoomControl: true,
        attributionControl: false
      })

      /* 高德公开中文标准瓦片（免 Key、国内秒开、含完整中文路网与商圈） */
      L.tileLayer(
        'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
        {
          subdomains: ['1', '2', '3', '4'],
          maxZoom: 18,
          minZoom: 3
        }
      ).addTo(map)

      leafletMapRef.current = map

      if (valueRef.current) {
        const marker = L.marker([defaultLat, defaultLng], { icon: createPinIcon() }).addTo(map)
        leafletMarkerRef.current = marker
      }

      if (!readOnly) {
        map.on('click', (e: L.LeafletMouseEvent) => {
          const { lat, lng } = e.latlng
          if (!leafletMarkerRef.current) {
            leafletMarkerRef.current = L.marker([lat, lng], { icon: createPinIcon() }).addTo(map)
          } else {
            leafletMarkerRef.current.setLatLng([lat, lng])
          }
          void reverseGeocodeNominatim(lng, lat).then((geo) => {
            const fallbackName = geo.district ? `${geo.district}选址点位` : '地图选定位置'
            onChangeRef.current?.({
              mallName: keywordRef.current.trim() || valueRef.current?.mallName || fallbackName,
              address: geo.address,
              province: geo.province,
              city: geo.city || geo.district,
              lng,
              lat
            })
          })
        })
      }

      /* 弹窗/抽屉内挂载时确保尺寸重新测量 */
      window.setTimeout(() => {
        if (!cancelled) map.invalidateSize()
      }, 150)

      setEngine('leaflet')
    }

    if (!hasAmapKey()) {
      initLeafletFallback()
    } else {
      loadAmapSdk()
        .then((AMap) => {
          if (cancelled || !mapElRef.current) return
          amapRef.current = AMap
          const center: [number, number] = valueRef.current
            ? [valueRef.current.lng, valueRef.current.lat]
            : [102.712251, 25.040609]
          const map = new AMap.Map(mapElRef.current, {
            zoom: valueRef.current ? 16 : 12,
            center
          })
          mapRef.current = map

          if (valueRef.current) {
            const marker = new AMap.Marker({ position: center, title: valueRef.current.mallName })
            map.add(marker)
            markerRef.current = marker
          }

          if (!readOnly) {
            const geocoder = new AMap.Geocoder({ radius: 500 })
            map.on('click', (e) => {
              const lng = e.lnglat.getLng()
              const lat = e.lnglat.getLat()
              if (!markerRef.current) {
                const marker = new AMap.Marker({ position: [lng, lat] })
                map.add(marker)
                markerRef.current = marker
              } else {
                markerRef.current.setPosition([lng, lat])
              }
              geocoder.getAddress([lng, lat], (_status, result) => {
                const comp = result?.regeocode?.addressComponent
                const formatted =
                  result?.regeocode?.formattedAddress || `${lng.toFixed(5)}, ${lat.toFixed(5)}`
                const province = comp?.province || ''
                const city = comp?.city || comp?.district || ''
                const fallbackName = comp?.district ? `${comp.district}选址点位` : '地图选定位置'
                onChangeRef.current?.({
                  mallName: keywordRef.current.trim() || valueRef.current?.mallName || fallbackName,
                  address: formatted,
                  province,
                  city,
                  lng,
                  lat
                })
              })
            })
          }

          setEngine('amap')
        })
        .catch(() => {
          initLeafletFallback()
        })
    }

    return () => {
      cancelled = true
      mapRef.current?.destroy()
      mapRef.current = null
      markerRef.current = null
      leafletMapRef.current?.remove()
      leafletMapRef.current = null
      leafletMarkerRef.current = null
    }
  }, [readOnly])

  useEffect(() => {
    if (!value) return
    if (engine === 'amap') {
      const map = mapRef.current
      const AMap = amapRef.current
      if (!map || !AMap) return
      const pos: [number, number] = [value.lng, value.lat]
      map.setZoomAndCenter(16, pos)
      if (!markerRef.current) {
        const marker = new AMap.Marker({ position: pos, title: value.mallName })
        map.add(marker)
        markerRef.current = marker
      } else {
        markerRef.current.setPosition(pos)
        markerRef.current.setTitle(value.mallName)
      }
    } else if (engine === 'leaflet') {
      const map = leafletMapRef.current
      if (!map) return
      const pos: [number, number] = [value.lat, value.lng]
      map.setView(pos, 15, { animate: true })
      if (!leafletMarkerRef.current) {
        leafletMarkerRef.current = L.marker(pos, { icon: createPinIcon() }).addTo(map)
      } else {
        leafletMarkerRef.current.setLatLng(pos)
      }
    }
  }, [value?.lng, value?.lat, value?.mallName, engine])

  const handleSearch = async () => {
    const q = keyword.trim()
    if (!q || engine === 'loading') return
    setSearching(true)
    setSearchEmpty(false)

    if (engine === 'amap' && amapRef.current) {
      const placeSearch = new amapRef.current.PlaceSearch({
        pageSize: 8,
        extensions: 'base'
      })
      placeSearch.search(q, (status, result) => {
        setSearching(false)
        if (status === 'complete' && result?.poiList?.pois && result.poiList.pois.length > 0) {
          setPois(result.poiList.pois)
          setSearchEmpty(false)
        } else {
          setPois([])
          setSearchEmpty(true)
        }
      })
      return
    }

    try {
      const list = await searchNominatim(q)
      setPois(list)
      setSearchEmpty(list.length === 0)
    } catch {
      setPois([])
      setSearchEmpty(true)
    } finally {
      setSearching(false)
    }
  }

  const pickPoi = (poi: AmapPoiItem) => {
    const picked: PickedLocation = {
      mallName: poi.name,
      address: [poi.cityname, poi.adname, poi.address].filter(Boolean).join('') || poi.name,
      province: poi.pname || '',
      city: poi.cityname || poi.adname || '',
      lng: poi.location.lng,
      lat: poi.location.lat
    }
    setPois([])
    setSearchEmpty(false)
    setKeyword(poi.name)
    onChange?.(picked)
  }

  return (
    <div className="space-y-2">
      {!readOnly ? (
        <div className="relative">
          <div className="flex items-center gap-1.5">
            <div className="flex h-9 flex-1 items-center gap-1.5 rounded-lg border border-[var(--line-strong)] bg-[var(--min-pod)] px-2.5 focus-within:border-[var(--min-ink)]">
              <Ico name="search" size={13} className="shrink-0 text-[var(--min-ink-3)]" />
              <input
                type="text"
                value={keyword}
                onChange={(e) => {
                  setKeyword(e.target.value)
                  if (searchEmpty) setSearchEmpty(false)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void handleSearch()
                  }
                }}
                placeholder="输入商场或商圈名搜索定位（如：安阳吾悦广场）"
                className="w-full bg-transparent text-[12.5px] text-[var(--min-ink)] outline-none placeholder:text-[var(--min-ink-3)]"
              />
            </div>
            <button
              type="button"
              disabled={searching || engine === 'loading'}
              onClick={() => void handleSearch()}
              className="min-pill-btn is-primary h-9 shrink-0 px-3 text-[12px]"
            >
              {searching ? '定位中…' : '搜索定位'}
            </button>
          </div>

          {pois.length > 0 ? (
            <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-[1000] max-h-[190px] overflow-y-auto rounded-xl border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] p-1.5 shadow-[var(--elevation-pop)]">
              {pois.map((poi) => (
                <button
                  key={poi.id}
                  type="button"
                  onClick={() => pickPoi(poi)}
                  className="flex w-full flex-col rounded-lg px-2.5 py-1.5 text-left transition hover:bg-[var(--min-pod-soft)]"
                >
                  <span className="text-[12.5px] font-semibold text-[var(--min-ink)]">
                    {poi.name}
                  </span>
                  <span className="truncate text-[11px] text-[var(--min-ink-3)]">
                    {[poi.pname, poi.cityname, poi.adname, poi.address].filter(Boolean).join(' · ')}
                  </span>
                </button>
              ))}
            </div>
          ) : searchEmpty ? (
            <p className="mt-1 text-[11px] text-[var(--min-ink-3)]">
              未搜索到匹配地点，可直接拖拽地图并点击目标位置打点
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="relative overflow-hidden rounded-xl bg-[var(--min-pod-soft)]">
        <div ref={mapElRef} className={`z-0 w-full ${heightClass}`} />
      </div>

      {value ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--min-pod)] px-3 py-2 text-[11.5px]">
          <div className="min-w-0 flex-1">
            <span className="font-semibold text-[var(--min-ink)]">{value.mallName}</span>
            <span className="ml-2 text-[var(--min-ink-3)]">{value.address}</span>
          </div>
          <span className="shrink-0 font-mono text-[10.5px] text-[var(--min-ink-3)]">
            {value.lng.toFixed(4)}, {value.lat.toFixed(4)}
          </span>
        </div>
      ) : !readOnly ? (
        <p className="text-[11px] text-[var(--min-ink-3)]">
          搜索商场名称或直接在地图上点击选定商场位置
        </p>
      ) : null}
    </div>
  )
}

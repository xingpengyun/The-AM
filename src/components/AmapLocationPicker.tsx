import { useEffect, useRef, useState } from 'react'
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
    on: (event: string, cb: (e: { lnglat: { getLng: () => number; getLat: () => number } }) => void) => void
    destroy: () => void
  }
  Marker: new (opts: { position: [number, number]; title?: string }) => {
    setPosition: (pos: [number, number]) => void
    setTitle: (title: string) => void
  }
  PlaceSearch: new (opts: { pageSize?: number; type?: string; extensions?: string }) => {
    search: (
      keyword: string,
      cb: (
        status: string,
        result: { poiList?: { pois?: AmapPoiItem[] } }
      ) => void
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

function loadAmapSdk(): Promise<AmapNamespace> {
  const existing = (window as unknown as { AMap?: AmapNamespace }).AMap
  if (existing) return Promise.resolve(existing)
  if (amapPromise) return amapPromise

  const key = import.meta.env.VITE_AMAP_KEY as string | undefined
  const securityJsCode = import.meta.env.VITE_AMAP_SECURITY_CODE as string | undefined

  if (!key) {
    return Promise.reject(new Error('未配置高德地图 VITE_AMAP_KEY'))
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
      reject(new Error('无法连接到高德地图服务，请检查网络或 Key 配置'))
    }
    document.head.appendChild(script)
  })

  return amapPromise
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

  const [keyword, setKeyword] = useState('')
  const [searching, setSearching] = useState(false)
  const [pois, setPois] = useState<AmapPoiItem[]>([])
  const [loadError, setLoadError] = useState('')
  const [mapReady, setMapReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    const el = mapElRef.current
    if (!el) return

    loadAmapSdk()
      .then((AMap) => {
        if (cancelled || !mapElRef.current) return
        amapRef.current = AMap
        const center: [number, number] = value
          ? [value.lng, value.lat]
          : [102.712251, 25.040609] // 默认定位昆明市区
        const map = new AMap.Map(mapElRef.current, {
          zoom: value ? 16 : 12,
          center
        })
        mapRef.current = map

        if (value) {
          const marker = new AMap.Marker({ position: center, title: value.mallName })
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
              const formatted = result?.regeocode?.formattedAddress || `${lng.toFixed(5)}, ${lat.toFixed(5)}`
              const province = comp?.province || ''
              const city = comp?.city || comp?.district || ''
              const fallbackName = comp?.district ? `${comp.district}选址点位` : '地图选定位置'
              onChange?.({
                mallName: keyword.trim() || value?.mallName || fallbackName,
                address: formatted,
                province,
                city,
                lng,
                lat
              })
            })
          })
        }

        setLoadError('')
        setMapReady(true)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setLoadError(err instanceof Error ? err.message : '地图加载失败')
      })

    return () => {
      cancelled = true
      mapRef.current?.destroy()
      mapRef.current = null
      markerRef.current = null
    }
  }, [readOnly])

  useEffect(() => {
    const map = mapRef.current
    const AMap = amapRef.current
    if (!map || !AMap || !value) return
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
  }, [value?.lng, value?.lat, value?.mallName, mapReady])

  const handleSearch = () => {
    const q = keyword.trim()
    const AMap = amapRef.current
    if (!q || !AMap) return
    setSearching(true)
    const placeSearch = new AMap.PlaceSearch({
      pageSize: 8,
      extensions: 'base'
    })
    placeSearch.search(q, (status, result) => {
      setSearching(false)
      if (status === 'complete' && result?.poiList?.pois) {
        setPois(result.poiList.pois)
      } else {
        setPois([])
      }
    })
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
                onChange={(e) => setKeyword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleSearch()
                  }
                }}
                placeholder="输入商场或商圈名搜索定位（如：安阳吾悦广场）"
                className="w-full bg-transparent text-[12.5px] text-[var(--min-ink)] outline-none placeholder:text-[var(--min-ink-3)]"
              />
            </div>
            <button
              type="button"
              disabled={searching || !mapReady}
              onClick={handleSearch}
              className="min-pill-btn is-primary h-9 shrink-0 px-3 text-[12px]"
            >
              {searching ? '定位中…' : '搜索定位'}
            </button>
          </div>

          {pois.length > 0 ? (
            <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-30 max-h-[190px] overflow-y-auto rounded-xl border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] p-1.5 shadow-[var(--elevation-pop)]">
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
          ) : null}
        </div>
      ) : null}

      <div className="relative overflow-hidden rounded-xl border border-[var(--line-soft)] bg-[var(--min-pod-soft)]">
        <div ref={mapElRef} className={`w-full ${heightClass}`} />
        {loadError ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[var(--min-pod-soft)] p-4 text-center">
            <Ico name="map" size={20} className="text-[var(--min-ink-3)]" />
            <p className="text-[12px] font-medium text-[var(--min-ink-2)]">{loadError}</p>
            <p className="text-[11px] text-[var(--min-ink-3)]">
              仍可下方手动填写商场名称与地址提交给区域督导
            </p>
          </div>
        ) : null}
      </div>

      {value ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--line-soft)] bg-[var(--min-pod)] px-3 py-2 text-[11.5px]">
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

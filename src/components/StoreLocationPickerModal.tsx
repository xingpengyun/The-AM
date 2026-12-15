import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import Ico from '@/components/Ico'
import { HandoverSelect } from '@/components/HandoverPickers'
import { wgs84ToGcj02 } from '@/components/MobileCheckInMap'
import {
  loadChinaDivisions4,
  type ChinaDivisions4Index
} from '@/data/china-divisions-4'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'

export interface StorePickedLocation {
  province: string
  city: string
  district: string
  town: string
  address: string
  lat: number
  lng: number
  checkInRadius: number
}

export interface StoreLocationPickerModalProps {
  open: boolean
  storeName?: string
  province?: string
  city?: string
  district?: string
  town?: string
  initialAddress?: string
  initialLat?: number
  initialLng?: number
  initialRadius?: number
  onClose: () => void
  onConfirm: (result: StorePickedLocation) => void
}

interface SearchPlaceItem {
  id: string
  name: string
  address: string
  lat: number
  lng: number
}

const AMAP_TILE_URL =
  'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}'

const RADIUS_PRESETS = [100, 200, 300, 500, 800, 1000]
const DEFAULT_CENTER: [number, number] = [25.0406, 102.7123]

async function searchPlaces(query: string, signal: AbortSignal): Promise<SearchPlaceItem[]> {
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=8&accept-language=zh-CN&q=${encodeURIComponent(query)}`
    const res = await fetch(url, { signal, headers: { Accept: 'application/json' } })
    if (res.ok) {
      const data = (await res.json()) as Array<{
        place_id?: number
        name?: string
        display_name?: string
        lat: string
        lon: string
      }>
      const list = data
        .map((item, idx) => {
          const rawLat = Number(item.lat)
          const rawLng = Number(item.lon)
          if (!Number.isFinite(rawLat) || !Number.isFinite(rawLng)) return null
          const [lat, lng] = wgs84ToGcj02(rawLat, rawLng)
          const addr = (item.display_name || item.name || query).trim()
          const name = (item.name || addr.split(',')[0] || query).trim()
          return {
            id: `nom-${item.place_id ?? idx}`,
            name,
            address: addr,
            lat: Number(lat.toFixed(6)),
            lng: Number(lng.toFixed(6))
          }
        })
        .filter((x): x is SearchPlaceItem => x !== null)
      if (list.length > 0) return list
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err
  }

  const res = await fetch(
    `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=8`,
    { signal }
  )
  if (!res.ok) return []
  const data = (await res.json()) as {
    features?: Array<{
      geometry?: { coordinates?: [number, number] }
      properties?: {
        osm_id?: number
        name?: string
        street?: string
        city?: string
        district?: string
      }
    }>
  }
  return (data.features ?? [])
    .map((f, idx) => {
      const coords = f.geometry?.coordinates
      if (!coords || coords.length < 2) return null
      const [rawLng, rawLat] = coords
      if (!Number.isFinite(rawLat) || !Number.isFinite(rawLng)) return null
      const [lat, lng] = wgs84ToGcj02(rawLat, rawLng)
      const p = f.properties ?? {}
      const name = (p.name || p.street || query).trim()
      const addr = Array.from(
        new Set([p.city, p.district, p.street, p.name].filter(Boolean))
      ).join(' ')
      return {
        id: `ph-${p.osm_id ?? idx}`,
        name,
        address: addr || name,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6))
      }
    })
    .filter((x): x is SearchPlaceItem => x !== null)
}

async function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=zh-CN&lat=${lat}&lon=${lng}`,
      { headers: { Accept: 'application/json' } }
    )
    if (!res.ok) return null
    const data = (await res.json()) as { display_name?: string; name?: string }
    return (data.display_name || data.name || '').trim() || null
  } catch {
    return null
  }
}

export default function StoreLocationPickerModal({
  open,
  storeName,
  province: initProvince,
  city: initCity,
  district: initDistrict,
  town: initTown,
  initialAddress,
  initialLat,
  initialLng,
  initialRadius = 500,
  onClose,
  onConfirm
}: StoreLocationPickerModalProps) {
  /* 四级行政区划数据（按需懒加载） */
  const [divIndex, setDivIndex] = useState<ChinaDivisions4Index | null>(null)
  const [selProvince, setSelProvince] = useState('')
  const [selCity, setSelCity] = useState('')
  const [selDistrict, setSelDistrict] = useState('')
  const [selTown, setSelTown] = useState('')

  const [keyword, setKeyword] = useState('')
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<SearchPlaceItem[]>([])
  const [searchError, setSearchError] = useState('')

  const [pickedSpotName, setPickedSpotName] = useState('')
  const [pickedLat, setPickedLat] = useState<number | undefined>(undefined)
  const [pickedLng, setPickedLng] = useState<number | undefined>(undefined)
  const [radius, setRadius] = useState(500)
  const [resolvingAddr, setResolvingAddr] = useState(false)

  const mapHostRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerRef = useRef<L.LayerGroup | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  /* 打开弹窗时按需加载全国四级行政区划 */
  useEffect(() => {
    if (!open || divIndex) return
    let active = true
    void loadChinaDivisions4().then((idx) => {
      if (active) setDivIndex(idx)
    })
    return () => {
      active = false
    }
  }, [open, divIndex])

  /* 每次打开同步初始值 */
  useEffect(() => {
    if (!open) return
    const cleanAddr = initialAddress && initialAddress !== '-' ? initialAddress : ''
    setSelProvince(initProvince ?? '')
    setSelCity(initCity ?? '')
    setSelDistrict(initDistrict ?? '')
    setSelTown(initTown ?? '')
    setPickedSpotName(cleanAddr)
    setPickedLat(initialLat)
    setPickedLng(initialLng)
    setRadius(initialRadius && initialRadius >= 50 ? initialRadius : 500)
    setKeyword(storeName || '')
    setResults([])
    setSearchError('')
  }, [
    open,
    initProvince,
    initCity,
    initDistrict,
    initTown,
    initialAddress,
    initialLat,
    initialLng,
    initialRadius,
    storeName
  ])

  /* 计算 4 级联动选项 */
  const provinceOptions = useMemo(
    () => (divIndex ? divIndex.provinces.map((item) => item.name) : []),
    [divIndex]
  )

  const matchedProvince = useMemo(
    () => divIndex?.provinces.find((p) => p.name === selProvince) ?? null,
    [divIndex, selProvince]
  )

  const cityList = useMemo(
    () => (divIndex && matchedProvince ? divIndex.getCities(matchedProvince.p) : []),
    [divIndex, matchedProvince]
  )
  const cityOptions = useMemo(() => cityList.map((c) => c.name), [cityList])

  const matchedCity = useMemo(
    () => cityList.find((c) => c.name === selCity) ?? null,
    [cityList, selCity]
  )

  const areaList = useMemo(
    () =>
      divIndex && matchedProvince && matchedCity
        ? divIndex.getAreas(matchedProvince.p, matchedCity.y)
        : [],
    [divIndex, matchedProvince, matchedCity]
  )
  const areaOptions = useMemo(() => areaList.map((a) => a.name), [areaList])

  const matchedArea = useMemo(
    () => areaList.find((a) => a.name === selDistrict) ?? null,
    [areaList, selDistrict]
  )

  const townList = useMemo(
    () =>
      divIndex && matchedProvince && matchedArea
        ? divIndex.getTowns(matchedProvince.p, matchedArea.y, matchedArea.a)
        : [],
    [divIndex, matchedProvince, matchedArea]
  )
  const townOptions = useMemo(() => townList.map((t) => t.name), [townList])

  /* 四级完整前缀 */
  const regionPrefix = useMemo(() => {
    const parts = [selProvince]
    if (selCity && selCity !== selProvince) parts.push(selCity)
    if (selDistrict) parts.push(selDistrict)
    if (selTown) parts.push(selTown)
    return parts.filter(Boolean).join('')
  }, [selProvince, selCity, selDistrict, selTown])

  /* 选完区县或镇街道后，自动在地图上定位到对应区域 */
  const locateByRegionQuery = async (queryText: string) => {
    if (!queryText.trim()) return
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setSearching(true)
    setSearchError('')
    try {
      const list = await searchPlaces(queryText, ctrl.signal)
      if (list[0]) {
        setPickedLat(list[0].lat)
        setPickedLng(list[0].lng)
        setPickedSpotName('')
      }
    } catch {
      // 静默忽略，允许继续搜索或直接点地图
    } finally {
      setSearching(false)
    }
  }

  /* 初始化 Leaflet + 高德中文底图 */
  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      const el = mapHostRef.current
      if (!el || mapRef.current) return

      const center: [number, number] =
        typeof initialLat === 'number' && typeof initialLng === 'number'
          ? [initialLat, initialLng]
          : DEFAULT_CENTER

      const map = L.map(el, {
        center,
        zoom: typeof initialLat === 'number' ? 16 : 12,
        zoomControl: true,
        attributionControl: false
      })

      L.tileLayer(AMAP_TILE_URL, {
        subdomains: ['1', '2', '3', '4'],
        maxZoom: 18,
        minZoom: 4
      }).addTo(map)

      const layer = L.layerGroup().addTo(map)
      mapRef.current = map
      layerRef.current = layer

      map.on('click', (e: L.LeafletMouseEvent) => {
        const lat = Number(e.latlng.lat.toFixed(6))
        const lng = Number(e.latlng.lng.toFixed(6))
        setPickedLat(lat)
        setPickedLng(lng)
        setResolvingAddr(true)
        void reverseGeocode(lat, lng).then((addr) => {
          if (addr) setPickedSpotName(addr)
          setResolvingAddr(false)
        })
      })

      window.setTimeout(() => map.invalidateSize(), 180)
    }, 60)

    return () => {
      window.clearTimeout(timer)
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
        layerRef.current = null
      }
    }
  }, [open, initialLat, initialLng])

  /* 同步地图标记点 + 打卡半径围栏圆圈 */
  useEffect(() => {
    const map = mapRef.current
    const layer = layerRef.current
    if (!map || !layer) return

    layer.clearLayers()

    if (typeof pickedLat === 'number' && typeof pickedLng === 'number') {
      const pt: [number, number] = [pickedLat, pickedLng]
      const circle = L.circle(pt, {
        radius,
        color: '#4F46E5',
        weight: 2,
        fillColor: '#4F46E5',
        fillOpacity: 0.16
      }).addTo(layer)

      L.circleMarker(pt, {
        radius: 8,
        color: '#FFFFFF',
        weight: 3,
        fillColor: '#4F46E5',
        fillOpacity: 1
      })
        .bindTooltip(`打卡中心（半径 ${radius}m）`, { direction: 'top', offset: [0, -10] })
        .addTo(layer)

      const bounds = circle.getBounds()
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 17 })
    }
  }, [pickedLat, pickedLng, radius])

  const handleSearch = async () => {
    const raw = keyword.trim()
    const query = [regionPrefix, raw].filter(Boolean).join(' ')
    if (!query) return
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl

    setSearching(true)
    setSearchError('')
    try {
      const list = await searchPlaces(query, ctrl.signal)
      setResults(list)
      if (list.length === 0) {
        setSearchError('未检索到匹配地点，可直接点击下方地图落点定位')
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setSearchError('搜索暂时不可用，请直接点击下方地图落点定位')
      }
    } finally {
      setSearching(false)
    }
  }

  const handleSelectPlace = (item: SearchPlaceItem) => {
    setPickedSpotName(item.name)
    setPickedLat(item.lat)
    setPickedLng(item.lng)
    setResults([])
  }

  const displayFullAddress = useMemo(() => {
    if (pickedSpotName && regionPrefix && !pickedSpotName.includes(selDistrict || '___')) {
      return `${regionPrefix} ${pickedSpotName}`
    }
    return pickedSpotName || regionPrefix
  }, [pickedSpotName, regionPrefix, selDistrict])

  const handleConfirm = () => {
    if (!selProvince || !selCity || !selDistrict) {
      setSearchError('请先按步骤选择：省 → 市 → 区/县')
      return
    }
    if (townOptions.length > 0 && !selTown) {
      setSearchError('请继续选择第 4 步：镇 / 街道')
      return
    }
    if (typeof pickedLat !== 'number' || typeof pickedLng !== 'number') {
      setSearchError('请在地图上点击或搜索锁定精确门店位置')
      return
    }
    onConfirm({
      province: selProvince,
      city: selCity,
      district: selDistrict,
      town: selTown,
      address: displayFullAddress || regionPrefix,
      lat: pickedLat,
      lng: pickedLng,
      checkInRadius: radius
    })
  }

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="store-loc-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="hidden"
          animate="visible"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          onClick={onClose}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        >
          <motion.div
            variants={MODAL_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={SPRING_PANEL}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-[760px] flex-col overflow-y-auto rounded-[22px] bg-[var(--neutral-2)] p-5 text-[var(--min-ink)] shadow-2xl"
          >
            {/* 头部 */}
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-bold text-[var(--min-ink)]">
                  门店详细地址选择与打卡范围设置
                </h3>
                <p className="mt-0.5 text-[11.5px] text-[var(--min-ink-3)]">
                  依次选择「省 → 市 → 区/县 → 镇/街道」，再在地图上精准落点并设置督导打卡半径
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--neutral-3)] text-[14px] text-[var(--min-ink-2)] transition active:scale-95"
              >
                ×
              </button>
            </div>

            {/* 四级行政区划一步一步级联选择 */}
            <div className="mb-3 rounded-[14px] bg-[var(--neutral-3)]/70 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11.5px] font-semibold text-[var(--min-ink)]">
                  四级行政区划选择（省 / 市 / 区县 / 镇街道）
                </span>
                {!divIndex ? (
                  <span className="text-[10.5px] text-[var(--min-ink-3)]">
                    正在加载全国四级区划…
                  </span>
                ) : null}
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="space-y-1">
                  <span className="text-[10.5px] font-semibold text-[var(--min-ink-3)]">
                    1. 省 / 直辖市
                  </span>
                  <HandoverSelect
                    value={selProvince}
                    options={provinceOptions}
                    placeholder="请选择省"
                    disabled={!divIndex}
                    onChange={(val) => {
                      setSelProvince(val)
                      setSelCity('')
                      setSelDistrict('')
                      setSelTown('')
                      setPickedSpotName('')
                      setSearchError('')
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <span className="text-[10.5px] font-semibold text-[var(--min-ink-3)]">
                    2. 市
                  </span>
                  <HandoverSelect
                    value={selCity}
                    options={cityOptions}
                    placeholder={selProvince ? '请选择市' : '先选省'}
                    disabled={!selProvince || cityOptions.length === 0}
                    onChange={(val) => {
                      setSelCity(val)
                      setSelDistrict('')
                      setSelTown('')
                      setPickedSpotName('')
                      setSearchError('')
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <span className="text-[10.5px] font-semibold text-[var(--min-ink-3)]">
                    3. 区 / 县
                  </span>
                  <HandoverSelect
                    value={selDistrict}
                    options={areaOptions}
                    placeholder={selCity ? '请选择区/县' : '先选市'}
                    disabled={!selCity || areaOptions.length === 0}
                    onChange={(val) => {
                      setSelDistrict(val)
                      setSelTown('')
                      setPickedSpotName('')
                      setSearchError('')
                      const q = [selProvince, selCity === selProvince ? '' : selCity, val]
                        .filter(Boolean)
                        .join('')
                      void locateByRegionQuery(q)
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <span className="text-[10.5px] font-semibold text-[var(--min-ink-3)]">
                    4. 镇 / 街道
                  </span>
                  <HandoverSelect
                    value={selTown}
                    options={townOptions}
                    placeholder={
                      !selDistrict
                        ? '先选区/县'
                        : townOptions.length === 0
                          ? '无下级街道'
                          : '请选择镇/街道'
                    }
                    disabled={!selDistrict || townOptions.length === 0}
                    onChange={(val) => {
                      setSelTown(val)
                      setPickedSpotName('')
                      setSearchError('')
                      const q = [
                        selProvince,
                        selCity === selProvince ? '' : selCity,
                        selDistrict,
                        val
                      ]
                        .filter(Boolean)
                        .join('')
                      void locateByRegionQuery(q)
                    }}
                  />
                </div>
              </div>
            </div>

            {/* 精确商场/门牌检索 */}
            <div className="relative mb-3">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Ico
                    name="search"
                    size={14}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--min-ink-3)]"
                  />
                  <input
                    type="text"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        void handleSearch()
                      }
                    }}
                    placeholder="可进一步搜索商场、大厦或门牌号精准定位（如：同德广场）"
                    className="h-9 w-full rounded-[10px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] pl-8 pr-3 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={searching}
                  onClick={() => void handleSearch()}
                  className="h-9 shrink-0 rounded-[10px] bg-[var(--primary)] px-4 text-[12.5px] font-semibold text-[var(--primary-foreground)] transition active:scale-[0.985] disabled:opacity-50"
                >
                  {searching ? '定位中…' : '检索落点'}
                </button>
              </div>

              {results.length > 0 ? (
                <div className="absolute inset-x-0 top-[42px] z-[500] max-h-[200px] overflow-y-auto rounded-[12px] bg-[var(--neutral-2)] p-1.5 shadow-xl">
                  {results.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectPlace(item)}
                      className="flex w-full items-start justify-between gap-2 rounded-[8px] px-2.5 py-2 text-left transition hover:bg-[var(--neutral-3)]"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12.5px] font-semibold text-[var(--min-ink)]">
                          {item.name}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-[var(--min-ink-3)]">
                          {item.address}
                        </p>
                      </div>
                      <span className="shrink-0 text-[10.5px] font-semibold text-[var(--primary)]">
                        选择
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}

              {searchError ? (
                <p className="mt-1.5 text-[11px] font-medium text-[var(--min-coral-ink)]">
                  {searchError}
                </p>
              ) : null}
            </div>

            {/* 地图容器 */}
            <div className="relative overflow-hidden rounded-[14px] border border-[var(--min-frosted-border)]">
              <div ref={mapHostRef} className="h-[240px] w-full bg-[var(--neutral-3)]" />
              <div className="pointer-events-none absolute left-3 top-3 z-[400] rounded-full bg-black/55 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-md">
                点击地图任意位置微调落点，蓝圈为督导可打卡范围
              </div>
            </div>

            {/* 已选地址 + 打卡半径调节 */}
            <div className="mt-3 space-y-3 rounded-[14px] bg-[var(--neutral-3)]/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] font-semibold text-[var(--min-ink-3)]">
                    已选完整地址
                  </span>
                  <p className="mt-0.5 truncate text-[13px] font-semibold text-[var(--min-ink)]">
                    {resolvingAddr
                      ? '正在解析地图位置…'
                      : displayFullAddress || '请先依次选择省 / 市 / 区县 / 镇街道并在地图落点'}
                  </p>
                </div>
                {typeof pickedLat === 'number' && typeof pickedLng === 'number' ? (
                  <span className="shrink-0 rounded-full bg-[var(--min-mint-soft)] px-2.5 py-1 text-[10.5px] font-semibold tabular-nums text-[var(--min-mint-ink)]">
                    {pickedLat}, {pickedLng}
                  </span>
                ) : null}
              </div>

              <div className="space-y-2 border-t border-[var(--line-soft)] pt-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[var(--min-ink)]">
                    周边允许打卡半径：<b className="text-[var(--primary)]">{radius} 米</b>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {RADIUS_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setRadius(preset)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums transition active:scale-95 ${
                          radius === preset
                            ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                            : 'bg-[var(--neutral-2)] text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                        }`}
                      >
                        {preset >= 1000 ? `${preset / 1000}km` : `${preset}m`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={50}
                    max={2000}
                    step={50}
                    value={radius}
                    onChange={(e) => setRadius(Number(e.target.value))}
                    className="flex-1 accent-[var(--primary)]"
                  />
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={50}
                      max={5000}
                      step={50}
                      value={radius}
                      onChange={(e) => {
                        const val = Number(e.target.value)
                        if (Number.isFinite(val)) setRadius(Math.max(50, Math.min(5000, val)))
                      }}
                      className="h-7 w-20 rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--neutral-2)] px-2 text-right text-[12px] tabular-nums text-[var(--min-ink)] focus:outline-none"
                    />
                    <span className="text-[11px] text-[var(--min-ink-3)]">米</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 底部按钮 */}
            <div className="mt-4 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-9 rounded-[10px] bg-[var(--neutral-3)] px-4 text-[12.5px] font-semibold text-[var(--min-ink)] transition active:scale-[0.985]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="h-9 rounded-[10px] bg-[var(--primary)] px-5 text-[12.5px] font-semibold text-[var(--primary-foreground)] transition active:scale-[0.985]"
              >
                确认地址与打卡范围
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

export interface RawDivisionRow {
  c: string
  n: string
  p: string
  y: string | 0
  a: string | 0
  t: string | 0
}

export interface DivisionProvince {
  p: string
  name: string
}

export interface DivisionCity {
  p: string
  y: string // '*' 表示直辖市虚拟市级
  name: string
}

export interface DivisionArea {
  p: string
  y: string
  a: string
  name: string
}

export interface DivisionTown {
  code: string
  name: string
}

export interface ChinaDivisions4Index {
  provinces: DivisionProvince[]
  getCities: (p: string) => DivisionCity[]
  getAreas: (p: string, y: string) => DivisionArea[]
  getTowns: (p: string, y: string, a: string) => DivisionTown[]
}

let cachedPromise: Promise<ChinaDivisions4Index> | null = null

export function loadChinaDivisions4(): Promise<ChinaDivisions4Index> {
  if (cachedPromise) return cachedPromise

  cachedPromise = import('@province-city-china/data/data.min.json').then((mod) => {
    const rows = ((mod as unknown as { default?: RawDivisionRow[] }).default ??
      (mod as unknown as RawDivisionRow[])) as RawDivisionRow[]

    const provinces: DivisionProvince[] = []
    const citiesByP = new Map<string, DivisionCity[]>()
    const areasByPY = new Map<string, DivisionArea[]>()
    const areasByP = new Map<string, DivisionArea[]>()
    const townsByPYA = new Map<string, DivisionTown[]>()

    for (const r of rows) {
      if (r.y === 0 && r.a === 0 && r.t === 0) {
        provinces.push({ p: r.p, name: r.n })
      } else if (r.y !== 0 && r.a === 0 && r.t === 0) {
        const list = citiesByP.get(r.p) ?? []
        list.push({ p: r.p, y: String(r.y), name: r.n })
        citiesByP.set(r.p, list)
      } else if (r.y !== 0 && r.a !== 0 && r.t === 0) {
        const item: DivisionArea = {
          p: r.p,
          y: String(r.y),
          a: String(r.a),
          name: r.n
        }
        const pyKey = `${r.p}-${r.y}`
        const pyList = areasByPY.get(pyKey) ?? []
        pyList.push(item)
        areasByPY.set(pyKey, pyList)

        const pList = areasByP.get(r.p) ?? []
        pList.push(item)
        areasByP.set(r.p, pList)
      } else if (r.y !== 0 && r.a !== 0 && r.t !== 0) {
        const pyaKey = `${r.p}-${r.y}-${r.a}`
        const tList = townsByPYA.get(pyaKey) ?? []
        tList.push({ code: `${r.c}-${r.t}`, name: r.n })
        townsByPYA.set(pyaKey, tList)
      }
    }

    const provinceNameByP = new Map(provinces.map((item) => [item.p, item.name]))

    const getCities = (p: string): DivisionCity[] => {
      if (!p) return []
      const realCities = citiesByP.get(p) ?? []
      if (realCities.length > 0) {
        /* 兼顾省直辖县级行政单位（如湖北/海南等 y='90'） */
        const hasDirectCounty = areasByPY.has(`${p}-90`) && !realCities.some((c) => c.y === '90')
        return hasDirectCounty
          ? [...realCities, { p, y: '90', name: '省直辖县级' }]
          : realCities
      }
      const pName = provinceNameByP.get(p)
      return pName ? [{ p, y: '*', name: pName }] : []
    }

    const getAreas = (p: string, y: string): DivisionArea[] => {
      if (!p || !y) return []
      if (y === '*') return areasByP.get(p) ?? []
      return areasByPY.get(`${p}-${y}`) ?? []
    }

    const getTowns = (p: string, y: string, a: string): DivisionTown[] => {
      if (!p || !y || !a) return []
      return townsByPYA.get(`${p}-${y}-${a}`) ?? []
    }

    return { provinces, getCities, getAreas, getTowns }
  })

  return cachedPromise
}

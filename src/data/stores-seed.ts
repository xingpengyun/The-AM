import type { CityTier, CooperationMode, StoreRecord } from '@/data/stores'

interface CityBlueprint {
  province: string
  city: string
  district: string
  warehouse: string
  cityTier: CityTier
  lat: number
  lng: number
  malls: string[]
}

const CITY_BLUEPRINTS: CityBlueprint[] = [
  {
    province: '云南省',
    city: '昆明市',
    district: '五华区',
    warehouse: '昆明总仓',
    cityTier: '新一线',
    lat: 25.0406,
    lng: 102.7123,
    malls: ['同德昆明广场', '恒隆广场', '公园1903', '大悦城', '爱琴海购物中心', '万达广场', '新迎新城', '七彩ME TOWN']
  },
  {
    province: '四川省',
    city: '成都市',
    district: '锦江区',
    warehouse: '成都分仓',
    cityTier: '新一线',
    lat: 30.6574,
    lng: 104.0658,
    malls: ['春熙路IFS', '银泰中心in99', '大悦城', '龙湖滨江天街', '万象天地', '悠方购物中心', '凯德天府', '合生汇']
  },
  {
    province: '广东省',
    city: '广州市',
    district: '天河区',
    warehouse: '广州分仓',
    cityTier: '一线',
    lat: 23.1291,
    lng: 113.2644,
    malls: ['正佳广场', '天环Parc Central', 'K11购物艺术中心', '太古汇', '凯德广场云尚', '番禺万达', '保利时光里']
  },
  {
    province: '广东省',
    city: '深圳市',
    district: '南山区',
    warehouse: '广州分仓',
    cityTier: '一线',
    lat: 22.5431,
    lng: 114.0579,
    malls: ['海岸城', '壹方城', '卓悦中心', '海雅缤纷城', '深业上城', '布吉万象汇', '来福士广场']
  },
  {
    province: '浙江省',
    city: '杭州市',
    district: '上城区',
    warehouse: '杭州分仓',
    cityTier: '新一线',
    lat: 30.2741,
    lng: 120.1551,
    malls: ['城西银泰城', '万象城', '龙湖滨江天街', '来福士中心', '嘉里中心', '远洋乐堤港', '奥体印象城']
  },
  {
    province: '上海市',
    city: '上海市',
    district: '静安区',
    warehouse: '上海分仓',
    cityTier: '一线',
    lat: 31.2304,
    lng: 121.4737,
    malls: ['静安大悦城', '环球港', '五角场合生汇', '徐家汇美罗城', '前滩太古里', '龙之梦购物公园', '七宝万科广场']
  },
  {
    province: '江苏省',
    city: '南京市',
    district: '玄武区',
    warehouse: '上海分仓',
    cityTier: '新一线',
    lat: 32.0603,
    lng: 118.7969,
    malls: ['景枫中心', '弘阳广场', '河西金鹰世界', '万象天地', '虹悦城', '仙林金鹰湖滨天地']
  },
  {
    province: '江苏省',
    city: '苏州市',
    district: '工业园区',
    warehouse: '上海分仓',
    cityTier: '新一线',
    lat: 31.2989,
    lng: 120.5853,
    malls: ['苏州中心商场', '狮山龙湖天街', '印象城', '诚品生活', '永旺梦乐城']
  },
  {
    province: '湖北省',
    city: '武汉市',
    district: '武昌区',
    warehouse: '武汉分仓',
    cityTier: '新一线',
    lat: 30.5928,
    lng: 114.3055,
    malls: ['光谷步行街', '武商梦时代', '江汉路M+', '凯德1818', '群光广场', '永旺金银潭']
  },
  {
    province: '重庆市',
    city: '重庆市',
    district: '渝中区',
    warehouse: '成都分仓',
    cityTier: '新一线',
    lat: 29.563,
    lng: 106.5516,
    malls: ['观音桥北城天街', '时代天街', '来福士广场', '光环购物公园', '万象城', '南坪协信星光']
  },
  {
    province: '陕西省',
    city: '西安市',
    district: '雁塔区',
    warehouse: '西安分仓',
    cityTier: '新一线',
    lat: 34.3416,
    lng: 108.9398,
    malls: ['大悦城', '赛格国际购物中心', 'MOMOPARK', '老城根G park', '万象天地', '益田假日世界']
  },
  {
    province: '湖南省',
    city: '长沙市',
    district: '芙蓉区',
    warehouse: '武汉分仓',
    cityTier: '新一线',
    lat: 28.2282,
    lng: 112.9388,
    malls: ['五一广场IFS', '悦方ID MALL', '荟聚中心', '大悦城', '步步高梅溪新天地', '凯德壹中心']
  },
  {
    province: '北京市',
    city: '北京市',
    district: '朝阳区',
    warehouse: '北京分仓',
    cityTier: '一线',
    lat: 39.9042,
    lng: 116.4074,
    malls: ['朝阳大悦城', '合生汇', '三里屯太古里', '西单大悦城', '龙湖长楹天街', '颐堤港']
  },
  {
    province: '福建省',
    city: '厦门市',
    district: '思明区',
    warehouse: '广州分仓',
    cityTier: '二线',
    lat: 24.4798,
    lng: 118.0894,
    malls: ['SM城市广场', '万象城', '宝龙一城', '中华城', '集美世茂广场']
  },
  {
    province: '山东省',
    city: '青岛市',
    district: '市南区',
    warehouse: '北京分仓',
    cityTier: '新一线',
    lat: 36.0671,
    lng: 120.3826,
    malls: ['万象城', '海信广场', '凯德MALL新都心', '金狮广场', 'CBD万达广场']
  },
  {
    province: '贵州省',
    city: '贵阳市',
    district: '南明区',
    warehouse: '昆明总仓',
    cityTier: '二线',
    lat: 26.647,
    lng: 106.6302,
    malls: ['亨特城市广场', '花果园购物中心', '万象汇', '世纪金源购物中心', '荔星中心']
  },
  {
    province: '河南省',
    city: '郑州市',
    district: '金水区',
    warehouse: '武汉分仓',
    cityTier: '新一线',
    lat: 34.7466,
    lng: 113.6253,
    malls: ['正弘城', '丹尼斯大卫城', '万象城', '熙地港', '二七万达广场']
  }
]

const SURNAMES = [
  '张', '李', '王', '刘', '陈', '杨', '赵', '黄', '周', '吴',
  '徐', '孙', '胡', '朱', '高', '林', '何', '郭', '马', '罗',
  '梁', '宋', '郑', '谢', '韩', '唐', '冯', '于', '董', '萧'
]

const GIVEN_NAMES = [
  '明轩', '清欢', '浩宇', '思瑶', '子墨', '嘉怡', '俊杰', '雨桐', '志强', '诗涵',
  '文博', '欣怡', '宇航', '晨曦', '泽楷', '雅静', '鹏飞', '婉清', '瑞霖', '可馨',
  '景行', '梦琪', '博远', '若曦', '天佑', '语嫣', '致远', '佳宁', '启航', '舒雅'
]

const PRICING_BY_TIER: Record<CityTier, string> = {
  一线: 'A类一线标准价',
  新一线: 'B类核心商圈价',
  二线: 'C类区域普惠价',
  三线: 'C类区域普惠价',
  四线及以下: 'D类校园/下沉价'
}

const MARKETING_LIST = [
  '开业买一送一 + 抖音团购首发',
  '社群裂变免单券 + 企微拉新',
  '美团神券联动 + 满28减6',
  '小红书探店达人矩阵种草',
  '标准开业三日七折活动'
]

const BIZ_CIRCLES = ['核心购物中心', '地铁商业综合体', '城市步行街', '写字楼底商', '大学城商圈']
const BIZ_MANAGERS = ['陈招商', '林开发', '赵拓店', '周商务', '许渠道']

/** 确定性伪随机数生成器，保证每次刷新 ID 与门店一致 */
function createSeededRng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function formatDate(year: number, month: number, day: number): string {
  const dt = new Date(year, month - 1, day)
  const y = dt.getFullYear()
  const m = String(dt.getMonth() + 1).padStart(2, '0')
  const d = String(dt.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function generateDemoStores(
  count = 100,
  resolveManager?: (province: string) => string
): StoreRecord[] {
  const rng = createSeededRng(20261221)
  const preparingCount = Math.floor(count / 2) // 50 家筹备中
  const statuses: Array<'筹备中' | '营业中'> = [
    ...Array.from({ length: preparingCount }, () => '筹备中' as const),
    ...Array.from({ length: count - preparingCount }, () => '营业中' as const)
  ]

  // 洗牌使筹备中与营业中均匀分布
  for (let i = statuses.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = statuses[i]!
    statuses[i] = statuses[j]!
    statuses[j] = tmp
  }

  // 展平城市 × 商圈池并洗牌，确保 100 家店名高度逼真且不重复
  const candidates: Array<{ bp: CityBlueprint; mall: string; suffix: string }> = []
  for (const bp of CITY_BLUEPRINTS) {
    for (const mall of bp.malls) {
      candidates.push({ bp, mall, suffix: '' })
    }
  }
  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = candidates[i]!
    candidates[i] = candidates[j]!
    candidates[j] = tmp
  }

  const usedNames = new Set<string>()
  const records: StoreRecord[] = []

  for (let idx = 0; idx < count; idx += 1) {
    const picked = candidates[idx % candidates.length]!
    const { bp, mall } = picked
    const cityShort = bp.city.replace(/市$/, '')
    let storeName = `${cityShort}${mall}店`
    if (usedNames.has(storeName)) {
      let n = 2
      while (usedNames.has(`${cityShort}${mall}${n}店`)) n += 1
      storeName = `${cityShort}${mall}${n}店`
    }
    usedNames.add(storeName)

    const status = statuses[idx]!
    const isPreparing = status === '筹备中'

    // 筹备中：预计开业在 2026-12-26 ~ 2027-03-10；营业中：已开业在 2024-05-01 ~ 2026-11-28
    const openedAt = isPreparing
      ? formatDate(2026, 12, 26 + Math.floor(rng() * 74))
      : formatDate(2024, 5, 1 + Math.floor(rng() * 940))

    const signDate = isPreparing
      ? formatDate(2026, 10, 1 + Math.floor(rng() * 75))
      : formatDate(2024, 3, 1 + Math.floor(rng() * 880))

    const surname = SURNAMES[Math.floor(rng() * SURNAMES.length)]!
    const given = GIVEN_NAMES[Math.floor(rng() * GIVEN_NAMES.length)]!
    const franchiseeName = `${surname}${given}`

    const phonePrefix = ['138', '139', '150', '158', '186', '188', '136', '177'][
      Math.floor(rng() * 8)
    ]!
    const phoneTail = String(10000000 + Math.floor(rng() * 89999999))
    const phone = `${phonePrefix}${phoneTail}`

    const coopMode: CooperationMode = rng() < 0.78 ? '单店' : '代理'
    const floorNo = 1 + Math.floor(rng() * 4)
    const unitNo = 101 + Math.floor(rng() * 48)
    const areaSqm = 48 + Math.floor(rng() * 72)
    const rentK = 12 + Math.floor(rng() * 34)
    const jitterLat = (rng() - 0.5) * 0.08
    const jitterLng = (rng() - 0.5) * 0.08
    const autoMgr = resolveManager?.(bp.province) || '沈区域'

    records.push({
      id: `st-demo-${String(idx + 1).padStart(3, '0')}`,
      name: storeName,
      status,
      province: bp.province,
      city: bp.city,
      district: bp.district,
      address: `${bp.province}${bp.city}${bp.district}${mall}L${floorNo}-${unitNo}`,
      checkInAddress: `${bp.city}${bp.district}${mall}`,
      lat: Number((bp.lat + jitterLat).toFixed(5)),
      lng: Number((bp.lng + jitterLng).toFixed(5)),
      checkInRadius: 1000,
      warehouse: bp.warehouse,
      cooperationMode: coopMode,
      cityTier: bp.cityTier,
      menuPricing: PRICING_BY_TIER[bp.cityTier],
      marketingActivity: MARKETING_LIST[idx % MARKETING_LIST.length]!,
      managementFee: coopMode === '代理' ? '首年免管理费 / 3%营收分成' : '6000元/年',
      openedAt,
      franchiseeName,
      phone,
      signDate,
      coopTerm: coopMode === '代理' ? '5年' : '3年',
      contractAmount: coopMode === '代理' ? '18.8万' : '9.8万',
      deposit: '2万',
      storeArea: `${areaSqm}㎡`,
      rent: `${rentK}000元/月`,
      bizCircleType: BIZ_CIRCLES[idx % BIZ_CIRCLES.length]!,
      bizManager: BIZ_MANAGERS[idx % BIZ_MANAGERS.length]!,
      remark: isPreparing ? '图纸与首批物料跟进中' : '门店正常运营',
      regionalManager: autoMgr
    })
  }

  return records
}

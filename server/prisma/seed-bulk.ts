import 'dotenv/config'
import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import { PrismaClient, type Prisma } from '@prisma/client'

const prisma = new PrismaClient()

/* ============================================================================
 * 确定性伪随机数生成器，保证每次运行生成的数据分布均衡且可复现
 * ========================================================================== */
function createRng(seed = 20261226) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0x100000000
  }
}

const rng = createRng(20261226)
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)]!
const randInt = (min: number, max: number): number =>
  Math.floor(rng() * (max - min + 1)) + min

function makeFrontendPbkdf2(password: string): { salt: string; hash: string; iterations: number } {
  const iterations = 150_000
  const saltBuf = crypto.randomBytes(16)
  const hashBuf = crypto.pbkdf2Sync(password, saltBuf, iterations, 32, 'sha256')
  return {
    salt: saltBuf.toString('base64'),
    hash: hashBuf.toString('base64'),
    iterations
  }
}

function fmtDate(offsetDays: number): string {
  const base = new Date('2026-12-26T12:00:00+08:00')
  base.setDate(base.getDate() + offsetDays)
  const y = base.getFullYear()
  const m = String(base.getMonth() + 1).padStart(2, '0')
  const d = String(base.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function fmtDateTime(offsetDays: number, hour?: number, minute?: number): string {
  const h = String(hour ?? randInt(9, 20)).padStart(2, '0')
  const min = String(minute ?? randInt(0, 59)).padStart(2, '0')
  return `${fmtDate(offsetDays)} ${h}:${min}`
}

/* ============================================================================
 * 基础地理与业务词库
 * ========================================================================== */
interface CitySpec {
  province: string
  city: string
  districts: string[]
  lat: number
  lng: number
  tier: '一线' | '新一线' | '二线' | '三线' | '四线及以下'
  warehouse: '广州仓' | '上海仓' | '北京仓'
  regionKey: 'huadong' | 'huanan' | 'huaxi'
}

const CITIES: CitySpec[] = [
  // 华南（广州仓）
  { province: '广东省', city: '广州市', districts: ['天河区', '越秀区', '海珠区', '番禺区', '白云区'], lat: 23.1291, lng: 113.2644, tier: '一线', warehouse: '广州仓', regionKey: 'huanan' },
  { province: '广东省', city: '深圳市', districts: ['南山区', '福田区', '宝安区', '龙岗区', '罗湖区'], lat: 22.5431, lng: 114.0579, tier: '一线', warehouse: '广州仓', regionKey: 'huanan' },
  { province: '广东省', city: '佛山市', districts: ['禅城区', '南海区', '顺德区'], lat: 23.0215, lng: 113.1214, tier: '二线', warehouse: '广州仓', regionKey: 'huanan' },
  { province: '广东省', city: '东莞市', districts: ['南城街道', '东城街道', '松山湖'], lat: 23.0207, lng: 113.7518, tier: '新一线', warehouse: '广州仓', regionKey: 'huanan' },
  { province: '广东省', city: '珠海市', districts: ['香洲区', '金湾区'], lat: 22.271, lng: 113.5767, tier: '二线', warehouse: '广州仓', regionKey: 'huanan' },
  { province: '广西壮族自治区', city: '南宁市', districts: ['青秀区', '兴宁区', '西乡塘区'], lat: 22.817, lng: 108.3665, tier: '二线', warehouse: '广州仓', regionKey: 'huanan' },
  { province: '广西壮族自治区', city: '桂林市', districts: ['秀峰区', '七星区'], lat: 25.2736, lng: 110.2902, tier: '三线', warehouse: '广州仓', regionKey: 'huanan' },
  { province: '海南省', city: '海口市', districts: ['龙华区', '美兰区'], lat: 20.044, lng: 110.1999, tier: '三线', warehouse: '广州仓', regionKey: 'huanan' },
  { province: '湖南省', city: '长沙市', districts: ['芙蓉区', '岳麓区', '天心区', '开福区'], lat: 28.2282, lng: 112.9388, tier: '新一线', warehouse: '广州仓', regionKey: 'huanan' },
  { province: '湖北省', city: '武汉市', districts: ['江汉区', '武昌区', '洪山区', '江岸区'], lat: 30.5928, lng: 114.3055, tier: '新一线', warehouse: '广州仓', regionKey: 'huanan' },
  { province: '福建省', city: '厦门市', districts: ['思明区', '湖里区', '集美区'], lat: 24.4798, lng: 118.0894, tier: '二线', warehouse: '广州仓', regionKey: 'huanan' },
  { province: '福建省', city: '福州市', districts: ['鼓楼区', '台江区', '仓山区'], lat: 26.0745, lng: 119.2965, tier: '二线', warehouse: '广州仓', regionKey: 'huanan' },
  // 华东（上海仓）
  { province: '上海市', city: '上海市', districts: ['静安区', '黄浦区', '徐汇区', '浦东新区', '长宁区'], lat: 31.2304, lng: 121.4737, tier: '一线', warehouse: '上海仓', regionKey: 'huadong' },
  { province: '浙江省', city: '杭州市', districts: ['上城区', '西湖区', '滨江区', '余杭区'], lat: 30.2741, lng: 120.1551, tier: '新一线', warehouse: '上海仓', regionKey: 'huadong' },
  { province: '浙江省', city: '宁波市', districts: ['海曙区', '鄞州区', '江北区'], lat: 29.8683, lng: 121.544, tier: '新一线', warehouse: '上海仓', regionKey: 'huadong' },
  { province: '浙江省', city: '温州市', districts: ['鹿城区', '瓯海区'], lat: 28.0006, lng: 120.6721, tier: '二线', warehouse: '上海仓', regionKey: 'huadong' },
  { province: '江苏省', city: '南京市', districts: ['玄武区', '秦淮区', '鼓楼区', '建邺区'], lat: 32.0603, lng: 118.7969, tier: '新一线', warehouse: '上海仓', regionKey: 'huadong' },
  { province: '江苏省', city: '苏州市', districts: ['姑苏区', '工业园区', '吴中区'], lat: 31.2989, lng: 120.5853, tier: '新一线', warehouse: '上海仓', regionKey: 'huadong' },
  { province: '江苏省', city: '无锡市', districts: ['梁溪区', '滨湖区'], lat: 31.4912, lng: 120.3119, tier: '二线', warehouse: '上海仓', regionKey: 'huadong' },
  { province: '安徽省', city: '合肥市', districts: ['庐阳区', '蜀山区', '包河区'], lat: 31.8206, lng: 117.2272, tier: '新一线', warehouse: '上海仓', regionKey: 'huadong' },
  { province: '江西省', city: '南昌市', districts: ['东湖区', '红谷滩区'], lat: 28.682, lng: 115.8579, tier: '二线', warehouse: '上海仓', regionKey: 'huadong' },
  // 华西 & 华北（北京仓 / 广州仓）
  { province: '云南省', city: '昆明市', districts: ['五华区', '盘龙区', '官渡区', '西山区', '呈贡区'], lat: 25.0389, lng: 102.7146, tier: '二线', warehouse: '广州仓', regionKey: 'huaxi' },
  { province: '云南省', city: '大理白族自治州', districts: ['大理市', '洱源县'], lat: 25.6065, lng: 100.2676, tier: '三线', warehouse: '广州仓', regionKey: 'huaxi' },
  { province: '云南省', city: '丽江市', districts: ['古城区', '玉龙县'], lat: 26.855, lng: 100.2277, tier: '四线及以下', warehouse: '广州仓', regionKey: 'huaxi' },
  { province: '云南省', city: '曲靖市', districts: ['麒麟区', '沾益区'], lat: 25.49, lng: 103.7962, tier: '三线', warehouse: '广州仓', regionKey: 'huaxi' },
  { province: '四川省', city: '成都市', districts: ['锦江区', '武侯区', '高新区', '青羊区', '成华区'], lat: 30.5728, lng: 104.0668, tier: '新一线', warehouse: '广州仓', regionKey: 'huaxi' },
  { province: '四川省', city: '绵阳市', districts: ['涪城区', '游仙区'], lat: 31.4675, lng: 104.6791, tier: '三线', warehouse: '广州仓', regionKey: 'huaxi' },
  { province: '重庆市', city: '重庆市', districts: ['渝中区', '江北区', '南岸区', '沙坪坝区', '渝北区'], lat: 29.563, lng: 106.5516, tier: '新一线', warehouse: '广州仓', regionKey: 'huaxi' },
  { province: '贵州省', city: '贵阳市', districts: ['南明区', '云岩区', '观山湖区'], lat: 26.647, lng: 106.6302, tier: '二线', warehouse: '广州仓', regionKey: 'huaxi' },
  { province: '陕西省', city: '西安市', districts: ['雁塔区', '碑林区', '莲湖区', '未央区'], lat: 34.3416, lng: 108.9398, tier: '新一线', warehouse: '北京仓', regionKey: 'huaxi' },
  { province: '北京市', city: '北京市', districts: ['朝阳区', '海淀区', '东城区', '西城区', '丰台区'], lat: 39.9042, lng: 116.4074, tier: '一线', warehouse: '北京仓', regionKey: 'huaxi' },
  { province: '天津市', city: '天津市', districts: ['和平区', '南开区', '河西区'], lat: 39.3434, lng: 117.3616, tier: '新一线', warehouse: '北京仓', regionKey: 'huaxi' },
  { province: '山东省', city: '青岛市', districts: ['市南区', '市北区', '崂山区'], lat: 36.0671, lng: 120.3826, tier: '新一线', warehouse: '北京仓', regionKey: 'huadong' },
  { province: '山东省', city: '济南市', districts: ['历下区', '市中区', '历城区'], lat: 36.6512, lng: 117.12, tier: '二线', warehouse: '北京仓', regionKey: 'huadong' },
  { province: '河南省', city: '郑州市', districts: ['金水区', '二七区', '郑东新区'], lat: 34.7466, lng: 113.6254, tier: '新一线', warehouse: '北京仓', regionKey: 'huaxi' },
  { province: '辽宁省', city: '沈阳市', districts: ['和平区', '沈河区', '皇姑区'], lat: 41.8057, lng: 123.4315, tier: '二线', warehouse: '北京仓', regionKey: 'huaxi' },
  { province: '河北省', city: '石家庄市', districts: ['长安区', '桥西区', '裕华区'], lat: 38.0428, lng: 114.5149, tier: '二线', warehouse: '北京仓', regionKey: 'huaxi' }
]

const MALL_NAMES = [
  '万象城', '万达广场', '大悦城', '吾悦广场', '龙湖天街', '印象城', '合生汇', '太古里',
  '恒隆广场', '凯德广场', '银泰城', '正佳广场', 'IFS国金', '来福士', '宝龙广场', '世茂广场',
  '万象汇', '苏宁广场', '新天地', '华润五彩城', '步步高广场', '中海环宇城', '金鹰国际', '华发商都',
  '南屏街', '春熙路', '步行街', '大学城', '星光天地', '百盛购物中心'
]

const SURNAMES = [
  '陈', '林', '黄', '张', '李', '王', '刘', '周', '吴', '郑', '孙', '赵', '徐', '朱',
  '胡', '郭', '何', '高', '罗', '梁', '宋', '唐', '许', '韩', '冯', '邓', '曹', '彭',
  '曾', '肖', '田', '董', '袁', '潘', '于', '蒋', '蔡', '余', '杜', '叶', '程', '苏'
]
const GIVEN_M = ['志远', '明轩', '浩然', '宇航', '子豪', '思远', '明哲', '俊杰', '博文', '建国', '天宇', '嘉豪', '泽宇', '启航', '文博', '振华', '旭东', '正阳', '家豪', '宏伟']
const GIVEN_F = ['若曦', '晓雯', '雪梅', '若琳', '诗涵', '雨桐', '佳怡', '梦琪', '雅静', '婉清', '思琪', '语嫣', '欣怡', '可馨', '美玲', '舒雅', '静怡', '嘉琪', '韵涵', '晓燕']

function makePersonName(gender: 'male' | 'female', idx: number): string {
  const s = SURNAMES[idx % SURNAMES.length]!
  const gArr = gender === 'male' ? GIVEN_M : GIVEN_F
  const g = gArr[Math.floor(idx / SURNAMES.length + idx * 3) % gArr.length]!
  return `${s}${g}`
}

const MARKETING_ACTIVITIES = [
  '开业满 38 减 8',
  '收藏打卡赠饮',
  '抖音团购 9.9 元引流',
  '美团外卖满 25 减 5',
  '新品第二杯半价',
  '周三会员日双倍积分',
  '社群拼团买二送一',
  '暂无活动'
]

const BIZ_CIRCLE_TYPES = ['核心商圈 Mall', '大学城/高校', '写字楼 CBD', '社区商业街', '文旅景区', '交通枢纽']

const QSC_ITEMS = [
  { id: 'qsc-1', category: 'Q' as const, title: '现制茶底温度与效期管理', weight: 15, courseId: 'crs-sop-tea' },
  { id: 'qsc-2', category: 'Q' as const, title: '小料熬煮克重与口感一致性', weight: 15, courseId: 'crs-sop-tea' },
  { id: 'qsc-3', category: 'S' as const, title: '迎宾话术与高峰期出杯时效', weight: 15, courseId: 'crs-service' },
  { id: 'qsc-4', category: 'S' as const, title: '仪容仪表与工服佩戴规范', weight: 10, courseId: 'crs-service' },
  { id: 'qsc-5', category: 'C' as const, title: '吧台操作区与制冰机清洁', weight: 15, courseId: 'crs-qsc-clean' },
  { id: 'qsc-6', category: 'C' as const, title: '客座区、地面及垃圾桶卫生', weight: 10, courseId: 'crs-qsc-clean' },
  { id: 'qsc-7', category: 'F' as const, title: '效期标签张贴与冷藏温度巡检', weight: 10, courseId: 'crs-food-safety' },
  { id: 'qsc-8', category: 'F' as const, title: '健康证公示与三防设施完好', weight: 10, courseId: 'crs-food-safety' }
]

const COURSE_LIST = [
  { id: 'crs-food-safety', title: '门店食品安全与效期红线 SOP' },
  { id: 'crs-sop-tea', title: '现制茶底萃取与小料标准 SOP' },
  { id: 'crs-qsc-clean', title: '吧台清洁与制冰机消毒规范' },
  { id: 'crs-service', title: '前厅微笑服务与高峰出杯动线' },
  { id: 'crs-opening', title: '新店开业五日全流程实操指南' },
  { id: 'crs-delivery', title: '外卖平台评分维护与客诉处理' }
]

/* ============================================================================
 * 1. 生成 50 个各部门不同权限账号
 * ========================================================================== */
interface GeneratedAccount {
  username: string
  displayName: string
  role: 'admin' | 'dept_admin' | 'region_admin' | 'staff'
  department: string
  departments: string[]
  modules: string[]
  status: 'active' | 'pending' | 'disabled'
  gender: 'male' | 'female'
  phone: string
  quyuRole?: 'gm' | 'regional_manager' | 'supervisor'
  managerUsername?: string
  managedProvinces?: string[]
  taskIds?: string[]
}

const REGION_MANAGERS = [
  {
    username: 'qy_mgr_hn',
    displayName: '周华南',
    provinces: ['广东省', '广西壮族自治区', '海南省', '湖南省', '湖北省', '福建省']
  },
  {
    username: 'qy_mgr_hd',
    displayName: '吴华东',
    provinces: ['上海市', '浙江省', '江苏省', '安徽省', '江西省', '山东省']
  },
  {
    username: 'qy_mgr_hx',
    displayName: '郑华西',
    provinces: ['云南省', '四川省', '重庆市', '贵州省', '陕西省', '北京市', '天津市', '河南省', '辽宁省', '河北省']
  }
] as const

function build50Accounts(): GeneratedAccount[] {
  const list: GeneratedAccount[] = []
  let phoneSeq = 13600001001

  const nextPhone = () => String(phoneSeq++)

  const deptConfigs: Array<{
    dept: string
    prefix: string
    count: number
    mgrModules: string[]
    staffModules: string[]
    extraDepts?: string[]
    sampleTasks?: string[]
  }> = [
    { dept: 'zhaoshang', prefix: 'zs_team', count: 6, mgrModules: [], staffModules: [], sampleTasks: ['zhaoshang:s1:L1', 'zhaoshang:s2:L3', 'zhaoshang:s3:L5', 'zhaoshang:s4:L9A'] },
    { dept: 'yingjian', prefix: 'yj_team', count: 5, mgrModules: [], staffModules: [], sampleTasks: ['yingjian:s5:1', 'yingjian:s5:2'] },
    { dept: 'shichang', prefix: 'sc_team', count: 5, mgrModules: [], staffModules: [], sampleTasks: ['shichang:s5:1', 'shichang:s7:1'] },
    { dept: 'kefu', prefix: 'kf_team', count: 6, mgrModules: ['training'], staffModules: ['training'], extraDepts: ['zhaoshang'], sampleTasks: ['kefu:s5:1', 'kefu:s5:2', 'kefu:s6:1'] },
    { dept: 'peixun', prefix: 'px_team', count: 5, mgrModules: ['training', 'course_manage'], staffModules: ['training'], sampleTasks: ['peixun:s6:1', 'peixun:s6:2'] },
    { dept: 'yunnan-online', prefix: 'ol_team', count: 4, mgrModules: [], staffModules: [] },
    { dept: 'yunnan-sysops', prefix: 'op_team', count: 4, mgrModules: [], staffModules: [] },
    { dept: 'compliance', prefix: 'hg_team', count: 4, mgrModules: ['training'], staffModules: [], extraDepts: ['quyu'] }
  ]

  let nameIdx = 0

  for (const cfg of deptConfigs) {
    for (let i = 0; i < cfg.count; i++) {
      const gender: 'male' | 'female' = (nameIdx + i) % 2 === 0 ? 'male' : 'female'
      const isMgr = i === 0
      const username = isMgr ? `${cfg.prefix}_mgr` : `${cfg.prefix}_${String(i).padStart(2, '0')}`
      const displayName = makePersonName(gender, nameIdx++)
      const depts = [cfg.dept]
      if (isMgr && cfg.extraDepts) depts.push(...cfg.extraDepts)

      // 状态分布：让最后几个非管理账号中混入 pending 和 disabled
      let status: 'active' | 'pending' | 'disabled' = 'active'
      if (!isMgr && i === cfg.count - 1 && (cfg.dept === 'zhaoshang' || cfg.dept === 'yingjian' || cfg.dept === 'shichang' || cfg.dept === 'kefu' || cfg.dept === 'yunnan-online')) {
        status = 'pending'
      } else if (!isMgr && i === cfg.count - 2 && (cfg.dept === 'peixun' || cfg.dept === 'yunnan-sysops' || cfg.dept === 'compliance')) {
        status = 'disabled'
      }

      list.push({
        username,
        displayName,
        role: isMgr ? 'dept_admin' : 'staff',
        department: cfg.dept,
        departments: depts,
        modules: isMgr ? cfg.mgrModules : (i === 1 ? cfg.staffModules : []),
        status,
        gender,
        phone: nextPhone(),
        taskIds: !isMgr && cfg.sampleTasks ? cfg.sampleTasks.slice(0, Math.max(1, (i % cfg.sampleTasks.length) + 1)) : undefined
      })
    }
  }

  // 区域运营部 11 人（共 39 + 11 = 50 人）：1 位部门总管 + 3 位大区经理 + 7 位区域督导
  list.push({
    username: 'qy_gm_01',
    displayName: '陆运总',
    role: 'dept_admin',
    department: 'quyu',
    departments: ['quyu', 'compliance'],
    modules: ['training'],
    status: 'active',
    gender: 'male',
    phone: nextPhone(),
    quyuRole: 'gm'
  })

  for (const rm of REGION_MANAGERS) {
    list.push({
      username: rm.username,
      displayName: rm.displayName,
      role: 'region_admin',
      department: 'quyu',
      departments: ['quyu'],
      modules: ['training'],
      status: 'active',
      gender: 'male',
      phone: nextPhone(),
      quyuRole: 'regional_manager',
      managedProvinces: [...rm.provinces]
    })
  }

  const supervisorSpecs = [
    { username: 'qy_sup_01', displayName: '陈督导', rm: REGION_MANAGERS[0], provinces: ['广东省', '海南省'] },
    { username: 'qy_sup_02', displayName: '林督导', rm: REGION_MANAGERS[0], provinces: ['广西壮族自治区', '湖南省', '湖北省', '福建省'] },
    { username: 'qy_sup_03', displayName: '苏督导', rm: REGION_MANAGERS[1], provinces: ['上海市', '浙江省'] },
    { username: 'qy_sup_04', displayName: '韩督导', rm: REGION_MANAGERS[1], provinces: ['江苏省', '安徽省', '江西省', '山东省'] },
    { username: 'qy_sup_05', displayName: '杨督导', rm: REGION_MANAGERS[2], provinces: ['云南省', '贵州省'] },
    { username: 'qy_sup_06', displayName: '赵督导', rm: REGION_MANAGERS[2], provinces: ['四川省', '重庆市', '陕西省'] },
    { username: 'qy_sup_07', displayName: '马督导', rm: REGION_MANAGERS[2], provinces: ['北京市', '天津市', '河南省', '辽宁省', '河北省'] }
  ]

  for (let i = 0; i < supervisorSpecs.length; i++) {
    const sup = supervisorSpecs[i]!
    list.push({
      username: sup.username,
      displayName: sup.displayName,
      role: 'staff',
      department: 'quyu',
      departments: ['quyu'],
      modules: ['training'],
      status: 'active',
      gender: i % 2 === 0 ? 'male' : 'female',
      phone: nextPhone(),
      quyuRole: 'supervisor',
      managerUsername: sup.rm.username,
      managedProvinces: sup.provinces
    })
  }

  return list
}

function findManagerForProvince(province: string): { manager: string; supervisor: string; supervisorUser: string } {
  if (['广东省', '海南省'].includes(province)) return { manager: '周华南', supervisor: '陈督导', supervisorUser: 'qy_sup_01' }
  if (['广西壮族自治区', '湖南省', '湖北省', '福建省'].includes(province)) return { manager: '周华南', supervisor: '林督导', supervisorUser: 'qy_sup_02' }
  if (['上海市', '浙江省'].includes(province)) return { manager: '吴华东', supervisor: '苏督导', supervisorUser: 'qy_sup_03' }
  if (['江苏省', '安徽省', '江西省', '山东省'].includes(province)) return { manager: '吴华东', supervisor: '韩督导', supervisorUser: 'qy_sup_04' }
  if (['云南省', '贵州省'].includes(province)) return { manager: '郑华西', supervisor: '杨督导', supervisorUser: 'qy_sup_05' }
  if (['四川省', '重庆市', '陕西省'].includes(province)) return { manager: '郑华西', supervisor: '赵督导', supervisorUser: 'qy_sup_06' }
  return { manager: '郑华西', supervisor: '马督导', supervisorUser: 'qy_sup_07' }
}

async function main(): Promise<void> {
  console.log('[seed-bulk] 开始生成 50 个各部门权限账号 + 200 家全国门店 + 学员 + 巡检分数数据...')

  const nowIso = new Date().toISOString()
  const sharedBcrypt123456 = await bcrypt.hash('123456', 10)
  const sharedPbkdf2123456 = makeFrontendPbkdf2('123456')

  /* --------------------------------------------------------------------------
   * A. 写入 50 个不同部门与权限的账号（保留既有 admin / zhaoshang01 / kefu01）
   * ------------------------------------------------------------------------ */
  const accounts50 = build50Accounts()

  for (const acc of accounts50) {
    const extraJson: Prisma.InputJsonValue = {
      phone: acc.phone,
      gender: acc.gender,
      ...(acc.quyuRole ? { quyuRole: acc.quyuRole } : {}),
      ...(acc.managerUsername ? { managerUsername: acc.managerUsername } : {}),
      ...(acc.managedProvinces ? { managedProvinces: acc.managedProvinces } : {})
    }

    const user = await prisma.sysUser.upsert({
      where: { username: acc.username },
      update: {
        displayName: acc.displayName,
        passwordHash: sharedBcrypt123456,
        role: acc.role,
        department: acc.department,
        status: acc.status,
        isRootAdmin: false,
        extraJson,
        deletedAt: null
      },
      create: {
        username: acc.username,
        displayName: acc.displayName,
        passwordHash: sharedBcrypt123456,
        role: acc.role,
        department: acc.department,
        status: acc.status,
        isRootAdmin: false,
        extraJson
      }
    })

    await prisma.sysUserScope.deleteMany({ where: { userId: user.id } })
    const scopes: Array<{ userId: string; scopeType: string; scopeKey: string }> = [
      ...acc.departments.map((d) => ({ userId: user.id, scopeType: 'dept', scopeKey: d })),
      ...acc.modules.map((m) => ({ userId: user.id, scopeType: 'module', scopeKey: m })),
      ...(acc.managedProvinces ?? []).map((p) => ({ userId: user.id, scopeType: 'province', scopeKey: p })),
      ...(acc.taskIds ?? []).map((t) => ({ userId: user.id, scopeType: 'task', scopeKey: t }))
    ]
    if (scopes.length > 0) {
      await prisma.sysUserScope.createMany({ data: scopes })
    }
  }

  // 合并写入 app_kv_states['bonbon.accounts.v1']
  const existingAccKv = await prisma.appKvState.findUnique({ where: { key: 'bonbon.accounts.v1' } })
  const existingFrontendAccounts: Array<Record<string, unknown>> = existingAccKv
    ? (JSON.parse(existingAccKv.value) as Array<Record<string, unknown>>)
    : []
  const accMap = new Map<string, Record<string, unknown>>()
  for (const item of existingFrontendAccounts) {
    if (typeof item.username === 'string') accMap.set(item.username, item)
  }
  for (const acc of accounts50) {
    accMap.set(acc.username, {
      username: acc.username,
      displayName: acc.displayName,
      phone: acc.phone,
      department: acc.department,
      departments: acc.departments,
      role: acc.role,
      permission: acc.status,
      gender: acc.gender,
      modules: acc.modules,
      ...(acc.quyuRole ? { quyuRole: acc.quyuRole } : {}),
      ...(acc.managerUsername ? { managerUsername: acc.managerUsername } : {}),
      ...(acc.managedProvinces ? { managedProvinces: acc.managedProvinces } : {}),
      ...(acc.taskIds ? { taskIds: acc.taskIds } : {}),
      salt: sharedPbkdf2123456.salt,
      hash: sharedPbkdf2123456.hash,
      iterations: sharedPbkdf2123456.iterations,
      createdAt: nowIso,
      updatedAt: nowIso
    })
  }
  await prisma.appKvState.upsert({
    where: { key: 'bonbon.accounts.v1' },
    create: { key: 'bonbon.accounts.v1', value: JSON.stringify(Array.from(accMap.values())) },
    update: { value: JSON.stringify(Array.from(accMap.values())) }
  })

  console.log(`[seed-bulk] ✓ 50 个各部门权限账号已写入（当前总计 ${accMap.size} 个账号）`)

  /* --------------------------------------------------------------------------
   * B. 生成 200 家全国门店（分布在不同省市、状态、S1–S11 阶段）
   * ------------------------------------------------------------------------ */
  interface BulkStoreInfo {
    id: string
    code: string
    name: string
    status: '营业中' | '筹备中' | '异常' | '闭店'
    dept: string
    currentStage: string
    province: string
    city: string
    district: string
    address: string
    checkInAddress: string
    lat: number
    lng: number
    warehouse: string
    cooperationMode: '单店' | '代理'
    cityTier: '一线' | '新一线' | '二线' | '三线' | '四线及以下'
    menuPricing: string
    marketingActivity: string
    managementFee: string
    openedAt: string
    franchiseeName: string
    phone: string
    regionalManager: string
    supervisor: string
    supervisorUser: string
    remark: string
    scenario: 'star' | 'normal' | 'rectifying' | 'alert' | 'prep_early' | 'prep_mid' | 'prep_late' | 'abnormal' | 'closed'
  }

  const stores200: BulkStoreInfo[] = []
  const usedNames = new Set<string>()

  // 200 家门店场景配比：
  // 0..104   (105 家) 营业中：35 标杆高分店 + 40 正常达标店 + 20 待整改店 + 10 预警低分店
  // 105..169 (65 家)  筹备中：均匀覆盖 S1–S7（招商/营建/客服/培训/区域/系统运维/线上）
  // 170..187 (18 家)  异常：食安红线/QSC 预警/证照卡点/订货异常/亏损预警
  // 188..199 (12 家)  闭店：S10 解约退店 / S11 归档复盘
  const PREP_STAGES: Array<{ stage: string; dept: string; scenario: 'prep_early' | 'prep_mid' | 'prep_late'; remark: string }> = [
    { stage: 's1', dept: 'zhaoshang', scenario: 'prep_early', remark: '招商线索初筛跟进中' },
    { stage: 's2', dept: 'zhaoshang', scenario: 'prep_early', remark: '加盟商资质与资金评估中' },
    { stage: 's3', dept: 'zhaoshang', scenario: 'prep_early', remark: '核心商圈点位落位评审中' },
    { stage: 's4', dept: 'zhaoshang', scenario: 'prep_early', remark: '特许经营合同签约审批中' },
    { stage: 's5', dept: 'yingjian', scenario: 'prep_mid', remark: '营建平面图与施工图深化中' },
    { stage: 's5', dept: 'kefu', scenario: 'prep_mid', remark: '客服建群统筹证照与首批物料' },
    { stage: 's6', dept: 'peixun', scenario: 'prep_mid', remark: '店长与核心店员带训实操考核中' },
    { stage: 's7', dept: 'quyu', scenario: 'prep_late', remark: '督导驻店开业前验收与试营业筹备' },
    { stage: 's7', dept: 'yunnan-sysops', scenario: 'prep_late', remark: '收银与订货系统账号开通联调中' },
    { stage: 's7', dept: 'yunnan-online', scenario: 'prep_late', remark: '美团/抖音团购建档与投流准备中' }
  ]

  const ABNORMAL_REMARKS = [
    'QSC 巡检低于 70 分，限期 48 小时整改复查',
    '效期管理抽查不合规，已触发强制复训',
    '连续 2 周订货量环比下滑超 35%，待督导诊断',
    '美团/大众点评近 7 日差评率偏高，合规部重点盯防',
    '食品经营许可证续期临近逾期，客服加急跟进',
    '高租金低坪效亏损预警，待区域经理驻店帮扶'
  ]

  for (let i = 0; i < 200; i++) {
    const citySpec = CITIES[i % CITIES.length]!
    const district = citySpec.districts[Math.floor(i / CITIES.length) % citySpec.districts.length]!
    const mall = MALL_NAMES[(i * 7 + Math.floor(i / 5)) % MALL_NAMES.length]!
    const cityShort = citySpec.city.replace(/(市|白族自治州)$/, '')
    let baseName = `${cityShort}${district.replace(/(区|县|街道)$/, '')}${mall}店`
    if (usedNames.has(baseName)) {
      baseName = `${cityShort}${mall}${String((i % 9) + 2)}号店`
    }
    usedNames.add(baseName)

    const id = `st-bulk-${String(i + 1).padStart(3, '0')}`
    const code = `MD-${String(1001 + i)}`
    const { manager, supervisor, supervisorUser } = findManagerForProvince(citySpec.province)
    const franchiseeGender: 'male' | 'female' = i % 3 === 0 ? 'female' : 'male'
    const franchiseeName = makePersonName(franchiseeGender, i + 100)
    const phone = `139${String(10000001 + i)}`
    const lat = Number((citySpec.lat + (rng() - 0.5) * 0.14).toFixed(5))
    const lng = Number((citySpec.lng + (rng() - 0.5) * 0.14).toFixed(5))
    const floorTag = `${pick(['B1', '1F', '2F', '3F'])}-${randInt(101, 328)}`
    const address = `${citySpec.city}${district}${mall} ${floorTag}`
    const checkInAddress = `${citySpec.city}${district}${mall}`
    const cooperationMode: '单店' | '代理' = i % 5 === 0 ? '代理' : '单店'
    const menuPricing = citySpec.tier === '一线' ? '新一线' : citySpec.tier === '新一线' ? '新一线' : citySpec.tier === '二线' ? '新二线' : '新三线'

    let status: BulkStoreInfo['status']
    let dept: string
    let currentStage: string
    let openedAt: string
    let remark: string
    let scenario: BulkStoreInfo['scenario']

    if (i < 105) {
      status = '营业中'
      dept = i % 4 === 0 ? 'compliance' : 'quyu'
      currentStage = i < 20 ? 's8' : i < 85 ? 's9' : i < 98 ? 's10' : 's11'
      openedAt = fmtDate(-randInt(15, 420))
      if (i < 35) {
        scenario = 'star'
        remark = '标杆高分营业门店，QSC 与外卖评分均居区域前列'
      } else if (i < 75) {
        scenario = 'normal'
        remark = '常规稳定营业门店，月度巡检达标'
      } else if (i < 95) {
        scenario = 'rectifying'
        remark = '巡检发现卫生/效期细节待整改，督导跟进复核中'
      } else {
        scenario = 'alert'
        remark = '近期巡检评分偏低，已派发整改单与复训任务'
      }
    } else if (i < 170) {
      const prep = PREP_STAGES[(i - 105) % PREP_STAGES.length]!
      status = '筹备中'
      dept = prep.dept
      currentStage = prep.stage
      scenario = prep.scenario
      openedAt = fmtDate(randInt(10, 95))
      remark = prep.remark
    } else if (i < 188) {
      status = '异常'
      dept = i % 2 === 0 ? 'compliance' : 'quyu'
      currentStage = i % 3 === 0 ? 's8' : 's9'
      scenario = 'abnormal'
      openedAt = fmtDate(-randInt(30, 300))
      remark = ABNORMAL_REMARKS[(i - 170) % ABNORMAL_REMARKS.length]!
    } else {
      status = '闭店'
      dept = i % 2 === 0 ? 'zhaoshang' : 'yunnan-sysops'
      currentStage = i % 2 === 0 ? 's10' : 's11'
      scenario = 'closed'
      openedAt = fmtDate(-randInt(360, 720))
      remark = i % 2 === 0 ? '租约到期闭店解约，保证金清算中' : '闭店全平台下线解绑与复盘归档完成'
    }

    stores200.push({
      id,
      code,
      name: baseName,
      status,
      dept,
      currentStage,
      province: citySpec.province,
      city: citySpec.city,
      district,
      address,
      checkInAddress,
      lat,
      lng,
      warehouse: citySpec.warehouse,
      cooperationMode,
      cityTier: citySpec.tier,
      menuPricing,
      marketingActivity: pick(MARKETING_ACTIVITIES),
      managementFee: cooperationMode === '代理' ? '2.5%' : '3%',
      openedAt,
      franchiseeName,
      phone,
      regionalManager: manager,
      supervisor,
      supervisorUser,
      remark,
      scenario
    })
  }

  // 批量 upsert 200 家门店到 PostgreSQL
  const frontendStoreRecords: Array<Record<string, unknown>> = []
  for (let i = 0; i < stores200.length; i++) {
    const s = stores200[i]!
    const signDate = fmtDate(-randInt(60, 500))
    const storeArea = `${randInt(28, 120)}㎡`
    const rent = `${randInt(8, 45)}k/月`
    const bizCircleType = pick(BIZ_CIRCLE_TYPES)
    const extraJson = {
      cooperationMode: s.cooperationMode,
      cityTier: s.cityTier,
      menuPricing: s.menuPricing,
      marketingActivity: s.marketingActivity,
      managementFee: s.managementFee,
      remark: s.remark,
      checkInAddress: s.checkInAddress,
      lat: s.lat,
      lng: s.lng,
      checkInRadius: 1000,
      signDate,
      coopTerm: '3年',
      contractAmount: s.cooperationMode === '代理' ? '18.8万' : '6.8万',
      deposit: '2万',
      storeArea,
      rent,
      bizCircleType,
      bizManager: s.supervisor
    }

    await prisma.store.upsert({
      where: { id: s.id },
      update: {
        name: s.name,
        status: s.status,
        dept: s.dept,
        currentStage: s.currentStage,
        province: s.province,
        city: s.city,
        district: s.district,
        address: s.address,
        warehouse: s.warehouse,
        regionalManager: s.regionalManager,
        franchiseeName: s.franchiseeName,
        phone: s.phone,
        openedAt: s.openedAt,
        extraJson,
        deletedAt: null
      },
      create: {
        id: s.id,
        code: s.code,
        name: s.name,
        status: s.status,
        dept: s.dept,
        currentStage: s.currentStage,
        province: s.province,
        city: s.city,
        district: s.district,
        address: s.address,
        warehouse: s.warehouse,
        regionalManager: s.regionalManager,
        franchiseeName: s.franchiseeName,
        phone: s.phone,
        openedAt: s.openedAt,
        pinned: i < 5,
        pinnedAt: i < 5 ? new Date() : null,
        extraJson
      }
    })

    frontendStoreRecords.push({
      id: s.id,
      code: s.code,
      name: s.name,
      status: s.status,
      dept: s.dept,
      currentStage: s.currentStage,
      province: s.province,
      city: s.city,
      district: s.district,
      address: s.address,
      warehouse: s.warehouse,
      regionalManager: s.regionalManager,
      franchiseeName: s.franchiseeName,
      phone: s.phone,
      openedAt: s.openedAt,
      pinned: i < 5,
      ...extraJson
    })
  }

  // 合并写入 app_kv_states['bonbon:stores-directory:v2']
  const existingStoresKv = await prisma.appKvState.findUnique({ where: { key: 'bonbon:stores-directory:v2' } })
  const existingStoreList: Array<Record<string, unknown>> = existingStoresKv
    ? (JSON.parse(existingStoresKv.value) as Array<Record<string, unknown>>)
    : []
  const storeKvMap = new Map<string, Record<string, unknown>>()
  for (const item of existingStoreList) {
    if (typeof item.id === 'string') storeKvMap.set(item.id, item)
  }
  for (const rec of frontendStoreRecords) {
    storeKvMap.set(rec.id as string, rec)
  }
  await prisma.appKvState.upsert({
    where: { key: 'bonbon:stores-directory:v2' },
    create: { key: 'bonbon:stores-directory:v2', value: JSON.stringify(Array.from(storeKvMap.values())) },
    update: { value: JSON.stringify(Array.from(storeKvMap.values())) }
  })

  console.log(`[seed-bulk] ✓ 200 家全国门店已写入（当前总计 ${storeKvMap.size} 家门店）`)

  /* --------------------------------------------------------------------------
   * C. 为不同阶段门店补充任务记录、招商流转、客服建档、选址评审、培训甘特排期
   * ------------------------------------------------------------------------ */
  const STAGE_TASKS = [
    { stageIdx: 1, taskId: 'zhaoshang:s1:L1', note: '完成线索首轮回访与意向确认' },
    { stageIdx: 2, taskId: 'zhaoshang:s2:L3', note: '资信与加盟预算评审通过' },
    { stageIdx: 3, taskId: 'zhaoshang:s3:L5', note: '商圈人流测算与点位落位确认' },
    { stageIdx: 4, taskId: 'zhaoshang:s4:L9A', note: '完成合同签署并移交客服部建群' },
    { stageIdx: 5, taskId: 'kefu:s5:1', note: '客服群已建立，推进营建出图与办证' },
    { stageIdx: 6, taskId: 'peixun:s6:1', note: '核心岗位带训排期与实操认证完成' },
    { stageIdx: 7, taskId: 'quyu:s7:1', note: '督导驻店完成开业前验收与试营业' }
  ]

  const taskRecordsToCreate: Prisma.StoreTaskRecordCreateManyInput[] = []
  for (let i = 0; i < 80; i++) {
    const s = stores200[i % stores200.length]!
    const stageNum = Number(s.currentStage.replace('s', '')) || 1
    for (const st of STAGE_TASKS) {
      if (st.stageIdx <= Math.min(stageNum, 7)) {
        taskRecordsToCreate.push({
          storeId: s.id,
          taskId: st.taskId,
          result: st.stageIdx === stageNum && s.status === '筹备中' ? 'pending' : 'pass',
          status: st.stageIdx === stageNum && s.status === '筹备中' ? 'doing' : 'done',
          executor: s.supervisor,
          completedAt: fmtDate(-randInt(1, 60)),
          note: st.note,
          checked: st.stageIdx < stageNum
        })
      }
    }
  }
  await prisma.storeTaskRecord.createMany({ data: taskRecordsToCreate, skipDuplicates: true })

  // 招商/客服客户流转（24 条）
  const handoffStatuses = ['draft', 'pending_leader_review', 'rejected', 'handed_over_kefu'] as const
  for (let i = 0; i < 24; i++) {
    const s = stores200[105 + i]!
    const st = handoffStatuses[i % handoffStatuses.length]!
    await prisma.pipelineCase.upsert({
      where: { id: `case-bulk-${String(i + 1).padStart(3, '0')}` },
      update: { deletedAt: null },
      create: {
        id: `case-bulk-${String(i + 1).padStart(3, '0')}`,
        dept: st === 'handed_over_kefu' ? 'kefu' : 'zhaoshang',
        title: `${s.name} · 意向合作流转`,
        assignee: st === 'handed_over_kefu' ? '李客服' : '张招商',
        handoffStatus: st,
        submittedBy: st !== 'draft' ? '张招商' : null,
        rejectReason: st === 'rejected' ? '点位租金占比偏高，请补充周边竞品测算后重提' : null,
        handedOverAt: st === 'handed_over_kefu' ? new Date() : null,
        handoffFrom: st === 'handed_over_kefu' ? 'zhaoshang' : null,
        currentTaskId: st === 'handed_over_kefu' ? 'kefu:s5:1' : 'zhaoshang:s3:L5',
        stepsJson: { 'zhaoshang:s1:L1': { a: s.franchiseeName, b: s.phone, c: s.city, note: s.remark } }
      }
    })
  }

  // 客服筹建任务（30 家）与门店建档（25 家）
  for (let i = 0; i < 30; i++) {
    const s = stores200[115 + i]!
    await prisma.kefuStoreTask.upsert({
      where: { storeId: s.id },
      update: {},
      create: {
        storeId: s.id,
        storeName: s.name,
        tasksJson: {
          designDone: i % 3 !== 0,
          firstOrderDone: i % 2 === 0,
          filingSubmitted: i % 4 !== 0,
          shippingDone: i % 5 === 0
        },
        note: s.remark,
        updatedBy: '李客服'
      }
    })
    if (i < 25) {
      await prisma.kefuStoreFiling.upsert({
        where: { storeId: s.id },
        update: {},
        create: {
          storeId: s.id,
          storeName: s.name,
          status: i % 3 === 0 ? 'draft' : 'submitted',
          dataJson: {
            businessPhone: s.phone,
            franchiseeName: s.franchiseeName,
            bankName: `招商银行${s.city}分行`,
            city: s.city
          },
          submittedBy: i % 3 === 0 ? null : '李客服',
          submittedAt: i % 3 === 0 ? null : new Date()
        }
      })
    }
  }

  // 选址评审（18 条）
  for (let i = 0; i < 18; i++) {
    const s = stores200[105 + i * 2]!
    await prisma.locationReview.upsert({
      where: { id: `loc-bulk-${String(i + 1).padStart(3, '0')}` },
      update: {},
      create: {
        id: `loc-bulk-${String(i + 1).padStart(3, '0')}`,
        mallName: s.checkInAddress,
        address: s.address,
        province: s.province,
        city: s.city,
        lng: s.lng,
        lat: s.lat,
        submitter: '张招商',
        supervisor: s.supervisor,
        remark: `日均客流约 ${randInt(1800, 9500)} 人次，竞品茶饮 ${randInt(2, 6)} 家`,
        status: i % 2 === 0 ? 'pending' : 'reviewed'
      }
    })
  }

  // 培训排期泳道（4 个新增带训中心）与 30 条排期
  const laneSpecs = [
    { id: 'lane-bulk-sh', name: '上海静安带训中心', tone: 'sky', managerName: '吴华东', sortOrder: 2 },
    { id: 'lane-bulk-cd', name: '成都春熙带训中心', tone: 'amber', managerName: '郑华西', sortOrder: 3 },
    { id: 'lane-bulk-km', name: '昆明南屏带训中心', tone: 'emerald', managerName: '郑华西', sortOrder: 4 },
    { id: 'lane-bulk-bj', name: '北京朝阳带训中心', tone: 'rose', managerName: '郑华西', sortOrder: 5 }
  ]
  for (const ln of laneSpecs) {
    await prisma.ganttLane.upsert({
      where: { id: ln.id },
      update: {},
      create: { id: ln.id, board: 'peixun', name: ln.name, capacity: 5, tone: ln.tone, managerName: ln.managerName, sortOrder: ln.sortOrder }
    })
  }
  const allLaneIds = ['lane-seed-gz', ...laneSpecs.map((l) => l.id)]
  const taskKinds = ['opening', 'inspection', 'teaching'] as const
  for (let i = 0; i < 30; i++) {
    const s = stores200[110 + i]!
    const startOff = randInt(-10, 25)
    await prisma.ganttSchedule.upsert({
      where: { id: `sched-bulk-${String(i + 1).padStart(3, '0')}` },
      update: {},
      create: {
        id: `sched-bulk-${String(i + 1).padStart(3, '0')}`,
        board: 'peixun',
        laneId: allLaneIds[i % allLaneIds.length]!,
        storeId: s.id,
        storeName: s.name,
        title: `${s.name} · ${i % 3 === 0 ? '开业前集中带训' : i % 3 === 1 ? '新店驻店辅导' : 'QSC 复训考核'}`,
        startDate: fmtDate(startOff),
        endDate: fmtDate(startOff + randInt(5, 10)),
        tone: pick(['violet', 'sky', 'amber', 'emerald']),
        taskKind: taskKinds[i % 3]!,
        assigneesJson: [s.franchiseeName, makePersonName(i % 2 === 0 ? 'female' : 'male', 500 + i)],
        completed: startOff < -5
      }
    })
  }

  console.log('[seed-bulk] ✓ 阶段任务、流转、客服建档、选址评审、培训排期已写入')

  /* --------------------------------------------------------------------------
   * D. 生成 160 名不同门店的学员账号 & 140 条培训任务
   * ------------------------------------------------------------------------ */
  const staffAccountsFrontend: Array<Record<string, unknown>> = []
  const assignmentsFrontend: Array<Record<string, unknown>> = []
  const staffRoles = ['加盟商', '店长', '店员'] as const

  let staffSeq = 0
  // 分布在 90 家不同门店（覆盖营业中/筹备中/异常）
  for (let sIdx = 0; sIdx < 90; sIdx++) {
    const s = stores200[sIdx * 2]! // 均匀抽样 90 家不同门店
    const countForStore = sIdx < 70 ? 2 : 1 // 70*2 + 20*1 = 160 名学员
    for (let k = 0; k < countForStore; k++) {
      staffSeq++
      const staffId = `staff-bulk-${String(staffSeq).padStart(3, '0')}`
      const role = k === 0 ? (sIdx % 3 === 0 ? '加盟商' : '店长') : '店员'
      const gender: 'male' | 'female' = (staffSeq + k) % 2 === 0 ? 'female' : 'male'
      const name = role === '加盟商' ? s.franchiseeName : makePersonName(gender, 300 + staffSeq)
      const phone = `137${String(20000001 + staffSeq)}`
      const status: 'active' | 'pending' | 'disabled' =
        staffSeq % 15 === 0 ? 'disabled' : staffSeq % 10 === 0 ? 'pending' : 'active'
      const region = `${s.province} · ${s.city}`
      const createdAtStr = fmtDateTime(-randInt(5, 120))

      await prisma.storeStaffAccount.upsert({
        where: { phone },
        update: {
          storeId: s.id,
          storeName: s.name,
          region,
          name,
          role,
          status,
          canViewSop: status !== 'disabled'
        },
        create: {
          id: staffId,
          storeId: s.id,
          storeName: s.name,
          region,
          name,
          phone,
          role,
          status,
          canViewSop: status !== 'disabled',
          createdBy: '李客服'
        }
      })

      staffAccountsFrontend.push({
        id: staffId,
        storeId: s.id,
        storeName: s.name,
        region,
        name,
        phone,
        role,
        accountType: 'store',
        status,
        canViewSop: status !== 'disabled',
        createdBy: '李客服',
        createdAt: createdAtStr
      })

      // 为前 140 名学员分配培训任务
      if (staffSeq <= 140) {
        const course = COURSE_LIST[staffSeq % COURSE_LIST.length]!
        const assignId = `trn-bulk-${String(staffSeq).padStart(3, '0')}`
        const isRetrain = s.scenario === 'alert' || s.scenario === 'abnormal' || s.scenario === 'rectifying'
        let aStatus: 'passed' | 'learning' | 'not_started' | 'failed'
        let progressPct: number
        let examScore: number | undefined
        if (staffSeq % 12 === 0) {
          aStatus = 'failed'
          progressPct = 100
          examScore = randInt(52, 74)
        } else if (staffSeq % 5 === 0) {
          aStatus = 'not_started'
          progressPct = 0
        } else if (staffSeq % 3 === 0) {
          aStatus = 'learning'
          progressPct = randInt(25, 85)
        } else {
          aStatus = 'passed'
          progressPct = 100
          examScore = randInt(82, 100)
        }
        const dueDate = fmtDate(randInt(-5, 20))
        const dbStatus = aStatus === 'passed' ? 'completed' : aStatus === 'learning' ? 'in_progress' : 'pending'

        await prisma.trainingAssignment.upsert({
          where: { id: assignId },
          update: {
            status: dbStatus,
            score: examScore ?? null,
            progressPct
          },
          create: {
            id: assignId,
            storeId: s.id,
            storeName: s.name,
            title: course.title,
            courseId: course.id,
            assigneeName: name,
            status: dbStatus,
            score: examScore ?? null,
            progressPct,
            dueDate
          }
        })

        assignmentsFrontend.push({
          id: assignId,
          storeId: s.id,
          storeName: s.name,
          traineeName: name,
          traineeRole: role,
          courseId: course.id,
          courseTitle: course.title,
          source: isRetrain ? 'inspection_retrain' : 'plan',
          dueDate,
          progressPct,
          completedChapterIds: progressPct === 100 ? ['ch-1', 'ch-2', 'ch-3'] : progressPct > 0 ? ['ch-1'] : [],
          status: aStatus,
          ...(examScore !== undefined ? { examScore } : {}),
          ...(aStatus === 'passed' ? { certifiedAt: fmtDateTime(-randInt(1, 30)) } : {})
        })
      }
    }
  }

  console.log(`[seed-bulk] ✓ ${staffSeq} 名不同门店学员与 ${assignmentsFrontend.length} 条培训任务已写入`)

  /* --------------------------------------------------------------------------
   * E. 生成 180 条巡检报告（线下巡检、开业五阶段、线上巡检、门店自检）+ 巡检分数 & 整改单
   * ------------------------------------------------------------------------ */
  const patrolReportsFrontend: Array<Record<string, unknown>> = []
  const inspectionsFrontend: Array<Record<string, unknown>> = []
  const rectificationsFrontend: Array<Record<string, unknown>> = []
  const storeSpotsFrontend: Array<Record<string, unknown>> = []

  const OPENING_DAYS = [
    { key: 'pre', label: '开业前审' },
    { key: 'day1', label: '开业第1天' },
    { key: 'day2', label: '开业第2天' },
    { key: 'day3', label: '开业第3天' },
    { key: 'wrap', label: '开业总结' }
  ] as const

  let patrolSeq = 0
  let rectSeq = 0

  // 1) 为全部营业中（105）+ 异常（18）门店生成线下督导巡检报告（123 条）与巡检分数
  const operatingStores = stores200.filter((s) => s.status === '营业中' || s.status === '异常')
  for (let i = 0; i < operatingStores.length; i++) {
    const s = operatingStores[i]!
    patrolSeq++
    const reportId = `patrol-bulk-${String(patrolSeq).padStart(3, '0')}`
    const dayOffset = -randInt(0, 45)
    const patrolDate = fmtDate(dayOffset)
    const submittedAt = fmtDateTime(dayOffset, randInt(10, 19))

    let score: number
    let summary: string
    let issues = ''
    let opportunities = '高峰期动线可进一步优化，推荐加推会员复购券'
    let dbStatus: 'submitted' | 'rectified' = 'submitted'

    if (s.scenario === 'star') {
      score = randInt(92, 100)
      summary = 'QSC 各项指标表现优异，茶底效期规范，吧台整洁，服务热情高效。'
    } else if (s.scenario === 'normal') {
      score = randInt(82, 91)
      summary = '门店运营整体达标，个别小料台细节提醒当场改善。'
      issues = '晚高峰制冰机周边水渍清理略滞后'
    } else if (s.scenario === 'rectifying') {
      score = randInt(72, 81)
      summary = '发现效期标签与操作台清洁存在疏漏，已开具限期整改单。'
      issues = '早班茶底效期卡漏填结束时间；糖浆瓶口有残留未及时擦拭'
      dbStatus = i % 2 === 0 ? 'rectified' : 'submitted'
    } else {
      score = randInt(56, 71)
      summary = '触及食安与卫生红线扣分项，要求 48 小时内整改复检并安排全员复训。'
      issues = '冷藏柜温度记录缺失；制冰机冰铲放置不规范；健康证过期未及时更新'
    }

    const checklist = QSC_ITEMS.map((item, idx) => {
      const passed = score >= 90 ? true : score >= 80 ? idx !== 4 : score >= 70 ? idx !== 0 && idx !== 4 : idx % 2 === 0
      return {
        id: item.id,
        group: item.category,
        title: item.title,
        passed,
        note: passed ? '' : '现场复核不达标，已拍照留存并下发整改'
      }
    })

    const frontendReport = {
      id: reportId,
      category: 'offline',
      storeId: s.id,
      storeName: s.name,
      region: `${s.province} · ${s.city}`,
      inspectorName: s.supervisor,
      inspectorUsername: s.supervisorUser,
      patrolDate,
      submittedAt,
      checkInType: 'gps',
      checkInAt: fmtDateTime(dayOffset, 9, randInt(10, 50)),
      checkInAddress: s.checkInAddress,
      score,
      summary,
      opportunities,
      issues,
      checklist,
      isSelfCheck: false,
      photos: []
    }
    patrolReportsFrontend.push(frontendReport)

    await prisma.patrolReport.upsert({
      where: { id: reportId },
      update: { score, status: dbStatus, summary, payloadJson: frontendReport },
      create: {
        id: reportId,
        category: 'offline',
        storeId: s.id,
        storeName: s.name,
        inspectorName: s.supervisor,
        inspectorUser: s.supervisorUser,
        score,
        status: dbStatus,
        summary,
        payloadJson: frontendReport
      }
    })

    // 同步生成 StoreSpot + InspectionRecord + RectificationOrder（供巡店培训台账展示）
    const spotStatus: 'normal' | 'rectifying' | 'alert' =
      score >= 82 ? 'normal' : score >= 72 ? 'rectifying' : 'alert'
    const staffTotal = randInt(4, 9)
    const certCount = spotStatus === 'normal' ? staffTotal : Math.max(2, staffTotal - randInt(1, 3))

    storeSpotsFrontend.push({
      id: s.id,
      name: s.name,
      province: s.province,
      city: s.city,
      address: s.address,
      lat: s.lat,
      lng: s.lng,
      supervisor: s.supervisor,
      managerName: s.franchiseeName,
      status: spotStatus,
      lastScore: score,
      lastInspectedAt: submittedAt,
      certifiedCount: certCount,
      staffCount: staffTotal
    })

    if (i < 123) {
      const insId = `ins-bulk-${String(i + 1).padStart(3, '0')}`
      const items = QSC_ITEMS.map((q, idx) => {
        const passed = checklist[idx]!.passed
        return {
          itemId: q.id,
          category: q.category,
          title: q.title,
          weight: q.weight,
          score: passed ? q.weight : Math.floor(q.weight * 0.4),
          passed,
          note: passed ? undefined : '巡检不达标需整改',
          linkedCourseId: q.courseId
        }
      })

      inspectionsFrontend.push({
        id: insId,
        storeId: s.id,
        storeName: s.name,
        inspectorName: s.supervisor,
        inspectedAt: submittedAt,
        checkInAt: frontendReport.checkInAt,
        checkOutAt: submittedAt,
        checkInMode: 'gps',
        checkInLat: s.lat,
        checkInLng: s.lng,
        checkInAddress: s.checkInAddress,
        totalScore: score,
        status: spotStatus === 'normal' ? 'completed' : 'rectifying',
        items,
        summary
      })

      if (score < 82 && rectSeq < 35) {
        rectSeq++
        const rectStatuses = ['pending_store', 'pending_review', 'approved', 'rejected'] as const
        const rStatus = rectStatuses[rectSeq % rectStatuses.length]!
        const failedItem = items.find((it) => !it.passed) ?? items[0]!
        rectificationsFrontend.push({
          id: `rec-bulk-${String(rectSeq).padStart(3, '0')}`,
          inspectionId: insId,
          storeId: s.id,
          storeName: s.name,
          itemTitle: failedItem.title,
          category: failedItem.category,
          issueDesc: issues || '现场抽检不达标，请限期整改并上传佐证照片',
          deadline: fmtDate(dayOffset + 3),
          status: rStatus,
          ...(rStatus !== 'pending_store' ? { storeReply: '已完成全员培训与现场清洁整改，附前后对比照。' } : {}),
          linkedCourseId: failedItem.linkedCourseId,
          createdAt: submittedAt
        })
      }
    }
  }

  // 2) 生成 25 条开业五阶段报告（opening，分布在开业筹备与近期开业门店）
  for (let i = 0; i < 25; i++) {
    const s = stores200[145 + (i % 25)]!
    patrolSeq++
    const reportId = `patrol-bulk-${String(patrolSeq).padStart(3, '0')}`
    const dayMeta = OPENING_DAYS[i % OPENING_DAYS.length]!
    const dayOffset = -randInt(1, 20)
    const score = randInt(80, 99)
    const frontendReport = {
      id: reportId,
      category: 'opening',
      storeId: s.id,
      storeName: s.name,
      region: `${s.province} · ${s.city}`,
      inspectorName: s.supervisor,
      inspectorUsername: s.supervisorUser,
      patrolDate: fmtDate(dayOffset),
      submittedAt: fmtDateTime(dayOffset),
      checkInType: 'gps',
      checkInAt: fmtDateTime(dayOffset, 9, 15),
      checkInAddress: s.checkInAddress,
      score,
      summary: `${dayMeta.label}执行顺畅，物料备货与人员排班均已到位。`,
      openingData: {
        day: dayMeta.key,
        dayLabel: dayMeta.label,
        fillDate: fmtDate(dayOffset),
        basicItems: [{ id: 'b1', title: '设备调试与电力负荷复核', checked: true, text: '正常' }],
        materialItems: [{ id: 'm1', title: '首批原料与包材入库清点', checked: true, text: '齐全' }],
        noticeItems: [{ id: 'n1', title: '开业营销物料与价签核对', checked: true, text: '已张贴' }],
        planText: '次日重点盯防午晚高峰出杯速度与团购核销流程',
        daySummary: `${dayMeta.label}整体达成预期目标`,
        photos: []
      },
      isSelfCheck: false,
      photos: []
    }
    patrolReportsFrontend.push(frontendReport)

    await prisma.patrolReport.upsert({
      where: { id: reportId },
      update: { score, payloadJson: frontendReport },
      create: {
        id: reportId,
        category: 'opening',
        storeId: s.id,
        storeName: s.name,
        inspectorName: s.supervisor,
        inspectorUser: s.supervisorUser,
        score,
        status: 'submitted',
        summary: frontendReport.summary,
        payloadJson: frontendReport
      }
    })
  }

  // 3) 生成 16 条线上巡检（online）+ 16 条门店自检（isSelfCheck: true）=> 合计 123 + 25 + 32 = 180 条
  for (let i = 0; i < 32; i++) {
    const s = stores200[i * 3]!
    patrolSeq++
    const reportId = `patrol-bulk-${String(patrolSeq).padStart(3, '0')}`
    const isSelf = i >= 16
    const dayOffset = -randInt(0, 25)
    const score = isSelf ? randInt(78, 99) : randInt(68, 98)
    const frontendReport = {
      id: reportId,
      category: isSelf ? 'offline' : 'online',
      storeId: s.id,
      storeName: s.name,
      region: isSelf ? '门店自检' : `${s.province} · ${s.city}`,
      inspectorName: isSelf ? `${s.franchiseeName}（店长自检）` : '合规巡查员',
      inspectorUsername: isSelf ? undefined : 'hg_team_01',
      patrolDate: fmtDate(dayOffset),
      submittedAt: fmtDateTime(dayOffset),
      checkInType: isSelf ? 'none_required' : 'none_required',
      score,
      summary: isSelf
        ? '门店每日闭店前 QSC 与食安效期自查已上传。'
        : '线上外卖评分、差评回复率及监控画面抽查完成。',
      issues: score < 80 ? '外卖差评回复超时，建议 2 小时内跟进安抚' : '',
      isSelfCheck: isSelf,
      photos: []
    }
    patrolReportsFrontend.push(frontendReport)

    await prisma.patrolReport.upsert({
      where: { id: reportId },
      update: { score, payloadJson: frontendReport },
      create: {
        id: reportId,
        category: frontendReport.category,
        storeId: s.id,
        storeName: s.name,
        inspectorName: frontendReport.inspectorName,
        inspectorUser: frontendReport.inspectorUsername ?? '',
        score,
        status: 'submitted',
        summary: frontendReport.summary,
        payloadJson: frontendReport
      }
    })
  }

  // 写入 app_kv_states['bonbon:patrol-reports:v1']
  await prisma.appKvState.upsert({
    where: { key: 'bonbon:patrol-reports:v1' },
    create: { key: 'bonbon:patrol-reports:v1', value: JSON.stringify(patrolReportsFrontend) },
    update: { value: JSON.stringify(patrolReportsFrontend) }
  })

  // 写入 app_kv_states['bonbon.inspection-training.v1']
  const inspectionTrainingPayload = {
    stores: storeSpotsFrontend,
    inspections: inspectionsFrontend,
    rectifications: rectificationsFrontend,
    assignments: assignmentsFrontend,
    staffAccounts: staffAccountsFrontend
  }
  await prisma.appKvState.upsert({
    where: { key: 'bonbon.inspection-training.v1' },
    create: { key: 'bonbon.inspection-training.v1', value: JSON.stringify(inspectionTrainingPayload) },
    update: { value: JSON.stringify(inspectionTrainingPayload) }
  })

  console.log(
    `[seed-bulk] ✓ ${patrolSeq} 条巡检报告（线下/开业/线上/门店自检）、${inspectionsFrontend.length} 条 QSC 评分记录、${rectificationsFrontend.length} 条整改单已写入`
  )
  console.log('[seed-bulk] 全部批量业务数据生成完毕！')
}

main()
  .catch((err) => {
    console.error('[seed-bulk] Failed:', err)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })

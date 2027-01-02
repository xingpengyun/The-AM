/*
 * 本地账号与登录态（纯前端）
 * ------------------------------------------------------------------
 * 安全边界：账号、salt、哈希与 token 全部存在浏览器本地，用户可自行
 * 修改 localStorage 绕过，因此这里**不能**当作生产环境鉴权使用，只适合
 * 演示与内部试用。
 *
 * 三级权限模型：
 *   1. 原始管理员（role: 'admin'，唯一初始管理员）：
 *      拥有全局视野与全部任务权限，可任命 / 撤销部门管理员，管理全部门成员。
 *   2. 部门管理员（role: 'dept_admin'，由原始管理员任命）：
 *      仅可见并进入本人所管辖部门，仅可管理本部门普通成员及其任务流程（L 节点）权限。
 *   3. 部门成员（role: 'staff'）：
 *      仅可见并进入本人所属部门；部门内仅被授权的 taskIds 可正常操作，其余节点置灰锁定。
 */

import { normalizeProvinceName } from '@/data/china-regions'
import { recordOperationLog } from '@/data/operation-logs'
import { defaultDepartmentKey, departmentByKey, isDepartmentKey } from '@/data/org'
import {
  findStoreStaffByPhone,
  listActiveSopStaffAccounts,
  syncStoreStaffPasswordByPhone,
  updateStoreStaffPassword,
  verifyStoreStaffPassword
} from '@/data/inspection-training'
import { standardTasks } from '@/data/tasks'
import { backendRequest, loginBackend, setStoredBackendToken } from '@/services/backendClient'
import type { AppModuleKey, DepartmentKey, StoreStaffAccount } from '@/types/domain'

const ACCOUNT_KEY = 'bonbon.accounts.v1'
const ACCOUNTS_CHANGED_EVENT = 'bonbon:accounts-changed'
const SESSION_KEY = 'bonbon.session.v1'
const GUARD_KEY = 'bonbon.login-guard.v1'

/* 历史自动播种的演示账号用户名，启动时自动清理（不影响真实创建的账号） */
const SEEDED_DEMO_USERNAMES = new Set([
  '13800138001',
  '13800138002',
  '13800138003',
  '13800138004',
  '13800138010',
  '13800138011',
  '13800138012',
  '13800138013',
  '13800138014',
  '13800138015',
  '13800138016'
])

/* PBKDF2 参数：迭代次数随记录存储；无 crypto.subtle 的局域网 HTTP 环境降级为 1000 次避免阻塞手机主线程 */
const DEFAULT_ITERATIONS =
  typeof crypto !== 'undefined' && Boolean(crypto.subtle) ? 150_000 : 1_000
const SALT_BYTES = 16
const KEY_BITS = 256

/* 登录失败策略：连续 5 次失败锁定 1 分钟 */
const MAX_FAILS = 5
const LOCK_MS = 60 * 1000

/* 会话有效期：勾选"记住我"7 天，否则 8 小时 */
const SESSION_TTL_MS = 8 * 60 * 60 * 1000
const SESSION_TTL_REMEMBER_MS = 7 * 24 * 60 * 60 * 1000

export const DEFAULT_USERNAME = 'admin'
export const DEFAULT_DISPLAY_NAME = '邢鹏昀'

/* 注册校验规则：手机号即账号，密码最短 6 位 */
export const PHONE_RE = /^1[3-9]\d{9}$/
export const MIN_PASSWORD_LENGTH = 6

export type AccountRole = 'admin' | 'dept_admin' | 'region_admin' | 'staff'
export type AccountPermission = 'pending' | 'active' | 'disabled'
export type Gender = 'male' | 'female'
export type QuyuRole = 'gm' | 'regional_manager' | 'supervisor'

export const QUYU_ROLE_LABELS: Record<QuyuRole, string> = {
  gm: '部门管理',
  regional_manager: '区域管理',
  supervisor: '区域督导'
}

/*
 * 初始密码刻意设为极短的 123，仅用于演示与内部试用：泄露风险极高，
 * 首次登录必须通过引导修改；生产环境不存在默认密码，账号由后端下发。
 */
export const DEFAULT_PASSWORD = '123'
export const DEMO_MEMBER_PASSWORD = '123456'

interface BuiltinTestAccountSpec {
  username: string
  displayName: string
  role: 'dept_admin' | 'region_admin' | 'staff'
  department: DepartmentKey
  gender: Gender
  quyuRole?: QuyuRole
  managerUsername?: string
  managedProvinces?: string[]
}

/* 内置各部门固定测试账号（共 28 个，统一密码 123456，覆盖 9 个部门：每部门 1 部门管理 + 至少 2 名一线员工 + 区域管理） */
export const BUILTIN_TEST_ACCOUNTS: ReadonlyArray<BuiltinTestAccountSpec> = [
  // 1. 招商中心（1 管理 + 2 员工）
  { username: 'zs_mgr', displayName: '陈招商', role: 'dept_admin', department: 'zhaoshang', gender: 'male' },
  { username: 'zs_01', displayName: '林拓客', role: 'staff', department: 'zhaoshang', gender: 'female' },
  { username: 'zs_02', displayName: '谢拓展', role: 'staff', department: 'zhaoshang', gender: 'male' },
  // 2. 营建空间设计部（1 管理 + 2 员工）
  { username: 'yj_mgr', displayName: '周营建', role: 'dept_admin', department: 'yingjian', gender: 'male' },
  { username: 'yj_01', displayName: '吴空间', role: 'staff', department: 'yingjian', gender: 'female' },
  { username: 'yj_02', displayName: '唐施工', role: 'staff', department: 'yingjian', gender: 'male' },
  // 3. 总部市场部（1 管理 + 2 员工）
  { username: 'sc_mgr', displayName: '郑市场', role: 'dept_admin', department: 'shichang', gender: 'female' },
  { username: 'sc_01', displayName: '王品牌', role: 'staff', department: 'shichang', gender: 'male' },
  { username: 'sc_02', displayName: '黄策划', role: 'staff', department: 'shichang', gender: 'female' },
  // 4. 运营中心客服部（1 管理 + 2 员工）
  { username: 'kf_mgr', displayName: '孙客服', role: 'dept_admin', department: 'kefu', gender: 'female' },
  { username: 'kf_01', displayName: '赵建群', role: 'staff', department: 'kefu', gender: 'female' },
  { username: 'kf_02', displayName: '徐跟进', role: 'staff', department: 'kefu', gender: 'male' },
  // 5. 运营中心培训部（1 管理 + 2 员工）
  { username: 'px_mgr', displayName: '钱培训', role: 'dept_admin', department: 'peixun', gender: 'female' },
  { username: 'px_01', displayName: '冯讲师', role: 'staff', department: 'peixun', gender: 'male' },
  { username: 'px_02', displayName: '宋助教', role: 'staff', department: 'peixun', gender: 'female' },
  // 6. 运营中心区域运营部（1 部门管理 + 1 区域管理 + 2 区域督导）
  {
    username: 'qy_mgr',
    displayName: '卫运营',
    role: 'dept_admin',
    department: 'quyu',
    gender: 'male',
    quyuRole: 'gm'
  },
  {
    username: 'qy_reg1',
    displayName: '沈区域',
    role: 'region_admin',
    department: 'quyu',
    gender: 'male',
    quyuRole: 'regional_manager',
    managedProvinces: ['云南省', '四川省']
  },
  {
    username: 'qy_sup1',
    displayName: '韩督导',
    role: 'staff',
    department: 'quyu',
    gender: 'male',
    quyuRole: 'supervisor',
    managerUsername: 'qy_reg1',
    managedProvinces: ['云南省', '四川省']
  },
  {
    username: 'qy_sup2',
    displayName: '杨督导',
    role: 'staff',
    department: 'quyu',
    gender: 'female',
    quyuRole: 'supervisor',
    managerUsername: 'qy_reg1',
    managedProvinces: ['云南省', '四川省']
  },
  // 区域运营部演示扩容：3 个大区（华东 / 华南 / 华西）× 各 10 名督导
  ...(
    [
      {
        managerUsername: 'qy_hd_mgr',
        managerName: '赵区域',
        provinces: ['上海市', '江苏省', '浙江省', '安徽省', '福建省'],
        supervisors: ['赵督导', '钱督导', '孙督导', '李督导', '陈督导', '林督导', '徐督导', '郑督导', '陆督导', '沈督导'],
        prefix: 'qy_hd'
      },
      {
        managerUsername: 'qy_hn_mgr',
        managerName: '周区域',
        provinces: ['广东省', '广西壮族自治区', '海南省', '湖南省', '湖北省'],
        supervisors: ['周督导', '蔡督导', '谢督导', '彭督导', '曾督导', '肖督导', '梁督导', '黄督导', '邓督导', '赖督导'],
        prefix: 'qy_hn'
      },
      {
        managerUsername: 'qy_hx_mgr',
        managerName: '吴区域',
        provinces: ['四川省', '重庆市', '云南省', '贵州省', '陕西省'],
        supervisors: ['吴督导', '唐督导', '胡督导', '姜督导', '郭督导', '马督导', '曹督导', '魏督导', '冯督导', '白督导'],
        prefix: 'qy_hx'
      }
    ] as const
  ).flatMap((region) => [
    {
      username: region.managerUsername,
      displayName: region.managerName,
      role: 'region_admin' as const,
      department: 'quyu' as const,
      gender: 'male' as const,
      quyuRole: 'regional_manager' as const,
      managedProvinces: [...region.provinces]
    },
    ...region.supervisors.map((name, idx) => ({
      username: `${region.prefix}_${String(idx + 1).padStart(2, '0')}`,
      displayName: name,
      role: 'staff' as const,
      department: 'quyu' as const,
      gender: idx % 2 === 0 ? ('male' as const) : ('female' as const),
      quyuRole: 'supervisor' as const,
      managerUsername: region.managerUsername,
      managedProvinces: [...region.provinces]
    }))
  ]),
  // 7. 云南线上运营部（1 管理 + 2 员工）
  { username: 'ol_mgr', displayName: '朱线上', role: 'dept_admin', department: 'yunnan-online', gender: 'male' },
  { username: 'ol_01', displayName: '秦投流', role: 'staff', department: 'yunnan-online', gender: 'female' },
  { username: 'ol_02', displayName: '高运营', role: 'staff', department: 'yunnan-online', gender: 'male' },
  // 8. 运营中心合规管理部（1 管理 + 2 员工）
  { username: 'hg_mgr', displayName: '何合规', role: 'dept_admin', department: 'compliance', gender: 'female' },
  { username: 'hg_01', displayName: '吕稽核', role: 'staff', department: 'compliance', gender: 'male' },
  { username: 'hg_02', displayName: '邓巡查', role: 'staff', department: 'compliance', gender: 'female' }
]

export interface StoredAccount {
  username: string
  displayName: string
  role: AccountRole
  salt: string
  hash: string
  iterations: number
  createdAt: string
  updatedAt: string
  /* 以下字段由自助注册或管理员创建写入；原始管理员账号可以没有 */
  phone?: string
  department?: DepartmentKey
  gender?: Gender
  permission?: AccountPermission
  /* 可查看 / 管辖部门；原始管理员缺省表示全部部门 */
  departments?: DepartmentKey[]
  /* 授权可操作的标准任务 ID 列表（如 zhaoshang:s1:L1）；部门成员未包含的任务置灰锁定 */
  taskIds?: string[]
  /* 独立开通的业务模块权限（督导巡店 / 加盟商培训，内外通用） */
  modules?: AppModuleKey[]
  /* 运营中心区域运营部三级职级（总经理 > 区域经理 > 区域督导） */
  quyuRole?: QuyuRole
  /* 区域督导直属的区域经理 username */
  managerUsername?: string
  /* 区域督导 / 区域经理负责的省份列表（标准省份全称） */
  managedProvinces?: string[]
}

/* 对外安全视图：不暴露 salt / hash */
export interface AccountSummary {
  username: string
  displayName: string
  role: AccountRole
  phone?: string
  department?: DepartmentKey
  gender?: Gender
  permission: AccountPermission
  departments?: DepartmentKey[]
  taskIds?: string[]
  modules: AppModuleKey[]
  quyuRole?: QuyuRole
  managerUsername?: string
  managedProvinces?: string[]
  createdAt: string
  updatedAt: string
}

export interface RegisterInput {
  name: string
  phone: string
  password: string
  department: DepartmentKey
  gender: Gender
}

export interface CreateMemberInput {
  name: string
  phone: string
  password: string
  department: DepartmentKey
  gender: Gender
  role?: 'dept_admin' | 'region_admin' | 'staff'
  taskIds?: string[]
  quyuRole?: QuyuRole
  managerUsername?: string
  managedProvinces?: string[]
}

export interface Session {
  token: string
  username: string
  displayName: string
  role: AccountRole
  issuedAt: number
  expiresAt: number
  remember: boolean
  department?: DepartmentKey
  /* 登录时同步的可查看/管辖部门；undefined 仅代表原始管理员（全部部门） */
  departments?: DepartmentKey[]
  /* 登录时同步的已授权任务节点 ID；部门成员按此判断节点是否置灰 */
  taskIds?: string[]
  /* 登录时同步的独立模块权限 */
  modules?: AppModuleKey[]
  /* 运营中心区域运营部三级职级 */
  quyuRole?: QuyuRole
  /* 区域督导直属区域经理 username */
  managerUsername?: string
  /* 是否为非本公司员工（加盟商/门店外部账号，权限在「加盟商管理」中开通） */
  isExternal?: boolean
  storeName?: string
  externalRole?: string
}

export class AuthError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AuthError'
  }
}

const validTaskIdSet = new Set(standardTasks.map((t) => t.id))
const taskDeptMap = new Map(standardTasks.map((t) => [t.id, t.dept]))

/* 仅管理员（原始管理员 / 部门管理员）可访问的任务节点，普通员工始终置灰禁点 */
export const ADMIN_ONLY_TASK_IDS = new Set<string>(['zhaoshang:s1:L1'])

export function isAdminOnlyTask(taskId: string): boolean {
  return ADMIN_ONLY_TASK_IDS.has(taskId)
}

const encoder = new TextEncoder()

function toBase64(bytes: Uint8Array): string {
  let bin = ''
  bytes.forEach((b) => {
    bin += String.fromCharCode(b)
  })
  return btoa(bin)
}

function randomToken(): string {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/* 纯 JS SHA-256 与 PBKDF2-HMAC-SHA256 降级：兼容手机局域网 HTTP 等无 crypto.subtle 的非安全上下文 */
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
])

function sha256Bytes(data: Uint8Array): Uint8Array {
  const bitLen = data.length * 8
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64
  const padded = new Uint8Array(paddedLen)
  padded.set(data)
  padded[data.length] = 0x80
  const view = new DataView(padded.buffer)
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false)
  view.setUint32(paddedLen - 4, bitLen >>> 0, false)

  let h0 = 0x6a09e667
  let h1 = 0xbb67ae85
  let h2 = 0x3c6ef372
  let h3 = 0xa54ff53a
  let h4 = 0x510e527f
  let h5 = 0x9b05688c
  let h6 = 0x1f83d9ab
  let h7 = 0x5be0cd19
  const w = new Uint32Array(64)

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false)
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3)
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10)
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0
    }
    let a = h0
    let b = h1
    let c = h2
    let d = h3
    let e = h4
    let f = h5
    let g = h6
    let h = h7
    for (let i = 0; i < 64; i += 1) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))
      const ch = (e & f) ^ (~e & g)
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const temp2 = (S0 + maj) >>> 0
      h = g
      g = f
      f = e
      e = (d + temp1) >>> 0
      d = c
      c = b
      b = a
      a = (temp1 + temp2) >>> 0
    }
    h0 = (h0 + a) >>> 0
    h1 = (h1 + b) >>> 0
    h2 = (h2 + c) >>> 0
    h3 = (h3 + d) >>> 0
    h4 = (h4 + e) >>> 0
    h5 = (h5 + f) >>> 0
    h6 = (h6 + g) >>> 0
    h7 = (h7 + h) >>> 0
  }

  const out = new Uint8Array(32)
  const outView = new DataView(out.buffer)
  outView.setUint32(0, h0, false)
  outView.setUint32(4, h1, false)
  outView.setUint32(8, h2, false)
  outView.setUint32(12, h3, false)
  outView.setUint32(16, h4, false)
  outView.setUint32(20, h5, false)
  outView.setUint32(24, h6, false)
  outView.setUint32(28, h7, false)
  return out
}

function hmacSha256(key: Uint8Array, message: Uint8Array): Uint8Array {
  const blockKey = new Uint8Array(64)
  if (key.length > 64) {
    blockKey.set(sha256Bytes(key))
  } else {
    blockKey.set(key)
  }
  const oPad = new Uint8Array(64 + 32)
  const iPad = new Uint8Array(64 + message.length)
  for (let i = 0; i < 64; i += 1) {
    oPad[i] = blockKey[i] ^ 0x5c
    iPad[i] = blockKey[i] ^ 0x36
  }
  iPad.set(message, 64)
  oPad.set(sha256Bytes(iPad), 64)
  return sha256Bytes(oPad)
}

async function pbkdf2Sha256Fallback(
  passwordBytes: Uint8Array,
  saltBytes: Uint8Array,
  iterations: number
): Promise<Uint8Array> {
  const saltBlock = new Uint8Array(saltBytes.length + 4)
  saltBlock.set(saltBytes)
  saltBlock[saltBytes.length + 3] = 1
  let u = hmacSha256(passwordBytes, saltBlock)
  const out = new Uint8Array(u)
  const CHUNK_SIZE = 2500
  for (let i = 1; i < iterations; i += 1) {
    u = hmacSha256(passwordBytes, u)
    for (let j = 0; j < 32; j += 1) {
      out[j] ^= u[j]
    }
    if (i % CHUNK_SIZE === 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0))
    }
  }
  return out
}

/* PBKDF2-SHA256 派生，salt 每个账号独立随机 */
async function deriveHash(password: string, salt: string, iterations: number): Promise<string> {
  const saltBytes = Uint8Array.from(atob(salt), (c) => c.charCodeAt(0))
  const passwordBytes = encoder.encode(password)
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return toBase64(await pbkdf2Sha256Fallback(passwordBytes, saltBytes, iterations))
  }
  const baseKey = await crypto.subtle.importKey('raw', passwordBytes, 'PBKDF2', false, [
    'deriveBits'
  ])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: saltBytes.buffer as ArrayBuffer, iterations },
    baseKey,
    KEY_BITS
  )
  return toBase64(new Uint8Array(bits))
}

function normalizeAccountRole(role: unknown): AccountRole {
  if (role === 'admin' || role === 'dept_admin' || role === 'region_admin' || role === 'staff') {
    return role
  }
  return 'staff'
}

function readAccounts(): StoredAccount[] {
  const raw = localStorage.getItem(ACCOUNT_KEY)
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as StoredAccount[]
    if (!Array.isArray(parsed)) return []
    return parsed.map((acc) => ({
      ...acc,
      role: normalizeAccountRole(acc.role)
    }))
  } catch {
    return []
  }
}

function writeAccounts(accounts: StoredAccount[]): void {
  localStorage.setItem(ACCOUNT_KEY, JSON.stringify(accounts))
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(ACCOUNTS_CHANGED_EVENT))
  }
}

function findAccount(username: string): StoredAccount | undefined {
  const raw = username.trim()
  const name = raw.toLowerCase()
  return readAccounts().find(
    (a) => a.username.toLowerCase() === name || (a.phone && a.phone.trim() === raw)
  )
}

function permissionOf(account: StoredAccount): AccountPermission {
  return account.permission ?? 'active'
}

/* 归一化非原始管理员的所属/管辖部门列表，保证始终收敛在有效部门内 */
function resolveAccountDepartments(account: StoredAccount): DepartmentKey[] | undefined {
  if (account.role === 'admin') return undefined
  const fromList = (account.departments ?? []).filter(isDepartmentKey)
  if (fromList.length > 0) return [...new Set(fromList)]
  if (account.department && isDepartmentKey(account.department)) return [account.department]
  return [defaultDepartmentKey]
}

function sanitizeTaskIds(
  taskIds: string[] | undefined,
  allowedDepts?: DepartmentKey[],
  excludeAdminOnly = true
): string[] {
  if (!taskIds?.length) return []
  const deptSet = allowedDepts ? new Set(allowedDepts) : null
  const seen = new Set<string>()
  const result: string[] = []
  for (const id of taskIds) {
    if (!validTaskIdSet.has(id) || seen.has(id)) continue
    if (excludeAdminOnly && isAdminOnlyTask(id)) continue
    const dept = taskDeptMap.get(id)
    if (deptSet && (!dept || !deptSet.has(dept))) continue
    seen.add(id)
    result.push(id)
  }
  return result
}

function sanitizeModules(modules: AppModuleKey[] | undefined): AppModuleKey[] {
  if (!modules?.length) return []
  const valid: AppModuleKey[] = []
  if (modules.includes('training')) valid.push('training')
  if (modules.includes('course_manage')) valid.push('course_manage')
  if (modules.includes('patrol')) valid.push('patrol')
  return valid
}

function defaultModulesFor(account: Pick<StoredAccount, 'role' | 'department' | 'departments'>): AppModuleKey[] {
  if (account.role === 'admin') return ['training', 'course_manage', 'patrol']
  const depts = account.departments ?? (account.department ? [account.department] : [])
  const set = new Set<AppModuleKey>()
  if (depts.includes('quyu') || depts.includes('compliance') || account.role === 'region_admin') {
    set.add('training')
    set.add('course_manage')
    set.add('patrol')
  }
  if (depts.includes('peixun')) {
    set.add('training')
    set.add('course_manage')
  }
  return Array.from(set)
}

function resolveAccountModules(account: StoredAccount): AppModuleKey[] {
  if (account.role === 'admin') return ['training', 'course_manage', 'patrol']
  if (account.modules !== undefined) return sanitizeModules(account.modules)
  return defaultModulesFor(account)
}

export function isExternalSession(session?: Session | null): boolean {
  const s = session === undefined ? getSession() : session
  return Boolean(s?.isExternal)
}

function toSummary(account: StoredAccount): AccountSummary {
  const role = normalizeAccountRole(account.role)
  const departments = resolveAccountDepartments(account)
  return {
    username: account.username,
    displayName: account.displayName,
    role,
    phone: account.phone,
    department: account.department ?? departments?.[0],
    gender: account.gender,
    permission: permissionOf(account),
    departments,
    taskIds:
      role === 'admin'
        ? undefined
        : account.taskIds !== undefined
          ? sanitizeTaskIds(account.taskIds, departments)
          : role === 'staff'
            ? []
            : undefined,
    modules: resolveAccountModules(account),
    quyuRole: account.quyuRole,
    managerUsername: account.managerUsername,
    managedProvinces: account.managedProvinces?.length ? [...account.managedProvinces] : undefined,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt
  }
}

/* ---------------- 角色与权限判定辅助函数 ---------------- */

export function isSuperAdmin(
  target?: Pick<Session, 'role' | 'username'> | AccountSummary | null
): boolean {
  return Boolean(target && target.role === 'admin')
}

export function isAnyAdmin(
  target?: Pick<Session, 'role'> | AccountSummary | null
): boolean {
  return Boolean(
    target &&
      (target.role === 'admin' ||
        target.role === 'dept_admin' ||
        target.role === 'region_admin')
  )
}

/** 操作日志仅限部门主管及以上（原始管理员 / 部门管理）查看 */
export function canViewOperationLogs(session?: Session | null): boolean {
  const s = session === undefined ? getSession() : session
  return Boolean(s && !s.isExternal && (s.role === 'admin' || s.role === 'dept_admin'))
}

export function roleLabel(role?: AccountRole): string {
  if (role === 'admin') return '原始管理员'
  if (role === 'dept_admin') return '部门管理'
  if (role === 'region_admin') return '区域管理'
  return '部门成员'
}

export function quyuRoleLabel(role?: QuyuRole): string {
  if (!role) return '区域督导'
  return QUYU_ROLE_LABELS[role]
}

export function resolveQuyuRole(
  session?: Pick<Session, 'role' | 'quyuRole'> | null
): QuyuRole {
  if (!session) return 'supervisor'
  if (session.role === 'admin' || session.role === 'dept_admin') return 'gm'
  if (session.role === 'region_admin') return 'regional_manager'
  if (session.quyuRole) return session.quyuRole
  return 'supervisor'
}

/**
 * 当前会话允许访问的部门列表：
 * - 原始管理员返回 null（代表不限制，可访问全局首页、总览及全部 9 个部门）
 * - 部门管理员与普通成员返回其所属/管辖的部门数组
 */
export function allowedDepartmentsOf(session?: Session | null): DepartmentKey[] | null {
  const s = session === undefined ? getSession() : session
  if (!s) return []
  if (s.isExternal) return []
  if (s.role === 'admin') return null
  const valid = (s.departments ?? []).filter(isDepartmentKey)
  const base =
    valid.length > 0
      ? valid
      : s.department && isDepartmentKey(s.department)
        ? [s.department]
        : [defaultDepartmentKey]
  /* 区域运营部成员（部门主管/区域主管/区域督导）需进入合规管理部查看权限内的巡店报告与汇总 */
  if (base.includes('quyu') && !base.includes('compliance')) {
    return [...base, 'compliance']
  }
  return base
}

/**
 * 判断当前登录人是否有权操作某个标准任务节点（如 zhaoshang:s1:L1）：
 * - 原始管理员：全部门全节点放行
 * - 部门管理员：管辖部门内默认全部节点放行（若显式配置了 taskIds 则按配置）
 * - 部门成员：必须属于授权部门，且 taskId 在其 taskIds 白名单中；否则置灰锁定
 */
export function canAccessTask(
  taskId: string,
  deptKey?: DepartmentKey,
  session?: Session | null
): boolean {
  const s = session === undefined ? getSession() : session
  if (!s) return false
  if (s.role === 'admin') return true

  const targetDept = deptKey ?? taskDeptMap.get(taskId)
  const scope = allowedDepartmentsOf(s)
  if (targetDept && scope && !scope.includes(targetDept)) return false

  if (s.role === 'dept_admin' || s.role === 'region_admin') {
    return true
  }

  if (isAdminOnlyTask(taskId)) return false

  return Boolean(s.taskIds && s.taskIds.includes(taskId))
}

/**
 * 判断当前会话是否有权访问独立业务模块（加盟商管理 / 培训管理 / 巡店后台）
 */
export function canAccessModule(mod: AppModuleKey, session?: Session | null): boolean {
  const s = session === undefined ? getSession() : session
  if (!s) return false
  if (s.role === 'admin') return true
  if (s.isExternal) return mod === 'course_manage'
  const mods = s.modules ?? defaultModulesFor(s)
  if (mods.includes(mod)) return true
  if (mod === 'patrol' && !s.isExternal) {
    const depts = s.departments ?? (s.department ? [s.department] : [])
    if (
      s.role === 'region_admin' ||
      s.quyuRole === 'supervisor' ||
      depts.includes('quyu') ||
      depts.includes('compliance')
    ) {
      return true
    }
  }
  return false
}

/**
 * 判断当前会话是否有权访问「全门店管理」：
 * - 原始管理员：放行
 * - 客服中心（kefu）成员与部门管理员：放行
 * - 外部员工及其他部门：禁止
 */
/* 全周期总览：仅原始管理员与部门主管可查看 */
export function canAccessOverview(session?: Session | null): boolean {
  const s = session === undefined ? getSession() : session
  if (!s || s.isExternal) return false
  return s.role === 'admin' || s.role === 'dept_admin'
}

/* 全门店管理：所有内部员工均可进入（页面内按负责省份/地区自动隔离展示） */
export function canAccessStores(session?: Session | null): boolean {
  const s = session === undefined ? getSession() : session
  return Boolean(s && !s.isExternal)
}

/**
 * 返回当前账号在「全门店管理」中的地区（省份）可见范围：
 * - 返回 null 表示不限地区（原始管理员、部门主管、或未绑定管辖省份的账号）；
 * - 返回 string[] 表示仅可查看这些规范化省份的门店（如区域管理、区域督导）。
 */
export function managedProvincesOfSession(session?: Session | null): string[] | null {
  const s = session === undefined ? getSession() : session
  if (!s || s.isExternal) return []
  if (s.role === 'admin' || s.role === 'dept_admin' || s.quyuRole === 'gm') return null

  const account = findAccount(s.username)
  const ownProvinces = (account?.managedProvinces ?? [])
    .map(normalizeProvinceName)
    .filter(Boolean)
  if (ownProvinces.length > 0) {
    return Array.from(new Set(ownProvinces))
  }

  /* 区域督导若未单独配置负责省份，自动继承直属区域管理的负责省份 */
  const mgrUsername = account?.managerUsername || s.managerUsername
  if (mgrUsername) {
    const mgr = findAccount(mgrUsername)
    const mgrProvinces = (mgr?.managedProvinces ?? [])
      .map(normalizeProvinceName)
      .filter(Boolean)
    if (mgrProvinces.length > 0) {
      return Array.from(new Set(mgrProvinces))
    }
  }

  return null
}

/**
 * 判断管理员 operator 是否可管理目标账号 target：
 * - 原始管理员可管理除自身外的全部账号
 * - 部门管理员仅可管理所属部门与自己管辖部门有交集的普通成员（不可管理原始管理员或其他部门管理员）
 */
export function canManageAccount(
  operator: Session | null,
  target: Pick<AccountSummary, 'role' | 'departments' | 'department' | 'managerUsername'>
): boolean {
  if (!operator) return false
  if (target.role === 'admin') return false
  if (operator.role === 'admin') return true
  if (operator.role !== 'dept_admin' && operator.role !== 'region_admin') return false

  const opDepts = new Set(allowedDepartmentsOf(operator) ?? [])
  const targetDepts =
    target.departments && target.departments.length > 0
      ? target.departments
      : target.department
        ? [target.department]
        : []
  if (!targetDepts.some((d) => opDepts.has(d))) return false

  if (operator.role === 'dept_admin') {
    return target.role === 'region_admin' || target.role === 'staff'
  }
  return (
    target.role === 'staff' &&
    (!target.managerUsername || target.managerUsername === operator.username)
  )
}

function assertOperatorForTarget(target: StoredAccount): {
  operator: Session
  opDepts: Set<DepartmentKey> | null
} {
  const operator = getSession()
  if (!operator || !isAnyAdmin(operator)) {
    throw new AuthError('仅管理员可执行此操作')
  }
  if (target.role === 'admin') {
    throw new AuthError('原始管理员权限不可修改')
  }
  if (operator.role === 'admin') {
    return { operator, opDepts: null }
  }
  const opScope = allowedDepartmentsOf(operator) ?? []
  const opDepts = new Set(opScope)
  const targetDepts = resolveAccountDepartments(target) ?? []
  if (!targetDepts.some((d) => opDepts.has(d))) {
    throw new AuthError('仅可管理本部门成员')
  }
  if (operator.role === 'dept_admin') {
    if (target.role !== 'region_admin' && target.role !== 'staff') {
      throw new AuthError('部门管理不能修改同级或上级管理员账号')
    }
    return { operator, opDepts }
  }
  if (operator.role === 'region_admin') {
    if (target.role !== 'staff') {
      throw new AuthError('区域管理仅可管理下属区域督导')
    }
    if (target.managerUsername && target.managerUsername !== operator.username) {
      throw new AuthError('区域管理仅可管理直属本人或未分配归属的区域督导')
    }
    return { operator, opDepts }
  }
  throw new AuthError('仅管理员可执行此操作')
}

/* 人员权限列表：原始管理员 → 部门管理员 → 区域管理员 → 部门成员；下级管理员仅返回管辖范围账号 */
export function listAccounts(): AccountSummary[] {
  const operator = getSession()
  const roleOrder: Record<AccountRole, number> = {
    admin: 0,
    dept_admin: 1,
    region_admin: 2,
    staff: 3
  }
  const permOrder: Record<AccountPermission, number> = { pending: 0, active: 1, disabled: 2 }

  let list = readAccounts().map(toSummary)

  if (operator && (operator.role === 'dept_admin' || operator.role === 'region_admin')) {
    const opDepts = new Set(allowedDepartmentsOf(operator) ?? [])
    list = list.filter((item) => {
      if (item.role === 'admin') return false
      const itemDepts = item.departments?.length
        ? item.departments
        : item.department
          ? [item.department]
          : []
      if (!itemDepts.some((d) => opDepts.has(d))) return false
      if (operator.role === 'region_admin') {
        if (item.username === operator.username) return true
        return (
          item.role === 'staff' &&
          (!item.managerUsername || item.managerUsername === operator.username)
        )
      }
      return true
    })
  }

  return list.sort((a, b) => {
    if (a.role !== b.role) return roleOrder[a.role] - roleOrder[b.role]
    if (a.permission !== b.permission) return permOrder[a.permission] - permOrder[b.permission]
    return b.createdAt.localeCompare(a.createdAt)
  })
}

/* 自助注册：手机号即账号，默认待管理员开通，任务权限初始为空（待管理员按 L 节点分配） */
export async function registerAccount(input: RegisterInput): Promise<AccountSummary> {
  await ensureSeeded()
  const name = input.name.trim()
  const phone = input.phone.trim()
  if (!name) throw new AuthError('请输入姓名')
  if (name.length > 20) throw new AuthError('姓名不能超过 20 个字符')
  if (!PHONE_RE.test(phone)) throw new AuthError('请输入正确的 11 位手机号')
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    throw new AuthError(`密码至少 ${MIN_PASSWORD_LENGTH} 位`)
  }
  if (findAccount(phone)) throw new AuthError('该手机号已注册')

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: phone,
        displayName: name,
        password: input.password,
        phone,
        department: input.department,
        gender: input.gender
      })
    })
    if (res.status === 409) {
      throw new AuthError('该手机号已注册')
    }
  } catch (err) {
    if (err instanceof AuthError) throw err
  }

  const saltBytes = new Uint8Array(SALT_BYTES)
  crypto.getRandomValues(saltBytes)
  const salt = toBase64(saltBytes)
  const now = new Date().toISOString()
  const account: StoredAccount = {
    username: phone,
    displayName: name,
    role: 'staff',
    salt,
    hash: await deriveHash(input.password, salt, DEFAULT_ITERATIONS),
    iterations: DEFAULT_ITERATIONS,
    phone,
    department: input.department,
    gender: input.gender,
    permission: 'pending',
    departments: [input.department],
    taskIds: [],
    createdAt: now,
    updatedAt: now
  }
  writeAccounts([...readAccounts(), account])
  return toSummary(account)
}

/* 管理员直接新增成员账号（免审核直接开通，可同步指定任务节点） */
export async function createMemberAccount(input: CreateMemberInput): Promise<AccountSummary> {
  await ensureSeeded()
  const operator = getSession()
  if (!operator || !isAnyAdmin(operator)) {
    throw new AuthError('仅管理员可新增成员')
  }

  const name = input.name.trim()
  const phone = input.phone.trim()
  if (!name) throw new AuthError('请输入姓名')
  if (name.length > 20) throw new AuthError('姓名不能超过 20 个字符')
  if (!PHONE_RE.test(phone)) throw new AuthError('请输入正确的 11 位手机号')
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    throw new AuthError(`密码至少 ${MIN_PASSWORD_LENGTH} 位`)
  }
  if (findAccount(phone)) throw new AuthError('该手机号已存在')

  let targetRole: 'dept_admin' | 'region_admin' | 'staff' = 'staff'
  if (input.role === 'dept_admin') {
    if (operator.role !== 'admin') {
      throw new AuthError('仅原始管理员可任命部门管理')
    }
    targetRole = 'dept_admin'
  } else if (input.role === 'region_admin') {
    if (input.department !== 'quyu') {
      throw new AuthError('仅运营中心区域运营部支持区域管理身份')
    }
    if (operator.role !== 'admin' && operator.role !== 'dept_admin') {
      throw new AuthError('仅原始管理员或部门管理可任命区域管理')
    }
    targetRole = 'region_admin'
  }

  if (operator.role === 'dept_admin' || operator.role === 'region_admin') {
    const opScope = allowedDepartmentsOf(operator) ?? []
    if (!opScope.includes(input.department)) {
      throw new AuthError('仅可新增本部门成员')
    }
  }

  const saltBytes = new Uint8Array(SALT_BYTES)
  crypto.getRandomValues(saltBytes)
  const salt = toBase64(saltBytes)
  const now = new Date().toISOString()
  const departments: DepartmentKey[] = [input.department]
  const resolvedQuyuRole: QuyuRole | undefined =
    input.department === 'quyu'
      ? targetRole === 'dept_admin'
        ? 'gm'
        : targetRole === 'region_admin'
          ? 'regional_manager'
          : 'supervisor'
      : undefined
  const resolvedManagerUsername =
    input.department === 'quyu' && targetRole === 'staff'
      ? input.managerUsername?.trim() ||
        (operator.role === 'region_admin' ? operator.username : undefined)
      : undefined
  const resolvedManagedProvinces =
    input.department === 'quyu' &&
    (targetRole === 'staff' || targetRole === 'region_admin') &&
    input.managedProvinces?.length
      ? Array.from(
          new Set(input.managedProvinces.map(normalizeProvinceName).filter(Boolean))
        )
      : undefined
  const account: StoredAccount = {
    username: phone,
    displayName: name,
    role: targetRole,
    salt,
    hash: await deriveHash(input.password, salt, DEFAULT_ITERATIONS),
    iterations: DEFAULT_ITERATIONS,
    phone,
    department: input.department,
    gender: input.gender,
    permission: 'active',
    departments,
    taskIds: targetRole === 'staff' ? sanitizeTaskIds(input.taskIds, departments) : undefined,
    quyuRole: resolvedQuyuRole,
    managerUsername: resolvedManagerUsername,
    managedProvinces: resolvedManagedProvinces,
    createdAt: now,
    updatedAt: now
  }
  writeAccounts([...readAccounts(), account])
  void backendRequest('/api/users', {
    method: 'POST',
    body: JSON.stringify({
      username: phone,
      displayName: name,
      password: input.password,
      phone,
      department: input.department,
      gender: input.gender,
      role: targetRole,
      taskIds: account.taskIds
    })
  })
  recordOperationLog({
    module: 'account',
    action: '新增成员账号',
    target: `${name} (${phone})`,
    detail: roleLabel(targetRole),
    level: 'info'
  })
  return toSummary(account)
}

/* 原始管理员任命 / 撤销部门管理员 / 区域管理员 */
export function setAccountRole(
  username: string,
  nextRole: 'dept_admin' | 'region_admin' | 'staff'
): AccountSummary {
  const operator = getSession()
  if (!operator || (operator.role !== 'admin' && operator.role !== 'dept_admin')) {
    throw new AuthError('仅原始管理员或部门管理可调整角色身份')
  }
  if (operator.role === 'dept_admin' && nextRole === 'dept_admin') {
    throw new AuthError('仅原始管理员可任命部门管理')
  }

  const accounts = readAccounts()
  const index = accounts.findIndex(
    (a) => a.username.toLowerCase() === username.trim().toLowerCase()
  )
  if (index < 0) throw new AuthError('账号不存在')
  const current = accounts[index]
  if (current.role === 'admin') throw new AuthError('原始管理员身份不可修改')
  if (operator.role === 'dept_admin') {
    assertOperatorForTarget(current)
  }

  const depts = resolveAccountDepartments(current) ?? [defaultDepartmentKey]
  const isQuyu = depts.includes('quyu') || current.department === 'quyu'
  const nextQuyuRole: QuyuRole | undefined = isQuyu
    ? nextRole === 'dept_admin'
      ? 'gm'
      : nextRole === 'region_admin'
        ? 'regional_manager'
        : 'supervisor'
    : current.quyuRole

  const updated: StoredAccount = {
    ...current,
    role: nextRole,
    permission: nextRole !== 'staff' ? 'active' : permissionOf(current),
    department: current.department ?? depts[0],
    departments: depts,
    taskIds:
      nextRole !== 'staff'
        ? undefined
        : sanitizeTaskIds(current.taskIds, depts),
    quyuRole: nextQuyuRole,
    managerUsername: nextRole === 'staff' ? current.managerUsername : undefined,
    updatedAt: new Date().toISOString()
  }
  accounts[index] = updated
  writeAccounts(accounts)
  recordOperationLog({
    module: 'account',
    action: '变更账号角色',
    target: `${updated.displayName} (${updated.username})`,
    detail: `${roleLabel(current.role)} → ${roleLabel(nextRole)}`,
    level: 'warning'
  })
  return toSummary(updated)
}

/* 管理员开通 / 停用人员权限 */
export function setAccountPermission(
  username: string,
  permission: AccountPermission
): AccountSummary {
  const accounts = readAccounts()
  const index = accounts.findIndex(
    (a) => a.username.toLowerCase() === username.trim().toLowerCase()
  )
  if (index < 0) throw new AuthError('账号不存在')
  assertOperatorForTarget(accounts[index])

  const updated: StoredAccount = {
    ...accounts[index],
    permission,
    updatedAt: new Date().toISOString()
  }
  accounts[index] = updated
  writeAccounts(accounts)
  void backendRequest(`/api/users/${encodeURIComponent(updated.username)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status: permission })
  })
  recordOperationLog({
    module: 'account',
    action:
      permission === 'active'
        ? '开通账号'
        : permission === 'disabled'
          ? '停用账号'
          : '设为待审核',
    target: `${updated.displayName} (${updated.username})`,
    level: permission === 'disabled' ? 'danger' : 'warning'
  })
  return toSummary(updated)
}

/* 管理员删除人员账号（同步删除后端 PostgreSQL 记录；不可删除原始管理员或本人） */
export function deleteAccount(username: string): void {
  const accounts = readAccounts()
  const index = accounts.findIndex(
    (a) => a.username.toLowerCase() === username.trim().toLowerCase()
  )
  if (index < 0) throw new AuthError('账号不存在')
  const target = accounts[index]
  if (target.role === 'admin') {
    throw new AuthError('原始管理员不可删除')
  }
  const operator = getSession()
  if (operator && operator.username.toLowerCase() === target.username.toLowerCase()) {
    throw new AuthError('不可删除当前登录账号')
  }
  assertOperatorForTarget(target)

  writeAccounts(accounts.filter((_, i) => i !== index))
  recordOperationLog({
    module: 'account',
    action: '删除成员账号',
    target: `${target.displayName} (${target.username})`,
    detail: roleLabel(target.role),
    level: 'danger'
  })
  void backendRequest(`/api/users/${encodeURIComponent(target.username)}`, {
    method: 'DELETE'
  })
}

/* 管理员设置账号的可查看 / 管辖部门 */
export function updateAccountDepartments(
  username: string,
  departments: DepartmentKey[]
): AccountSummary {
  const uniqueDepts = [...new Set(departments.filter(isDepartmentKey))]
  if (uniqueDepts.length === 0) throw new AuthError('请至少选择一个部门')

  const accounts = readAccounts()
  const index = accounts.findIndex(
    (a) => a.username.toLowerCase() === username.trim().toLowerCase()
  )
  if (index < 0) throw new AuthError('账号不存在')
  const current = accounts[index]
  const { opDepts } = assertOperatorForTarget(current)

  if (opDepts) {
    const outOfRange = uniqueDepts.some((d) => !opDepts.has(d))
    if (outOfRange) throw new AuthError('部门管理员仅可授权自身管辖范围内的部门')
  }

  const updated: StoredAccount = {
    ...current,
    department: uniqueDepts.includes(current.department ?? uniqueDepts[0])
      ? (current.department ?? uniqueDepts[0])
      : uniqueDepts[0],
    departments: uniqueDepts,
    taskIds:
      current.taskIds !== undefined
        ? sanitizeTaskIds(current.taskIds, uniqueDepts)
        : current.role === 'staff'
          ? []
          : undefined,
    updatedAt: new Date().toISOString()
  }
  accounts[index] = updated
  writeAccounts(accounts)
  recordOperationLog({
    module: 'account',
    action: '调整部门权限',
    target: `${updated.displayName} (${updated.username})`,
    detail: uniqueDepts.map((k) => departmentByKey[k]?.name ?? k).join('、'),
    level: 'warning'
  })
  return toSummary(updated)
}

/* 管理员设置成员可操作的标准任务节点（以 L1 / L2 等任务流程编码为基准） */
export function updateAccountTasks(
  username: string,
  taskIds: string[]
): AccountSummary {
  const accounts = readAccounts()
  const index = accounts.findIndex(
    (a) => a.username.toLowerCase() === username.trim().toLowerCase()
  )
  if (index < 0) throw new AuthError('账号不存在')
  const current = accounts[index]
  const { opDepts } = assertOperatorForTarget(current)

  const targetDepts = resolveAccountDepartments(current) ?? [defaultDepartmentKey]
  let mergedTaskIds: string[]

  if (opDepts) {
    /* 部门管理员只替换自己管辖部门下的任务节点，保留该成员在其他部门已有的任务（若有） */
    const preservedOtherDeptTasks = sanitizeTaskIds(current.taskIds, targetDepts).filter((id) => {
      const d = taskDeptMap.get(id)
      return d ? !opDepts.has(d) : false
    })
    const allowedEditDepts = targetDepts.filter((d) => opDepts.has(d))
    const nextInManaged = sanitizeTaskIds(taskIds, allowedEditDepts)
    mergedTaskIds = [...new Set([...preservedOtherDeptTasks, ...nextInManaged])]
  } else {
    mergedTaskIds = sanitizeTaskIds(taskIds, targetDepts)
  }

  const updated: StoredAccount = {
    ...current,
    taskIds: mergedTaskIds,
    updatedAt: new Date().toISOString()
  }
  accounts[index] = updated
  writeAccounts(accounts)
  return toSummary(updated)
}

/* 管理员单独开通/关闭「督导巡店」与「加盟商培训」模块权限（内外账号通用） */
export function updateAccountModules(
  username: string,
  modules: AppModuleKey[]
): AccountSummary {
  const accounts = readAccounts()
  const index = accounts.findIndex(
    (a) => a.username.toLowerCase() === username.trim().toLowerCase()
  )
  if (index < 0) throw new AuthError('账号不存在')
  const current = accounts[index]
  assertOperatorForTarget(current)

  const updated: StoredAccount = {
    ...current,
    modules: sanitizeModules(modules),
    updatedAt: new Date().toISOString()
  }
  accounts[index] = updated
  writeAccounts(accounts)
  recordOperationLog({
    module: 'account',
    action: '调整模块权限',
    target: `${updated.displayName} (${updated.username})`,
    detail: sanitizeModules(modules).join('、') || '无',
    level: 'warning'
  })
  return toSummary(updated)
}

/* 设置运营中心区域运营部成员的角色身份（部门管理员 > 区域管理员 > 部门成员）与直属区域管理员 */
export function updateAccountQuyuProfile(
  username: string,
  profile: {
    role?: 'dept_admin' | 'region_admin' | 'staff'
    quyuRole?: QuyuRole
    managerUsername?: string
    managedProvinces?: string[]
  }
): AccountSummary {
  const accounts = readAccounts()
  const index = accounts.findIndex(
    (a) => a.username.toLowerCase() === username.trim().toLowerCase()
  )
  if (index < 0) throw new AuthError('账号不存在')
  const current = accounts[index]
  if (current.role === 'admin') throw new AuthError('原始管理员身份不可修改')
  const operator = getSession()
  if (!operator || !isAnyAdmin(operator)) {
    throw new AuthError('仅管理员可调整运营部角色')
  }
  if (operator.role !== 'admin') {
    assertOperatorForTarget(current)
  }

  const targetAccountRole: 'dept_admin' | 'region_admin' | 'staff' =
    profile.role ??
    (profile.quyuRole === 'gm'
      ? 'dept_admin'
      : profile.quyuRole === 'regional_manager'
        ? 'region_admin'
        : profile.quyuRole === 'supervisor'
          ? 'staff'
          : current.role)

  if (operator.role === 'dept_admin' && targetAccountRole === 'dept_admin') {
    throw new AuthError('仅原始管理员可设为部门管理')
  }
  if (operator.role === 'region_admin' && targetAccountRole !== 'staff') {
    throw new AuthError('区域管理仅可管理下属区域督导')
  }

  const nextQuyuRole: QuyuRole =
    targetAccountRole === 'dept_admin'
      ? 'gm'
      : targetAccountRole === 'region_admin'
        ? 'regional_manager'
        : 'supervisor'

  const depts = resolveAccountDepartments(current) ?? ['quyu']
  const quyuTaskIds = standardTasks
    .filter((t) => t.dept === 'quyu' && !isAdminOnlyTask(t.id))
    .map((t) => t.id)

  const nextManager =
    targetAccountRole === 'staff'
      ? profile.managerUsername !== undefined
        ? profile.managerUsername.trim() || undefined
        : current.managerUsername
      : undefined

  const nextManagedProvinces =
    targetAccountRole === 'staff' || targetAccountRole === 'region_admin'
      ? profile.managedProvinces !== undefined
        ? Array.from(
            new Set(profile.managedProvinces.map(normalizeProvinceName).filter(Boolean))
          )
        : current.managedProvinces
      : undefined

  const updated: StoredAccount = {
    ...current,
    role: targetAccountRole,
    permission: targetAccountRole !== 'staff' ? 'active' : permissionOf(current),
    taskIds:
      targetAccountRole !== 'staff'
        ? undefined
        : current.taskIds && current.taskIds.length > 0
          ? sanitizeTaskIds(current.taskIds, depts)
          : quyuTaskIds,
    quyuRole: nextQuyuRole,
    managerUsername: nextManager,
    managedProvinces: nextManagedProvinces?.length ? nextManagedProvinces : undefined,
    updatedAt: new Date().toISOString()
  }
  accounts[index] = updated
  writeAccounts(accounts)
  return toSummary(updated)
}

export interface UpdateMemberInfoInput {
  displayName: string
  phone?: string
}

/* 管理员修改成员基础信息（姓名、手机号；普通成员修改手机号会同步更新登录账号与下属归属） */
export function updateAccountBasicInfo(
  username: string,
  input: UpdateMemberInfoInput
): AccountSummary {
  const accounts = readAccounts()
  const index = accounts.findIndex(
    (a) => a.username.toLowerCase() === username.trim().toLowerCase()
  )
  if (index < 0) throw new AuthError('账号不存在')

  const current = accounts[index]
  const operator = getSession()
  if (current.role === 'admin') {
    if (!operator || operator.role !== 'admin' || operator.username.toLowerCase() !== current.username.toLowerCase()) {
      throw new AuthError('仅原始管理员本人可修改该账号信息')
    }
  } else {
    assertOperatorForTarget(current)
  }

  const nextName = input.displayName.trim()
  if (!nextName) throw new AuthError('请输入姓名')
  if (nextName.length > 20) throw new AuthError('姓名不能超过 20 个字符')

  const nextPhone = (input.phone ?? '').trim()
  let nextUsername = current.username
  let resolvedPhone: string | undefined = current.phone

  if (current.role === 'admin') {
    if (nextPhone && !PHONE_RE.test(nextPhone)) {
      throw new AuthError('请输入正确的 11 位手机号')
    }
    resolvedPhone = nextPhone || undefined
  } else {
    if (!PHONE_RE.test(nextPhone)) {
      throw new AuthError('请输入正确的 11 位手机号')
    }
    const duplicate = accounts.some(
      (a, idx) =>
        idx !== index &&
        (a.username.toLowerCase() === nextPhone.toLowerCase() ||
          a.phone?.toLowerCase() === nextPhone.toLowerCase())
    )
    if (duplicate) {
      throw new AuthError('该手机号已被其他账号使用')
    }
    nextUsername = nextPhone
    resolvedPhone = nextPhone
  }

  const now = new Date().toISOString()
  const oldUsername = current.username
  const updated: StoredAccount = {
    ...current,
    username: nextUsername,
    displayName: nextName,
    phone: resolvedPhone,
    updatedAt: now
  }
  accounts[index] = updated

  /* 若成员手机号/登录账号变更，级联更新下属的 managerUsername 归属 */
  if (oldUsername.toLowerCase() !== nextUsername.toLowerCase()) {
    for (let i = 0; i < accounts.length; i++) {
      if (accounts[i].managerUsername?.toLowerCase() === oldUsername.toLowerCase()) {
        accounts[i] = {
          ...accounts[i],
          managerUsername: nextUsername,
          updatedAt: now
        }
      }
    }
  }

  /* 若修改的是当前登录账号，同步更新本地会话中的 username 与 displayName */
  for (const store of [localStorage, sessionStorage]) {
    const raw = store.getItem(SESSION_KEY)
    if (!raw) continue
    try {
      const sess = JSON.parse(raw) as Session
      if (sess.username?.toLowerCase() === oldUsername.toLowerCase()) {
        store.setItem(
          SESSION_KEY,
          JSON.stringify({
            ...sess,
            username: nextUsername,
            displayName: nextName
          })
        )
      }
    } catch {
      /* ignore */
    }
  }

  writeAccounts(accounts)
  return toSummary(updated)
}

/* 管理员为成员重置登录密码（同步清除该账号的登录失败锁定计数） */
export async function adminResetAccountPassword(
  username: string,
  newPassword: string
): Promise<AccountSummary> {
  const accounts = readAccounts()
  const index = accounts.findIndex(
    (a) => a.username.toLowerCase() === username.trim().toLowerCase()
  )
  if (index < 0) throw new AuthError('账号不存在')

  const current = accounts[index]
  const operator = getSession()
  if (current.role === 'admin') {
    if (
      !operator ||
      operator.role !== 'admin' ||
      operator.username.toLowerCase() !== current.username.toLowerCase()
    ) {
      throw new AuthError('仅原始管理员本人可重置该账号密码')
    }
  } else {
    assertOperatorForTarget(current)
  }

  const pwd = newPassword.trim()
  if (pwd.length < MIN_PASSWORD_LENGTH) {
    throw new AuthError(`新密码至少 ${MIN_PASSWORD_LENGTH} 位`)
  }

  const saltBytes = new Uint8Array(SALT_BYTES)
  crypto.getRandomValues(saltBytes)
  const salt = toBase64(saltBytes)
  const hash = await deriveHash(pwd, salt, DEFAULT_ITERATIONS)

  const updated: StoredAccount = {
    ...current,
    salt,
    hash,
    iterations: DEFAULT_ITERATIONS,
    updatedAt: new Date().toISOString()
  }
  accounts[index] = updated
  writeAccounts(accounts)
  resetFailure(updated.username)
  recordOperationLog({
    module: 'account',
    action: '重置成员密码',
    target: `${updated.displayName} (${updated.username})`,
    level: 'warning'
  })
  return toSummary(updated)
}

/* 根据门店所在省份自动匹配负责该地区的区域经理（优先直接负责该省的区域经理，其次通过负责该省的区域督导反查其直属区域经理） */
export function findRegionalManagerByProvince(province: string): AccountSummary | null {
  const targetProvince = normalizeProvinceName(province)
  if (!targetProvince) return null

  const activeAccounts = readAccounts().filter((a) => permissionOf(a) === 'active')
  const isQuyu = (a: StoredAccount) =>
    a.department === 'quyu' || Boolean(a.departments?.includes('quyu'))
  const coversProvince = (a: StoredAccount) =>
    Boolean(a.managedProvinces?.some((p) => normalizeProvinceName(p) === targetProvince))

  /* 1. 直接负责该省份的区域经理 */
  const directManager = activeAccounts.find(
    (a) =>
      isQuyu(a) &&
      (a.role === 'region_admin' || a.quyuRole === 'regional_manager') &&
      coversProvince(a)
  )
  if (directManager) return toSummary(directManager)

  /* 2. 负责该省份的区域督导 → 反查其直属区域经理 */
  const supervisor = activeAccounts.find(
    (a) => isQuyu(a) && a.role === 'staff' && coversProvince(a) && Boolean(a.managerUsername)
  )
  if (supervisor?.managerUsername) {
    const manager = activeAccounts.find(
      (a) => a.username.toLowerCase() === supervisor.managerUsername?.toLowerCase()
    )
    if (manager) return toSummary(manager)
  }

  return null
}

/* 返回所有属于或可查看「运营中心区域运营部（quyu）」的已开通内部账号 */
export function listQuyuAccounts(): AccountSummary[] {
  return readAccounts()
    .filter((a) => {
      if (a.role === 'admin') return false
      if (permissionOf(a) !== 'active') return false
      const depts = resolveAccountDepartments(a) ?? []
      return depts.includes('quyu') || a.department === 'quyu'
    })
    .map(toSummary)
}

/* 返回所有已开通的「区域管理员」账号（供门店台账与区域运营部联动选择） */
export function listRegionAdminAccounts(): AccountSummary[] {
  return readAccounts()
    .filter((a) => {
      if (a.role === 'admin') return false
      if (permissionOf(a) !== 'active') return false
      return a.role === 'region_admin' || a.quyuRole === 'regional_manager'
    })
    .map(toSummary)
}

/* 返回指定部门的已开通一线成员账号（严格排除管理员、部门主管与区域主管） */
export function listDepartmentStaffAccounts(deptKey: DepartmentKey): AccountSummary[] {
  return readAccounts()
    .filter((a) => {
      if (a.role !== 'staff') return false
      if (permissionOf(a) !== 'active') return false
      const depts = resolveAccountDepartments(a) ?? []
      return depts.includes(deptKey) || a.department === deptKey
    })
    .map(toSummary)
}

export function subscribeAccountsChanged(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const onStorage = (e: StorageEvent) => {
    if (e.key === ACCOUNT_KEY) listener()
  }
  window.addEventListener(ACCOUNTS_CHANGED_EVENT, listener)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(ACCOUNTS_CHANGED_EVENT, listener)
    window.removeEventListener('storage', onStorage)
  }
}

/* 首次使用时初始化默认原始管理员，并清理历史自动播种的虚假演示账号 */
export async function ensureSeeded(): Promise<void> {
  let accounts = readAccounts()
  const now = new Date().toISOString()
  let dirty = false
  let displayNameChanged = false

  if (accounts.length === 0) {
    const saltBytes = new Uint8Array(SALT_BYTES)
    crypto.getRandomValues(saltBytes)
    const salt = toBase64(saltBytes)
    const adminAccount: StoredAccount = {
      username: DEFAULT_USERNAME,
      displayName: DEFAULT_DISPLAY_NAME,
      role: 'admin',
      salt,
      hash: await deriveHash(DEFAULT_PASSWORD, salt, DEFAULT_ITERATIONS),
      iterations: DEFAULT_ITERATIONS,
      permission: 'active',
      createdAt: now,
      updatedAt: now
    }
    accounts = [adminAccount]
    dirty = true
  }

  // 自动移除历史默认播种的虚假演示账号与内置测试账号，仅保留原始管理员与真实创建的账号
  const builtinTestUsernames = new Set(BUILTIN_TEST_ACCOUNTS.map((s) => s.username.toLowerCase()))
  const withoutDemos = accounts.filter(
    (a) =>
      !SEEDED_DEMO_USERNAMES.has(a.username) &&
      !builtinTestUsernames.has(a.username.toLowerCase())
  )
  if (withoutDemos.length !== accounts.length) {
    accounts = withoutDemos
    dirty = true
  }

  accounts = accounts.map((a) => {
    let next = a
    if (next.managerUsername && SEEDED_DEMO_USERNAMES.has(next.managerUsername)) {
      next = { ...next, managerUsername: undefined }
      dirty = true
    }
    if (!next.permission) {
      next = { ...next, permission: 'active' }
      dirty = true
    }
    if (next.role === 'admin' && next.permission !== 'active') {
      next = { ...next, permission: 'active' }
      dirty = true
    }
    if (next.username === DEFAULT_USERNAME && next.displayName === '运营管理员') {
      next = { ...next, displayName: DEFAULT_DISPLAY_NAME, updatedAt: now }
      dirty = true
      displayNameChanged = true
    }
    if (next.role !== 'admin' && (!next.departments || next.departments.length === 0)) {
      next = { ...next, departments: resolveAccountDepartments(next) }
      dirty = true
    }
    if (next.role === 'dept_admin' && next.quyuRole === 'regional_manager') {
      next = { ...next, role: 'region_admin' }
      dirty = true
    }
    if (next.role === 'staff' && next.taskIds === undefined) {
      next = { ...next, taskIds: [] }
      dirty = true
    }
    if (next.role === 'staff' && next.taskIds?.some((id) => isAdminOnlyTask(id))) {
      next = {
        ...next,
        taskIds: next.taskIds.filter((id) => !isAdminOnlyTask(id))
      }
      dirty = true
    }
    if (
      next.role === 'staff' &&
      next.department === 'zhaoshang' &&
      next.taskIds?.some((id) => id.startsWith('zhaoshang:s1:') || id.startsWith('zhaoshang:s2:'))
    ) {
      const cleaned = next.taskIds.filter(
        (id) => !id.startsWith('zhaoshang:s1:') && !id.startsWith('zhaoshang:s2:')
      )
      next = {
        ...next,
        taskIds: cleaned
      }
      dirty = true
    }
    return next
  })

  if (dirty) {
    writeAccounts(accounts)
    if (displayNameChanged) {
      const session = getSession()
      if (session && session.username === DEFAULT_USERNAME) {
        persistSession({ ...session, displayName: DEFAULT_DISPLAY_NAME })
      }
    }
  }
}

/* 登录页展示默认演示账号提示 */
export function getBootstrapHint(): { username: string; password: string } | null {
  return { username: DEFAULT_USERNAME, password: DEFAULT_PASSWORD }
}

interface GuardRecord {
  count: number
  lockedUntil: number
}

function readGuard(): Record<string, GuardRecord> {
  const raw = localStorage.getItem(GUARD_KEY)
  if (!raw) return {}
  try {
    return JSON.parse(raw) as Record<string, GuardRecord>
  } catch {
    return {}
  }
}

function registerFailure(username: string): void {
  const key = username.trim().toLowerCase()
  const guard = readGuard()
  const record = guard[key] ?? { count: 0, lockedUntil: 0 }
  record.count += 1
  if (record.count >= MAX_FAILS) {
    record.lockedUntil = Date.now() + LOCK_MS
    record.count = 0
  }
  guard[key] = record
  localStorage.setItem(GUARD_KEY, JSON.stringify(guard))
}

function resetFailure(username: string): void {
  const guard = readGuard()
  delete guard[username.trim().toLowerCase()]
  localStorage.setItem(GUARD_KEY, JSON.stringify(guard))
}

export function getLoginLockRemainingMs(username: string): number {
  const key = username.trim().toLowerCase()
  if (!key) return 0
  const record = readGuard()[key]
  if (!record || record.lockedUntil <= Date.now()) return 0
  return record.lockedUntil - Date.now()
}

export function formatLockRemaining(ms: number): string {
  const totalSec = Math.max(1, Math.ceil(ms / 1000))
  const minutes = Math.floor(totalSec / 60)
  const seconds = totalSec % 60
  if (minutes > 0) {
    return `${minutes} 分 ${String(seconds).padStart(2, '0')} 秒`
  }
  return `${seconds} 秒`
}

function isLocked(username: string): boolean {
  return getLoginLockRemainingMs(username) > 0
}

function persistSession(session: Session): void {
  const raw = JSON.stringify(session)
  if (session.remember) {
    localStorage.setItem(SESSION_KEY, raw)
    sessionStorage.removeItem(SESSION_KEY)
  } else {
    sessionStorage.setItem(SESSION_KEY, raw)
    localStorage.removeItem(SESSION_KEY)
  }
}

function buildSessionFromAccount(
  account: StoredAccount,
  base: Pick<Session, 'token' | 'issuedAt' | 'expiresAt' | 'remember'>
): Session {
  const departments = resolveAccountDepartments(account)
  return {
    ...base,
    username: account.username,
    displayName: account.displayName,
    role: account.role,
    department: account.department ?? departments?.[0],
    departments,
    taskIds:
      account.role === 'admin'
        ? undefined
        : account.taskIds !== undefined
          ? sanitizeTaskIds(account.taskIds, departments)
          : account.role === 'staff'
            ? []
            : undefined,
    modules: resolveAccountModules(account),
    quyuRole: account.quyuRole,
    managerUsername: account.managerUsername
  }
}

function buildExternalSession(
  staff: StoreStaffAccount,
  base: Pick<Session, 'token' | 'issuedAt' | 'expiresAt' | 'remember'>
): Session {
  return {
    ...base,
    username: staff.phone,
    displayName: staff.name,
    role: 'staff',
    departments: [],
    taskIds: [],
    modules: ['course_manage'],
    isExternal: true,
    storeName: staff.storeName,
    externalRole: staff.role
  }
}

/**
 * 登录：本地校验 PBKDF2 哈希；若未命中内部账号则尝试匹配「加盟商管理」开通的外部门店账号。
 * 账号不存在与密码错误统一提示，避免枚举账号；锁定提示同样对不存在的账号生效。
 */
export async function login(
  username: string,
  password: string,
  remember: boolean
): Promise<Session> {
  await ensureSeeded()
  const name = username.trim()
  if (!name || !password) throw new AuthError('请输入账号和密码')

  if (isLocked(name)) {
    const remainingMs = getLoginLockRemainingMs(name)
    throw new AuthError(`登录失败次数过多，请 ${formatLockRemaining(remainingMs)} 后再试`)
  }

  const tryExternalStaffLogin = (): Session | null => {
    const extStaff = findStoreStaffByPhone(name)
    if (!extStaff || !verifyStoreStaffPassword(extStaff, password)) {
      return null
    }
    if (extStaff.status !== 'active' || !extStaff.canViewSop) {
      throw new AuthError('该账号尚未开通培训课程查看权限，请联系总部在「加盟商管理」中开通')
    }
    resetFailure(name)
    const now = Date.now()
    const session = buildExternalSession(extStaff, {
      token: randomToken(),
      issuedAt: now,
      expiresAt: now + (remember ? SESSION_TTL_REMEMBER_MS : SESSION_TTL_MS),
      remember
    })
    persistSession(session)
    return session
  }

  const account = findAccount(name)
  if (!account) {
    const extSession = tryExternalStaffLogin()
    if (extSession) return extSession
    registerFailure(name)
    throw new AuthError('账号或密码错误')
  }

  const hash = await deriveHash(password, account.salt, account.iterations)
  if (hash !== account.hash) {
    /* 若公司内部员工已在「加盟商管理」开通 SOP 账号，允许使用手机号后 4 位 / 自定义 SOP 密码登录课程端 */
    const extSession = tryExternalStaffLogin()
    if (extSession) return extSession
    registerFailure(name)
    throw new AuthError('账号或密码错误')
  }

  resetFailure(name)

  const permission = permissionOf(account)
  if (permission === 'pending') throw new AuthError('账号已注册，待管理员开通权限')
  if (permission === 'disabled') throw new AuthError('账号权限已停用，请联系管理员')

  const now = Date.now()
  const session = buildSessionFromAccount(account, {
    token: randomToken(),
    issuedAt: now,
    expiresAt: now + (remember ? SESSION_TTL_REMEMBER_MS : SESSION_TTL_MS),
    remember
  })
  persistSession(session)
  void loginBackend(name, password, remember)
  return session
}

/* 测试阶段快捷免密登录：按职位与部门匹配或自动创建测试账号并写入会话 */
export async function quickDemoLogin(
  role: AccountRole,
  deptKey?: DepartmentKey,
  index = 0
): Promise<Session> {
  await ensureSeeded()
  const accounts = readAccounts()
  let target: StoredAccount | undefined

  if (role === 'admin') {
    target = accounts.find((a) => a.role === 'admin')
  } else {
    const dept = deptKey ?? defaultDepartmentKey
    const matched = accounts.filter(
      (a) =>
        a.role === role &&
        permissionOf(a) === 'active' &&
        (a.department === dept || a.departments?.includes(dept))
    )
    target = matched[index] ?? matched[0]

    if (!target) {
      const deptMeta = departmentByKey[dept]
      const nowIso = new Date().toISOString()
      const saltBytes = new Uint8Array(SALT_BYTES)
      crypto.getRandomValues(saltBytes)
      const salt = toBase64(saltBytes)
      const username = `demo-${role}-${dept}`
      const existingByUsername = findAccount(username)
      if (existingByUsername) {
        target = existingByUsername
      } else {
        const deptTaskIds = standardTasks
          .filter((t) => t.dept === dept && !isAdminOnlyTask(t.id))
          .map((t) => t.id)
        const created: StoredAccount = {
          username,
          displayName: `${deptMeta.short}${role === 'dept_admin' ? '主管' : '专员'}`,
          role,
          salt,
          hash: await deriveHash(DEMO_MEMBER_PASSWORD, salt, DEFAULT_ITERATIONS),
          iterations: DEFAULT_ITERATIONS,
          phone: username,
          department: dept,
          gender: 'male',
          permission: 'active',
          departments: [dept],
          taskIds: role === 'staff' ? deptTaskIds : undefined,
          createdAt: nowIso,
          updatedAt: nowIso
        }
        writeAccounts([...accounts, created])
        target = created
      }
    }
  }

  if (!target) {
    throw new AuthError('未找到可用的测试账号')
  }

  const now = Date.now()
  const session = buildSessionFromAccount(target, {
    token: randomToken(),
    issuedAt: now,
    expiresAt: now + SESSION_TTL_REMEMBER_MS,
    remember: true
  })
  persistSession(session)
  return session
}

/* 按具体账号 username 免密快捷登录（用于运营部总经理/区域经理/区域督导三级验证） */
export async function quickDemoLoginByUsername(username: string): Promise<Session> {
  await ensureSeeded()
  const target = findAccount(username)
  if (!target) {
    throw new AuthError('未找到指定的测试账号')
  }
  const now = Date.now()
  const session = buildSessionFromAccount(target, {
    token: randomToken(),
    issuedAt: now,
    expiresAt: now + SESSION_TTL_REMEMBER_MS,
    remember: true
  })
  persistSession(session)
  return session
}

/* 外部门店员工快捷登录（演示用：从「加盟商管理」已开通权限的账号中选取） */
export function quickExternalDemoLogin(phone?: string): Session {
  const target = phone
    ? findStoreStaffByPhone(phone)
    : listActiveSopStaffAccounts()[0] ?? null
  if (!target || target.status !== 'active' || !target.canViewSop) {
    throw new AuthError('暂无已开通课程权限的非公司员工账号，请先在「加盟商管理」中开通')
  }
  const now = Date.now()
  const session = buildExternalSession(target, {
    token: randomToken(),
    issuedAt: now,
    expiresAt: now + SESSION_TTL_REMEMBER_MS,
    remember: true
  })
  persistSession(session)
  return session
}

export function getSession(): Session | null {
  const raw = localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY)
  if (!raw) return null
  try {
    const session = JSON.parse(raw) as Session
    if (!session.expiresAt || session.expiresAt <= Date.now()) {
      clearSession()
      return null
    }

    if (session.isExternal) {
      const extStaff = findStoreStaffByPhone(session.username)
      if (!extStaff || extStaff.status !== 'active' || !extStaff.canViewSop) {
        clearSession()
        return null
      }
      return buildExternalSession(extStaff, {
        token: session.token,
        issuedAt: session.issuedAt,
        expiresAt: session.expiresAt,
        remember: session.remember
      })
    }

    /* 每次读取时与账号表对齐：管理员改角色 / 部门 / 任务权限后立即生效 */
    const account = findAccount(session.username)
    if (!account) {
      clearSession()
      return null
    }
    if (account.role !== 'admin' && permissionOf(account) !== 'active') {
      clearSession()
      return null
    }

    return buildSessionFromAccount(account, {
      token: session.token,
      issuedAt: session.issuedAt,
      expiresAt: session.expiresAt,
      remember: session.remember
    })
  } catch {
    clearSession()
    return null
  }
}

export function isLoggedIn(): boolean {
  return getSession() !== null
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY)
  sessionStorage.removeItem(SESSION_KEY)
}

export function logout(): void {
  clearSession()
  setStoredBackendToken(null)
}

/**
 * 仅本地开发环境（import.meta.env.DEV）可用：列出全部已开通账号供快速切号（不受当前登录人权限过滤，确保随时能切回管理员）。
 */
export function listDevSwitchAccounts(): AccountSummary[] {
  if (!import.meta.env.DEV) return []
  const roleOrder: Record<AccountRole, number> = {
    admin: 0,
    dept_admin: 1,
    region_admin: 2,
    staff: 3
  }
  return readAccounts()
    .filter((a) => a.role === 'admin' || permissionOf(a) === 'active')
    .map(toSummary)
    .sort((a, b) => roleOrder[a.role] - roleOrder[b.role])
}

/**
 * 仅本地开发环境（import.meta.env.DEV）可用：快速切换已开通测试账号，免去反复退出输密码。
 * 生产构建自动禁止调用。
 */
export function devSwitchAccount(username: string): Session {
  if (!import.meta.env.DEV) {
    throw new AuthError('生产环境不支持快速切号')
  }
  const account = findAccount(username)
  if (!account) throw new AuthError('目标账号不存在')
  if (account.role !== 'admin' && permissionOf(account) !== 'active') {
    throw new AuthError('目标账号尚未开通')
  }
  const now = Date.now()
  const session = buildSessionFromAccount(account, {
    token: randomToken(),
    issuedAt: now,
    expiresAt: now + SESSION_TTL_REMEMBER_MS,
    remember: true
  })
  persistSession(session)
  return session
}

/**
 * 当前登录用户自助修改密码（兼容门店/公司 SOP 外部登录账号与总部内部账号）。
 */
export async function changeMyPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const session = getSession()
  if (!session) {
    throw new AuthError('请先登录后再修改密码')
  }
  const cleanCurrent = currentPassword.trim()
  const cleanNew = newPassword.trim()
  if (!cleanCurrent) {
    throw new AuthError('请输入当前密码')
  }
  if (cleanNew.length < 4 || cleanNew.length > 20) {
    throw new AuthError('新密码长度需为 4～20 位')
  }

  if (isExternalSession(session)) {
    try {
      updateStoreStaffPassword(session.username, cleanCurrent, cleanNew)
    } catch (err) {
      throw new AuthError(err instanceof Error ? err.message : '修改密码失败')
    }
    return
  }

  await ensureSeeded()
  const accounts = readAccounts()
  const index = accounts.findIndex((a) => a.username === session.username)
  if (index < 0) {
    throw new AuthError('未找到当前账号信息')
  }
  const account = accounts[index]
  const currentHash = await deriveHash(cleanCurrent, account.salt, account.iterations)
  if (currentHash !== account.hash) {
    throw new AuthError('当前密码不正确')
  }
  if (cleanNew === cleanCurrent) {
    throw new AuthError('新密码不能与当前密码相同')
  }

  const saltBytes = new Uint8Array(SALT_BYTES)
  crypto.getRandomValues(saltBytes)
  const salt = toBase64(saltBytes)
  const hash = await deriveHash(cleanNew, salt, DEFAULT_ITERATIONS)
  const nextAccounts = accounts.slice()
  nextAccounts[index] = {
    ...account,
    salt,
    hash,
    iterations: DEFAULT_ITERATIONS,
    updatedAt: new Date().toISOString()
  }
  writeAccounts(nextAccounts)

  const linkedPhone = account.phone?.trim() || account.username
  syncStoreStaffPasswordByPhone(linkedPhone, cleanNew)
}

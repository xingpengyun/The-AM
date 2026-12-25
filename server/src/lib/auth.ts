import type { FastifyReply, FastifyRequest } from 'fastify'
import { prisma } from './prisma.js'
import { sendFail } from './response.js'

export interface JwtUserPayload {
  sub: string
  username: string
  role: string
  isRootAdmin: boolean
}

export interface UserAccessContext {
  id: string
  username: string
  displayName: string
  role: string
  department: string | null
  isRootAdmin: boolean
  isAdmin: boolean
  departments: string[]
  modules: string[]
  provinces: string[]
}

export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    await request.jwtVerify()
  } catch {
    return sendFail(reply, 401, 'UNAUTHORIZED', '登录状态已失效，请重新登录')
  }
}

export async function requireAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    await request.jwtVerify()
  } catch {
    return sendFail(reply, 401, 'UNAUTHORIZED', '登录状态已失效，请重新登录')
  }
  const user = request.user as JwtUserPayload | undefined
  if (!user || !['admin', 'dept_admin', 'region_admin'].includes(user.role)) {
    return sendFail(reply, 403, 'UNAUTHORIZED', '需要管理员权限')
  }
}

export async function loadUserAccess(request: FastifyRequest): Promise<UserAccessContext | null> {
  const jwtUser = request.user as JwtUserPayload | undefined
  if (!jwtUser?.sub) return null
  const user = await prisma.sysUser.findFirst({
    where: { id: jwtUser.sub, deletedAt: null, status: 'active' },
    include: { scopes: true }
  })
  if (!user) return null

  const depts = new Set<string>()
  if (user.department) depts.add(user.department)
  for (const s of user.scopes) {
    if (s.scopeType === 'dept') depts.add(s.scopeKey)
  }

  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    department: user.department,
    isRootAdmin: user.isRootAdmin || user.role === 'admin',
    isAdmin: user.isRootAdmin || ['admin', 'dept_admin', 'region_admin'].includes(user.role),
    departments: Array.from(depts),
    modules: user.scopes.filter((s) => s.scopeType === 'module').map((s) => s.scopeKey),
    provinces: user.scopes.filter((s) => s.scopeType === 'province').map((s) => s.scopeKey)
  }
}

export function hasDeptAccess(access: UserAccessContext, dept: string): boolean {
  if (access.isRootAdmin) return true
  return access.departments.includes(dept)
}

export function hasModuleAccess(access: UserAccessContext, mod: string): boolean {
  if (access.isRootAdmin) return true
  return access.modules.includes(mod)
}

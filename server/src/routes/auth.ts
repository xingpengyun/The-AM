import type { FastifyInstance } from 'fastify'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAdmin, requireAuth, type JwtUserPayload } from '../lib/auth.js'
import { sendFail, sendOk } from '../lib/response.js'

const MAX_FAILED_ATTEMPTS = 5
const LOCK_MINUTES = 5

const loginSchema = z.object({
  username: z.string().trim().min(1, '请输入账号'),
  password: z.string().min(1, '请输入密码'),
  remember: z.boolean().optional().default(true)
})

const registerSchema = z.object({
  username: z.string().trim().min(2, '账号至少 2 个字符').max(40),
  password: z.string().min(3, '密码至少 3 个字符').max(64),
  displayName: z.string().trim().min(1, '请输入姓名').max(40),
  department: z.string().trim().optional().nullable()
})

const createUserSchema = z.object({
  username: z.string().trim().min(2).max(40),
  password: z.string().min(3).max(64).default('123456'),
  displayName: z.string().trim().min(1).max(40),
  role: z.enum(['admin', 'dept_admin', 'region_admin', 'member', 'staff']).default('staff'),
  department: z.string().trim().optional().nullable(),
  phone: z.string().trim().optional().nullable(),
  gender: z.string().trim().optional().nullable(),
  status: z.enum(['active', 'pending', 'disabled']).default('active'),
  departments: z.array(z.string()).optional(),
  tasks: z.array(z.string()).optional(),
  taskIds: z.array(z.string()).optional(),
  modules: z.array(z.string()).optional(),
  provinces: z.array(z.string()).optional()
})

const updateUserStatusSchema = z.object({
  status: z.enum(['active', 'pending', 'disabled']).optional(),
  role: z.enum(['admin', 'dept_admin', 'region_admin', 'member', 'staff']).optional(),
  displayName: z.string().trim().min(1).max(40).optional(),
  department: z.string().trim().optional().nullable(),
  departments: z.array(z.string()).optional(),
  tasks: z.array(z.string()).optional(),
  taskIds: z.array(z.string()).optional(),
  modules: z.array(z.string()).optional(),
  provinces: z.array(z.string()).optional()
})

function serializeUser(user: {
  id: string
  username: string
  displayName: string
  role: string
  department: string | null
  status: string
  isRootAdmin: boolean
  createdAt: Date
  updatedAt: Date
  scopes: Array<{ scopeType: string; scopeKey: string }>
}) {
  const departments = user.scopes.filter((s) => s.scopeType === 'dept').map((s) => s.scopeKey)
  const tasks = user.scopes.filter((s) => s.scopeType === 'task').map((s) => s.scopeKey)
  const modules = user.scopes.filter((s) => s.scopeType === 'module').map((s) => s.scopeKey)
  const provinces = user.scopes.filter((s) => s.scopeType === 'province').map((s) => s.scopeKey)

  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    department: user.department,
    status: user.status,
    isRootAdmin: user.isRootAdmin,
    departments,
    tasks,
    modules,
    provinces,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString()
  }
}

async function replaceScopes(
  userId: string,
  payload: {
    departments?: string[]
    tasks?: string[]
    modules?: string[]
    provinces?: string[]
  }
): Promise<void> {
  const pairs: Array<[string, string[] | undefined]> = [
    ['dept', payload.departments],
    ['task', payload.tasks],
    ['module', payload.modules],
    ['province', payload.provinces]
  ]
  for (const [scopeType, keys] of pairs) {
    if (keys === undefined) continue
    await prisma.sysUserScope.deleteMany({ where: { userId, scopeType } })
    const uniqueKeys = Array.from(new Set(keys.map((k) => k.trim()).filter(Boolean)))
    if (uniqueKeys.length > 0) {
      await prisma.sysUserScope.createMany({
        data: uniqueKeys.map((scopeKey) => ({ userId, scopeType, scopeKey }))
      })
    }
  }
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  /* 1. 登录 */
  app.post('/api/auth/login', async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body)
    if (!parsed.success) {
      return sendFail(
        reply,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? '登录参数有误'
      )
    }

    const { username, password, remember } = parsed.data
    const normalized = username.toLowerCase()

    const guard = await prisma.sysLoginGuard.findUnique({ where: { username: normalized } })
    const now = new Date()
    if (guard?.lockedUntil && guard.lockedUntil > now) {
      const remainMin = Math.ceil((guard.lockedUntil.getTime() - now.getTime()) / 60000)
      return sendFail(
        reply,
        429,
        'UNAUTHORIZED',
        `登录失败次数过多，请 ${remainMin} 分钟后再试`
      )
    }

    let user = await prisma.sysUser.findFirst({
      where: { username: normalized, deletedAt: null },
      include: { scopes: true }
    })
    if (!user && /^\d{6,20}$/.test(username.trim())) {
      const candidates = await prisma.sysUser.findMany({
        where: { deletedAt: null },
        include: { scopes: true }
      })
      user =
        candidates.find((u) => {
          const extra = u.extraJson as { phone?: string } | null
          return extra?.phone?.trim() === username.trim()
        }) ?? null
    }

    const matched = user ? await bcrypt.compare(password, user.passwordHash) : false
    if (!user || !matched) {
      const nextFailed = (guard?.failedCount ?? 0) + 1
      const lockedUntil =
        nextFailed >= MAX_FAILED_ATTEMPTS
          ? new Date(now.getTime() + LOCK_MINUTES * 60 * 1000)
          : null
      await prisma.sysLoginGuard.upsert({
        where: { username: normalized },
        create: {
          username: normalized,
          failedCount: nextFailed,
          lockedUntil,
          lastAttemptAt: now
        },
        update: {
          failedCount: nextFailed,
          lockedUntil,
          lastAttemptAt: now
        }
      })
      return sendFail(reply, 401, 'UNAUTHORIZED', '账号或密码错误')
    }

    if (user.status === 'pending') {
      return sendFail(reply, 403, 'UNAUTHORIZED', '账号正在审核中，请联系管理员开通')
    }
    if (user.status === 'disabled') {
      return sendFail(reply, 403, 'UNAUTHORIZED', '账号已被停用，请联系管理员')
    }

    if (guard) {
      await prisma.sysLoginGuard.delete({ where: { username: normalized } }).catch(() => undefined)
    }

    const payload: JwtUserPayload = {
      sub: user.id,
      username: user.username,
      role: user.role,
      isRootAdmin: user.isRootAdmin
    }
    const token = app.jwt.sign(payload, {
      expiresIn: remember ? '7d' : '8h'
    })

    return sendOk(reply, { token, user: serializeUser(user) }, '登录成功')
  })

  /* 2. 自助注册（默认 pending 待管理员审批） */
  app.post('/api/auth/register', async (request, reply) => {
    const parsed = registerSchema.safeParse(request.body)
    if (!parsed.success) {
      return sendFail(
        reply,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? '注册信息有误'
      )
    }

    const normalized = parsed.data.username.toLowerCase()
    const exists = await prisma.sysUser.findUnique({ where: { username: normalized } })
    if (exists) {
      return sendFail(reply, 409, 'CONFLICT', '该登录账号已存在')
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10)
    const created = await prisma.sysUser.create({
      data: {
        username: normalized,
        displayName: parsed.data.displayName,
        passwordHash,
        role: 'member',
        department: parsed.data.department ?? null,
        status: 'pending'
      },
      include: { scopes: true }
    })

    return sendOk(reply, serializeUser(created), '注册申请已提交，请等待管理员开通', 201)
  })

  /* 3. 获取当前登录态 */
  app.get('/api/auth/me', { preHandler: [requireAuth] }, async (request, reply) => {
    const jwtUser = request.user as JwtUserPayload
    const user = await prisma.sysUser.findFirst({
      where: { id: jwtUser.sub, deletedAt: null },
      include: { scopes: true }
    })
    if (!user) {
      return sendFail(reply, 401, 'UNAUTHORIZED', '账号不存在或已被删除')
    }
    return sendOk(reply, serializeUser(user), '获取成功')
  })

  /* 4. 管理员：人员列表 */
  app.get('/api/users', { preHandler: [requireAdmin] }, async (_request, reply) => {
    const users = await prisma.sysUser.findMany({
      where: { deletedAt: null },
      include: { scopes: true },
      orderBy: [{ isRootAdmin: 'desc' }, { createdAt: 'desc' }]
    })
    return sendOk(reply, users.map(serializeUser), '获取成功')
  })

  /* 5. 管理员：新增人员 */
  app.post('/api/users', { preHandler: [requireAdmin] }, async (request, reply) => {
    const parsed = createUserSchema.safeParse(request.body)
    if (!parsed.success) {
      return sendFail(
        reply,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? '人员信息有误'
      )
    }

    const normalized = parsed.data.username.toLowerCase()
    const exists = await prisma.sysUser.findUnique({ where: { username: normalized } })
    if (exists && !exists.deletedAt) {
      return sendFail(reply, 409, 'CONFLICT', '该账号已存在')
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10)
    const extraJson = {
      ...(parsed.data.phone ? { phone: parsed.data.phone } : {}),
      ...(parsed.data.gender ? { gender: parsed.data.gender } : {})
    }
    const created = exists
      ? await prisma.sysUser.update({
          where: { id: exists.id },
          data: {
            displayName: parsed.data.displayName,
            passwordHash,
            role: parsed.data.role,
            department: parsed.data.department ?? null,
            status: parsed.data.status,
            extraJson,
            deletedAt: null
          },
          include: { scopes: true }
        })
      : await prisma.sysUser.create({
          data: {
            username: normalized,
            displayName: parsed.data.displayName,
            passwordHash,
            role: parsed.data.role,
            department: parsed.data.department ?? null,
            status: parsed.data.status,
            extraJson
          },
          include: { scopes: true }
        })

    const deptScopes = parsed.data.departments ?? (parsed.data.department ? [parsed.data.department] : undefined)
    await replaceScopes(created.id, {
      departments: deptScopes,
      tasks: parsed.data.tasks ?? parsed.data.taskIds,
      modules: parsed.data.modules,
      provinces: parsed.data.provinces
    })
    const refreshed = await prisma.sysUser.findUniqueOrThrow({
      where: { id: created.id },
      include: { scopes: true }
    })
    return sendOk(reply, serializeUser(refreshed), '账号创建成功', 201)
  })

  /* 6. 管理员：更新人员状态与权限 */
  app.patch(
    '/api/users/:username/status',
    { preHandler: [requireAdmin] },
    async (request, reply) => {
      const { username } = request.params as { username: string }
      const parsed = updateUserStatusSchema.safeParse(request.body)
      if (!parsed.success) {
        return sendFail(
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? '更新参数有误'
        )
      }

      const normalized = username.toLowerCase()
      const target = await prisma.sysUser.findFirst({
        where: { username: normalized, deletedAt: null }
      })
      if (!target) {
        return sendFail(reply, 404, 'NOT_FOUND', '目标账号不存在')
      }
      if (target.isRootAdmin && parsed.data.status && parsed.data.status !== 'active') {
        return sendFail(reply, 400, 'BAD_REQUEST', '不可停用超级管理员账号')
      }

      await prisma.sysUser.update({
        where: { id: target.id },
        data: {
          status: parsed.data.status ?? target.status,
          role: target.isRootAdmin ? target.role : (parsed.data.role ?? target.role),
          displayName: parsed.data.displayName ?? target.displayName,
          department:
            parsed.data.department !== undefined ? parsed.data.department : target.department
        }
      })

      await replaceScopes(target.id, parsed.data)
      const updated = await prisma.sysUser.findUniqueOrThrow({
        where: { id: target.id },
        include: { scopes: true }
      })
      return sendOk(reply, serializeUser(updated), '账号已更新')
    }
  )

  /* 7. 管理员：软删除人员 */
  app.delete('/api/users/:username', { preHandler: [requireAdmin] }, async (request, reply) => {
    const { username } = request.params as { username: string }
    const normalized = username.toLowerCase()
    const target = await prisma.sysUser.findFirst({
      where: { username: normalized, deletedAt: null }
    })
    if (!target) {
      return sendFail(reply, 404, 'NOT_FOUND', '目标账号不存在')
    }
    if (target.isRootAdmin) {
      return sendFail(reply, 400, 'BAD_REQUEST', '不可删除超级管理员账号')
    }

    await prisma.sysUser.update({
      where: { id: target.id },
      data: { deletedAt: new Date(), status: 'disabled' }
    })
    return sendOk(reply, { username: normalized }, '账号已删除')
  })
}

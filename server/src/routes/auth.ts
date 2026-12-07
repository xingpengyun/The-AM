import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { fail, ok } from '../lib/response.js'

const loginSchema = z.object({
  username: z.string().trim().min(1, '请输入账号'),
  password: z.string().min(1, '请输入密码'),
  remember: z.boolean().optional()
})

const registerSchema = z.object({
  username: z.string().trim().min(2, '账号至少 2 个字符').max(64),
  displayName: z.string().trim().min(1, '请输入姓名').max(64),
  password: z.string().min(3, '密码至少 3 个字符').max(128),
  phone: z.string().trim().max(32).optional(),
  department: z.string().trim().max(32).optional(),
  gender: z.string().trim().max(16).optional()
})

const createUserSchema = registerSchema.extend({
  role: z.enum(['dept_admin', 'staff']).default('staff'),
  taskIds: z.array(z.string().trim().max(64)).optional()
})

const updateStatusSchema = z.object({
  status: z.enum(['pending', 'active', 'disabled'])
})

export interface JwtPayload {
  sub: string
  username: string
  role: string
}

export async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    await req.jwtVerify<JwtPayload>()
  } catch {
    return reply.status(401).send(fail('UNAUTHORIZED', '登录状态已失效，请重新登录', [], req.id))
  }
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/auth/login', async (req, reply) => {
    const parsed = loginSchema.safeParse(req.body)
    if (!parsed.success) {
      return reply.status(400).send(
        fail(
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? '登录参数有误',
          parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
          req.id
        )
      )
    }

    const { username, password, remember } = parsed.data
    const guard = await prisma.sysLoginGuard.findUnique({ where: { username } })
    if (guard?.lockedUntil && guard.lockedUntil > new Date()) {
      return reply
        .status(423)
        .send(fail('UNAUTHORIZED', '登录失败次数过多，请 5 分钟后再试', [], req.id))
    }

    const user = await prisma.sysUser.findUnique({
      where: { username },
      include: { scopes: true }
    })

    const valid = user ? await bcrypt.compare(password, user.passwordHash) : false
    if (!user || !valid) {
      const nextCount = (guard?.failCount ?? 0) + 1
      const lockedUntil = nextCount >= 5 ? new Date(Date.now() + 5 * 60 * 1000) : null
      await prisma.sysLoginGuard.upsert({
        where: { username },
        create: { username, failCount: nextCount, lockedUntil },
        update: { failCount: nextCount, lockedUntil }
      })
      return reply.status(401).send(fail('UNAUTHORIZED', '账号或密码错误', [], req.id))
    }

    if (user.permissionStatus !== 'active') {
      return reply
        .status(403)
        .send(
          fail(
            'UNAUTHORIZED',
            user.permissionStatus === 'pending' ? '账号待管理员审核开通' : '账号已被停用',
            [],
            req.id
          )
        )
    }

    if (guard) {
      await prisma.sysLoginGuard.delete({ where: { username } }).catch(() => undefined)
    }

    const expiresIn = remember ? '7d' : '8h'
    const token = app.jwt.sign(
      { sub: user.id.toString(), username: user.username, role: user.role } satisfies JwtPayload,
      { expiresIn }
    )

    return reply.send(
      ok(
        {
          token,
          user: {
            id: user.id.toString(),
            username: user.username,
            displayName: user.displayName,
            role: user.role,
            permissionStatus: user.permissionStatus,
            primaryDepartment: user.primaryDepartment,
            departments: user.scopes.filter((s) => s.scopeType === 'department').map((s) => s.scopeKey),
            taskIds: user.scopes.filter((s) => s.scopeType === 'task').map((s) => s.scopeKey),
            modules: user.scopes.filter((s) => s.scopeType === 'module').map((s) => s.scopeKey)
          }
        },
        '登录成功',
        req.id
      )
    )
  })

  app.post('/api/auth/register', async (req, reply) => {
    const parsed = registerSchema.safeParse(req.body)
    if (!parsed.success) {
      return reply.status(400).send(
        fail(
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? '注册参数有误',
          parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
          req.id
        )
      )
    }

    const { username, displayName, password, phone, department, gender } = parsed.data
    const exists = await prisma.sysUser.findUnique({ where: { username } })
    if (exists) {
      return reply
        .status(409)
        .send(fail('CONFLICT', '该账号已被注册', [{ field: 'username', message: '账号已存在' }], req.id))
    }

    const passwordHash = await bcrypt.hash(password, 10)
    const created = await prisma.sysUser.create({
      data: {
        username,
        displayName,
        passwordHash,
        phone: phone ?? '',
        gender: gender ?? null,
        primaryDepartment: department ?? null,
        role: 'staff',
        permissionStatus: 'pending',
        ...(department
          ? {
              scopes: {
                create: [{ scopeType: 'department', scopeKey: department }]
              }
            }
          : {})
      }
    })

    return reply.status(201).send(
      ok(
        {
          id: created.id.toString(),
          username: created.username,
          displayName: created.displayName,
          permissionStatus: created.permissionStatus
        },
        '注册成功，请等待管理员审核开通',
        req.id
      )
    )
  })

  app.post('/api/users', { preHandler: [requireAuth] }, async (req, reply) => {
    const parsed = createUserSchema.safeParse(req.body)
    if (!parsed.success) {
      return reply.status(400).send(
        fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '成员参数有误', [], req.id)
      )
    }

    const { username, displayName, password, phone, department, gender, role, taskIds } = parsed.data
    const exists = await prisma.sysUser.findUnique({ where: { username } })
    if (exists) {
      return reply.status(409).send(fail('CONFLICT', '该手机号已存在', [], req.id))
    }

    const scopesToCreate: Array<{ scopeType: 'department' | 'task'; scopeKey: string }> = []
    if (department) scopesToCreate.push({ scopeType: 'department', scopeKey: department })
    for (const tid of taskIds ?? []) {
      scopesToCreate.push({ scopeType: 'task', scopeKey: tid })
    }

    const passwordHash = await bcrypt.hash(password, 10)
    const created = await prisma.sysUser.create({
      data: {
        username,
        displayName,
        passwordHash,
        phone: phone ?? username,
        gender: gender ?? null,
        primaryDepartment: department ?? null,
        role,
        permissionStatus: 'active',
        ...(scopesToCreate.length > 0 ? { scopes: { create: scopesToCreate } } : {})
      }
    })

    return reply.status(201).send(
      ok(
        {
          id: created.id.toString(),
          username: created.username,
          displayName: created.displayName,
          role: created.role,
          permissionStatus: created.permissionStatus
        },
        '成员创建成功',
        req.id
      )
    )
  })

  app.patch('/api/users/:username/status', { preHandler: [requireAuth] }, async (req, reply) => {
    const { username } = req.params as { username: string }
    const parsed = updateStatusSchema.safeParse(req.body)
    if (!parsed.success) {
      return reply.status(400).send(fail('VALIDATION_ERROR', '状态参数有误', [], req.id))
    }

    const existing = await prisma.sysUser.findUnique({ where: { username } })
    if (!existing) {
      return reply.status(404).send(fail('NOT_FOUND', '账号不存在', [], req.id))
    }

    const updated = await prisma.sysUser.update({
      where: { username },
      data: { permissionStatus: parsed.data.status }
    })

    return reply.send(
      ok(
        {
          id: updated.id.toString(),
          username: updated.username,
          permissionStatus: updated.permissionStatus
        },
        '账号状态已更新',
        req.id
      )
    )
  })

  app.delete('/api/users/:username', { preHandler: [requireAuth] }, async (req, reply) => {
    const { username } = req.params as { username: string }
    const existing = await prisma.sysUser.findUnique({ where: { username } })
    if (!existing) {
      return reply.status(404).send(fail('NOT_FOUND', '账号不存在', [], req.id))
    }
    if (existing.role === 'admin' || existing.username === 'admin') {
      return reply.status(400).send(fail('BAD_REQUEST', '原始超级管理员不可删除', [], req.id))
    }

    await prisma.$transaction([
      prisma.sysLoginGuard.deleteMany({ where: { username: existing.username } }),
      prisma.sysUser.delete({ where: { id: existing.id } })
    ])

    return reply.send(ok({ username: existing.username }, '人员账号已删除', req.id))
  })

  app.get('/api/auth/me', { preHandler: [requireAuth] }, async (req, reply) => {
    const payload = req.user as JwtPayload
    const user = await prisma.sysUser.findUnique({
      where: { id: BigInt(payload.sub) },
      include: { scopes: true }
    })
    if (!user) {
      return reply.status(401).send(fail('UNAUTHORIZED', '账号不存在或已失效', [], req.id))
    }

    return reply.send(
      ok(
        {
          id: user.id.toString(),
          username: user.username,
          displayName: user.displayName,
          role: user.role,
          permissionStatus: user.permissionStatus,
          primaryDepartment: user.primaryDepartment,
          departments: user.scopes.filter((s) => s.scopeType === 'department').map((s) => s.scopeKey),
          taskIds: user.scopes.filter((s) => s.scopeType === 'task').map((s) => s.scopeKey),
          modules: user.scopes.filter((s) => s.scopeType === 'module').map((s) => s.scopeKey)
        },
        'ok',
        req.id
      )
    )
  })
}

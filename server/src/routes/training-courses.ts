import type { FastifyInstance } from 'fastify'
import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { hasDeptAccess, hasModuleAccess, loadUserAccess, requireAuth } from '../lib/auth.js'
import { sendFail, sendOk } from '../lib/response.js'

const staffSchema = z.object({
  storeId: z.string().trim().default(''),
  storeName: z.string().trim().min(1, '请填写门店名称'),
  region: z.string().trim().default(''),
  name: z.string().trim().min(1, '请填写员工姓名'),
  phone: z.string().trim().min(6, '请填写手机号'),
  role: z.string().trim().default('店员'),
  status: z.enum(['active', 'pending', 'disabled']).default('active'),
  canViewSop: z.boolean().default(true)
})

const assignmentSchema = z.object({
  storeId: z.string().trim().default(''),
  storeName: z.string().trim().min(1),
  title: z.string().trim().min(1),
  courseId: z.string().trim().default(''),
  assigneeName: z.string().trim().default(''),
  dueDate: z.string().trim().default('')
})

const courseLayoutSchema = z.object({
  categories: z.array(
    z.object({
      id: z.string().trim().min(1),
      name: z.string().trim().min(1),
      tone: z.string().trim().default('blue')
    })
  ),
  courses: z.array(
    z.object({
      id: z.string().trim().min(1),
      categoryId: z.string().trim().min(1),
      title: z.string().trim().min(1),
      type: z.string().trim().default('video'),
      mediaUrl: z.string().default(''),
      posterUrl: z.string().default(''),
      durationSec: z.number().int().min(0).default(0),
      extraJson: z.record(z.string(), z.unknown()).optional()
    })
  )
})

export async function trainingCourseRoutes(app: FastifyInstance): Promise<void> {
  function canManageTraining(access: NonNullable<Awaited<ReturnType<typeof loadUserAccess>>>): boolean {
    return (
      access.isRootAdmin ||
      hasModuleAccess(access, 'training') ||
      hasDeptAccess(access, 'peixun') ||
      hasDeptAccess(access, 'kefu')
    )
  }

  function canManageCourses(access: NonNullable<Awaited<ReturnType<typeof loadUserAccess>>>): boolean {
    return (
      access.isRootAdmin ||
      hasModuleAccess(access, 'course_manage') ||
      hasDeptAccess(access, 'peixun')
    )
  }

  /* 1. 加盟商门店员工账号 */
  app.get('/api/training/staff-accounts', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')
    if (!canManageTraining(access)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '未开通「加盟商管理」权限')
    }
    const items = await prisma.storeStaffAccount.findMany({ orderBy: { createdAt: 'desc' } })
    return sendOk(reply, items, '获取成功')
  })

  app.post('/api/training/staff-accounts', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')
    if (!canManageTraining(access)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '未开通「加盟商管理」权限')
    }

    const parsed = staffSchema.safeParse(request.body)
    if (!parsed.success) {
      return sendFail(reply, 400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '参数有误')
    }

    const exists = await prisma.storeStaffAccount.findUnique({ where: { phone: parsed.data.phone } })
    if (exists) return sendFail(reply, 409, 'CONFLICT', '该手机号已开通员工账号')

    const created = await prisma.storeStaffAccount.create({
      data: {
        ...parsed.data,
        createdBy: access.displayName
      }
    })
    return sendOk(reply, created, '员工账号已创建', 201)
  })

  app.delete(
    '/api/training/staff-accounts/:id',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const access = await loadUserAccess(request)
      if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')
      if (!canManageTraining(access)) {
        return sendFail(reply, 403, 'UNAUTHORIZED', '未开通「加盟商管理」权限')
      }

      const { id } = request.params as { id: string }
      const existing = await prisma.storeStaffAccount.findUnique({ where: { id } })
      if (!existing) return sendFail(reply, 404, 'NOT_FOUND', '未找到员工账号')

      await prisma.storeStaffAccount.delete({ where: { id } })
      return sendOk(reply, { id }, '员工账号已删除')
    }
  )

  /* 2. 培训任务下发 */
  app.get('/api/training/assignments', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')
    if (!canManageTraining(access)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '未开通「加盟商管理」权限')
    }
    const items = await prisma.trainingAssignment.findMany({ orderBy: { createdAt: 'desc' } })
    return sendOk(reply, items, '获取成功')
  })

  app.post('/api/training/assignments', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')
    if (!canManageTraining(access)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '未开通「加盟商管理」权限')
    }

    const parsed = assignmentSchema.safeParse(request.body)
    if (!parsed.success) return sendFail(reply, 400, 'VALIDATION_ERROR', '培训任务参数有误')

    const created = await prisma.trainingAssignment.create({ data: parsed.data })
    return sendOk(reply, created, '培训任务已下发', 201)
  })

  /* 3. 培训课件库（分类 + 课件） */
  app.get('/api/courses/layout', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')
    if (!canManageCourses(access)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '未开通「培训管理」权限')
    }

    const [categories, courses] = await Promise.all([
      prisma.courseCategory.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
      prisma.coursewareItem.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] })
    ])
    return sendOk(reply, { categories, courses }, '获取成功')
  })

  app.put('/api/courses/layout', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')
    if (!canManageCourses(access)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '未开通「培训管理」权限')
    }

    const parsed = courseLayoutSchema.safeParse(request.body)
    if (!parsed.success) return sendFail(reply, 400, 'VALIDATION_ERROR', '课件布局格式有误')

    await prisma.$transaction(async (tx) => {
      for (let i = 0; i < parsed.data.categories.length; i += 1) {
        const c = parsed.data.categories[i]
        await tx.courseCategory.upsert({
          where: { id: c.id },
          create: { id: c.id, name: c.name, tone: c.tone, sortOrder: i },
          update: { name: c.name, tone: c.tone, sortOrder: i }
        })
      }
      for (let i = 0; i < parsed.data.courses.length; i += 1) {
        const item = parsed.data.courses[i]
        await tx.coursewareItem.upsert({
          where: { id: item.id },
          create: {
            id: item.id,
            categoryId: item.categoryId,
            title: item.title,
            type: item.type,
            mediaUrl: item.mediaUrl,
            posterUrl: item.posterUrl,
            durationSec: item.durationSec,
            extraJson: (item.extraJson ?? {}) as Prisma.InputJsonValue,
            sortOrder: i
          },
          update: {
            categoryId: item.categoryId,
            title: item.title,
            type: item.type,
            mediaUrl: item.mediaUrl,
            posterUrl: item.posterUrl,
            durationSec: item.durationSec,
            extraJson: (item.extraJson ?? {}) as Prisma.InputJsonValue,
            sortOrder: i
          }
        })
      }
    })

    return sendOk(
      reply,
      { categories: parsed.data.categories.length, courses: parsed.data.courses.length },
      '课件库已保存'
    )
  })
}

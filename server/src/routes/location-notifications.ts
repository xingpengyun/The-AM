import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { hasDeptAccess, loadUserAccess, requireAuth } from '../lib/auth.js'
import { sendFail, sendOk } from '../lib/response.js'

const locationReviewSchema = z.object({
  mallName: z.string().trim().min(1, '请填写商圈/商场名称'),
  address: z.string().trim().default(''),
  province: z.string().trim().default(''),
  city: z.string().trim().default(''),
  lng: z.number().default(0),
  lat: z.number().default(0),
  supervisor: z.string().trim().default(''),
  remark: z.string().default('')
})

const commentSchema = z.object({
  content: z.string().trim().min(1, '请填写评审意见'),
  roleLabel: z.string().trim().default('')
})

const notificationSchema = z.object({
  recipientName: z.string().trim().min(1),
  kind: z.string().trim().default('lead_assign'),
  targetRole: z.string().trim().optional().nullable(),
  targetPath: z.string().trim().optional().nullable(),
  caseId: z.string().trim().default(''),
  customerTitle: z.string().trim().default(''),
  note: z.string().default(''),
  dept: z.string().trim().default('zhaoshang')
})

export async function locationNotificationRoutes(app: FastifyInstance): Promise<void> {
  /* 1. 选址评审（招商 / 区域 / 超管可访问） */
  function canUseLocationReview(access: NonNullable<Awaited<ReturnType<typeof loadUserAccess>>>): boolean {
    return (
      access.isRootAdmin ||
      hasDeptAccess(access, 'zhaoshang') ||
      hasDeptAccess(access, 'quyu') ||
      hasDeptAccess(access, 'yingjian')
    )
  }

  app.get('/api/location-reviews', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')
    if (!canUseLocationReview(access)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权查看选址评审点位')
    }

    const items = await prisma.locationReview.findMany({
      include: { comments: { orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'desc' }
    })
    return sendOk(reply, items, '获取成功')
  })

  app.post('/api/location-reviews', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')
    if (!canUseLocationReview(access)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权提交选址评审')
    }

    const parsed = locationReviewSchema.safeParse(request.body)
    if (!parsed.success) return sendFail(reply, 400, 'VALIDATION_ERROR', '选址信息有误')

    const created = await prisma.locationReview.create({
      data: {
        ...parsed.data,
        submitter: access.displayName,
        status: 'pending'
      },
      include: { comments: true }
    })
    return sendOk(reply, created, '选址点位已提交', 201)
  })

  app.post(
    '/api/location-reviews/:id/comments',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const access = await loadUserAccess(request)
      if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')
      if (!canUseLocationReview(access)) {
        return sendFail(reply, 403, 'UNAUTHORIZED', '无权发表选址评审意见')
      }

      const { id } = request.params as { id: string }
      const review = await prisma.locationReview.findUnique({ where: { id } })
      if (!review) return sendFail(reply, 404, 'NOT_FOUND', '未找到选址点位')

      const parsed = commentSchema.safeParse(request.body)
      if (!parsed.success) return sendFail(reply, 400, 'VALIDATION_ERROR', '评审意见不能为空')

      const comment = await prisma.locationComment.create({
        data: {
          reviewId: id,
          author: access.displayName,
          roleLabel: parsed.data.roleLabel || access.role,
          content: parsed.data.content
        }
      })
      await prisma.locationReview.update({ where: { id }, data: { status: 'reviewed' } })
      return sendOk(reply, comment, '评审意见已保存', 201)
    }
  )

  app.delete('/api/location-reviews/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')
    if (!canUseLocationReview(access)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权删除选址点位')
    }

    const { id } = request.params as { id: string }
    const review = await prisma.locationReview.findUnique({ where: { id } })
    if (!review) return sendFail(reply, 404, 'NOT_FOUND', '未找到选址点位')

    await prisma.locationReview.delete({ where: { id } })
    return sendOk(reply, { id }, '选址点位已删除')
  })

  /* 2. 站内通知（严格按当前登录人隔离，超管看全部） */
  app.get('/api/notifications', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const items = await prisma.appNotification.findMany({
      where: access.isRootAdmin
        ? undefined
        : {
            OR: [
              { recipientName: access.displayName },
              { dept: { in: access.departments.length > 0 ? access.departments : ['__none__'] } }
            ]
          },
      orderBy: { createdAt: 'desc' },
      take: 100
    })
    return sendOk(reply, items, '获取成功')
  })

  app.post('/api/notifications', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const parsed = notificationSchema.safeParse(request.body)
    if (!parsed.success) return sendFail(reply, 400, 'VALIDATION_ERROR', '通知参数有误')

    const created = await prisma.appNotification.create({
      data: {
        recipientName: parsed.data.recipientName,
        kind: parsed.data.kind,
        targetRole: parsed.data.targetRole ?? null,
        targetPath: parsed.data.targetPath ?? null,
        caseId: parsed.data.caseId,
        customerTitle: parsed.data.customerTitle,
        note: parsed.data.note,
        assignedBy: access.displayName,
        dept: parsed.data.dept
      }
    })
    return sendOk(reply, created, '通知已发送', 201)
  })

  app.patch('/api/notifications/:id/read', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const { id } = request.params as { id: string }
    const item = await prisma.appNotification.findUnique({ where: { id } })
    if (!item) return sendFail(reply, 404, 'NOT_FOUND', '未找到通知')
    if (
      !access.isRootAdmin &&
      item.recipientName !== access.displayName &&
      !hasDeptAccess(access, item.dept)
    ) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权操作他人通知')
    }

    const updated = await prisma.appNotification.update({ where: { id }, data: { read: true } })
    return sendOk(reply, updated, '已标为已读')
  })

  app.post('/api/notifications/read-all', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const res = await prisma.appNotification.updateMany({
      where: access.isRootAdmin
        ? { read: false }
        : { read: false, recipientName: access.displayName },
      data: { read: true }
    })
    return sendOk(reply, { updated: res.count }, '已全部标为已读')
  })
}

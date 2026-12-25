import type { FastifyInstance } from 'fastify'
import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { hasDeptAccess, loadUserAccess, requireAuth } from '../lib/auth.js'
import { sendFail, sendOk } from '../lib/response.js'

const taskUpsertSchema = z.object({
  storeName: z.string().trim().default(''),
  tasksJson: z.record(z.string(), z.unknown()).default({}),
  note: z.string().default('')
})

const rulesSchema = z.object({
  rulesJson: z.record(z.string(), z.unknown())
})

const filingSchema = z.object({
  storeName: z.string().trim().default(''),
  status: z.enum(['draft', 'submitted']).default('draft'),
  dataJson: z.record(z.string(), z.unknown()).default({})
})

export async function kefuRoutes(app: FastifyInstance): Promise<void> {
  /* 统一校验：仅客服部或超管可访问客服筹建与建档模块 */
  async function assertKefu(request: Parameters<typeof loadUserAccess>[0], reply: Parameters<typeof sendFail>[0]) {
    const access = await loadUserAccess(request)
    if (!access) {
      sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')
      return null
    }
    if (!hasDeptAccess(access, 'kefu')) {
      sendFail(reply, 403, 'UNAUTHORIZED', '仅客服部或管理员可访问客服筹建与建档数据')
      return null
    }
    return access
  }

  app.get('/api/kefu/tasks', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await assertKefu(request, reply)
    if (!access) return
    const items = await prisma.kefuStoreTask.findMany({ orderBy: { updatedAt: 'desc' } })
    return sendOk(reply, items, '获取成功')
  })

  app.put('/api/kefu/tasks/:storeId', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await assertKefu(request, reply)
    if (!access) return

    const { storeId } = request.params as { storeId: string }
    const parsed = taskUpsertSchema.safeParse(request.body)
    if (!parsed.success) return sendFail(reply, 400, 'VALIDATION_ERROR', '筹建任务数据格式有误')

    const saved = await prisma.kefuStoreTask.upsert({
      where: { storeId },
      create: {
        storeId,
        storeName: parsed.data.storeName,
        tasksJson: parsed.data.tasksJson as Prisma.InputJsonValue,
        note: parsed.data.note,
        updatedBy: access.displayName
      },
      update: {
        storeName: parsed.data.storeName,
        tasksJson: parsed.data.tasksJson as Prisma.InputJsonValue,
        note: parsed.data.note,
        updatedBy: access.displayName
      }
    })
    return sendOk(reply, saved, '客服筹建任务已保存')
  })

  app.get('/api/kefu/rules', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await assertKefu(request, reply)
    if (!access) return
    const rule = await prisma.kefuMilestoneRule.findUnique({ where: { id: 'default' } })
    return sendOk(reply, rule?.rulesJson ?? {}, '获取成功')
  })

  app.put('/api/kefu/rules', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await assertKefu(request, reply)
    if (!access) return

    const parsed = rulesSchema.safeParse(request.body)
    if (!parsed.success) return sendFail(reply, 400, 'VALIDATION_ERROR', '逾期规则格式有误')

    const saved = await prisma.kefuMilestoneRule.upsert({
      where: { id: 'default' },
      create: { id: 'default', rulesJson: parsed.data.rulesJson as Prisma.InputJsonValue },
      update: { rulesJson: parsed.data.rulesJson as Prisma.InputJsonValue }
    })
    return sendOk(reply, saved.rulesJson, '逾期规则已保存')
  })

  app.get('/api/kefu/filings', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await assertKefu(request, reply)
    if (!access) return
    const items = await prisma.kefuStoreFiling.findMany({ orderBy: { updatedAt: 'desc' } })
    return sendOk(reply, items, '获取成功')
  })

  app.put('/api/kefu/filings/:storeId', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await assertKefu(request, reply)
    if (!access) return

    const { storeId } = request.params as { storeId: string }
    const parsed = filingSchema.safeParse(request.body)
    if (!parsed.success) return sendFail(reply, 400, 'VALIDATION_ERROR', '建档资料格式有误')

    const isSubmitted = parsed.data.status === 'submitted'
    const saved = await prisma.kefuStoreFiling.upsert({
      where: { storeId },
      create: {
        storeId,
        storeName: parsed.data.storeName,
        status: parsed.data.status,
        dataJson: parsed.data.dataJson as Prisma.InputJsonValue,
        submittedBy: isSubmitted ? access.displayName : null,
        submittedAt: isSubmitted ? new Date() : null
      },
      update: {
        storeName: parsed.data.storeName,
        status: parsed.data.status,
        dataJson: parsed.data.dataJson as Prisma.InputJsonValue,
        submittedBy: isSubmitted ? access.displayName : undefined,
        submittedAt: isSubmitted ? new Date() : undefined
      }
    })
    return sendOk(reply, saved, isSubmitted ? '建档资料已提交' : '建档草稿已保存')
  })
}

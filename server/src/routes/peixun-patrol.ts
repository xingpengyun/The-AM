import type { FastifyInstance } from 'fastify'
import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { hasDeptAccess, loadUserAccess, requireAuth } from '../lib/auth.js'
import { sendFail, sendOk } from '../lib/response.js'

const laneSchema = z.object({
  id: z.string().trim().min(1).optional(),
  board: z.enum(['peixun', 'quyu']).default('peixun'),
  name: z.string().trim().min(1, '请填写泳道名称'),
  capacity: z.number().int().min(1).max(20).default(4),
  tone: z.string().trim().default('violet'),
  managerName: z.string().trim().optional().nullable(),
  supervisorUsername: z.string().trim().optional().nullable()
})

const scheduleSchema = z.object({
  board: z.enum(['peixun', 'quyu']).default('peixun'),
  laneId: z.string().trim().min(1),
  storeId: z.string().trim().default(''),
  storeName: z.string().trim().default(''),
  title: z.string().trim().min(1, '请填写排期标题'),
  description: z.string().default(''),
  startDate: z.string().trim().min(8),
  endDate: z.string().trim().min(8),
  tone: z.string().trim().default('violet'),
  taskKind: z.enum(['opening', 'inspection', 'teaching']).default('opening'),
  assignees: z.array(z.string()).default([]),
  completed: z.boolean().default(false)
})

const patrolReportSchema = z.object({
  category: z.enum(['opening', 'offline', 'online']).default('offline'),
  storeId: z.string().trim().min(1),
  storeName: z.string().trim().min(1),
  score: z.number().int().min(0).max(100).default(100),
  status: z.enum(['draft', 'submitted', 'rectified']).default('submitted'),
  summary: z.string().default(''),
  payloadJson: z.record(z.string(), z.unknown()).default({})
})

export async function peixunPatrolRoutes(app: FastifyInstance): Promise<void> {
  function canUseBoard(access: NonNullable<Awaited<ReturnType<typeof loadUserAccess>>>, board: string): boolean {
    if (access.isRootAdmin) return true
    if (board === 'peixun') return hasDeptAccess(access, 'peixun')
    return hasDeptAccess(access, 'quyu') || hasDeptAccess(access, 'compliance')
  }

  /* 1. 排期泳道查询与新建 */
  app.get('/api/peixun/lanes', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const q = request.query as { board?: string }
    const board = q.board === 'quyu' ? 'quyu' : 'peixun'
    if (!canUseBoard(access, board)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权查看该排期看板')
    }

    const lanes = await prisma.ganttLane.findMany({
      where: { board },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
    })
    return sendOk(reply, lanes, '获取成功')
  })

  app.post('/api/peixun/lanes', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const parsed = laneSchema.safeParse(request.body)
    if (!parsed.success) return sendFail(reply, 400, 'VALIDATION_ERROR', '泳道信息有误')
    if (!canUseBoard(access, parsed.data.board)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权新增该排期泳道')
    }

    const created = await prisma.ganttLane.create({
      data: {
        ...(parsed.data.id ? { id: parsed.data.id } : {}),
        board: parsed.data.board,
        name: parsed.data.name,
        capacity: parsed.data.capacity,
        tone: parsed.data.tone,
        managerName: parsed.data.managerName ?? null,
        supervisorUsername: parsed.data.supervisorUsername ?? null
      }
    })
    return sendOk(reply, created, '泳道已创建', 201)
  })

  /* 2. 排期条查询、创建、更新、考核与删除 */
  app.get('/api/peixun/schedules', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const q = request.query as { board?: string }
    const board = q.board === 'quyu' ? 'quyu' : 'peixun'
    if (!canUseBoard(access, board)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权查看该排期列表')
    }

    const items = await prisma.ganttSchedule.findMany({
      where: { board },
      orderBy: [{ startDate: 'asc' }, { createdAt: 'desc' }]
    })
    return sendOk(reply, items, '获取成功')
  })

  app.post('/api/peixun/schedules', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const parsed = scheduleSchema.safeParse(request.body)
    if (!parsed.success) return sendFail(reply, 400, 'VALIDATION_ERROR', '排期参数有误')
    if (!canUseBoard(access, parsed.data.board)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权新建排期')
    }

    const created = await prisma.ganttSchedule.create({
      data: {
        board: parsed.data.board,
        laneId: parsed.data.laneId,
        storeId: parsed.data.storeId,
        storeName: parsed.data.storeName,
        title: parsed.data.title,
        description: parsed.data.description,
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
        tone: parsed.data.tone,
        taskKind: parsed.data.taskKind,
        assigneesJson: parsed.data.assignees as Prisma.InputJsonValue,
        completed: parsed.data.completed
      }
    })
    return sendOk(reply, created, '排期已创建', 201)
  })

  app.delete('/api/peixun/schedules/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const { id } = request.params as { id: string }
    const existing = await prisma.ganttSchedule.findUnique({ where: { id } })
    if (!existing) return sendFail(reply, 404, 'NOT_FOUND', '未找到排期记录')
    if (!canUseBoard(access, existing.board)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权删除该排期')
    }

    await prisma.ganttSchedule.delete({ where: { id } })
    return sendOk(reply, { id }, '排期已删除')
  })

  /* 3. 区域 / 稽核巡检报告 */
  app.get('/api/patrol/reports', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    if (!access.isRootAdmin && !hasDeptAccess(access, 'quyu') && !hasDeptAccess(access, 'compliance')) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '仅区域督导、稽核或管理员可查看巡检报告')
    }

    const q = request.query as { category?: string; storeId?: string }
    const where: Prisma.PatrolReportWhereInput = {}
    if (q.category?.trim()) where.category = q.category.trim()
    if (q.storeId?.trim()) where.storeId = q.storeId.trim()

    const items = await prisma.patrolReport.findMany({
      where,
      orderBy: { createdAt: 'desc' }
    })
    return sendOk(reply, items, '获取成功')
  })

  app.post('/api/patrol/reports', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    if (!access.isRootAdmin && !hasDeptAccess(access, 'quyu') && !hasDeptAccess(access, 'compliance')) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权提交巡检报告')
    }

    const parsed = patrolReportSchema.safeParse(request.body)
    if (!parsed.success) return sendFail(reply, 400, 'VALIDATION_ERROR', '巡检报告数据有误')

    const created = await prisma.patrolReport.create({
      data: {
        category: parsed.data.category,
        storeId: parsed.data.storeId,
        storeName: parsed.data.storeName,
        inspectorName: access.displayName,
        inspectorUser: access.username,
        score: parsed.data.score,
        status: parsed.data.status,
        summary: parsed.data.summary,
        payloadJson: parsed.data.payloadJson as Prisma.InputJsonValue
      }
    })
    return sendOk(reply, created, '巡检报告已提交', 201)
  })
}

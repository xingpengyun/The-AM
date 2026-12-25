import type { FastifyInstance } from 'fastify'
import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { hasDeptAccess, loadUserAccess, requireAuth } from '../lib/auth.js'
import { sendFail, sendOk } from '../lib/response.js'

const casePayloadSchema = z.object({
  id: z.string().trim().min(1).max(80).optional(),
  dept: z.string().trim().min(1),
  title: z.string().trim().min(1, '请填写客户名称'),
  assignee: z.string().trim().default(''),
  handoffStatus: z
    .enum(['draft', 'pending_leader_review', 'rejected', 'handed_over_kefu'])
    .default('draft'),
  currentTaskId: z.string().trim().default(''),
  stepsJson: z.record(z.string(), z.unknown()).default({})
})

const handoffSchema = z.object({
  action: z.enum(['submit_review', 'approve_to_kefu', 'reject']),
  rejectReason: z.string().trim().optional()
})

export async function pipelineRoutes(app: FastifyInstance): Promise<void> {
  /* 1. 按部门查询客户流转列表（严格按部门鉴权隔离） */
  app.get('/api/pipeline/cases', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const q = request.query as { dept?: string; handoffStatus?: string }
    const where: Prisma.PipelineCaseWhereInput = { deletedAt: null }

    if (!access.isRootAdmin) {
      if (q.dept?.trim()) {
        if (!hasDeptAccess(access, q.dept.trim())) {
          return sendFail(reply, 403, 'UNAUTHORIZED', '无权查看其他部门客户流转数据')
        }
        where.dept = q.dept.trim()
      } else {
        where.dept = { in: access.departments.length > 0 ? access.departments : ['__none__'] }
      }
    } else if (q.dept?.trim()) {
      where.dept = q.dept.trim()
    }

    if (q.handoffStatus?.trim()) {
      where.handoffStatus = q.handoffStatus.trim()
    }

    const items = await prisma.pipelineCase.findMany({
      where,
      orderBy: { updatedAt: 'desc' }
    })
    return sendOk(reply, items, '获取成功')
  })

  /* 2. 新建客户流转记录 */
  app.post('/api/pipeline/cases', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const parsed = casePayloadSchema.safeParse(request.body)
    if (!parsed.success) {
      return sendFail(
        reply,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? '客户数据有误'
      )
    }

    if (!hasDeptAccess(access, parsed.data.dept)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权在未授权部门创建客户档案')
    }

    const created = await prisma.pipelineCase.create({
      data: {
        ...(parsed.data.id ? { id: parsed.data.id } : {}),
        dept: parsed.data.dept,
        title: parsed.data.title,
        assignee: parsed.data.assignee || access.displayName,
        handoffStatus: parsed.data.handoffStatus,
        submittedBy: access.displayName,
        currentTaskId: parsed.data.currentTaskId,
        stepsJson: parsed.data.stepsJson as Prisma.InputJsonValue
      }
    })
    return sendOk(reply, created, '客户档案已创建', 201)
  })

  /* 3. 更新客户流转记录 */
  app.put('/api/pipeline/cases/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const { id } = request.params as { id: string }
    const existing = await prisma.pipelineCase.findFirst({ where: { id, deletedAt: null } })
    if (!existing) return sendFail(reply, 404, 'NOT_FOUND', '未找到客户档案')
    if (!hasDeptAccess(access, existing.dept)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权修改其他部门客户档案')
    }

    const parsed = casePayloadSchema.partial().safeParse(request.body)
    if (!parsed.success) return sendFail(reply, 400, 'VALIDATION_ERROR', '更新内容有误')

    const updated = await prisma.pipelineCase.update({
      where: { id },
      data: {
        title: parsed.data.title ?? existing.title,
        assignee: parsed.data.assignee ?? existing.assignee,
        currentTaskId: parsed.data.currentTaskId ?? existing.currentTaskId,
        stepsJson: (parsed.data.stepsJson ?? existing.stepsJson) as Prisma.InputJsonValue
      }
    })
    return sendOk(reply, updated, '客户档案已更新')
  })

  /* 4. 审核与移交客服 */
  app.post(
    '/api/pipeline/cases/:id/handoff',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const access = await loadUserAccess(request)
      if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

      const { id } = request.params as { id: string }
      const existing = await prisma.pipelineCase.findFirst({ where: { id, deletedAt: null } })
      if (!existing) return sendFail(reply, 404, 'NOT_FOUND', '未找到客户档案')
      if (!hasDeptAccess(access, existing.dept)) {
        return sendFail(reply, 403, 'UNAUTHORIZED', '无权操作其他部门客户移交')
      }

      const parsed = handoffSchema.safeParse(request.body)
      if (!parsed.success) return sendFail(reply, 400, 'VALIDATION_ERROR', '移交动作参数有误')

      if (parsed.data.action === 'submit_review') {
        const updated = await prisma.pipelineCase.update({
          where: { id },
          data: { handoffStatus: 'pending_leader_review', submittedBy: access.displayName }
        })
        return sendOk(reply, updated, '已提交领导审核')
      }

      if (!access.isAdmin) {
        return sendFail(reply, 403, 'UNAUTHORIZED', '仅管理员或部门领导可执行审批/驳回')
      }

      if (parsed.data.action === 'reject') {
        const updated = await prisma.pipelineCase.update({
          where: { id },
          data: {
            handoffStatus: 'rejected',
            rejectReason: parsed.data.rejectReason || '信息不完整，请补充后重提'
          }
        })
        return sendOk(reply, updated, '已驳回修改')
      }

      const updated = await prisma.pipelineCase.update({
        where: { id },
        data: {
          dept: 'kefu',
          handoffFrom: existing.dept,
          handoffStatus: 'handed_over_kefu',
          handedOverAt: new Date(),
          rejectReason: null
        }
      })
      return sendOk(reply, updated, '审核通过并已移交客服部')
    }
  )

  /* 5. 软删除客户档案 */
  app.delete('/api/pipeline/cases/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const { id } = request.params as { id: string }
    const existing = await prisma.pipelineCase.findFirst({ where: { id, deletedAt: null } })
    if (!existing) return sendFail(reply, 404, 'NOT_FOUND', '未找到客户档案')
    if (!hasDeptAccess(access, existing.dept)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权删除其他部门客户档案')
    }

    await prisma.pipelineCase.update({ where: { id }, data: { deletedAt: new Date() } })
    return sendOk(reply, { id }, '客户档案已删除')
  })
}

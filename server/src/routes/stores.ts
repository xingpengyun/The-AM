import type { FastifyInstance } from 'fastify'
import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { hasDeptAccess, loadUserAccess, requireAuth } from '../lib/auth.js'
import { makePageResult, parsePageQuery, sendFail, sendOk } from '../lib/response.js'

const storePayloadSchema = z
  .object({
    id: z.string().trim().min(1).max(80).optional(),
    code: z.string().trim().max(40).optional().nullable(),
    name: z.string().trim().min(1, '请填写门店名称').max(120),
    status: z.string().trim().default('筹备中'),
    dept: z.string().trim().optional(),
    currentStage: z.string().trim().default('s1'),
    province: z.string().trim().default(''),
    city: z.string().trim().default(''),
    district: z.string().trim().default(''),
    address: z.string().trim().default(''),
    warehouse: z.string().trim().default(''),
    regionalManager: z.string().trim().default(''),
    franchiseeName: z.string().trim().default(''),
    phone: z.string().trim().default(''),
    openedAt: z.string().trim().default(''),
    sourceCaseId: z.string().trim().optional().nullable(),
    pinned: z.boolean().optional(),
    pinnedAt: z.string().optional().nullable()
  })
  .passthrough()

const advanceStageSchema = z.object({
  toStage: z.string().trim().min(2).max(10).optional(),
  dept: z.string().trim().min(2).max(32).optional()
})

const taskRecordBodySchema = z.object({
  record: z.object({
    id: z.string().trim().min(1).optional(),
    result: z.string().trim().default('pass'),
    status: z.string().trim().default('done'),
    executor: z.string().trim().default(''),
    completedAt: z.string().trim().default(''),
    partnerConfirm: z.string().trim().default(''),
    note: z.string().default(''),
    checked: z.boolean().default(false),
    attachments: z.array(z.string()).default([]),
    extraJson: z.record(z.string(), z.unknown()).optional()
  })
})

const communicationSchema = z.object({
  channel: z.enum(['phone', 'wechat']).default('phone'),
  summary: z.string().trim().min(1, '请填写沟通摘要'),
  at: z.string().trim().optional()
})

const STAGE_ORDER = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10', 's11']

const CORE_KEYS = new Set([
  'id',
  'code',
  'name',
  'status',
  'dept',
  'currentStage',
  'province',
  'city',
  'district',
  'address',
  'warehouse',
  'regionalManager',
  'franchiseeName',
  'phone',
  'openedAt',
  'sourceCaseId',
  'pinned',
  'pinnedAt',
  'createdAt',
  'updatedAt',
  'deletedAt'
])

function extractExtraJson(raw: Record<string, unknown>): Prisma.InputJsonValue {
  const extra: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (!CORE_KEYS.has(k) && v !== undefined) {
      extra[k] = v
    }
  }
  return extra as Prisma.InputJsonValue
}

function serializeStore(row: {
  id: string
  code: string | null
  name: string
  status: string
  dept: string
  currentStage: string
  province: string
  city: string
  district: string
  address: string
  warehouse: string
  regionalManager: string
  franchiseeName: string
  phone: string
  openedAt: string
  sourceCaseId: string | null
  pinned: boolean
  pinnedAt: Date | null
  extraJson: unknown
  createdAt: Date
  updatedAt: Date
}): Record<string, unknown> {
  const extra =
    row.extraJson && typeof row.extraJson === 'object' && !Array.isArray(row.extraJson)
      ? (row.extraJson as Record<string, unknown>)
      : {}
  return {
    ...extra,
    id: row.id,
    code: row.code ?? undefined,
    name: row.name,
    status: row.status,
    dept: row.dept,
    currentStage: row.currentStage,
    province: row.province,
    city: row.city,
    district: row.district,
    address: row.address,
    warehouse: row.warehouse,
    regionalManager: row.regionalManager,
    franchiseeName: row.franchiseeName,
    phone: row.phone,
    openedAt: row.openedAt,
    sourceCaseId: row.sourceCaseId ?? undefined,
    pinned: row.pinned,
    pinnedAt: row.pinnedAt ? row.pinnedAt.toISOString() : undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  }
}

export async function storeRoutes(app: FastifyInstance): Promise<void> {
  /* 1. 分页查询门店（服务端按角色与授权部门隔离） */
  app.get('/api/stores', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const q = request.query as {
      page?: string
      pageSize?: string
      status?: string
      dept?: string
      stage?: string
      province?: string
      keyword?: string
    }
    const { page, pageSize, skip } = parsePageQuery(q)

    const where: Prisma.StoreWhereInput = { deletedAt: null }

    /* 非超管仅能查询自身授权部门的门店，显式请求未授权部门直接返回 403 */
    if (!access.isRootAdmin) {
      if (q.dept?.trim()) {
        if (!hasDeptAccess(access, q.dept.trim())) {
          return sendFail(reply, 403, 'UNAUTHORIZED', '无权查看其他部门门店数据')
        }
        where.dept = q.dept.trim()
      } else {
        where.dept = { in: access.departments.length > 0 ? access.departments : ['__none__'] }
      }
    } else if (q.dept?.trim()) {
      where.dept = q.dept.trim()
    }

    if (q.status?.trim()) where.status = q.status.trim()
    if (q.stage?.trim()) where.currentStage = q.stage.trim()
    if (q.province?.trim()) {
      where.province = { contains: q.province.trim(), mode: 'insensitive' }
    }
    if (q.keyword?.trim()) {
      const kw = q.keyword.trim()
      where.OR = [
        { name: { contains: kw, mode: 'insensitive' } },
        { code: { contains: kw, mode: 'insensitive' } },
        { province: { contains: kw, mode: 'insensitive' } },
        { city: { contains: kw, mode: 'insensitive' } },
        { regionalManager: { contains: kw, mode: 'insensitive' } },
        { franchiseeName: { contains: kw, mode: 'insensitive' } }
      ]
    }

    const [total, rows] = await Promise.all([
      prisma.store.count({ where }),
      prisma.store.findMany({
        where,
        orderBy: [{ pinned: 'desc' }, { pinnedAt: 'desc' }, { updatedAt: 'desc' }],
        skip,
        take: pageSize
      })
    ])

    return sendOk(
      reply,
      makePageResult(rows.map(serializeStore), total, page, pageSize),
      '获取成功'
    )
  })

  /* 2. 获取单个门店详情 */
  app.get('/api/stores/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const { id } = request.params as { id: string }
    const row = await prisma.store.findFirst({ where: { id, deletedAt: null } })
    if (!row) return sendFail(reply, 404, 'NOT_FOUND', `未找到门店：${id}`)
    if (!hasDeptAccess(access, row.dept)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权查看其他部门门店详情')
    }
    return sendOk(reply, serializeStore(row), '获取成功')
  })

  /* 3. 新增门店 */
  app.post('/api/stores', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const parsed = storePayloadSchema.safeParse(request.body)
    if (!parsed.success) {
      return sendFail(
        reply,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? '门店信息不合法'
      )
    }

    const d = parsed.data
    const targetDept = d.dept || access.department || access.departments[0] || 'zhaoshang'
    if (!hasDeptAccess(access, targetDept)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权在未授权部门新增门店')
    }

    const extraJson = extractExtraJson(d as Record<string, unknown>)
    const created = await prisma.store.create({
      data: {
        ...(d.id ? { id: d.id } : {}),
        code: d.code || null,
        name: d.name,
        status: d.status,
        dept: targetDept,
        currentStage: d.currentStage,
        province: d.province,
        city: d.city,
        district: d.district,
        address: d.address,
        warehouse: d.warehouse,
        regionalManager: d.regionalManager,
        franchiseeName: d.franchiseeName,
        phone: d.phone,
        openedAt: d.openedAt,
        sourceCaseId: d.sourceCaseId || null,
        pinned: Boolean(d.pinned),
        pinnedAt: d.pinned ? new Date() : null,
        extraJson
      }
    })

    return sendOk(reply, serializeStore(created), '门店创建成功', 201)
  })

  /* 4. 更新门店 */
  app.put('/api/stores/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const { id } = request.params as { id: string }
    const existing = await prisma.store.findFirst({ where: { id, deletedAt: null } })
    if (!existing) return sendFail(reply, 404, 'NOT_FOUND', `未找到门店：${id}`)
    if (!hasDeptAccess(access, existing.dept)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权修改其他部门门店')
    }

    const parsed = storePayloadSchema.safeParse(request.body)
    if (!parsed.success) {
      return sendFail(
        reply,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? '门店信息不合法'
      )
    }

    const d = parsed.data
    const extraJson = extractExtraJson(d as Record<string, unknown>)
    const updated = await prisma.store.update({
      where: { id },
      data: {
        code: d.code !== undefined ? d.code || null : existing.code,
        name: d.name,
        status: d.status,
        dept: access.isRootAdmin ? (d.dept || existing.dept) : existing.dept,
        currentStage: d.currentStage || existing.currentStage,
        province: d.province,
        city: d.city,
        district: d.district,
        address: d.address,
        warehouse: d.warehouse,
        regionalManager: d.regionalManager,
        franchiseeName: d.franchiseeName,
        phone: d.phone,
        openedAt: d.openedAt,
        sourceCaseId: d.sourceCaseId !== undefined ? d.sourceCaseId || null : existing.sourceCaseId,
        pinned: d.pinned !== undefined ? d.pinned : existing.pinned,
        pinnedAt:
          d.pinned !== undefined
            ? d.pinned
              ? existing.pinnedAt ?? new Date()
              : null
            : existing.pinnedAt,
        extraJson
      }
    })

    return sendOk(reply, serializeStore(updated), '门店已更新')
  })

  /* 5. 切换门店置顶 */
  app.patch('/api/stores/:id/pin', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const { id } = request.params as { id: string }
    const existing = await prisma.store.findFirst({ where: { id, deletedAt: null } })
    if (!existing) return sendFail(reply, 404, 'NOT_FOUND', `未找到门店：${id}`)
    if (!hasDeptAccess(access, existing.dept)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权操作其他部门门店')
    }

    const nextPinned = !existing.pinned
    const updated = await prisma.store.update({
      where: { id },
      data: {
        pinned: nextPinned,
        pinnedAt: nextPinned ? new Date() : null
      }
    })
    return sendOk(reply, serializeStore(updated), nextPinned ? '已置顶' : '已取消置顶')
  })

  /* 6. 推进门店阶段 */
  app.post('/api/stores/:id/advance', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const { id } = request.params as { id: string }
    const existing = await prisma.store.findFirst({ where: { id, deletedAt: null } })
    if (!existing) return sendFail(reply, 404, 'NOT_FOUND', `未找到门店：${id}`)
    if (!hasDeptAccess(access, existing.dept)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权推进其他部门门店阶段')
    }

    const parsed = advanceStageSchema.safeParse(request.body ?? {})
    if (!parsed.success) return sendFail(reply, 400, 'VALIDATION_ERROR', '阶段参数有误')

    const idx = STAGE_ORDER.indexOf(existing.currentStage)
    const nextStage = parsed.data.toStage || STAGE_ORDER[Math.min(STAGE_ORDER.length - 1, idx + 1)]
    const updated = await prisma.store.update({
      where: { id },
      data: {
        currentStage: nextStage,
        dept: parsed.data.dept ?? existing.dept
      }
    })
    return sendOk(reply, serializeStore(updated), `已推进至 ${nextStage}`)
  })

  /* 7. 查询门店任务执行档案 */
  app.get('/api/stores/:id/task-records', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const { id } = request.params as { id: string }
    const store = await prisma.store.findFirst({ where: { id, deletedAt: null } })
    if (!store) return sendFail(reply, 404, 'NOT_FOUND', `未找到门店：${id}`)
    if (!hasDeptAccess(access, store.dept)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权查看其他部门门店任务档案')
    }

    const q = request.query as { page?: string; pageSize?: string; taskId?: string }
    const { page, pageSize, skip } = parsePageQuery(q)
    const where: Prisma.StoreTaskRecordWhereInput = { storeId: id }
    if (q.taskId?.trim()) where.taskId = q.taskId.trim()

    const [total, items] = await Promise.all([
      prisma.storeTaskRecord.count({ where }),
      prisma.storeTaskRecord.findMany({
        where,
        include: { communications: { orderBy: { createdAt: 'desc' } } },
        orderBy: { updatedAt: 'desc' },
        skip,
        take: pageSize
      })
    ])

    return sendOk(reply, makePageResult(items, total, page, pageSize), '获取成功')
  })

  /* 8. 保存门店单条任务执行记录 */
  app.put(
    '/api/stores/:id/task-records/:taskId',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const access = await loadUserAccess(request)
      if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

      const { id, taskId } = request.params as { id: string; taskId: string }
      const store = await prisma.store.findFirst({ where: { id, deletedAt: null } })
      if (!store) return sendFail(reply, 404, 'NOT_FOUND', `未找到门店：${id}`)
      if (!hasDeptAccess(access, store.dept)) {
        return sendFail(reply, 403, 'UNAUTHORIZED', '无权填报其他部门门店任务')
      }

      const parsed = taskRecordBodySchema.safeParse(request.body)
      if (!parsed.success) return sendFail(reply, 400, 'VALIDATION_ERROR', '任务记录格式有误')

      const r = parsed.data.record
      const saved = await prisma.storeTaskRecord.upsert({
        where: { storeId_taskId: { storeId: id, taskId } },
        create: {
          storeId: id,
          taskId,
          result: r.result,
          status: r.status,
          executor: r.executor || access.displayName,
          completedAt: r.completedAt,
          partnerConfirm: r.partnerConfirm,
          note: r.note,
          checked: r.checked,
          attachments: r.attachments as Prisma.InputJsonValue,
          extraJson: (r.extraJson ?? {}) as Prisma.InputJsonValue
        },
        update: {
          result: r.result,
          status: r.status,
          executor: r.executor || access.displayName,
          completedAt: r.completedAt,
          partnerConfirm: r.partnerConfirm,
          note: r.note,
          checked: r.checked,
          attachments: r.attachments as Prisma.InputJsonValue,
          extraJson: (r.extraJson ?? {}) as Prisma.InputJsonValue,
          submittedAt: new Date()
        }
      })

      return sendOk(reply, saved, '任务记录已保存')
    }
  )

  /* 9. 追加门店任务沟通记录 */
  app.post(
    '/api/stores/:id/task-records/:taskId/communications',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const access = await loadUserAccess(request)
      if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

      const { id, taskId } = request.params as { id: string; taskId: string }
      const store = await prisma.store.findFirst({ where: { id, deletedAt: null } })
      if (!store) return sendFail(reply, 404, 'NOT_FOUND', `未找到门店：${id}`)
      if (!hasDeptAccess(access, store.dept)) {
        return sendFail(reply, 403, 'UNAUTHORIZED', '无权记录其他部门门店沟通')
      }

      const parsed = communicationSchema.safeParse(request.body)
      if (!parsed.success) return sendFail(reply, 400, 'VALIDATION_ERROR', '沟通摘要不能为空')

      const record = await prisma.storeTaskRecord.upsert({
        where: { storeId_taskId: { storeId: id, taskId } },
        create: { storeId: id, taskId, executor: access.displayName },
        update: {}
      })

      const comm = await prisma.storeTaskCommunication.create({
        data: {
          taskRecordId: record.id,
          channel: parsed.data.channel,
          summary: parsed.data.summary,
          at: parsed.data.at || new Date().toISOString()
        }
      })

      return sendOk(reply, comm, '沟通记录已保存', 201)
    }
  )

  /* 10. 软删除单个门店 */
  app.delete('/api/stores/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')

    const { id } = request.params as { id: string }
    const existing = await prisma.store.findFirst({ where: { id, deletedAt: null } })
    if (!existing) return sendFail(reply, 404, 'NOT_FOUND', `未找到门店：${id}`)
    if (!hasDeptAccess(access, existing.dept)) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '无权删除其他部门门店')
    }

    await prisma.store.update({
      where: { id },
      data: { deletedAt: new Date() }
    })
    return sendOk(reply, { id }, '门店已删除')
  })

  /* 11. 清空全部门店（仅超管可操作） */
  app.delete('/api/stores', { preHandler: [requireAuth] }, async (request, reply) => {
    const access = await loadUserAccess(request)
    if (!access) return sendFail(reply, 401, 'UNAUTHORIZED', '账号无效或已被停用')
    if (!access.isRootAdmin) {
      return sendFail(reply, 403, 'UNAUTHORIZED', '仅超级管理员可清空全部门店')
    }

    const result = await prisma.store.updateMany({
      where: { deletedAt: null },
      data: { deletedAt: new Date() }
    })
    return sendOk(reply, { cleared: true, count: result.count }, '已清空全部门店')
  })
}

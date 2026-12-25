import type { FastifyInstance } from 'fastify'
import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../lib/auth.js'
import { makePageResult, parsePageQuery, sendFail, sendOk } from '../lib/response.js'

const storePayloadSchema = z
  .object({
    id: z.string().trim().min(1).max(80).optional(),
    code: z.string().trim().max(40).optional().nullable(),
    name: z.string().trim().min(1, '请填写门店名称').max(120),
    status: z.string().trim().default('筹备中'),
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

const CORE_KEYS = new Set([
  'id',
  'code',
  'name',
  'status',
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
  /* 1. 分页查询门店（置顶优先，按更新时间倒序） */
  app.get('/api/stores', { preHandler: [requireAuth] }, async (request, reply) => {
    const q = request.query as {
      page?: string
      pageSize?: string
      status?: string
      province?: string
      keyword?: string
    }
    const { page, pageSize, skip } = parsePageQuery(q)

    const where: Prisma.StoreWhereInput = { deletedAt: null }
    if (q.status?.trim()) {
      where.status = q.status.trim()
    }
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
    const { id } = request.params as { id: string }
    const row = await prisma.store.findFirst({ where: { id, deletedAt: null } })
    if (!row) {
      return sendFail(reply, 404, 'NOT_FOUND', `未找到门店：${id}`)
    }
    return sendOk(reply, serializeStore(row), '获取成功')
  })

  /* 3. 新增门店 */
  app.post('/api/stores', { preHandler: [requireAuth] }, async (request, reply) => {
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
    const created = await prisma.store.create({
      data: {
        ...(d.id ? { id: d.id } : {}),
        code: d.code || null,
        name: d.name,
        status: d.status,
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

  /* 4. 更新门店全量信息 */
  app.put('/api/stores/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = storePayloadSchema.safeParse(request.body)
    if (!parsed.success) {
      return sendFail(
        reply,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? '门店信息不合法'
      )
    }

    const existing = await prisma.store.findFirst({ where: { id, deletedAt: null } })
    if (!existing) {
      return sendFail(reply, 404, 'NOT_FOUND', `未找到门店：${id}`)
    }

    const d = parsed.data
    const extraJson = extractExtraJson(d as Record<string, unknown>)
    const updated = await prisma.store.update({
      where: { id },
      data: {
        code: d.code !== undefined ? d.code || null : existing.code,
        name: d.name,
        status: d.status,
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
    const { id } = request.params as { id: string }
    const existing = await prisma.store.findFirst({ where: { id, deletedAt: null } })
    if (!existing) {
      return sendFail(reply, 404, 'NOT_FOUND', `未找到门店：${id}`)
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

  /* 6. 软删除单个门店 */
  app.delete('/api/stores/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const existing = await prisma.store.findFirst({ where: { id, deletedAt: null } })
    if (!existing) {
      return sendFail(reply, 404, 'NOT_FOUND', `未找到门店：${id}`)
    }
    await prisma.store.update({
      where: { id },
      data: { deletedAt: new Date() }
    })
    return sendOk(reply, { id }, '门店已删除')
  })

  /* 7. 软清空全部门店 */
  app.delete('/api/stores', { preHandler: [requireAuth] }, async (_request, reply) => {
    const result = await prisma.store.updateMany({
      where: { deletedAt: null },
      data: { deletedAt: new Date() }
    })
    return sendOk(reply, { cleared: true, count: result.count }, '已清空全部门店')
  })
}

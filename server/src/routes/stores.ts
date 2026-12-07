import type { FastifyInstance } from 'fastify'
import { Prisma, StoreStatus } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { buildPageResult, fail, ok } from '../lib/response.js'
import { requireAuth } from './auth.js'

const statusLabelToEnum: Record<'营业中' | '筹备中' | '闭店', StoreStatus> = {
  营业中: StoreStatus.OPERATING,
  筹备中: StoreStatus.PREPARING,
  闭店: StoreStatus.CLOSED
}

const enumToStatusLabel: Record<StoreStatus, '营业中' | '筹备中' | '闭店'> = {
  OPERATING: '营业中',
  PREPARING: '筹备中',
  CLOSED: '闭店'
}

function parseOptionalDate(raw?: string): Date | null {
  if (!raw || !raw.trim() || raw.trim() === '-') return null
  const d = new Date(raw.trim())
  return Number.isNaN(d.getTime()) ? null : d
}

const storeBodySchema = z.object({
  id: z.string().trim().max(64).optional(),
  name: z.string().trim().min(1, '请输入门店名称').max(128),
  status: z.enum(['营业中', '筹备中', '闭店']).default('筹备中'),
  province: z.string().trim().max(32).default(''),
  city: z.string().trim().max(32).default(''),
  address: z.string().trim().max(255).default(''),
  warehouse: z.string().trim().max(64).default(''),
  cooperationMode: z.string().trim().max(16).default(''),
  cityTier: z.string().trim().max(16).default(''),
  menuPricing: z.string().trim().max(32).default(''),
  marketingActivity: z.string().trim().max(255).default(''),
  managementFee: z.string().trim().max(64).default(''),
  openedAt: z.string().trim().max(32).optional(),
  franchiseeName: z.string().trim().max(64).default(''),
  phone: z.string().trim().max(32).default(''),
  email: z.string().trim().max(128).optional(),
  signDate: z.string().trim().max(32).optional(),
  coopTerm: z.string().trim().max(32).optional(),
  contractAmount: z.string().trim().max(64).optional(),
  deposit: z.string().trim().max(64).optional(),
  storeArea: z.string().trim().max(32).optional(),
  rent: z.string().trim().max(64).optional(),
  bizCircleType: z.string().trim().max(64).optional(),
  bizManager: z.string().trim().max(64).optional(),
  regionalManager: z.string().trim().max(64).default(''),
  remark: z.string().default(''),
  sourceCaseId: z.string().trim().max(64).optional(),
  pinned: z.boolean().optional(),
  pinnedAt: z.string().optional(),
  drawings: z.record(z.unknown()).optional(),
  importedFields: z
    .array(z.object({ key: z.string(), label: z.string(), value: z.string() }))
    .optional()
})

function serializeStore(row: NonNullable<Awaited<ReturnType<typeof prisma.store.findFirst>>>) {
  const extra = (row.extraJson ?? {}) as {
    drawings?: Record<string, unknown>
    importedFields?: Array<{ key: string; label: string; value: string }>
  }
  return {
    id: row.id,
    name: row.name,
    status: enumToStatusLabel[row.status],
    province: row.province,
    city: row.city,
    address: row.address,
    warehouse: row.warehouse,
    cooperationMode: row.cooperationMode,
    cityTier: row.cityTier,
    menuPricing: row.menuPricing,
    marketingActivity: row.marketingActivity,
    managementFee: row.managementFee,
    openedAt: row.openedAt ? row.openedAt.toISOString().slice(0, 10) : '',
    franchiseeName: row.franchiseeName,
    phone: row.phone,
    email: row.email ?? '',
    signDate: row.signDate ? row.signDate.toISOString().slice(0, 10) : '',
    coopTerm: row.coopTerm ?? '',
    contractAmount: row.contractAmount ?? '',
    deposit: row.deposit ?? '',
    storeArea: row.storeArea ?? '',
    rent: row.rent ?? '',
    bizCircleType: row.bizCircleType ?? '',
    bizManager: row.bizManager ?? '',
    regionalManager: row.regionalManager,
    remark: row.remark,
    pinned: row.pinned,
    pinnedAt: row.pinnedAt ? row.pinnedAt.toISOString() : undefined,
    sourceCaseId: row.sourceCaseId ?? undefined,
    drawings: extra.drawings,
    importedFields: extra.importedFields
  }
}

export async function storeRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/stores', { preHandler: [requireAuth] }, async (req, reply) => {
    const query = req.query as {
      page?: string
      pageSize?: string
      status?: '营业中' | '筹备中' | '闭店'
      province?: string
      keyword?: string
    }

    const page = Math.max(1, Number(query.page ?? 1) || 1)
    const pageSize = Math.min(200, Math.max(1, Number(query.pageSize ?? 200) || 200))
    const statusFilter = query.status ? statusLabelToEnum[query.status] : undefined
    const kw = query.keyword?.trim()

    const where = {
      deletedAt: null,
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(query.province ? { province: query.province } : {}),
      ...(kw
        ? {
            OR: [
              { name: { contains: kw, mode: 'insensitive' as const } },
              { province: { contains: kw, mode: 'insensitive' as const } },
              { city: { contains: kw, mode: 'insensitive' as const } },
              { franchiseeName: { contains: kw, mode: 'insensitive' as const } }
            ]
          }
        : {})
    }

    const [total, rows] = await Promise.all([
      prisma.store.count({ where }),
      prisma.store.findMany({
        where,
        orderBy: [{ pinned: 'desc' }, { updatedAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize
      })
    ])

    return reply.send(
      ok(buildPageResult(rows.map(serializeStore), page, pageSize, total), 'ok', req.id)
    )
  })

  app.post('/api/stores', { preHandler: [requireAuth] }, async (req, reply) => {
    const parsed = storeBodySchema.safeParse(req.body)
    if (!parsed.success) {
      return reply.status(400).send(
        fail(
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? '门店参数有误',
          parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
          req.id
        )
      )
    }

    const d = parsed.data
    const extraJson =
      d.drawings || d.importedFields
        ? ({ drawings: d.drawings, importedFields: d.importedFields } as Prisma.InputJsonValue)
        : undefined

    const created = await prisma.store.create({
      data: {
        ...(d.id ? { id: d.id } : {}),
        name: d.name,
        status: statusLabelToEnum[d.status],
        province: d.province,
        city: d.city,
        address: d.address,
        warehouse: d.warehouse,
        cooperationMode: d.cooperationMode,
        cityTier: d.cityTier,
        menuPricing: d.menuPricing,
        marketingActivity: d.marketingActivity,
        managementFee: d.managementFee,
        openedAt: parseOptionalDate(d.openedAt),
        franchiseeName: d.franchiseeName,
        phone: d.phone,
        email: d.email || null,
        signDate: parseOptionalDate(d.signDate),
        coopTerm: d.coopTerm || null,
        contractAmount: d.contractAmount || null,
        deposit: d.deposit || null,
        storeArea: d.storeArea || null,
        rent: d.rent || null,
        bizCircleType: d.bizCircleType || null,
        bizManager: d.bizManager || null,
        regionalManager: d.regionalManager,
        remark: d.remark,
        sourceCaseId: d.sourceCaseId || null,
        extraJson,
        pinned: d.pinned ?? false,
        pinnedAt: d.pinned ? new Date() : null
      }
    })

    return reply.status(201).send(ok(serializeStore(created), '门店创建成功', req.id))
  })

  app.put('/api/stores/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string }
    const parsed = storeBodySchema.safeParse(req.body)
    if (!parsed.success) {
      return reply.status(400).send(
        fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '门店参数有误', [], req.id)
      )
    }

    const existing = await prisma.store.findFirst({ where: { id, deletedAt: null } })
    if (!existing) {
      return reply.status(404).send(fail('NOT_FOUND', '门店不存在', [], req.id))
    }

    const d = parsed.data
    const extraJson =
      d.drawings || d.importedFields
        ? ({ drawings: d.drawings, importedFields: d.importedFields } as Prisma.InputJsonValue)
        : undefined

    const updated = await prisma.store.update({
      where: { id },
      data: {
        name: d.name,
        status: statusLabelToEnum[d.status],
        province: d.province,
        city: d.city,
        address: d.address,
        warehouse: d.warehouse,
        cooperationMode: d.cooperationMode,
        cityTier: d.cityTier,
        menuPricing: d.menuPricing,
        marketingActivity: d.marketingActivity,
        managementFee: d.managementFee,
        openedAt: parseOptionalDate(d.openedAt),
        franchiseeName: d.franchiseeName,
        phone: d.phone,
        email: d.email || null,
        signDate: parseOptionalDate(d.signDate),
        coopTerm: d.coopTerm || null,
        contractAmount: d.contractAmount || null,
        deposit: d.deposit || null,
        storeArea: d.storeArea || null,
        rent: d.rent || null,
        bizCircleType: d.bizCircleType || null,
        bizManager: d.bizManager || null,
        regionalManager: d.regionalManager,
        remark: d.remark,
        sourceCaseId: d.sourceCaseId || null,
        ...(extraJson !== undefined ? { extraJson } : {}),
        ...(d.pinned !== undefined ? { pinned: d.pinned } : {})
      }
    })

    return reply.send(ok(serializeStore(updated), '门店更新成功', req.id))
  })

  app.patch('/api/stores/:id/pin', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string }
    const existing = await prisma.store.findFirst({ where: { id, deletedAt: null } })
    if (!existing) {
      return reply.status(404).send(fail('NOT_FOUND', '门店不存在', [], req.id))
    }

    const nextPinned = !existing.pinned
    const updated = await prisma.store.update({
      where: { id },
      data: {
        pinned: nextPinned,
        pinnedAt: nextPinned ? new Date() : null
      }
    })

    return reply.send(ok(serializeStore(updated), '置顶状态已更新', req.id))
  })

  app.delete('/api/stores/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string }
    const existing = await prisma.store.findFirst({ where: { id, deletedAt: null } })
    if (!existing) {
      return reply.status(404).send(fail('NOT_FOUND', '门店不存在', [], req.id))
    }

    await prisma.store.update({
      where: { id },
      data: { deletedAt: new Date() }
    })

    return reply.send(ok({ id }, '门店已删除', req.id))
  })
}

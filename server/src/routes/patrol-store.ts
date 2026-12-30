import type { FastifyInstance } from 'fastify'
import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import {
  cleanupExpiredPatrolPhotos,
  DEFAULT_PATROL_PHOTO_RETENTION_DAYS,
  externalizePatrolReportMedia,
  externalizeRectifyTaskMedia,
  getPatrolMediaStats
} from '../lib/patrol-media.js'
import { notifyExternalKeyChange } from './state.js'

const LEGACY_REPORTS_KEY = 'bonbon:patrol-reports:v1'
const LEGACY_RECTIFY_KEY = 'bonbon:patrol-rectify-tasks:v1'

const reportInputSchema = z
  .object({
    id: z.string().min(1).max(160),
    category: z.enum(['opening', 'offline', 'online']).default('offline'),
    storeId: z.string().default(''),
    storeName: z.string().min(1).max(200)
  })
  .passthrough()

const rectifyInputSchema = z
  .object({
    id: z.string().min(1).max(160),
    reportId: z.string().min(1).max(160),
    storeName: z.string().min(1).max(200),
    status: z
      .enum(['pending', 'submitted', 'approved', 'escalated_special', 'audit_dismissed'])
      .default('pending')
  })
  .passthrough()

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function isSelfCheckRecord(raw: Record<string, unknown>): boolean {
  if (raw.isSelfCheck === true) return true
  if (str(raw.region) === '门店自检') return true
  if (str(raw.inspectorName).includes('自检')) return true
  return false
}

function deriveReportStatus(raw: Record<string, unknown>): string {
  if (str(raw.supervisorConfirmedAt)) return 'confirmed'
  if (raw.status === 'closed' || raw.status === 'confirmed') return raw.status
  return 'submitted'
}

function extractReportColumns(raw: Record<string, unknown>) {
  const id = str(raw.id)
  const categoryRaw = str(raw.category, 'offline')
  const category =
    categoryRaw === 'opening' || categoryRaw === 'online' ? categoryRaw : 'offline'
  const scoreVal =
    typeof raw.score === 'number' && Number.isFinite(raw.score)
      ? Math.round(raw.score)
      : null
  const confirmedAt = str(raw.supervisorConfirmedAt).trim()
  return {
    id,
    category,
    isSelfCheck: isSelfCheckRecord(raw),
    storeId: str(raw.storeId),
    storeName: str(raw.storeName, '未命名门店'),
    region: str(raw.region),
    inspectorName: str(raw.inspectorName),
    inspectorUsername: str(raw.inspectorUsername),
    patrolDate: str(raw.patrolDate),
    submittedAt: str(raw.submittedAt),
    score: scoreVal,
    status: deriveReportStatus(raw),
    summary: str(raw.summary),
    supervisorConfirmedAt: confirmedAt || null,
    payloadJson: raw as Prisma.InputJsonValue
  }
}

function extractRectifyColumns(raw: Record<string, unknown>) {
  const statusRaw = str(raw.status, 'pending')
  const status = [
    'pending',
    'submitted',
    'approved',
    'escalated_special',
    'audit_dismissed'
  ].includes(statusRaw)
    ? statusRaw
    : 'pending'
  return {
    id: str(raw.id),
    reportId: str(raw.reportId),
    storeId: str(raw.storeId),
    storeName: str(raw.storeName, '未命名门店'),
    region: str(raw.region),
    inspectorName: str(raw.inspectorName),
    inspectorUsername: str(raw.inspectorUsername),
    categoryLabel: str(raw.categoryLabel),
    status,
    deadlineAt: str(raw.deadlineAt),
    payloadJson: raw as Prisma.InputJsonValue
  }
}

let migrationPromise: Promise<void> | null = null
let cleanupTimer: ReturnType<typeof setInterval> | null = null

async function runLegacyMigrationOnce(): Promise<void> {
  const [reportsRow, rectifyRow] = await Promise.all([
    prisma.appKvState.findUnique({ where: { key: LEGACY_REPORTS_KEY } }),
    prisma.appKvState.findUnique({ where: { key: LEGACY_RECTIFY_KEY } })
  ])

  let migratedReports = 0
  let migratedRectify = 0

  if (reportsRow?.value) {
    try {
      const parsed = JSON.parse(reportsRow.value)
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (!item || typeof item !== 'object' || Array.isArray(item)) continue
          const rec = item as Record<string, unknown>
          if (!str(rec.id)) continue
          const slim = await externalizePatrolReportMedia(rec)
          const cols = extractReportColumns(slim)
          const { id, ...updateCols } = cols
          await prisma.patrolReport.upsert({
            where: { id },
            create: cols,
            update: updateCols
          })
          migratedReports += 1
        }
      }
      await prisma.appKvState.deleteMany({ where: { key: LEGACY_REPORTS_KEY } })
    } catch (err) {
      console.error('[patrol-store] 迁移 legacy patrol reports 失败:', err)
      throw err
    }
  }

  if (rectifyRow?.value) {
    try {
      const parsed = JSON.parse(rectifyRow.value)
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (!item || typeof item !== 'object' || Array.isArray(item)) continue
          const rec = item as Record<string, unknown>
          if (!str(rec.id) || !str(rec.reportId)) continue
          const slim = await externalizeRectifyTaskMedia(rec)
          const cols = extractRectifyColumns(slim)
          const { id: _id, reportId, ...updateCols } = cols
          await prisma.patrolRectifyTask.upsert({
            where: { reportId },
            create: cols,
            update: updateCols
          })
          migratedRectify += 1
        }
      }
      await prisma.appKvState.deleteMany({ where: { key: LEGACY_RECTIFY_KEY } })
    } catch (err) {
      console.error('[patrol-store] 迁移 legacy rectify tasks 失败:', err)
      throw err
    }
  }

  if (migratedReports > 0 || migratedRectify > 0) {
    console.info(
      `[patrol-store] 已自动完成 KV -> PostgreSQL 独立分表迁移：reports=${migratedReports}, rectifyTasks=${migratedRectify}`
    )
    notifyExternalKeyChange([LEGACY_REPORTS_KEY, LEGACY_RECTIFY_KEY])
  }
}

export function migrateLegacyPatrolKvIfNeeded(): Promise<void> {
  if (!migrationPromise) {
    migrationPromise = runLegacyMigrationOnce().catch((err) => {
      migrationPromise = null
      throw err
    })
  }
  return migrationPromise
}

function clampPage(raw: unknown, fallback = 1): number {
  const n = Number(raw)
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : fallback
}

function clampPageSize(raw: unknown, fallback = 500): number {
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= 0) return fallback
  return Math.min(Math.max(1, Math.floor(n)), 2000)
}

export async function patrolStoreRoutes(app: FastifyInstance): Promise<void> {
  // 启动时自动迁移遗留 KV 并执行一次过期照片清理
  void migrateLegacyPatrolKvIfNeeded()
    .then(() => cleanupExpiredPatrolPhotos(DEFAULT_PATROL_PHOTO_RETENTION_DAYS))
    .then((res) => {
      if (res.removed > 0) {
        app.log.info(
          `[patrol-media] 启动清理超过 ${res.retentionDays} 天巡检照片：移除 ${res.removed} 张，释放 ${Math.round(res.freedBytes / 1024)} KB`
        )
      }
    })
    .catch((err) => {
      app.log.error(err, '[patrol-store] 启动初始化失败')
    })

  if (!cleanupTimer) {
    cleanupTimer = setInterval(() => {
      void cleanupExpiredPatrolPhotos(DEFAULT_PATROL_PHOTO_RETENTION_DAYS).catch(() => undefined)
    }, 24 * 60 * 60 * 1000)
    cleanupTimer.unref()
  }

  /* ==================== 1. 巡检报告分页查询 & 增删改 ==================== */

  app.get('/api/patrol/reports', async (request, reply) => {
    await migrateLegacyPatrolKvIfNeeded()
    const q = (request.query ?? {}) as Record<string, string | undefined>
    const page = clampPage(q.page, 1)
    const pageSize = clampPageSize(q.pageSize, 500)
    const skip = (page - 1) * pageSize

    const where: Prisma.PatrolReportWhereInput = {}
    if (q.category === 'opening' || q.category === 'offline' || q.category === 'online') {
      where.category = q.category
    }
    if (q.isSelfCheck === 'true') where.isSelfCheck = true
    else if (q.isSelfCheck === 'false') where.isSelfCheck = false
    if (q.storeName?.trim()) where.storeName = q.storeName.trim()
    if (q.storeId?.trim()) where.storeId = q.storeId.trim()
    if (q.region?.trim()) where.region = { contains: q.region.trim() }
    if (q.inspectorUsername?.trim()) where.inspectorUsername = q.inspectorUsername.trim()
    if (q.status?.trim()) where.status = q.status.trim()
    if (q.dateFrom?.trim() || q.dateTo?.trim()) {
      where.patrolDate = {
        ...(q.dateFrom?.trim() ? { gte: q.dateFrom.trim() } : {}),
        ...(q.dateTo?.trim() ? { lte: q.dateTo.trim() } : {})
      }
    }
    if (q.q?.trim()) {
      const kw = q.q.trim()
      where.OR = [
        { storeName: { contains: kw } },
        { region: { contains: kw } },
        { inspectorName: { contains: kw } },
        { summary: { contains: kw } }
      ]
    }

    const [total, rows] = await Promise.all([
      prisma.patrolReport.count({ where }),
      prisma.patrolReport.findMany({
        where,
        orderBy: [{ submittedAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: pageSize
      })
    ])

    return reply.send({
      ok: true,
      items: rows.map((r) => r.payloadJson),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize))
    })
  })

  app.post('/api/patrol/reports', async (request, reply) => {
    await migrateLegacyPatrolKvIfNeeded()
    const parsed = reportInputSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: '巡检报告参数有误',
        issues: parsed.error.issues
      })
    }

    const slim = await externalizePatrolReportMedia(parsed.data as Record<string, unknown>)
    const cols = extractReportColumns(slim)
    const { id, ...updateCols } = cols

    await prisma.patrolReport.upsert({
      where: { id },
      create: cols,
      update: updateCols
    })

    notifyExternalKeyChange([LEGACY_REPORTS_KEY])
    return reply.code(201).send({ ok: true, item: slim })
  })

  app.patch('/api/patrol/reports/:id', async (request, reply) => {
    await migrateLegacyPatrolKvIfNeeded()
    const { id } = request.params as { id: string }
    const existing = await prisma.patrolReport.findUnique({ where: { id } })
    if (!existing) {
      return reply.code(404).send({ ok: false, error: '未找到巡检报告' })
    }

    const patchBody =
      request.body && typeof request.body === 'object' && !Array.isArray(request.body)
        ? (request.body as Record<string, unknown>)
        : {}
    const basePayload =
      existing.payloadJson && typeof existing.payloadJson === 'object' && !Array.isArray(existing.payloadJson)
        ? (existing.payloadJson as Record<string, unknown>)
        : {}
    const merged: Record<string, unknown> = {
      ...basePayload,
      ...patchBody,
      id
    }

    const slim = await externalizePatrolReportMedia(merged)
    const cols = extractReportColumns(slim)
    const { id: _id, ...updateCols } = cols

    await prisma.patrolReport.update({
      where: { id },
      data: updateCols
    })

    notifyExternalKeyChange([LEGACY_REPORTS_KEY])
    return reply.send({ ok: true, item: slim })
  })

  app.delete('/api/patrol/reports/:id', async (request, reply) => {
    await migrateLegacyPatrolKvIfNeeded()
    const { id } = request.params as { id: string }

    await prisma.$transaction([
      prisma.patrolRectifyTask.deleteMany({ where: { reportId: id } }),
      prisma.patrolReport.deleteMany({ where: { id } })
    ])

    notifyExternalKeyChange([LEGACY_REPORTS_KEY, LEGACY_RECTIFY_KEY])
    return reply.send({ ok: true, id })
  })

  /* ==================== 2. 整改任务分页查询 & 单行增删改 ==================== */

  app.get('/api/patrol/rectify-tasks', async (request, reply) => {
    await migrateLegacyPatrolKvIfNeeded()
    const q = (request.query ?? {}) as Record<string, string | undefined>
    const page = clampPage(q.page, 1)
    const pageSize = clampPageSize(q.pageSize, 500)
    const skip = (page - 1) * pageSize

    const where: Prisma.PatrolRectifyTaskWhereInput = {}
    if (q.status?.trim()) where.status = q.status.trim()
    if (q.overdueOnly === 'true') {
      where.status = 'pending'
      where.deadlineAt = { lt: new Date().toISOString() }
    }
    if (q.storeName?.trim()) where.storeName = q.storeName.trim()
    if (q.storeId?.trim()) where.storeId = q.storeId.trim()
    if (q.region?.trim()) where.region = { contains: q.region.trim() }
    if (q.inspectorUsername?.trim()) where.inspectorUsername = q.inspectorUsername.trim()
    if (q.reportId?.trim()) where.reportId = q.reportId.trim()
    if (q.q?.trim()) {
      const kw = q.q.trim()
      where.OR = [
        { storeName: { contains: kw } },
        { region: { contains: kw } },
        { inspectorName: { contains: kw } },
        { categoryLabel: { contains: kw } }
      ]
    }

    const [total, rows] = await Promise.all([
      prisma.patrolRectifyTask.count({ where }),
      prisma.patrolRectifyTask.findMany({
        where,
        orderBy: [{ updatedAt: 'desc' }],
        skip,
        take: pageSize
      })
    ])

    return reply.send({
      ok: true,
      items: rows.map((r) => r.payloadJson),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize))
    })
  })

  const upsertRectifyHandler = async (
    body: unknown,
    paramId?: string
  ): Promise<{ ok: true; item: Record<string, unknown> } | { ok: false; status: number; error: string }> => {
    const rawBody =
      body && typeof body === 'object' && !Array.isArray(body)
        ? { ...(body as Record<string, unknown>), ...(paramId ? { id: paramId } : {}) }
        : body
    const parsed = rectifyInputSchema.safeParse(rawBody)
    if (!parsed.success) {
      return { ok: false, status: 400, error: '整改任务参数有误' }
    }

    const slim = await externalizeRectifyTaskMedia(parsed.data as Record<string, unknown>)
    const cols = extractRectifyColumns(slim)
    const { id: _id, reportId, ...updateCols } = cols

    await prisma.patrolRectifyTask.upsert({
      where: { reportId },
      create: cols,
      update: updateCols
    })

    notifyExternalKeyChange([LEGACY_RECTIFY_KEY])
    return { ok: true, item: slim }
  }

  app.post('/api/patrol/rectify-tasks', async (request, reply) => {
    await migrateLegacyPatrolKvIfNeeded()
    const res = await upsertRectifyHandler(request.body)
    if (!res.ok) return reply.code(res.status).send({ ok: false, error: res.error })
    return reply.code(201).send(res)
  })

  app.put('/api/patrol/rectify-tasks/:id', async (request, reply) => {
    await migrateLegacyPatrolKvIfNeeded()
    const { id } = request.params as { id: string }
    const res = await upsertRectifyHandler(request.body, id)
    if (!res.ok) return reply.code(res.status).send({ ok: false, error: res.error })
    return reply.send(res)
  })

  app.delete('/api/patrol/rectify-tasks/by-report/:reportId', async (request, reply) => {
    await migrateLegacyPatrolKvIfNeeded()
    const { reportId } = request.params as { reportId: string }
    await prisma.patrolRectifyTask.deleteMany({ where: { reportId } })
    notifyExternalKeyChange([LEGACY_RECTIFY_KEY])
    return reply.send({ ok: true, reportId })
  })

  app.delete('/api/patrol/rectify-tasks/:id', async (request, reply) => {
    await migrateLegacyPatrolKvIfNeeded()
    const { id } = request.params as { id: string }
    await prisma.patrolRectifyTask.deleteMany({ where: { id } })
    notifyExternalKeyChange([LEGACY_RECTIFY_KEY])
    return reply.send({ ok: true, id })
  })

  /* ==================== 3. 存储统计 & 180 天照片生命周期维护 ==================== */

  app.get('/api/patrol/storage-stats', async (_request, reply) => {
    await migrateLegacyPatrolKvIfNeeded()
    const [reportsCount, rectifyCount, media] = await Promise.all([
      prisma.patrolReport.count(),
      prisma.patrolRectifyTask.count(),
      getPatrolMediaStats(DEFAULT_PATROL_PHOTO_RETENTION_DAYS)
    ])
    return reply.send({
      ok: true,
      reportsCount,
      rectifyCount,
      media
    })
  })

  app.post('/api/patrol/maintenance/cleanup-photos', async (request, reply) => {
    await migrateLegacyPatrolKvIfNeeded()
    const body = (request.body ?? {}) as { retentionDays?: number }
    const retentionDays =
      typeof body.retentionDays === 'number' && Number.isFinite(body.retentionDays)
        ? Math.max(7, Math.floor(body.retentionDays))
        : DEFAULT_PATROL_PHOTO_RETENTION_DAYS
    const result = await cleanupExpiredPatrolPhotos(retentionDays)
    return reply.send({ ok: true, ...result })
  })
}

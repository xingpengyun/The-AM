import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'

const OPERATION_LOGS_KEY = 'bonbon:operation-logs:v1'
const MAX_LOG_ENTRIES = 800

export const operationLogModuleSchema = z.enum([
  'patrol',
  'selfcheck',
  'rectify',
  'patrol_config',
  'schedule',
  'store',
  'account'
])

export const operationLogLevelSchema = z.enum(['info', 'warning', 'danger'])

const operationLogPayloadSchema = z.object({
  id: z.string().min(1).max(120).optional(),
  createdAt: z.string().min(1).max(60).optional(),
  operatorName: z.string().min(1).max(80),
  operatorUsername: z.string().max(80).optional().default(''),
  operatorRole: z.string().max(40).optional().default('staff'),
  department: z.string().max(40).optional(),
  module: operationLogModuleSchema,
  action: z.string().min(1).max(80),
  target: z.string().min(1).max(160),
  detail: z.string().max(400).optional(),
  level: operationLogLevelSchema.optional().default('info')
})

export type OperationLogEntry = {
  id: string
  createdAt: string
  operatorName: string
  operatorUsername: string
  operatorRole: string
  department?: string
  module: z.infer<typeof operationLogModuleSchema>
  action: string
  target: string
  detail?: string
  level: z.infer<typeof operationLogLevelSchema>
}

let writeChain: Promise<void> = Promise.resolve()

function parseStoredLogs(raw: string | null | undefined): OperationLogEntry[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as OperationLogEntry[]) : []
  } catch {
    return []
  }
}

export async function operationLogRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/operation-logs', async (request, reply) => {
    const query = (request.query ?? {}) as { limit?: string }
    const parsedLimit = Number(query.limit ?? 500)
    const limit = Number.isFinite(parsedLimit)
      ? Math.min(Math.max(1, Math.floor(parsedLimit)), MAX_LOG_ENTRIES)
      : 500

    const row = await prisma.appKvState.findUnique({
      where: { key: OPERATION_LOGS_KEY }
    })
    const items = parseStoredLogs(row?.value).slice(0, limit)
    return reply.send({ ok: true, items })
  })

  app.post('/api/operation-logs', async (request, reply) => {
    const parsed = operationLogPayloadSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: '无效的日志参数',
        issues: parsed.error.issues
      })
    }

    const data = parsed.data
    const randomSuffix = Math.random().toString(36).slice(2, 8)
    const entry: OperationLogEntry = {
      id: data.id ?? `oplog_${Date.now()}_${randomSuffix}`,
      createdAt: data.createdAt ?? new Date().toISOString(),
      operatorName: data.operatorName,
      operatorUsername: data.operatorUsername ?? '',
      operatorRole: data.operatorRole ?? 'staff',
      ...(data.department ? { department: data.department } : {}),
      module: data.module,
      action: data.action,
      target: data.target,
      ...(data.detail ? { detail: data.detail } : {}),
      level: data.level ?? 'info'
    }

    const task = writeChain.then(async () => {
      const existingRow = await prisma.appKvState.findUnique({
        where: { key: OPERATION_LOGS_KEY }
      })
      const current = parseStoredLogs(existingRow?.value)
      if (current.some((item) => item.id === entry.id)) {
        return
      }
      const next = [entry, ...current].slice(0, MAX_LOG_ENTRIES)
      const serialized = JSON.stringify(next)
      await prisma.appKvState.upsert({
        where: { key: OPERATION_LOGS_KEY },
        create: { key: OPERATION_LOGS_KEY, value: serialized },
        update: { value: serialized }
      })
    })

    writeChain = task.catch(() => {})
    await task

    return reply.send({ ok: true, item: entry })
  })
}

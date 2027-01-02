import type { ServerResponse } from 'node:http'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'

const EXCLUDED_SYNC_KEYS = new Set([
  'bonbon-theme',
  'bonbon:theme',
  'bonbon.theme.v1',
  'bonbon.workspace-theme.v1',
  'bonbon:session',
  'bonbon_session',
  'bonbon.session.v1',
  'bonbon.login-guard.v1',
  'bonbon-sidebar-collapsed',
  'bonbon:sidebar-collapsed',
  'bonbon:backend-jwt',
  'bonbon:floating-bot-pos',
  'bonbon:api-trace-enabled',
  'bonbon:patrol-active-session:v1',
  'bonbon:operation-logs:v1',
  'bonbon:patrol-reports:v1',
  'bonbon:patrol-rectify-tasks:v1'
])

const INSPECTION_TRAINING_KEY = 'bonbon.inspection-training.v1'

const AUTH_SCOPE_KEYS = new Set(['bonbon.accounts.v1', INSPECTION_TRAINING_KEY])

const EXTERNAL_SCOPE_KEYS = new Set([
  'bonbon.course-manage.v2',
  'bonbon.course-manage.old-tier.v1',
  'bonbon:training-exam:v1',
  'bonbon:media-cloud-urls:v1',
  'bonbon:course-study-seconds',
  'bonbon:item-study-seconds',
  'bonbon:patrol-config:v1',
  'bonbon:staff-health-cert:v1',
  INSPECTION_TRAINING_KEY
])

function isAllowedSyncKey(key: string): boolean {
  if (key.startsWith('bonbon:patrol-draft:')) return false
  return key.startsWith('bonbon') && !EXCLUDED_SYNC_KEYS.has(key)
}

function slimInspectionTrainingForExternal(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as { staffAccounts?: unknown } | null
    const staffAccounts = Array.isArray(parsed?.staffAccounts) ? parsed.staffAccounts : []
    return JSON.stringify({
      stores: [],
      inspections: [],
      rectifications: [],
      assignments: [],
      staffAccounts
    })
  } catch {
    return raw
  }
}

let stateRevision = Date.now()
const sseClients = new Set<ServerResponse>()

function writeSseEvent(res: ServerResponse, payload: Record<string, unknown>): void {
  try {
    if (!res.writableEnded && !res.destroyed) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`)
    }
  } catch {
    sseClients.delete(res)
  }
}

function broadcastStateChange(keys: string[], removedKeys: string[]): void {
  if (sseClients.size === 0) return
  const payload = {
    type: 'change',
    rev: stateRevision,
    keys,
    removedKeys
  }
  for (const client of sseClients) {
    writeSseEvent(client, payload)
  }
}

export function notifyExternalKeyChange(keys: string[], removedKeys: string[] = []): void {
  stateRevision += 1
  broadcastStateChange(keys, removedKeys)
}

const putStateSchema = z.object({
  entries: z.record(z.string(), z.string().nullable())
})

export async function stateRoutes(app: FastifyInstance): Promise<void> {
  /* 轻量修订号接口：供客户端兜底检查是否有远端变更 */
  app.get('/api/state/version', async (_request, reply) => {
    return reply.code(200).send({
      ok: true,
      configured: true,
      rev: stateRevision
    })
  })

  /* SSE 实时推送通道：任意一端写入/删除立即广播变更键列表 */
  app.get('/api/state/stream', async (request, reply) => {
    reply.hijack()
    const res = reply.raw
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    })
    res.flushHeaders?.()

    sseClients.add(res)
    writeSseEvent(res, { type: 'connected', rev: stateRevision })

    const heartbeat = setInterval(() => {
      try {
        if (!res.writableEnded && !res.destroyed) {
          res.write(': ping\n\n')
        } else {
          clearInterval(heartbeat)
          sseClients.delete(res)
        }
      } catch {
        clearInterval(heartbeat)
        sseClients.delete(res)
      }
    }, 25_000)

    const cleanup = () => {
      clearInterval(heartbeat)
      sseClients.delete(res)
    }
    request.raw.on('close', cleanup)
    res.on('close', cleanup)
    res.on('error', cleanup)
  })

  /* 全量 / 按范围 / 按变更键增量拉取业务状态 */
  app.get('/api/state', async (request, reply) => {
    const q = request.query as { scope?: string; keys?: string }
    const scope = q.scope === 'auth' || q.scope === 'external' ? q.scope : 'full'
    const keyList =
      typeof q.keys === 'string' && q.keys.trim().length > 0
        ? Array.from(
            new Set(
              q.keys
                .split(',')
                .map((k) => k.trim())
                .filter((k) => k.length > 0 && isAllowedSyncKey(k))
            )
          )
        : null

    const rows =
      keyList !== null
        ? keyList.length > 0
          ? await prisma.appKvState.findMany({ where: { key: { in: keyList } } })
          : []
        : await prisma.appKvState.findMany()
    const entries: Record<string, string> = {}

    for (const row of rows) {
      if (!isAllowedSyncKey(row.key)) continue
      if (scope === 'auth' && !AUTH_SCOPE_KEYS.has(row.key)) continue
      if (scope === 'external' && !EXTERNAL_SCOPE_KEYS.has(row.key)) continue
      entries[row.key] =
        scope !== 'full' && row.key === INSPECTION_TRAINING_KEY
          ? slimInspectionTrainingForExternal(row.value)
          : row.value
    }

    return reply.code(200).send({
      ok: true,
      configured: true,
      backend: 'postgres',
      scope,
      rev: stateRevision,
      count: Object.keys(entries).length,
      entries
    })
  })

  /* 增量回写 / 删除业务状态键 */
  app.put('/api/state', async (request, reply) => {
    const parsed = putStateSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: 'INVALID_ENTRIES_PAYLOAD'
      })
    }

    let updated = 0
    let removed = 0
    const updatedKeys: string[] = []
    const removedKeys: string[] = []
    const ops: Array<Promise<unknown>> = []

    for (const [key, value] of Object.entries(parsed.data.entries)) {
      if (!isAllowedSyncKey(key)) continue
      if (value === null) {
        removed += 1
        removedKeys.push(key)
        ops.push(prisma.appKvState.deleteMany({ where: { key } }))
      } else {
        updated += 1
        updatedKeys.push(key)
        ops.push(
          prisma.appKvState.upsert({
            where: { key },
            create: { key, value },
            update: { value }
          })
        )
      }
    }

    await Promise.all(ops)
    if (updated > 0 || removed > 0) {
      stateRevision += 1
      broadcastStateChange(updatedKeys, removedKeys)
    }

    return reply.code(200).send({
      ok: true,
      configured: true,
      backend: 'postgres',
      rev: stateRevision,
      updated,
      removed
    })
  })
}

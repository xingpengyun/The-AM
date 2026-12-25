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
  'bonbon:floating-bot-pos'
])

const INSPECTION_TRAINING_KEY = 'bonbon.inspection-training.v1'

const AUTH_SCOPE_KEYS = new Set(['bonbon.accounts.v1', INSPECTION_TRAINING_KEY])

const EXTERNAL_SCOPE_KEYS = new Set([
  'bonbon.course-manage.v2',
  'bonbon:media-cloud-urls:v1',
  'bonbon:course-study-seconds',
  'bonbon:item-study-seconds',
  INSPECTION_TRAINING_KEY
])

function isAllowedSyncKey(key: string): boolean {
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

const putStateSchema = z.object({
  entries: z.record(z.string(), z.string().nullable())
})

export async function stateRoutes(app: FastifyInstance): Promise<void> {
  /* 全量 / 按范围拉取业务状态（承接尚未拆表的业务模块，全部持久化到 PostgreSQL） */
  app.get('/api/state', async (request, reply) => {
    const q = request.query as { scope?: string }
    const scope = q.scope === 'auth' || q.scope === 'external' ? q.scope : 'full'

    const rows = await prisma.appKvState.findMany()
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
    const ops: Array<Promise<unknown>> = []

    for (const [key, value] of Object.entries(parsed.data.entries)) {
      if (!isAllowedSyncKey(key)) continue
      if (value === null) {
        removed += 1
        ops.push(prisma.appKvState.deleteMany({ where: { key } }))
      } else {
        updated += 1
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

    return reply.code(200).send({
      ok: true,
      configured: true,
      backend: 'postgres',
      updated,
      removed
    })
  })
}

import { createHash, createHmac } from 'node:crypto'
import { neon } from '@neondatabase/serverless'
import { list, put } from '@vercel/blob'

const STATE_BLOB_PATHNAME = 'state/bonbon-state.json'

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

type StateScope = 'full' | 'auth' | 'external'

const INSPECTION_TRAINING_KEY = 'bonbon.inspection-training.v1'

const AUTH_SCOPE_KEYS = new Set([
  'bonbon.accounts.v1',
  INSPECTION_TRAINING_KEY
])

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

function parseScope(request?: Request): StateScope {
  if (!request) return 'full'
  try {
    const scope = new URL(request.url).searchParams.get('scope')
    if (scope === 'auth' || scope === 'external') return scope
  } catch {
    /* ignore malformed URL */
  }
  return 'full'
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

function filterEntriesByScope(
  entries: Record<string, string>,
  scope: StateScope
): Record<string, string> {
  if (scope === 'full') return entries
  const allowed = scope === 'auth' ? AUTH_SCOPE_KEYS : EXTERNAL_SCOPE_KEYS
  const result: Record<string, string> = {}
  for (const [k, v] of Object.entries(entries)) {
    if (!allowed.has(k)) continue
    result[k] = k === INSPECTION_TRAINING_KEY ? slimInspectionTrainingForExternal(v) : v
  }
  return result
}

function getCosMirrorConfig(): {
  secretId: string
  secretKey: string
  bucket: string
  region: string
  objectKey: string
} | null {
  const secretId = process.env.COS_SECRET_ID?.trim()
  const secretKey = process.env.COS_SECRET_KEY?.trim()
  const bucket = process.env.COS_BUCKET?.trim()
  const region = process.env.COS_REGION?.trim()
  if (!secretId || !secretKey || !bucket || !region) return null
  const prefix = (process.env.COS_PREFIX?.trim() ?? '').replace(/^\/+|\/+$/g, '')
  const objectKey = [prefix, 'training', 'learner-state.json'].filter(Boolean).join('/')
  return { secretId, secretKey, bucket, region, objectKey }
}

async function mirrorExternalStateToCos(
  fullEntries: Record<string, string>
): Promise<{ ok: boolean; status?: number; url?: string; error?: string }> {
  const cfg = getCosMirrorConfig()
  if (!cfg) return { ok: false, error: 'COS_ENV_MISSING' }
  try {
    const slimEntries = filterEntriesByScope(fullEntries, 'external')
    const body = JSON.stringify({
      ok: true,
      configured: true,
      scope: 'external',
      updatedAt: new Date().toISOString(),
      count: Object.keys(slimEntries).length,
      entries: slimEntries
    })
    const host = `${cfg.bucket}.cos.${cfg.region}.myqcloud.com`.toLowerCase()
    const now = Math.floor(Date.now() / 1000)
    const keyTime = `${now - 60};${now + 300}`
    const signKey = createHmac('sha1', cfg.secretKey).update(keyTime).digest('hex')
    const httpString = `put\n/${cfg.objectKey}\n\nhost=${encodeURIComponent(host)}\n`
    const sha1HttpString = createHash('sha1').update(httpString).digest('hex')
    const stringToSign = `sha1\n${keyTime}\n${sha1HttpString}\n`
    const signature = createHmac('sha1', signKey).update(stringToSign).digest('hex')
    const query = [
      'q-sign-algorithm=sha1',
      `q-ak=${encodeURIComponent(cfg.secretId)}`,
      `q-sign-time=${keyTime}`,
      `q-key-time=${keyTime}`,
      'q-header-list=host',
      'q-url-param-list=',
      `q-signature=${signature}`
    ].join('&')
    const res = await fetch(`https://${host}/${cfg.objectKey}?${query}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-cache, max-age=0'
      },
      body
    })
    return {
      ok: res.ok,
      status: res.status,
      url: `https://${host}/${cfg.objectKey}`,
      error: res.ok ? undefined : await res.text().catch(() => `HTTP ${res.status}`)
    }
  } catch (err) {
    /* COS 镜像同步失败不影响主库写入 */
    return { ok: false, error: err instanceof Error ? err.message : 'COS_PUT_FAILED' }
  }
}

async function getSql() {
  const url = process.env.DATABASE_URL?.trim()
  if (!url) return null
  const sql = neon(url)
  await sql`
    CREATE TABLE IF NOT EXISTS app_kv_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  return sql
}

async function readBlobState(): Promise<Record<string, string>> {
  const { blobs } = await list({ prefix: STATE_BLOB_PATHNAME, limit: 10 })
  const target = blobs.find((b) => b.pathname === STATE_BLOB_PATHNAME) ?? blobs[0]
  if (!target?.url) return {}

  const sep = target.url.includes('?') ? '&' : '?'
  const res = await fetch(`${target.url}${sep}t=${Date.now()}`, { cache: 'no-store' })
  if (!res.ok) return {}
  const parsed = (await res.json().catch(() => null)) as unknown
  if (!parsed || typeof parsed !== 'object') return {}

  const entries: Record<string, string> = {}
  for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof v === 'string' && isAllowedSyncKey(k)) {
      entries[k] = v
    }
  }
  return entries
}

async function writeBlobState(entries: Record<string, string>): Promise<void> {
  await put(STATE_BLOB_PATHNAME, JSON.stringify(entries), {
    access: 'public',
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 0,
    contentType: 'application/json'
  })
}

export async function GET(request?: Request): Promise<Response> {
  const scope = parseScope(request)
  const shouldMirror = (() => {
    if (!request) return false
    try {
      return new URL(request.url).searchParams.get('mirror') === '1'
    } catch {
      return false
    }
  })()
  const hasBlob = Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim())
  try {
    const sql = await getSql()
    if (sql) {
      const rows = (
        scope === 'auth'
          ? await sql`SELECT key, value FROM app_kv_state WHERE key = ANY(${Array.from(AUTH_SCOPE_KEYS)})`
          : scope === 'external'
            ? await sql`SELECT key, value FROM app_kv_state WHERE key = ANY(${Array.from(EXTERNAL_SCOPE_KEYS)})`
            : await sql`SELECT key, value FROM app_kv_state`
      ) as Array<{
        key: string
        value: string
      }>

      const rawEntries: Record<string, string> = {}
      for (const row of rows) {
        if (typeof row.key === 'string' && typeof row.value === 'string' && isAllowedSyncKey(row.key)) {
          rawEntries[row.key] = row.value
        }
      }
      const entries = filterEntriesByScope(rawEntries, scope)
      const cosMirror = shouldMirror ? await mirrorExternalStateToCos(rawEntries) : undefined

      return Response.json({
        ok: true,
        configured: true,
        backend: 'neon',
        scope,
        count: Object.keys(entries).length,
        ...(cosMirror ? { cosMirror } : {}),
        entries
      })
    }

    if (hasBlob) {
      const rawEntries = await readBlobState()
      const entries = filterEntriesByScope(rawEntries, scope)
      const cosMirror = shouldMirror ? await mirrorExternalStateToCos(rawEntries) : undefined
      return Response.json({
        ok: true,
        configured: true,
        backend: 'blob',
        scope,
        count: Object.keys(entries).length,
        ...(cosMirror ? { cosMirror } : {}),
        entries
      })
    }

    return Response.json(
      { ok: false, configured: false, error: 'DATABASE_URL 与 BLOB_READ_WRITE_TOKEN 均未配置' },
      { status: 503 }
    )
  } catch (err) {
    return Response.json(
      {
        ok: false,
        configured: Boolean(process.env.DATABASE_URL?.trim()) || hasBlob,
        error: err instanceof Error ? err.message : '读取云端数据失败'
      },
      { status: 500 }
    )
  }
}

export async function PUT(request: Request): Promise<Response> {
  const hasBlob = Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim())
  try {
    const payload = (await request.json().catch(() => null)) as {
      entries?: Record<string, string | null>
    } | null

    const rawEntries = payload?.entries
    if (!rawEntries || typeof rawEntries !== 'object') {
      return Response.json({ ok: false, error: '无效的 entries 参数' }, { status: 400 })
    }

    const sql = await getSql()
    if (sql) {
      let updated = 0
      let removed = 0

      for (const [key, val] of Object.entries(rawEntries)) {
        if (!isAllowedSyncKey(key)) continue
        if (val === null || val === undefined) {
          await sql`DELETE FROM app_kv_state WHERE key = ${key}`
          removed += 1
        } else if (typeof val === 'string') {
          await sql`
            INSERT INTO app_kv_state (key, value, updated_at)
            VALUES (${key}, ${val}, NOW())
            ON CONFLICT (key)
            DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
          `
          updated += 1
        }
      }

      const touchedExternal = Object.keys(rawEntries).some((k) => EXTERNAL_SCOPE_KEYS.has(k))
      if (touchedExternal) {
        const extRows = (await sql`
          SELECT key, value FROM app_kv_state WHERE key = ANY(${Array.from(EXTERNAL_SCOPE_KEYS)})
        `) as Array<{ key: string; value: string }>
        const extMap: Record<string, string> = {}
        for (const row of extRows) {
          if (typeof row.key === 'string' && typeof row.value === 'string') {
            extMap[row.key] = row.value
          }
        }
        await mirrorExternalStateToCos(extMap)
      }

      return Response.json({ ok: true, backend: 'neon', updated, removed })
    }

    if (hasBlob) {
      const current = await readBlobState()
      let updated = 0
      let removed = 0

      for (const [key, val] of Object.entries(rawEntries)) {
        if (!isAllowedSyncKey(key)) continue
        if (val === null || val === undefined) {
          if (key in current) {
            delete current[key]
            removed += 1
          }
        } else if (typeof val === 'string') {
          current[key] = val
          updated += 1
        }
      }

      await writeBlobState(current)
      if (Object.keys(rawEntries).some((k) => EXTERNAL_SCOPE_KEYS.has(k))) {
        await mirrorExternalStateToCos(current)
      }
      return Response.json({ ok: true, backend: 'blob', updated, removed })
    }

    return Response.json(
      { ok: false, configured: false, error: 'DATABASE_URL 与 BLOB_READ_WRITE_TOKEN 均未配置' },
      { status: 503 }
    )
  } catch (err) {
    return Response.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : '保存云端数据失败'
      },
      { status: 500 }
    )
  }
}

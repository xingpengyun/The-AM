import { neon } from '@neondatabase/serverless'
import { list, put } from '@vercel/blob'

const STATE_BLOB_PATHNAME = 'state/bonbon-state.json'

const EXCLUDED_SYNC_KEYS = new Set([
  'bonbon-theme',
  'bonbon:theme',
  'bonbon:session',
  'bonbon_session',
  'bonbon-sidebar-collapsed'
])

function isAllowedSyncKey(key: string): boolean {
  return key.startsWith('bonbon') && !EXCLUDED_SYNC_KEYS.has(key)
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

export async function GET(): Promise<Response> {
  const hasBlob = Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim())
  try {
    const sql = await getSql()
    if (sql) {
      const rows = (await sql`SELECT key, value FROM app_kv_state`) as Array<{
        key: string
        value: string
      }>

      const entries: Record<string, string> = {}
      for (const row of rows) {
        if (typeof row.key === 'string' && typeof row.value === 'string' && isAllowedSyncKey(row.key)) {
          entries[row.key] = row.value
        }
      }

      return Response.json({
        ok: true,
        configured: true,
        backend: 'neon',
        count: Object.keys(entries).length,
        entries
      })
    }

    if (hasBlob) {
      const entries = await readBlobState()
      return Response.json({
        ok: true,
        configured: true,
        backend: 'blob',
        count: Object.keys(entries).length,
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

import { neon } from '@neondatabase/serverless'

export async function GET(): Promise<Response> {
  const hasDatabase = Boolean(process.env.DATABASE_URL?.trim())
  const hasBlob = Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim())
  const hasCos = Boolean(
    process.env.COS_SECRET_ID?.trim() &&
      process.env.COS_SECRET_KEY?.trim() &&
      process.env.COS_BUCKET?.trim() &&
      process.env.COS_REGION?.trim()
  )
  let dbReachable = false

  if (hasDatabase && process.env.DATABASE_URL) {
    try {
      const sql = neon(process.env.DATABASE_URL)
      await sql`SELECT 1`
      dbReachable = true
    } catch {
      dbReachable = false
    }
  }

  const postgresOk = hasDatabase && dbReachable
  const stateBackend = postgresOk ? 'neon' : hasBlob ? 'blob' : 'none'

  return Response.json(
    {
      ok: hasDatabase ? dbReachable || hasBlob : true,
      configured: postgresOk || hasBlob,
      storage: {
        postgres: postgresOk,
        blob: hasBlob,
        cos: hasCos,
        stateBackend
      }
    },
    { status: 200 }
  )
}

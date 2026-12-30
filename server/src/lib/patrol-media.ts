import { createHash } from 'node:crypto'
import { access, mkdir, readdir, stat, unlink, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
export const PATROL_UPLOADS_DIR = resolve(__dirname, '../../uploads/patrol')
export const DEFAULT_PATROL_PHOTO_RETENTION_DAYS = 180

const MIME_EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif'
}

function dateStamp(isoLike?: string): string {
  if (isoLike) {
    const m = isoLike.match(/(\d{4})[-/]?(\d{2})[-/]?(\d{2})/)
    if (m) return `${m[1]}${m[2]}${m[3]}`
  }
  const now = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${now.getUTCFullYear()}${p(now.getUTCMonth() + 1)}${p(now.getUTCDate())}`
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath)
    return true
  } catch {
    return false
  }
}

/**
 * 将栅格图片 data:image/... Base64 外置落盘到 uploads/patrol/ 并返回短 URL；
 * 保留 SVG 手写签名（data:image/svg+xml）以及已外置的 http/relative URL。
 */
export async function externalizeDataUrl(raw: string, hintDate?: string): Promise<string> {
  if (!raw || typeof raw !== 'string') return raw
  if (!raw.startsWith('data:image/') || raw.startsWith('data:image/svg+xml')) {
    return raw
  }

  const commaIdx = raw.indexOf(',')
  if (commaIdx <= 0) return raw

  const header = raw.slice(0, commaIdx)
  const mimeMatch = header.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64$/i)
  if (!mimeMatch) return raw

  const mime = mimeMatch[1].toLowerCase()
  const ext = MIME_EXT_MAP[mime]
  if (!ext) return raw

  try {
    const base64Body = raw.slice(commaIdx + 1)
    const buffer = Buffer.from(base64Body, 'base64')
    if (buffer.length === 0) return raw

    const hash = createHash('sha1').update(buffer).digest('hex').slice(0, 12)
    const filename = `${dateStamp(hintDate)}-${hash}.${ext}`
    await mkdir(PATROL_UPLOADS_DIR, { recursive: true })
    const targetPath = resolve(PATROL_UPLOADS_DIR, filename)

    if (!(await fileExists(targetPath))) {
      await writeFile(targetPath, buffer)
    }

    return `/api/uploads/patrol/${filename}`
  } catch {
    return raw
  }
}

async function externalizePhotoList(list: unknown, hintDate?: string): Promise<unknown> {
  if (!Array.isArray(list)) return list
  const out: unknown[] = []
  for (const item of list) {
    if (typeof item === 'string') {
      out.push(await externalizeDataUrl(item, hintDate))
    } else {
      out.push(item)
    }
  }
  return out
}

export async function externalizePatrolReportMedia(
  report: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const hintDate =
    typeof report.patrolDate === 'string' && report.patrolDate
      ? report.patrolDate
      : typeof report.submittedAt === 'string'
        ? report.submittedAt
        : undefined

  const next: Record<string, unknown> = { ...report }

  if (Array.isArray(report.photos)) {
    next.photos = await externalizePhotoList(report.photos, hintDate)
  }

  if (typeof report.checkInPhotoDataUrl === 'string') {
    next.checkInPhotoDataUrl = await externalizeDataUrl(report.checkInPhotoDataUrl, hintDate)
  }

  if (Array.isArray(report.checklist)) {
    const nextChecklist: unknown[] = []
    for (const rawItem of report.checklist) {
      if (rawItem && typeof rawItem === 'object' && !Array.isArray(rawItem)) {
        const item = rawItem as Record<string, unknown>
        if (Array.isArray(item.photos)) {
          nextChecklist.push({
            ...item,
            photos: await externalizePhotoList(item.photos, hintDate)
          })
          continue
        }
      }
      nextChecklist.push(rawItem)
    }
    next.checklist = nextChecklist
  }

  if (report.openingData && typeof report.openingData === 'object' && !Array.isArray(report.openingData)) {
    const opening = report.openingData as Record<string, unknown>
    if (Array.isArray(opening.photos)) {
      next.openingData = {
        ...opening,
        photos: await externalizePhotoList(opening.photos, hintDate)
      }
    }
  }

  return next
}

export async function externalizeRectifyTaskMedia(
  task: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const hintDate =
    typeof task.createdAt === 'string'
      ? task.createdAt
      : typeof task.updatedAt === 'string'
        ? task.updatedAt
        : undefined

  const next: Record<string, unknown> = { ...task }

  if (Array.isArray(task.storePhotos)) {
    next.storePhotos = await externalizePhotoList(task.storePhotos, hintDate)
  }

  if (Array.isArray(task.itemRectifications)) {
    const nextItems: unknown[] = []
    for (const rawItem of task.itemRectifications) {
      if (rawItem && typeof rawItem === 'object' && !Array.isArray(rawItem)) {
        const item = rawItem as Record<string, unknown>
        if (Array.isArray(item.storePhotos)) {
          nextItems.push({
            ...item,
            storePhotos: await externalizePhotoList(item.storePhotos, hintDate)
          })
          continue
        }
      }
      nextItems.push(rawItem)
    }
    next.itemRectifications = nextItems
  }

  return next
}

export interface PatrolMediaStats {
  fileCount: number
  totalBytes: number
  retentionDays: number
}

export async function getPatrolMediaStats(
  retentionDays = DEFAULT_PATROL_PHOTO_RETENTION_DAYS
): Promise<PatrolMediaStats> {
  let fileCount = 0
  let totalBytes = 0
  try {
    const entries = await readdir(PATROL_UPLOADS_DIR, { withFileTypes: true })
    for (const entry of entries) {
      if (!entry.isFile()) continue
      try {
        const st = await stat(resolve(PATROL_UPLOADS_DIR, entry.name))
        fileCount += 1
        totalBytes += st.size
      } catch {
        // skip vanished files
      }
    }
  } catch {
    // directory not created yet
  }
  return { fileCount, totalBytes, retentionDays }
}

function parseFileDateMs(filename: string, fallbackMtimeMs: number): number {
  const m = filename.match(/^(\d{4})(\d{2})(\d{2})-/)
  if (m) {
    const parsed = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    if (Number.isFinite(parsed)) return parsed
  }
  return fallbackMtimeMs
}

export interface CleanupPatrolPhotosResult {
  scanned: number
  removed: number
  freedBytes: number
  retentionDays: number
}

export async function cleanupExpiredPatrolPhotos(
  retentionDays = DEFAULT_PATROL_PHOTO_RETENTION_DAYS
): Promise<CleanupPatrolPhotosResult> {
  const safeDays = Math.max(7, Math.floor(retentionDays))
  const cutoffMs = Date.now() - safeDays * 86_400_000
  let scanned = 0
  let removed = 0
  let freedBytes = 0

  try {
    const entries = await readdir(PATROL_UPLOADS_DIR, { withFileTypes: true })
    for (const entry of entries) {
      if (!entry.isFile()) continue
      scanned += 1
      const filePath = resolve(PATROL_UPLOADS_DIR, entry.name)
      try {
        const st = await stat(filePath)
        const fileMs = parseFileDateMs(entry.name, st.mtimeMs)
        if (fileMs < cutoffMs) {
          await unlink(filePath)
          removed += 1
          freedBytes += st.size
        }
      } catch {
        // ignore individual file errors
      }
    }
  } catch {
    // directory not created yet
  }

  return { scanned, removed, freedBytes, retentionDays: safeDays }
}

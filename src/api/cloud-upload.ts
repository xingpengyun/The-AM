import { upload } from '@vercel/blob/client'
import { apiUrl } from '@/api/client'

export type CloudUploadFolder = 'drawings' | 'videos' | 'courses'

export interface CloudUploadResult {
  url: string
  pathname: string
}

const FOUR_MB = 4 * 1024 * 1024

function sanitizeFileName(name: string): string {
  const cleaned = name.trim().replace(/[\\/:*?"<>|]/g, '_')
  return cleaned || `file-${Date.now()}`
}

export async function uploadCloudFile(
  file: File | Blob,
  folder: CloudUploadFolder,
  fallbackName?: string
): Promise<CloudUploadResult | null> {
  const rawName =
    file instanceof File && file.name
      ? file.name
      : fallbackName?.trim() || `upload-${Date.now()}`
  const pathname = `${folder}/${Date.now()}-${sanitizeFileName(rawName)}`

  try {
    const blob = await upload(pathname, file, {
      access: 'public',
      handleUploadUrl: apiUrl('/api/upload'),
      multipart: file.size > FOUR_MB
    })
    return {
      url: blob.url,
      pathname: blob.pathname
    }
  } catch {
    /* 本地未连接 Vercel Blob 或离线时静默回落到本地 IndexedDB */
    return null
  }
}

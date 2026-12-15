import { upload } from '@vercel/blob/client'
import { apiUrl } from '@/api/client'

export type CloudUploadFolder = 'drawings' | 'videos' | 'courses'

export interface CloudUploadResult {
  url: string
  pathname: string
}

const FOUR_MB = 4 * 1024 * 1024

/** 培训管理板块的视频与课件文件统一走腾讯云 COS，其他模块继续走 Vercel Blob */
function shouldUseTencentCos(folder: CloudUploadFolder): boolean {
  return folder === 'videos' || folder === 'courses'
}

interface CosPresignResponse {
  ok?: boolean
  key?: string
  uploadUrl?: string
  publicUrl?: string
}

function sanitizeFileName(name: string): string {
  const cleaned = name.trim().replace(/[\\/:*?"<>|]/g, '_')
  return cleaned || `file-${Date.now()}`
}

async function uploadToTencentCos(
  file: File | Blob,
  folder: 'videos' | 'courses',
  rawName: string
): Promise<CloudUploadResult | null> {
  const contentType = file.type || 'application/octet-stream'
  const signRes = await fetch(apiUrl('/api/cos-upload'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      folder,
      filename: rawName,
      contentType,
      size: file.size
    })
  })
  if (!signRes.ok) return null

  const signData = (await signRes.json()) as CosPresignResponse
  if (!signData.ok || !signData.uploadUrl || !signData.publicUrl || !signData.key) {
    return null
  }

  const putRes = await fetch(signData.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: file
  })
  if (!putRes.ok) return null

  return {
    url: signData.publicUrl,
    pathname: signData.key
  }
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

  try {
    if (shouldUseTencentCos(folder)) {
      return await uploadToTencentCos(file, folder as 'videos' | 'courses', rawName)
    }

    const pathname = `${folder}/${Date.now()}-${sanitizeFileName(rawName)}`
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
    /* 本地未连接云存储或离线时静默回落到本地 IndexedDB */
    return null
  }
}

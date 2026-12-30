import { upload } from '@vercel/blob/client'
import { apiUrl } from '@/api/client'

export type CloudUploadFolder = 'drawings' | 'videos' | 'courses' | 'patrol'

export interface CloudUploadResult {
  url: string
  pathname: string
}

const FOUR_MB = 4 * 1024 * 1024

/** 培训管理与巡检照片统一走腾讯云 COS，其他模块继续走 Vercel Blob */
function shouldUseTencentCos(folder: CloudUploadFolder): boolean {
  return folder === 'videos' || folder === 'courses' || folder === 'patrol'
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

export interface CloudUploadOptions {
  onProgress?: (percent: number) => void
  onError?: (reason: string) => void
}

function putFileWithProgress(
  uploadUrl: string,
  file: File | Blob,
  contentType: string,
  onProgress?: (percent: number) => void
): Promise<{ ok: boolean; status: number; errorText?: string }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', uploadUrl, true)
    xhr.setRequestHeader('Content-Type', contentType)
    xhr.timeout = 25 * 60 * 1000 // 25 分钟超时，支持大视频慢速上传

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100))
        onProgress?.(pct)
      }
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100)
        resolve({ ok: true, status: xhr.status })
      } else {
        resolve({
          ok: false,
          status: xhr.status,
          errorText: `COS 返回 HTTP ${xhr.status}`
        })
      }
    }

    xhr.onerror = () => {
      resolve({ ok: false, status: 0, errorText: '网络中断或跨域被拦截（请检查代理/网络）' })
    }

    xhr.ontimeout = () => {
      resolve({ ok: false, status: 0, errorText: '上传超时，请检查网络后重试' })
    }

    xhr.send(file)
  })
}

async function uploadToTencentCos(
  file: File | Blob,
  folder: 'videos' | 'courses' | 'patrol',
  rawName: string,
  options?: CloudUploadOptions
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
  if (!signRes.ok) {
    options?.onError?.(`获取腾讯云签名失败（HTTP ${signRes.status}）`)
    return null
  }

  const signData = (await signRes.json()) as CosPresignResponse
  if (!signData.ok || !signData.uploadUrl || !signData.publicUrl || !signData.key) {
    options?.onError?.('腾讯云签名返回异常')
    return null
  }

  const putResult = await putFileWithProgress(
    signData.uploadUrl,
    file,
    contentType,
    options?.onProgress
  )
  if (!putResult.ok) {
    options?.onError?.(putResult.errorText || `COS 上传失败（HTTP ${putResult.status}）`)
    return null
  }

  return {
    url: signData.publicUrl,
    pathname: signData.key
  }
}

export async function uploadCloudFile(
  file: File | Blob,
  folder: CloudUploadFolder,
  fallbackName?: string,
  options?: CloudUploadOptions
): Promise<CloudUploadResult | null> {
  const rawName =
    file instanceof File && file.name
      ? file.name
      : fallbackName?.trim() || `upload-${Date.now()}`

  try {
    if (shouldUseTencentCos(folder)) {
      return await uploadToTencentCos(
        file,
        folder as 'videos' | 'courses' | 'patrol',
        rawName,
        options
      )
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
  } catch (err) {
    options?.onError?.(err instanceof Error ? err.message : '上传请求异常')
    /* 本地未连接云存储或离线时静默回落到本地 IndexedDB */
    return null
  }
}

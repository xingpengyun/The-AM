import { apiUrl } from '@/api/client'

export type CloudUploadFolder = 'drawings' | 'videos' | 'courses' | 'patrol'

export interface CloudUploadResult {
  url: string
  pathname: string
}

interface PresignResponse {
  ok?: boolean
  key?: string
  uploadUrl?: string
  publicUrl?: string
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
          errorText: `文件存储返回 HTTP ${xhr.status}`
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

/** 统一经后端 /api/cos-upload 签发上传地址（按后端配置自动选 阿里云 OSS / 腾讯云 COS / 本机磁盘） */
async function uploadViaPresignedEndpoint(
  file: File | Blob,
  folder: CloudUploadFolder,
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
    options?.onError?.(`获取上传签名失败（HTTP ${signRes.status}）`)
    return null
  }

  const signData = (await signRes.json()) as PresignResponse
  if (!signData.ok || !signData.uploadUrl || !signData.publicUrl || !signData.key) {
    options?.onError?.('文件存储签名返回异常')
    return null
  }

  const targetUploadUrl = signData.uploadUrl.startsWith('http')
    ? signData.uploadUrl
    : apiUrl(signData.uploadUrl)

  const putResult = await putFileWithProgress(
    targetUploadUrl,
    file,
    contentType,
    options?.onProgress
  )
  if (!putResult.ok) {
    options?.onError?.(putResult.errorText || `文件上传失败（HTTP ${putResult.status}）`)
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
    return await uploadViaPresignedEndpoint(file, folder, rawName, options)
  } catch (err) {
    options?.onError?.(err instanceof Error ? err.message : '上传请求异常')
    /* 离线或后端未启动时静默回落到本地 IndexedDB */
    return null
  }
}

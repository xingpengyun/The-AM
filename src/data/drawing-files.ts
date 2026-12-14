/*
 * 图纸 / 附件真实文件本地缓存（IndexedDB）
 * ------------------------------------------------------------------
 * 解决此前仅保存 file.name 字符串、刷新或跨页面后无法打开/下载真实文件的问题。
 * 通过浏览器 IndexedDB 持久化 File/Blob 本体，不受 localStorage 5MB 容量限制。
 */

import { uploadCloudFile } from '@/api/cloud-upload'

const DB_NAME = 'bonbon-drawing-files-db'
const STORE_NAME = 'files'
const CLOUD_URLS_STORAGE_KEY = 'bonbon:drawing-cloud-urls:v1'

function readCloudUrlMap(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(CLOUD_URLS_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {}
  } catch {
    return {}
  }
}

function saveCloudUrlMapping(keys: ReadonlyArray<string>, url: string): void {
  try {
    const next = { ...readCloudUrlMap() }
    for (const k of keys) {
      next[k] = url
    }
    window.localStorage.setItem(CLOUD_URLS_STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* ignore storage errors */
  }
}

function getCloudDrawingUrl(fileName: string, scopeKey?: string): string | null {
  const map = readCloudUrlMap()
  const cleanScope = scopeKey?.trim()
  if (cleanScope && map[cleanScope]) return map[cleanScope]
  const cleanName = fileName.trim()
  if (cleanName && map[`name:${cleanName}`]) return map[`name:${cleanName}`]
  return null
}

export interface StoredDrawingFile {
  key: string
  name: string
  type: string
  size: number
  updatedAt: number
  blob: Blob
}

const memoryFiles = new Map<string, StoredDrawingFile>()

function openDrawingDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null)
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

async function readFromDb(key: string): Promise<StoredDrawingFile | null> {
  const mem = memoryFiles.get(key)
  if (mem) return mem
  const db = await openDrawingDb()
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).get(key)
      req.onsuccess = () => {
        const res = req.result as StoredDrawingFile | undefined
        if (res && res.blob instanceof Blob) {
          memoryFiles.set(key, res)
          resolve(res)
          return
        }
        resolve(null)
      }
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

function buildRecord(key: string, file: File): StoredDrawingFile {
  return {
    key,
    name: file.name,
    type: file.type,
    size: file.size,
    updatedAt: Date.now(),
    blob: file
  }
}

export async function saveDrawingFile(file: File, scopeKey?: string): Promise<void> {
  const keys = [`name:${file.name}`]
  if (scopeKey?.trim()) {
    keys.push(scopeKey.trim())
  }
  const records = keys.map((k) => buildRecord(k, file))
  for (const rec of records) {
    memoryFiles.set(rec.key, rec)
  }

  void uploadCloudFile(file, 'drawings', file.name).then((uploaded) => {
    if (!uploaded) return
    saveCloudUrlMapping(keys, uploaded.url)
  })

  const db = await openDrawingDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      for (const rec of records) {
        store.put(rec)
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch {
      resolve()
    }
  })
}

export async function getDrawingFile(
  fileName: string,
  scopeKey?: string
): Promise<{ name: string; type: string; blob: Blob } | null> {
  const cleanName = fileName.trim()
  if (!cleanName) return null

  const candidateKeys: string[] = []
  if (scopeKey?.trim()) candidateKeys.push(scopeKey.trim())
  candidateKeys.push(`name:${cleanName}`)

  for (const key of candidateKeys) {
    const found = await readFromDb(key)
    if (found) {
      return {
        name: found.name || cleanName,
        type: found.type || found.blob.type,
        blob: found.blob
      }
    }
  }
  return null
}

function canInlinePreview(fileName: string, mimeType: string): boolean {
  const mime = mimeType.toLowerCase()
  if (mime.startsWith('image/') || mime === 'application/pdf' || mime.startsWith('text/plain')) {
    return true
  }
  const lower = fileName.toLowerCase()
  return /\.(png|jpe?g|webp|gif|bmp|svg|pdf|txt)$/.test(lower)
}

function triggerDownload(url: string, fileName: string, external = false): void {
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  if (external) {
    link.target = '_blank'
    link.rel = 'noreferrer'
  }
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  window.setTimeout(() => {
    link.remove()
  }, 100)
}

export async function openOrDownloadDrawingFile(
  fileName: string,
  scopeKey?: string
): Promise<boolean> {
  const found = await getDrawingFile(fileName, scopeKey)
  if (!found) {
    const cloudUrl = getCloudDrawingUrl(fileName, scopeKey)
    if (!cloudUrl) return false
    const cleanName = fileName.trim() || 'drawing'
    if (canInlinePreview(cleanName, '')) {
      const opened = window.open(cloudUrl, '_blank', 'noopener,noreferrer')
      if (!opened) {
        triggerDownload(cloudUrl, cleanName, true)
      }
    } else {
      triggerDownload(cloudUrl, cleanName, true)
    }
    return true
  }

  const url = URL.createObjectURL(found.blob)
  if (canInlinePreview(found.name, found.type)) {
    const opened = window.open(url, '_blank', 'noopener,noreferrer')
    if (!opened) {
      triggerDownload(url, found.name)
    }
  } else {
    triggerDownload(url, found.name)
  }

  window.setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 60_000)

  return true
}

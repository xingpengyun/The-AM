import { createHash, createHmac, randomBytes } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, stat } from 'node:fs/promises'
import { dirname, extname, resolve } from 'node:path'
import type { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import type { FastifyInstance } from 'fastify'

type UploadFolder = 'videos' | 'courses' | 'drawings' | 'patrol'

interface CosUploadBody {
  folder?: string
  filename?: string
  contentType?: string
  size?: number
}

const ALLOWED_FOLDERS = new Set<UploadFolder>(['videos', 'courses', 'drawings', 'patrol'])
const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+$/
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024 * 1024
const SIGN_EXPIRES_SECONDS = 1800

function buildDateDir(): string {
  const now = new Date()
  return `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(
    now.getUTCDate()
  ).padStart(2, '0')}`
}

function buildObjectKey(folder: UploadFolder, finalName: string, prefix: string): string {
  const dateDir = buildDateDir()
  const segments =
    folder === 'patrol'
      ? [prefix, 'patrol', dateDir, finalName].filter(Boolean)
      : [prefix, folder, dateDir, finalName].filter(Boolean)
  return segments.join('/')
}

function trySignAliyunOss(params: {
  folder: UploadFolder
  finalName: string
  contentType: string
}): { ok: true; provider: 'aliyun-oss'; key: string; uploadUrl: string; publicUrl: string } | null {
  const accessKeyId = process.env.OSS_ACCESS_KEY_ID?.trim()
  const accessKeySecret = process.env.OSS_ACCESS_KEY_SECRET?.trim()
  const bucket = process.env.OSS_BUCKET?.trim()
  const rawRegion = process.env.OSS_REGION?.trim()
  if (!accessKeyId || !accessKeySecret || !bucket || !rawRegion) return null

  const region = rawRegion.startsWith('oss-') ? rawRegion : `oss-${rawRegion}`
  const prefix = (process.env.OSS_PREFIX?.trim() ?? '').replace(/^\/+|\/+$/g, '')
  const host = `${bucket}.${region}.aliyuncs.com`.toLowerCase()
  const customBaseUrl = process.env.OSS_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '')
  const publicBaseUrl = customBaseUrl || `https://${host}`

  const objectKey = buildObjectKey(params.folder, params.finalName, prefix)
  const expires = Math.floor(Date.now() / 1000) + SIGN_EXPIRES_SECONDS
  const contentType = params.contentType || 'application/octet-stream'
  const canonicalResource = `/${bucket}/${objectKey}`
  const stringToSign = `PUT\n\n${contentType}\n${expires}\n${canonicalResource}`
  const signature = createHmac('sha1', accessKeySecret).update(stringToSign).digest('base64')

  const query = [
    `OSSAccessKeyId=${encodeURIComponent(accessKeyId)}`,
    `Expires=${expires}`,
    `Signature=${encodeURIComponent(signature)}`
  ].join('&')

  return {
    ok: true,
    provider: 'aliyun-oss',
    key: objectKey,
    uploadUrl: `https://${host}/${objectKey}?${query}`,
    publicUrl: `${publicBaseUrl}/${objectKey}`
  }
}

function trySignTencentCos(params: {
  folder: UploadFolder
  finalName: string
}): { ok: true; provider: 'tencent-cos'; key: string; uploadUrl: string; publicUrl: string } | null {
  const secretId = process.env.COS_SECRET_ID?.trim()
  const secretKey = process.env.COS_SECRET_KEY?.trim()
  const bucket = process.env.COS_BUCKET?.trim()
  const region = process.env.COS_REGION?.trim()
  if (!secretId || !secretKey || !bucket || !region) return null

  const prefix = (process.env.COS_PREFIX?.trim() ?? '').replace(/^\/+|\/+$/g, '')
  const host = `${bucket}.cos.${region}.myqcloud.com`.toLowerCase()
  const customBaseUrl = process.env.COS_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '')
  const publicBaseUrl = customBaseUrl || `https://${host}`

  const objectKey = buildObjectKey(params.folder, params.finalName, prefix)
  const now = Math.floor(Date.now() / 1000)
  const keyTime = `${now - 60};${now + SIGN_EXPIRES_SECONDS}`
  const signKey = createHmac('sha1', secretKey).update(keyTime).digest('hex')
  const httpString = `put\n/${objectKey}\n\nhost=${encodeURIComponent(host)}\n`
  const sha1HttpString = createHash('sha1').update(httpString).digest('hex')
  const stringToSign = `sha1\n${keyTime}\n${sha1HttpString}\n`
  const signature = createHmac('sha1', signKey).update(stringToSign).digest('hex')

  const query = [
    'q-sign-algorithm=sha1',
    `q-ak=${encodeURIComponent(secretId)}`,
    `q-sign-time=${keyTime}`,
    `q-key-time=${keyTime}`,
    'q-header-list=host',
    'q-url-param-list=',
    `q-signature=${signature}`
  ].join('&')

  return {
    ok: true,
    provider: 'tencent-cos',
    key: objectKey,
    uploadUrl: `https://${host}/${objectKey}?${query}`,
    publicUrl: `${publicBaseUrl}/${objectKey}`
  }
}

const __dirname = dirname(fileURLToPath(import.meta.url))
const UPLOADS_ROOT = resolve(__dirname, '../../uploads')

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.txt': 'text/plain; charset=utf-8'
}

function buildSafeFilename(rawName: string): string {
  const trimmed = rawName.trim()
  const dotIdx = trimmed.lastIndexOf('.')
  const rawExt = dotIdx > 0 ? trimmed.slice(dotIdx + 1).toLowerCase() : ''
  const safeExt = rawExt.replace(/[^a-z0-9]/g, '').slice(0, 10)
  const rawBase = (dotIdx > 0 ? trimmed.slice(0, dotIdx) : trimmed)
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 32)
  const rand = randomBytes(4).toString('hex')
  const filePart = rawBase ? `${Date.now()}-${rand}-${rawBase}` : `${Date.now()}-${rand}`
  return safeExt ? `${filePart}.${safeExt}` : filePart
}

function isValidFolder(folder: string): folder is UploadFolder {
  return ALLOWED_FOLDERS.has(folder as UploadFolder)
}

function isValidFilename(filename: string): boolean {
  return (
    filename.length > 0 &&
    filename.length <= 160 &&
    !filename.includes('..') &&
    SAFE_FILENAME_RE.test(filename)
  )
}

export async function localUploadRoutes(app: FastifyInstance) {
  /** 兼容前端 /api/cos-upload 预签名接口：本地开发时签发本地流式上传地址 */
  app.post('/api/cos-upload', async (request, reply) => {
    const body = (request.body ?? {}) as CosUploadBody
    const folder = typeof body.folder === 'string' ? body.folder : ''
    if (!isValidFolder(folder)) {
      return reply.code(400).send({
        ok: false,
        error: '仅允许 videos / courses / drawings / patrol 目录上传'
      })
    }

    const size = typeof body.size === 'number' ? body.size : 0
    if (size > MAX_UPLOAD_BYTES) {
      return reply.code(400).send({
        ok: false,
        error: '单个文件超过 5GB 限制'
      })
    }

    const rawName =
      typeof body.filename === 'string' && body.filename.trim() ? body.filename : 'file.bin'
    const finalName = buildSafeFilename(rawName)
    const contentType =
      typeof body.contentType === 'string' && body.contentType.trim()
        ? body.contentType.trim()
        : 'application/octet-stream'

    // 优先使用阿里云 OSS，其次腾讯云 COS，未配置时自动回落本机磁盘
    const ossSigned = trySignAliyunOss({ folder, finalName, contentType })
    if (ossSigned) return ossSigned

    const cosSigned = trySignTencentCos({ folder, finalName })
    if (cosSigned) return cosSigned

    const key = `${folder}/${finalName}`

    return {
      ok: true,
      provider: 'local-disk',
      key,
      uploadUrl: `/api/local-upload/${key}`,
      publicUrl: `/api/uploads/${key}`
    }
  })

  /** 独立作用域：接收任意二进制 Content-Type 并直接流式落盘 */
  await app.register(async function rawUploadScope(instance) {
    instance.removeAllContentTypeParsers()
    instance.addContentTypeParser('*', (_req, payload, done) => {
      done(null, payload)
    })

    instance.put<{ Params: { folder: string; filename: string } }>(
      '/api/local-upload/:folder/:filename',
      async (request, reply) => {
        const { folder, filename } = request.params
        if (!isValidFolder(folder) || !isValidFilename(filename)) {
          return reply.code(400).send({ ok: false, error: '非法的上传路径' })
        }

        const dir = resolve(UPLOADS_ROOT, folder)
        await mkdir(dir, { recursive: true })
        const targetPath = resolve(dir, filename)

        const stream = request.body as Readable
        await pipeline(stream, createWriteStream(targetPath))

        return {
          ok: true,
          key: `${folder}/${filename}`,
          publicUrl: `/api/uploads/${folder}/${filename}`
        }
      }
    )
  })

  /** 静态文件读取（支持图片、PDF 以及视频 Range 分段播放） */
  app.get<{ Params: { folder: string; filename: string } }>(
    '/api/uploads/:folder/:filename',
    async (request, reply) => {
      const { folder, filename } = request.params
      if (!isValidFolder(folder) || !isValidFilename(filename)) {
        return reply.code(400).send({ ok: false, error: '非法的文件路径' })
      }

      const targetPath = resolve(UPLOADS_ROOT, folder, filename)
      let fileStat
      try {
        fileStat = await stat(targetPath)
        if (!fileStat.isFile()) {
          return reply.code(404).send({ ok: false, error: '文件不存在' })
        }
      } catch {
        return reply.code(404).send({ ok: false, error: '文件不存在' })
      }

      const ext = extname(filename).toLowerCase()
      const contentType = MIME_BY_EXT[ext] || 'application/octet-stream'
      const totalSize = fileStat.size
      const rangeHeader = request.headers.range

      reply.header('Accept-Ranges', 'bytes')
      reply.header('Cache-Control', 'public, max-age=31536000, immutable')
      reply.type(contentType)

      if (rangeHeader && rangeHeader.startsWith('bytes=')) {
        const [startStr, endStr] = rangeHeader.slice(6).split('-')
        const start = startStr ? Number.parseInt(startStr, 10) : 0
        const end = endStr ? Number.parseInt(endStr, 10) : totalSize - 1
        if (
          Number.isNaN(start) ||
          Number.isNaN(end) ||
          start < 0 ||
          end >= totalSize ||
          start > end
        ) {
          reply.header('Content-Range', `bytes */${totalSize}`)
          return reply.code(416).send()
        }
        reply.code(206)
        reply.header('Content-Range', `bytes ${start}-${end}/${totalSize}`)
        reply.header('Content-Length', end - start + 1)
        return reply.send(createReadStream(targetPath, { start, end }))
      }

      reply.header('Content-Length', totalSize)
      return reply.send(createReadStream(targetPath))
    }
  )
}

import { createHash, createHmac, randomBytes } from 'node:crypto'

type CosFolder = 'videos' | 'courses' | 'patrol'

interface CosUploadRequestBody {
  folder?: string
  filename?: string
  contentType?: string
  size?: number
}

const ALLOWED_FOLDERS = new Set<CosFolder>(['videos', 'courses', 'patrol'])
/** 腾讯云 COS 简单上传（PUT Object）单文件上限为 5GB */
const MAX_COS_PUT_SIZE_BYTES = 5 * 1024 * 1024 * 1024
/** 预签名链接有效期（秒）：30 分钟，满足大视频上传耗时 */
const SIGN_EXPIRES_SECONDS = 1800

function getCosConfig(): {
  secretId: string
  secretKey: string
  bucket: string
  region: string
  publicBaseUrl: string
  prefix: string
} | null {
  const secretId = process.env.COS_SECRET_ID?.trim()
  const secretKey = process.env.COS_SECRET_KEY?.trim()
  const bucket = process.env.COS_BUCKET?.trim()
  const region = process.env.COS_REGION?.trim()
  if (!secretId || !secretKey || !bucket || !region) return null

  const defaultBaseUrl = `https://${bucket}.cos.${region}.myqcloud.com`
  const customBaseUrl = process.env.COS_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '')
  const prefix = (process.env.COS_PREFIX?.trim() ?? '').replace(/^\/+|\/+$/g, '')

  return {
    secretId,
    secretKey,
    bucket,
    region,
    publicBaseUrl: customBaseUrl || defaultBaseUrl,
    prefix
  }
}

function buildSafeObjectKey(folder: CosFolder, filename: string, prefix: string): string {
  const trimmed = filename.trim()
  const dotIdx = trimmed.lastIndexOf('.')
  const rawExt = dotIdx > 0 ? trimmed.slice(dotIdx + 1).toLowerCase() : ''
  const safeExt = rawExt.replace(/[^a-z0-9]/g, '').slice(0, 10)
  const rawBase = (dotIdx > 0 ? trimmed.slice(0, dotIdx) : trimmed)
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 32)
  const now = new Date()
  const dateDir = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(
    now.getUTCDate()
  ).padStart(2, '0')}`
  const rand = randomBytes(4).toString('hex')
  const filePart = rawBase ? `${Date.now()}-${rand}-${rawBase}` : `${Date.now()}-${rand}`
  const finalName = safeExt ? `${filePart}.${safeExt}` : filePart
  const segments =
    folder === 'patrol'
      ? [prefix, 'patrol', dateDir, finalName].filter(Boolean)
      : [prefix, 'training', folder, dateDir, finalName].filter(Boolean)
  return segments.join('/')
}

function createCosPresignedPutUrl(params: {
  secretId: string
  secretKey: string
  bucket: string
  region: string
  objectKey: string
}): string {
  const host = `${params.bucket}.cos.${params.region}.myqcloud.com`.toLowerCase()
  const now = Math.floor(Date.now() / 1000)
  const keyTime = `${now - 60};${now + SIGN_EXPIRES_SECONDS}`

  const signKey = createHmac('sha1', params.secretKey).update(keyTime).digest('hex')
  const httpString = `put\n/${params.objectKey}\n\nhost=${encodeURIComponent(host)}\n`
  const sha1HttpString = createHash('sha1').update(httpString).digest('hex')
  const stringToSign = `sha1\n${keyTime}\n${sha1HttpString}\n`
  const signature = createHmac('sha1', signKey).update(stringToSign).digest('hex')

  const query = [
    'q-sign-algorithm=sha1',
    `q-ak=${encodeURIComponent(params.secretId)}`,
    `q-sign-time=${keyTime}`,
    `q-key-time=${keyTime}`,
    'q-header-list=host',
    'q-url-param-list=',
    `q-signature=${signature}`
  ].join('&')

  return `https://${host}/${params.objectKey}?${query}`
}

export async function POST(request: Request): Promise<Response> {
  const config = getCosConfig()
  if (!config) {
    return Response.json(
      {
        ok: false,
        configured: false,
        error: '腾讯云 COS 未配置（需设置 COS_SECRET_ID / COS_SECRET_KEY / COS_BUCKET / COS_REGION）'
      },
      { status: 503 }
    )
  }

  try {
    const body = (await request.json()) as CosUploadRequestBody
    const folder = body.folder as CosFolder
    if (!ALLOWED_FOLDERS.has(folder)) {
      return Response.json(
        { ok: false, error: '仅允许 videos / courses / patrol 目录上传至腾讯云 COS' },
        { status: 400 }
      )
    }

    const size = typeof body.size === 'number' ? body.size : 0
    if (size > MAX_COS_PUT_SIZE_BYTES) {
      return Response.json(
        { ok: false, error: '单个文件超过 5GB 限制，请压缩或分段后上传' },
        { status: 400 }
      )
    }

    const filename = typeof body.filename === 'string' && body.filename.trim() ? body.filename : 'file.bin'
    const objectKey = buildSafeObjectKey(folder, filename, config.prefix)
    const uploadUrl = createCosPresignedPutUrl({
      secretId: config.secretId,
      secretKey: config.secretKey,
      bucket: config.bucket,
      region: config.region,
      objectKey
    })
    const publicUrl = `${config.publicBaseUrl}/${objectKey}`

    return Response.json({
      ok: true,
      provider: 'tencent-cos',
      key: objectKey,
      uploadUrl,
      publicUrl
    })
  } catch (err) {
    return Response.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : '生成腾讯云 COS 上传签名失败'
      },
      { status: 400 }
    )
  }
}

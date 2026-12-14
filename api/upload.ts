import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'

export async function POST(request: Request): Promise<Response> {
  if (!process.env.BLOB_READ_WRITE_TOKEN?.trim()) {
    return Response.json(
      { ok: false, configured: false, error: 'BLOB_READ_WRITE_TOKEN 未配置' },
      { status: 503 }
    )
  }

  try {
    const body = (await request.json()) as HandleUploadBody
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async () => ({
        maximumSizeInBytes: 500 * 1024 * 1024,
        addRandomSuffix: true,
        allowedContentTypes: [
          'image/*',
          'application/pdf',
          'video/*',
          'audio/*',
          'text/plain',
          'text/csv',
          'application/json',
          'application/zip',
          'application/x-zip-compressed',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-powerpoint',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'application/acad',
          'image/vnd.dwg',
          'application/octet-stream'
        ]
      }),
      onUploadCompleted: async () => {
        /* 上传完成后前端直接持久化 blob.url 到业务状态，无需额外回调写库 */
      }
    })

    return Response.json(jsonResponse)
  } catch (err) {
    return Response.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : '文件上传授权失败'
      },
      { status: 400 }
    )
  }
}

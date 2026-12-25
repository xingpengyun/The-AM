import type { FastifyReply, FastifyRequest } from 'fastify'
import { sendFail } from './response.js'

export interface JwtUserPayload {
  sub: string
  username: string
  role: string
  isRootAdmin: boolean
}

export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    await request.jwtVerify()
  } catch {
    return sendFail(reply, 401, 'UNAUTHORIZED', '登录状态已失效，请重新登录')
  }
}

export async function requireAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    await request.jwtVerify()
  } catch {
    return sendFail(reply, 401, 'UNAUTHORIZED', '登录状态已失效，请重新登录')
  }
  const user = request.user as JwtUserPayload | undefined
  if (!user || !['admin', 'dept_admin', 'region_admin'].includes(user.role)) {
    return sendFail(reply, 403, 'UNAUTHORIZED', '需要管理员权限')
  }
}

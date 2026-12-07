import type { FastifyInstance } from 'fastify'
import { prisma } from '../lib/prisma.js'
import { fail, ok } from '../lib/response.js'

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/health', async (req, reply) => {
    try {
      await prisma.$queryRaw`SELECT 1`
      return reply.send(ok({ status: 'up', database: 'connected' }, '服务运行正常', req.id))
    } catch {
      return reply
        .status(503)
        .send(fail('STORAGE_UNAVAILABLE', '数据库连接失败，请检查 PostgreSQL 是否已启动', [], req.id))
    }
  })
}

import type { FastifyInstance } from 'fastify'
import { prisma } from '../lib/prisma.js'

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/health', async (_request, reply) => {
    let postgresOk = false
    try {
      await prisma.$queryRaw`SELECT 1`
      postgresOk = true
    } catch {
      postgresOk = false
    }

    return reply.code(postgresOk ? 200 : 503).send({
      ok: postgresOk,
      configured: postgresOk,
      storage: {
        postgres: postgresOk,
        blob: false,
        cos: false,
        stateBackend: postgresOk ? 'postgres' : 'none'
      },
      serverTime: new Date().toISOString()
    })
  })
}

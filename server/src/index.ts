import 'dotenv/config'
import Fastify from 'fastify'
import cors from '@fastify/cors'
import jwt from '@fastify/jwt'
import { prisma } from './lib/prisma.js'
import { fail } from './lib/response.js'
import { healthRoutes } from './routes/health.js'
import { authRoutes } from './routes/auth.js'
import { storeRoutes } from './routes/stores.js'
import { stateRoutes } from './routes/state.js'
import { pipelineRoutes } from './routes/pipeline.js'
import { kefuRoutes } from './routes/kefu.js'
import { peixunPatrolRoutes } from './routes/peixun-patrol.js'
import { trainingCourseRoutes } from './routes/training-courses.js'
import { locationNotificationRoutes } from './routes/location-notifications.js'
import { localUploadRoutes } from './routes/local-upload.js'
import { operationLogRoutes } from './routes/operation-logs.js'
import { patrolStoreRoutes } from './routes/patrol-store.js'

const PORT = Number(process.env.PORT || 3001)
const HOST = process.env.HOST || '0.0.0.0'
const JWT_SECRET = process.env.JWT_SECRET || 'bonbon-dev-jwt-secret-change-in-prod'
const CORS_ORIGINS = (process.env.CORS_ORIGIN || '*')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

const app = Fastify({
  logger: true,
  bodyLimit: 25 * 1024 * 1024
})

await app.register(cors, {
  origin: CORS_ORIGINS.includes('*') ? true : CORS_ORIGINS,
  credentials: true
})

await app.register(jwt, {
  secret: JWT_SECRET
})

app.setErrorHandler((err, _request, reply) => {
  app.log.error(err)
  const statusCode =
    typeof (err as { statusCode?: unknown }).statusCode === 'number'
      ? (err as { statusCode: number }).statusCode
      : 500
  const message = err instanceof Error ? err.message : '服务内部错误'
  return reply.code(statusCode).send(fail('INTERNAL_ERROR', message))
})

await app.register(healthRoutes)
await app.register(authRoutes)
await app.register(storeRoutes)
await app.register(stateRoutes)
await app.register(pipelineRoutes)
await app.register(kefuRoutes)
await app.register(peixunPatrolRoutes)
await app.register(trainingCourseRoutes)
await app.register(locationNotificationRoutes)
await app.register(localUploadRoutes)
await app.register(operationLogRoutes)
await app.register(patrolStoreRoutes)

const shutdown = async () => {
  await app.close()
  await prisma.$disconnect()
  process.exit(0)
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

try {
  await app.listen({ port: PORT, host: HOST })
  app.log.info(`Bonbon Admin API server running at http://${HOST}:${PORT}`)
} catch (err) {
  app.log.error(err)
  await prisma.$disconnect()
  process.exit(1)
}

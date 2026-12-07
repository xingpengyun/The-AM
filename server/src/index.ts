import 'dotenv/config'
import Fastify from 'fastify'
import cors from '@fastify/cors'
import jwt from '@fastify/jwt'
import { fail } from './lib/response.js'
import { authRoutes } from './routes/auth.js'
import { healthRoutes } from './routes/health.js'
import { storeRoutes } from './routes/stores.js'

const port = Number(process.env.PORT ?? 3001)
const host = process.env.HOST ?? '127.0.0.1'
const jwtSecret = process.env.JWT_SECRET ?? 'dev-only-change-before-production'
const corsOrigin = process.env.CORS_ORIGIN ?? 'http://127.0.0.1:5173'

const app = Fastify({ logger: true })

await app.register(cors, {
  origin: corsOrigin.split(',').map((s) => s.trim()),
  credentials: true
})

await app.register(jwt, {
  secret: jwtSecret
})

app.setErrorHandler((err, req, reply) => {
  req.log.error(err)
  return reply.status(500).send(fail('INTERNAL_ERROR', '服务内部错误，请稍后重试', [], req.id))
})

await app.register(healthRoutes)
await app.register(authRoutes)
await app.register(storeRoutes)

try {
  await app.listen({ port, host })
} catch (err) {
  app.log.error(err)
  process.exit(1)
}

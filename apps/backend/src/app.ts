import Fastify from 'fastify'
import cors from '@fastify/cors'
import jwt from '@fastify/jwt'
import { authRoutes } from './routes/auth.js'
import { customerRoutes } from './routes/customer.js'
import { restockRoutes } from './routes/restock.js'
import { statsRoutes } from './routes/stats.js'
import { paymentRoutes } from './routes/payments.js'
import { startDeviceService, stopDeviceService } from './services/device.service.js'

export async function buildApp() {
  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
    },
  })

  // CORS
  await app.register(cors, {
    origin: process.env.CORS_ORIGINS?.split(',') ?? ['*'],
    credentials: true,
  })

  // JWT
  await app.register(jwt, {
    secret: process.env.JWT_SECRET ?? 'dev-secret-change-in-prod',
  })

  // Health check
  app.get('/health', async (_request, _reply) => {
    return { status: 'ok', timestamp: new Date() }
  })

  // Routes
  await app.register(authRoutes, { prefix: '/api/v1/auth' })
  await app.register(customerRoutes, { prefix: '/api/v1' })
  await app.register(restockRoutes, { prefix: '/api/v1/restock' })
  await app.register(statsRoutes, { prefix: '/api/v1/stats' })
  await app.register(paymentRoutes, { prefix: '/api/v1/payments' })

  await startDeviceService(app.log)
  app.addHook('onClose', async () => {
    await stopDeviceService()
  })

  return app
}

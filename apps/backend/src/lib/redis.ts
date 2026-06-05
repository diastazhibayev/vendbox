import { Redis } from 'ioredis'

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379'

export const redis = new Redis(redisUrl, {
  lazyConnect: true,
  enableOfflineQueue: false,
  maxRetriesPerRequest: 1,
})

redis.on('connect', () => {
  console.log('[Redis] Connected to', redisUrl)
})

redis.on('error', (err: Error) => {
  console.warn('[Redis] Connection error (non-fatal):', err.message)
})

// Attempt connection but don't crash if Redis is unavailable
redis.connect().catch((err: Error) => {
  console.warn('[Redis] Could not connect (non-fatal):', err.message)
})

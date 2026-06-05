import type { FastifyInstance } from 'fastify'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

const refreshSchema = z.object({
  refreshToken: z.string().min(1),
})

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/login', async (request, reply) => {
    const parseResult = loginSchema.safeParse(request.body)
    if (!parseResult.success) {
      return reply.code(400).send({ error: 'Invalid request body', details: parseResult.error.flatten() })
    }

    const { email, password } = parseResult.data

    const staff = await prisma.staff.findUnique({ where: { email } })
    if (!staff) {
      return reply.code(401).send({ error: 'Invalid email or password' })
    }

    const passwordValid = await bcrypt.compare(password, staff.passwordHash)
    if (!passwordValid) {
      return reply.code(401).send({ error: 'Invalid email or password' })
    }

    const payload = {
      id: staff.id,
      email: staff.email,
      role: staff.role as 'worker' | 'manager' | 'owner',
      hotelId: staff.hotelId,
      name: staff.name,
    }

    const accessToken = app.jwt.sign(payload, { expiresIn: '15m' })
    const refreshToken = app.jwt.sign({ id: staff.id }, { expiresIn: '30d' })

    return reply.send({
      accessToken,
      refreshToken,
      user: payload,
    })
  })

  app.post('/refresh', async (request, reply) => {
    const parseResult = refreshSchema.safeParse(request.body)
    if (!parseResult.success) {
      return reply.code(400).send({ error: 'Invalid request body', details: parseResult.error.flatten() })
    }

    const { refreshToken } = parseResult.data

    let decoded: { id: string }
    try {
      decoded = app.jwt.verify<{ id: string }>(refreshToken)
    } catch {
      return reply.code(401).send({ error: 'Invalid or expired refresh token' })
    }

    const staff = await prisma.staff.findUnique({ where: { id: decoded.id } })
    if (!staff) {
      return reply.code(401).send({ error: 'User not found' })
    }

    const payload = {
      id: staff.id,
      email: staff.email,
      role: staff.role as 'worker' | 'manager' | 'owner',
      hotelId: staff.hotelId,
      name: staff.name,
    }

    const accessToken = app.jwt.sign(payload, { expiresIn: '15m' })

    return reply.send({ accessToken })
  })
}

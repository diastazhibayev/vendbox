import type { FastifyRequest, FastifyReply } from 'fastify'

declare module '@fastify/jwt' {
  interface FastifyJWT {
    user: {
      id: string
      email: string
      role: 'worker' | 'manager' | 'owner'
      hotelId: string | null
      name: string
    }
  }
}

export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  try {
    await request.jwtVerify()
  } catch {
    reply.code(401).send({ error: 'Unauthorized' })
  }
}

export async function requireManager(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  await authenticate(request, reply)
  if (reply.sent) return

  const { role } = request.user
  if (role !== 'manager' && role !== 'owner') {
    reply.code(403).send({ error: 'Forbidden: manager or owner role required' })
  }
}

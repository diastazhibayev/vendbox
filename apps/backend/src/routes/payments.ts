import type { FastifyInstance } from 'fastify'

const NOT_CONFIGURED = {
  error: 'Payment provider not configured yet. Contact CloudPayments KZ and Kaspi Pay to obtain API keys.',
}

export async function paymentRoutes(app: FastifyInstance): Promise<void> {
  // CloudPayments webhook stub
  app.post('/cloudpayments/webhook', async (_request, reply) => {
    return reply.code(501).send(NOT_CONFIGURED)
  })

  // Kaspi Pay webhook stub
  app.post('/kaspi/webhook', async (_request, reply) => {
    return reply.code(501).send(NOT_CONFIGURED)
  })
}

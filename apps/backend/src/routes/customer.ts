import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'

const createOrderSchema = z.object({
  slotId: z.string().min(1),
})
const VENDABLE_SLOT_COUNT = 6

export async function customerRoutes(app: FastifyInstance): Promise<void> {
  // GET /boxes/:id/slots - list available slots for a box
  app.get('/boxes/:id/slots', async (request, reply) => {
    const { id } = request.params as { id: string }

    const box = await prisma.box.findUnique({
      where: { id },
      include: {
        slots: {
          where: { slotNumber: { lte: VENDABLE_SLOT_COUNT } },
          include: { product: true },
          orderBy: { slotNumber: 'asc' },
        },
      },
    })

    if (!box) {
      return reply.code(404).send({ error: 'Box not found' })
    }

    return reply.send({
      box: {
        id: box.id,
        location: box.location,
        status: box.status,
      },
      slots: box.slots.map((slot) => ({
        id: slot.id,
        slotNumber: slot.slotNumber,
        status: slot.status,
        product: slot.product
          ? {
              id: slot.product.id,
              name: slot.product.name,
              price: slot.product.price,
              currency: slot.product.currency,
              imageUrl: slot.product.imageUrl,
              description: slot.product.description,
            }
          : null,
      })),
    })
  })

  // POST /orders - create a new order (guest checkout)
  app.post('/orders', async (request, reply) => {
    const parseResult = createOrderSchema.safeParse(request.body)
    if (!parseResult.success) {
      return reply.code(400).send({ error: 'Invalid request body', details: parseResult.error.flatten() })
    }

    const { slotId } = parseResult.data

    const slot = await prisma.slot.findUnique({
      where: { id: slotId },
      include: {
        product: true,
        box: true,
      },
    })

    if (!slot) {
      return reply.code(404).send({ error: 'Slot not found' })
    }

    if (slot.status !== 'available') {
      return reply.code(409).send({ error: `Slot is not available (current status: ${slot.status})` })
    }

    if (!slot.product) {
      return reply.code(409).send({ error: 'Slot has no product assigned' })
    }

    if (slot.slotNumber > VENDABLE_SLOT_COUNT) {
      return reply.code(409).send({ error: 'Slot is not sellable' })
    }

    const order = await prisma.order.create({
      data: {
        boxId: slot.boxId,
        slotId: slot.id,
        productId: slot.product.id,
        status: 'pending',
        amount: slot.product.price,
        currency: slot.product.currency,
      },
    })

    return reply.code(201).send({
      id: order.id,
      status: order.status,
      amount: order.amount,
      currency: order.currency,
      product: {
        name: slot.product.name,
        price: slot.product.price,
      },
      payment: buildTipTopPayPayment(order.id, slot.product.name, slot.product.price, slot.product.currency),
    })
  })

  // GET /orders/:id - get order status
  app.get('/orders/:id', async (request, reply) => {
    const { id } = request.params as { id: string }

    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        slot: true,
        box: true,
      },
    })

    if (!order) {
      return reply.code(404).send({ error: 'Order not found' })
    }

    return reply.send({
      id: order.id,
      status: order.status,
      amount: order.amount,
      currency: order.currency,
      slotNumber: order.slot.slotNumber,
      location: order.box.location,
      createdAt: order.createdAt,
      paidAt: order.paidAt,
      dispensedAt: order.dispensedAt,
    })
  })
}

function buildTipTopPayPayment(orderId: string, productName: string, amount: unknown, currency: string) {
  const publicTerminalId = process.env.TIPTOPPAY_PUBLIC_TERMINAL_ID
  if (!publicTerminalId) return null

  return {
    provider: 'tiptoppay',
    publicTerminalId,
    paymentSchema: process.env.TIPTOPPAY_PAYMENT_SCHEMA ?? 'Single',
    culture: process.env.TIPTOPPAY_CULTURE ?? 'ru-RU',
    amount: Number(amount),
    currency,
    externalId: orderId,
    description: productName,
    retryPayment: false,
  }
}

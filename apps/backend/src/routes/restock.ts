import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { authenticate } from '../middleware/auth.js'
import { DeviceServiceError, sendDispenseCommand } from '../services/device.service.js'

const updateSlotSchema = z.object({
  productId: z.string().min(1),
  status: z.enum(['available', 'occupied', 'empty', 'locked']).optional(),
})
const VENDABLE_SLOT_COUNT = 6

/** Check that a worker's hotel scope covers the given hotelId. Managers/owners pass through. */
async function checkHotelScope(
  reply: Parameters<typeof authenticate>[1],
  user: { role: string; hotelId: string | null },
  targetHotelId: string | null,
): Promise<boolean> {
  if (user.role === 'worker' && user.hotelId && user.hotelId !== targetHotelId) {
    reply.code(403).send({ error: 'Forbidden: this resource belongs to a different hotel' })
    return false
  }
  return true
}

export async function restockRoutes(app: FastifyInstance): Promise<void> {
  // All routes require authentication
  app.addHook('preHandler', authenticate)

  // GET /boxes - list boxes (filtered by hotel for workers)
  app.get('/boxes', async (request, reply) => {
    const user = request.user

    const where =
      user.role === 'worker' && user.hotelId ? { hotelId: user.hotelId } : {}

    const boxes = await prisma.box.findMany({
      where,
      include: {
        hotel: { select: { id: true, name: true } },
        _count: { select: { slots: true } },
      },
      orderBy: { createdAt: 'asc' },
    })

    return reply.send(
      boxes.map((box) => ({
        id: box.id,
        model: box.model,
        location: box.location,
        status: box.status,
        firmwareVersion: box.firmwareVersion,
        lastSeenAt: box.lastSeenAt,
        createdAt: box.createdAt,
        hotel: box.hotel,
        slotCount: Math.min(box._count.slots, VENDABLE_SLOT_COUNT),
      })),
    )
  })

  // GET /boxes/:id/slots - box slots detail (with hotel scope check)
  app.get('/boxes/:id/slots', async (request, reply) => {
    const { id } = request.params as { id: string }
    const user = request.user

    const box = await prisma.box.findUnique({
      where: { id },
      include: {
        hotel: true,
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

    const allowed = await checkHotelScope(reply, user, box.hotelId)
    if (!allowed) return

    return reply.send({
      id: box.id,
      model: box.model,
      location: box.location,
      status: box.status,
      firmwareVersion: box.firmwareVersion,
      lastSeenAt: box.lastSeenAt,
      hotel: { id: box.hotel.id, name: box.hotel.name },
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
            }
          : null,
      })),
    })
  })

  // PUT /slots/:id - update slot product and/or status
  app.put('/slots/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const user = request.user

    const parseResult = updateSlotSchema.safeParse(request.body)
    if (!parseResult.success) {
      return reply.code(400).send({ error: 'Invalid request body', details: parseResult.error.flatten() })
    }

    const { productId, status } = parseResult.data

    // Load slot with box to check scope
    const slot = await prisma.slot.findUnique({
      where: { id },
      include: { box: true },
    })
    if (!slot) {
      return reply.code(404).send({ error: 'Slot not found' })
    }

    const allowed = await checkHotelScope(reply, user, slot.box.hotelId)
    if (!allowed) return

    // Verify product exists
    const product = await prisma.product.findUnique({ where: { id: productId } })
    if (!product) {
      return reply.code(404).send({ error: 'Product not found' })
    }

    const updated = await prisma.slot.update({
      where: { id },
      data: {
        productId,
        status: status ?? 'available',
      },
      include: { product: true },
    })

    return reply.send({
      id: updated.id,
      slotNumber: updated.slotNumber,
      status: updated.status,
      product: updated.product
        ? {
            id: updated.product.id,
            name: updated.product.name,
            price: updated.product.price,
            currency: updated.product.currency,
            imageUrl: updated.product.imageUrl,
          }
        : null,
    })
  })

  // DELETE /slots/:id/product - remove product from slot
  app.delete('/slots/:id/product', async (request, reply) => {
    const { id } = request.params as { id: string }
    const user = request.user

    const slot = await prisma.slot.findUnique({
      where: { id },
      include: { box: true },
    })
    if (!slot) {
      return reply.code(404).send({ error: 'Slot not found' })
    }

    const allowed = await checkHotelScope(reply, user, slot.box.hotelId)
    if (!allowed) return

    const updated = await prisma.slot.update({
      where: { id },
      data: { productId: null, status: 'empty' },
    })

    return reply.send({
      id: updated.id,
      slotNumber: updated.slotNumber,
      status: updated.status,
      product: null,
    })
  })

  // POST /boxes/:id/unlock/:slot - send force-unlock command.
  // The last path segment accepts either a physical slot number (1-6) or a slot id.
  app.post('/boxes/:id/unlock/:slot', async (request, reply) => {
    const { id, slot } = request.params as { id: string; slot: string }
    const user = request.user

    const box = await prisma.box.findUnique({ where: { id } })
    if (!box) {
      return reply.code(404).send({ error: 'Box not found' })
    }

    const allowed = await checkHotelScope(reply, user, box.hotelId)
    if (!allowed) return

    const targetSlot = await resolveUnlockSlot(box.id, slot)
    if (!targetSlot) {
      return reply.code(400).send({ error: `Slot must be a sellable slot between 1 and ${VENDABLE_SLOT_COUNT}` })
    }

    try {
      await sendDispenseCommand(box.id, targetSlot.slotNumber, {
        eventType: 'force_unlock',
        metadata: {
          slotNumber: targetSlot.slotNumber,
          slotId: targetSlot.id,
          slotStatus: targetSlot.status,
          triggeredBy: user.email,
        },
      })
    } catch (error) {
      if (error instanceof DeviceServiceError) {
        const statusCode = error.code === 'INVALID_SLOT' ? 400 : 503
        return reply.code(statusCode).send({ error: error.message, code: error.code })
      }
      throw error
    }

    return reply.send({
      success: true,
      message: 'Unlock command sent',
    })
  })

  // GET /products - list all products
  app.get('/products', async (_request, reply) => {
    const products = await prisma.product.findMany({
      orderBy: { name: 'asc' },
    })

    return reply.send(products)
  })
}

async function resolveUnlockSlot(boxId: string, slot: string): Promise<{ id: string; slotNumber: number; status: string } | null> {
  const slotNumber = Number(slot)

  if (Number.isInteger(slotNumber)) {
    if (slotNumber < 1 || slotNumber > VENDABLE_SLOT_COUNT) return null

    const targetSlot = await prisma.slot.findUnique({
      where: {
        boxId_slotNumber: { boxId, slotNumber },
      },
      select: { id: true, slotNumber: true, status: true },
    })

    return targetSlot
  }

  const targetSlot = await prisma.slot.findFirst({
    where: {
      id: slot,
      boxId,
      slotNumber: { lte: VENDABLE_SLOT_COUNT },
    },
    select: { id: true, slotNumber: true, status: true },
  })

  return targetSlot
}

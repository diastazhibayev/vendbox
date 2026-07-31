import type { FastifyInstance } from 'fastify'
import { prisma } from '../lib/prisma.js'
import { requireManager } from '../middleware/auth.js'

export async function statsRoutes(app: FastifyInstance): Promise<void> {
  // All routes require manager or owner role
  app.addHook('preHandler', requireManager)

  // GET /overview - dashboard summary
  app.get('/overview', async (_request, reply) => {
    const now = new Date()
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())

    const [totalBoxes, onlineBoxes, pendingOrders, dispensedTodayResult, revenueTodayResult] =
      await Promise.all([
        prisma.box.count(),
        prisma.box.count({ where: { status: 'online' } }),
        prisma.order.count({ where: { status: 'pending' } }),
        prisma.order.count({
          where: {
            status: 'dispensed',
            dispensedAt: { gte: startOfToday },
          },
        }),
        prisma.order.aggregate({
          where: {
            status: 'dispensed',
            dispensedAt: { gte: startOfToday },
          },
          _sum: { amount: true },
        }),
      ])

    return reply.send({
      totalBoxes,
      onlineBoxes,
      pendingOrders,
      dispensedToday: dispensedTodayResult,
      revenueToday: revenueTodayResult._sum.amount ?? 0,
    })
  })

  // GET /boxes - all boxes with summary info
  app.get('/boxes', async (_request, reply) => {
    const boxes = await prisma.box.findMany({
      include: {
        hotel: { select: { id: true, name: true } },
        _count: {
          select: { slots: true, orders: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    })

    return reply.send(
      boxes.map((box) => ({
        id: box.id,
        macAddress: box.macAddress,
        mqttDeviceId: box.mqttDeviceId,
        model: box.model,
        location: box.location,
        status: box.status,
        firmwareVersion: box.firmwareVersion,
        lastSeenAt: box.lastSeenAt,
        createdAt: box.createdAt,
        hotel: box.hotel,
        slotCount: box._count.slots,
        orderCount: box._count.orders,
      })),
    )
  })

  // GET /boxes/:id - full box details
  app.get('/boxes/:id', async (request, reply) => {
    const { id } = request.params as { id: string }

    const box = await prisma.box.findUnique({
      where: { id },
      include: {
        hotel: true,
        slots: {
          include: { product: true },
          orderBy: { slotNumber: 'asc' },
        },
        deviceEvents: {
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
      },
    })

    if (!box) {
      return reply.code(404).send({ error: 'Box not found' })
    }

    return reply.send(box)
  })

  // GET /orders - paginated orders list
  app.get('/orders', async (request, reply) => {
    const query = request.query as {
      status?: string
      boxId?: string
      page?: string
      limit?: string
    }

    const page = Math.max(1, parseInt(query.page ?? '1', 10) || 1)
    const limit = Math.min(100, Math.max(1, parseInt(query.limit ?? '20', 10) || 20))
    const skip = (page - 1) * limit

    const where: Record<string, unknown> = {}
    if (query.status) where.status = query.status
    if (query.boxId) where.boxId = query.boxId

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          box: {
            select: {
              id: true,
              location: true,
              hotel: { select: { id: true, name: true } },
            },
          },
          slot: { select: { slotNumber: true } },
        },
      }),
      prisma.order.count({ where }),
    ])

    return reply.send({
      orders: orders.map((order) => ({
        id: order.id,
        status: order.status,
        amount: order.amount,
        currency: order.currency,
        paymentMethod: order.paymentMethod,
        paymentId: order.paymentId,
        createdAt: order.createdAt,
        paidAt: order.paidAt,
        dispensedAt: order.dispensedAt,
        slotNumber: order.slot.slotNumber,
        boxLocation: order.box.location,
        hotelName: order.box.hotel.name,
      })),
      total,
      page,
      limit,
    })
  })

  // GET /analytics - revenue chart grouped by day
  app.get('/analytics', async (request, reply) => {
    const query = request.query as { days?: string }
    const days = Math.min(365, Math.max(1, parseInt(query.days ?? '7', 10) || 7))

    const since = new Date()
    since.setDate(since.getDate() - days)
    since.setHours(0, 0, 0, 0)

    const orders = await prisma.order.findMany({
      where: {
        status: 'dispensed',
        dispensedAt: { gte: since },
      },
      select: {
        amount: true,
        dispensedAt: true,
      },
      orderBy: { dispensedAt: 'asc' },
    })

    // Group by date (YYYY-MM-DD)
    const byDay = new Map<string, { revenue: number; count: number }>()

    // Pre-fill all days with zero values
    for (let i = 0; i < days; i++) {
      const d = new Date(since)
      d.setDate(d.getDate() + i)
      const key = d.toISOString().slice(0, 10)
      byDay.set(key, { revenue: 0, count: 0 })
    }

    let totalRevenue = 0
    let totalOrders = 0

    for (const order of orders) {
      if (!order.dispensedAt) continue
      const key = order.dispensedAt.toISOString().slice(0, 10)
      const existing = byDay.get(key) ?? { revenue: 0, count: 0 }
      const amount = Number(order.amount)
      existing.revenue += amount
      existing.count += 1
      byDay.set(key, existing)
      totalRevenue += amount
      totalOrders += 1
    }

    const chart = Array.from(byDay.entries()).map(([date, data]) => ({
      date,
      revenue: data.revenue,
      count: data.count,
    }))

    return reply.send({ chart, totalRevenue, totalOrders })
  })

  // GET /device-events - paginated device events
  app.get('/device-events', async (request, reply) => {
    const query = request.query as {
      boxId?: string
      page?: string
      limit?: string
    }

    const page = Math.max(1, parseInt(query.page ?? '1', 10) || 1)
    const limit = Math.min(200, Math.max(1, parseInt(query.limit ?? '50', 10) || 50))
    const skip = (page - 1) * limit

    const where: Record<string, unknown> = {}
    if (query.boxId) where.boxId = query.boxId

    const [events, total] = await Promise.all([
      prisma.deviceEvent.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          box: {
            select: {
              id: true,
              macAddress: true,
              mqttDeviceId: true,
              location: true,
              hotel: { select: { id: true, name: true } },
            },
          },
        },
      }),
      prisma.deviceEvent.count({ where }),
    ])

    return reply.send({ events, total, page, limit })
  })
}

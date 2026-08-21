import crypto from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { prisma } from '../lib/prisma.js'
import { DeviceServiceError, sendDispenseCommand } from '../services/device.service.js'
import { isTipTopPayDualSchema, voidTipTopPayPayment } from '../services/tiptoppay.service.js'

type TipTopPayBody = Record<string, string>

const TIPTOPPAY_SUCCESS = { code: 0 }

export async function paymentRoutes(app: FastifyInstance): Promise<void> {
  app.addContentTypeParser(
    'application/x-www-form-urlencoded',
    { parseAs: 'string' },
    (_request, body, done) => {
      const rawBody = typeof body === 'string' ? body : body.toString()
      const params = new URLSearchParams(rawBody)
      const parsed: TipTopPayBody & { __rawBody?: string } = { __rawBody: rawBody }

      for (const [key, value] of params.entries()) {
        parsed[key] = value
      }

      done(null, parsed)
    },
  )

  app.get('/tiptoppay/config', async (_request, reply) => {
    const publicTerminalId = process.env.TIPTOPPAY_PUBLIC_TERMINAL_ID

    if (!publicTerminalId) {
      return reply.code(503).send({ error: 'TipTopPay public terminal ID is not configured' })
    }

    return reply.send({
      publicTerminalId,
      paymentSchema: process.env.TIPTOPPAY_PAYMENT_SCHEMA ?? 'Single',
      culture: process.env.TIPTOPPAY_CULTURE ?? 'ru-RU',
      enabled: true,
    })
  })

  app.post('/tiptoppay/check', async (request, reply) => {
    const body = getTipTopPayBody(request.body)
    const signatureError = verifyTipTopPaySignature(request.headers, body)
    if (signatureError) {
      request.log.warn({ signatureError }, 'TipTopPay check signature rejected')
      return reply.send({ code: 13 })
    }

    const orderId = body.InvoiceId
    if (!orderId) return reply.send({ code: 10 })

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { slot: true },
    })

    if (!order) return reply.send({ code: 10 })
    if (!['pending', 'paid', 'dispensing', 'dispensed'].includes(order.status)) return reply.send({ code: 13 })
    if (!amountMatches(order.amount, body.Amount)) return reply.send({ code: 12 })
    if (body.Currency && body.Currency !== order.currency) return reply.send({ code: 12 })
    if (order.status === 'pending' && order.slot.status !== 'available') return reply.send({ code: 13 })

    return reply.send(TIPTOPPAY_SUCCESS)
  })

  app.post('/tiptoppay/pay', async (request, reply) => {
    const body = getTipTopPayBody(request.body)
    const signatureError = verifyTipTopPaySignature(request.headers, body)
    if (signatureError) {
      request.log.warn({ signatureError }, 'TipTopPay pay signature rejected')
      return reply.send({ code: 13 })
    }

    const orderId = body.InvoiceId
    if (!orderId) return reply.send({ code: 10 })

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { box: true, slot: true },
    })

    if (!order) return reply.send({ code: 10 })
    if (!amountMatches(order.amount, body.Amount)) return reply.send({ code: 12 })
    if (body.Currency && body.Currency !== order.currency) return reply.send({ code: 12 })
    if (order.status === 'pending' && order.slot.status !== 'available') return reply.send({ code: 13 })

    if (['dispensing', 'dispensed'].includes(order.status)) {
      return reply.send(TIPTOPPAY_SUCCESS)
    }

    const paymentId = body.TransactionId
    const paidOrder = await prisma.$transaction(async (tx) => {
      const updatedOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          status: 'dispensing',
          paymentMethod: 'tiptoppay',
          paymentId,
          paidAt: new Date(),
        },
        include: { box: true, slot: true },
      })

      await tx.slot.update({
        where: { id: updatedOrder.slotId },
        data: { status: 'locked' },
      })

      return updatedOrder
    })

    try {
      await sendDispenseCommand(paidOrder.box.id, paidOrder.slot.slotNumber, {
        orderId: paidOrder.id,
        eventType: 'paid_dispense_command',
        metadata: {
          paymentProvider: 'tiptoppay',
          paymentId,
        },
      })
    } catch (error) {
      request.log.error({ error, orderId: paidOrder.id }, 'Failed to send dispense command after TipTopPay payment')

      if (error instanceof DeviceServiceError) {
        if (isTipTopPayDualSchema() && paymentId) {
          try {
            await voidTipTopPayPayment(paymentId)
          } catch (voidError) {
            request.log.error({ error: voidError, orderId: paidOrder.id, paymentId }, 'Failed to void TipTopPay dual payment after MQTT command failure')
          }
        }

        await prisma.$transaction([
          prisma.order.update({
            where: { id: paidOrder.id },
            data: { status: 'failed' },
          }),
          prisma.slot.update({
            where: { id: paidOrder.slotId },
            data: { status: 'available' },
          }),
        ])
      } else {
        throw error
      }
    }

    return reply.send(TIPTOPPAY_SUCCESS)
  })

  app.post('/tiptoppay/fail', async (request, reply) => {
    const body = getTipTopPayBody(request.body)
    const signatureError = verifyTipTopPaySignature(request.headers, body)
    if (signatureError) {
      request.log.warn({ signatureError }, 'TipTopPay fail signature rejected')
      return reply.send({ code: 13 })
    }

    if (body.InvoiceId) {
      await prisma.order.updateMany({
        where: {
          id: body.InvoiceId,
          status: { in: ['pending', 'paid', 'dispensing'] },
        },
        data: {
          status: 'failed',
          paymentMethod: 'tiptoppay',
          paymentId: body.TransactionId,
        },
      })
    }

    return reply.send(TIPTOPPAY_SUCCESS)
  })
}

function getTipTopPayBody(body: unknown): TipTopPayBody & { __rawBody?: string } {
  return body && typeof body === 'object' ? (body as TipTopPayBody & { __rawBody?: string }) : {}
}

function verifyTipTopPaySignature(
  headers: Record<string, string | string[] | undefined>,
  body: TipTopPayBody & { __rawBody?: string },
): string | null {
  const secret = process.env.TIPTOPPAY_API_SECRET
  if (!secret) return null

  const contentSignature = getHeader(headers, 'content-hmac')
  const xContentSignature = getHeader(headers, 'x-content-hmac')
  if (!contentSignature && !xContentSignature) return 'missing signature'

  const rawMessage = body.__rawBody ?? JSON.stringify(body)
  if (contentSignature && hmacMatches(contentSignature, rawMessage, secret)) {
    return null
  }

  const decodedMessage = body.__rawBody ? decodeFormBody(body.__rawBody) : rawMessage
  if (xContentSignature && hmacMatches(xContentSignature, decodedMessage, secret)) {
    return null
  }

  return 'invalid signature'
}

function getHeader(headers: Record<string, string | string[] | undefined>, name: string): string | null {
  const value = headers[name] ?? headers[name.toLowerCase()]
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

function timingSafeEqual(received: string, expected: string): boolean {
  const receivedBuffer = Buffer.from(received)
  const expectedBuffer = Buffer.from(expected)
  return receivedBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(receivedBuffer, expectedBuffer)
}

function hmacMatches(signature: string, message: string, secret: string): boolean {
  const expected = crypto.createHmac('sha256', secret).update(message, 'utf8').digest('base64')
  return timingSafeEqual(signature, expected)
}

function decodeFormBody(rawBody: string): string {
  return rawBody
    .split('&')
    .map((part) => {
      const [rawKey, ...rawValueParts] = part.split('=')
      const rawValue = rawValueParts.join('=')
      return `${decodeFormPart(rawKey)}=${decodeFormPart(rawValue)}`
    })
    .join('&')
}

function decodeFormPart(value: string): string {
  return decodeURIComponent(value.replace(/\+/g, ' '))
}

function amountMatches(expectedAmount: unknown, receivedAmount: string | undefined): boolean {
  if (!receivedAmount) return false

  const expected = Number(expectedAmount)
  const received = Number(receivedAmount)

  return Number.isFinite(expected) && Number.isFinite(received) && Math.abs(expected - received) < 0.01
}

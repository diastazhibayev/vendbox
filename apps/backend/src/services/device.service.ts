import mqtt, { type IClientOptions, type MqttClient } from 'mqtt'
import { prisma } from '../lib/prisma.js'
import { confirmTipTopPayPayment, isTipTopPayDualSchema, voidTipTopPayPayment } from './tiptoppay.service.js'

type Logger = {
  debug: (obj: unknown, msg?: string) => void
  info: (obj: unknown, msg?: string) => void
  warn: (obj: unknown, msg?: string) => void
  error: (obj: unknown, msg?: string) => void
}

type DeviceCommandPayload = {
  paramCode: string
  paramValue: 'on' | 'off'
  paramTime: number
}

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }

type DeviceResponsePayload = Record<string, JsonValue>

type PendingCommand = {
  deviceIdentifier: string
  paramCode: string
  slotNumber: number
  orderId?: string
  timeout: NodeJS.Timeout
  resolve: () => void
  reject: (error: Error) => void
}

type SendCommandOptions = {
  orderId?: string
  waitForAck?: boolean
  timeoutMs?: number
  paramTime?: number
  eventType?: string
  metadata?: Record<string, unknown>
}

type AckWaiter = {
  promise: Promise<void>
  cancel: () => void
}

const COMMAND_QOS = 1
const MQTT_TOPIC_PREFIX = process.env.MQTT_TOPIC_PREFIX ?? '/mqtt_km/user'
const RESPONSE_TOPIC = `${MQTT_TOPIC_PREFIX}/update/+`
const COMMAND_TIMEOUT_MS = 10_000
const DEFAULT_PARAM_TIME_MS = 900
const MAX_PARAM_TIME_MS = 5_000
const VENDABLE_SLOT_COUNT = 6
const AUTO_REGISTER_BOXES = process.env.AUTO_REGISTER_BOXES !== 'false'
const BOX_OFFLINE_AFTER_MS = positiveNumber(process.env.BOX_OFFLINE_AFTER_MS, 10 * 60 * 1000)
const BOX_OFFLINE_CHECK_MS = positiveNumber(process.env.BOX_OFFLINE_CHECK_MS, 60 * 1000)
const DISPENSE_TIMEOUT_MS = positiveNumber(process.env.DISPENSE_TIMEOUT_MS, 2 * 60 * 1000)
const DISPENSE_TIMEOUT_CHECK_MS = positiveNumber(process.env.DISPENSE_TIMEOUT_CHECK_MS, 30 * 1000)

let client: MqttClient | null = null
let logger: Logger | null = null
let offlineWatchdog: NodeJS.Timeout | null = null
let dispenseTimeoutWatchdog: NodeJS.Timeout | null = null
const pendingCommands = new Map<string, PendingCommand[]>()

export class DeviceServiceError extends Error {
  constructor(
    message: string,
    public readonly code: 'MQTT_NOT_CONFIGURED' | 'MQTT_NOT_CONNECTED' | 'MQTT_TIMEOUT' | 'INVALID_SLOT',
  ) {
    super(message)
  }
}

export function isDeviceServiceConfigured(): boolean {
  return Boolean(process.env.MQTT_URL)
}

export function isDeviceServiceConnected(): boolean {
  return Boolean(client?.connected)
}

export async function startDeviceService(appLogger: Logger): Promise<void> {
  logger = appLogger
  startOfflineWatchdog()
  startDispenseTimeoutWatchdog()

  const url = process.env.MQTT_URL
  if (!url) {
    logger.info({ service: 'mqtt' }, 'MQTT disabled: MQTT_URL is not configured')
    return
  }

  if (client) return

  const options: IClientOptions = {
    clientId: process.env.MQTT_CLIENT_ID ?? `hotel-vend-backend-${process.pid}`,
    clean: true,
    reconnectPeriod: Number(process.env.MQTT_RECONNECT_MS ?? 5_000),
    connectTimeout: Number(process.env.MQTT_CONNECT_TIMEOUT_MS ?? 10_000),
  }

  if (process.env.MQTT_USERNAME) options.username = process.env.MQTT_USERNAME
  if (process.env.MQTT_PASSWORD) options.password = process.env.MQTT_PASSWORD

  client = mqtt.connect(url, options)

  client.on('connect', () => {
    logger?.info({ service: 'mqtt', url }, 'MQTT connected')
    client?.subscribe(RESPONSE_TOPIC, { qos: COMMAND_QOS }, (error) => {
      if (error) {
        logger?.error({ error, topic: RESPONSE_TOPIC }, 'MQTT response subscription failed')
        return
      }
      logger?.info({ topic: RESPONSE_TOPIC }, 'MQTT subscribed to device responses')
    })
  })

  client.on('reconnect', () => {
    logger?.warn({ service: 'mqtt' }, 'MQTT reconnecting')
  })

  client.on('close', () => {
    logger?.warn({ service: 'mqtt' }, 'MQTT connection closed')
  })

  client.on('error', (error) => {
    logger?.error({ error }, 'MQTT client error')
  })

  client.on('message', (topic, payload) => {
    void handleDeviceMessage(topic, payload)
  })
}

export async function stopDeviceService(): Promise<void> {
  if (offlineWatchdog) {
    clearInterval(offlineWatchdog)
    offlineWatchdog = null
  }
  if (dispenseTimeoutWatchdog) {
    clearInterval(dispenseTimeoutWatchdog)
    dispenseTimeoutWatchdog = null
  }

  for (const commands of pendingCommands.values()) {
    for (const command of commands) {
      clearTimeout(command.timeout)
      command.reject(new DeviceServiceError('MQTT service stopped before device acknowledgement', 'MQTT_TIMEOUT'))
    }
  }
  pendingCommands.clear()

  const activeClient = client
  client = null

  if (!activeClient) return

  await new Promise<void>((resolve) => {
    activeClient.end(false, {}, () => resolve())
  })
}

export async function sendDispenseCommand(
  deviceIdentifier: string,
  slotNumber: number,
  options: SendCommandOptions = {},
): Promise<void> {
  const mqttDeviceIdentifier = normalizeDeviceIdentifierForMqtt(deviceIdentifier)

  assertValidSlot(slotNumber)

  if (!process.env.MQTT_URL) {
    throw new DeviceServiceError('MQTT_URL is not configured', 'MQTT_NOT_CONFIGURED')
  }

  if (!client?.connected) {
    throw new DeviceServiceError('MQTT client is not connected', 'MQTT_NOT_CONNECTED')
  }

  const paramTime = options.paramTime ?? DEFAULT_PARAM_TIME_MS
  if (paramTime < 1 || paramTime > MAX_PARAM_TIME_MS) {
    throw new DeviceServiceError(`paramTime must be between 1 and ${MAX_PARAM_TIME_MS} ms`, 'INVALID_SLOT')
  }

  const paramCode = `L${slotNumber}`
  const command: DeviceCommandPayload = {
    paramCode,
    paramValue: 'on',
    paramTime,
  }

  const topic = `${MQTT_TOPIC_PREFIX}/get/${mqttDeviceIdentifier}`
  const box = await findBoxByDeviceIdentifier(mqttDeviceIdentifier)

  if (box) {
    await prisma.deviceEvent.create({
      data: {
        boxId: box.id,
        eventType: options.eventType ?? 'mqtt_command',
        payload: {
          topic,
          command,
          orderId: options.orderId,
          ...options.metadata,
        },
      },
    })
  }

  const ackWaiter = options.waitForAck ? createDeviceAckWaiter(mqttDeviceIdentifier, slotNumber, options) : null

  try {
    await publish(topic, command)
  } catch (error) {
    ackWaiter?.cancel()
    throw error
  }

  await ackWaiter?.promise
}

async function publish(topic: string, payload: DeviceCommandPayload): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    client?.publish(topic, JSON.stringify(payload), { qos: COMMAND_QOS }, (error) => {
      if (error) reject(error)
      else resolve()
    })
  })
}

function createDeviceAckWaiter(
  deviceIdentifier: string,
  slotNumber: number,
  options: SendCommandOptions,
): AckWaiter {
  const paramCode = `L${slotNumber}`
  const key = pendingKey(deviceIdentifier, paramCode)
  const timeoutMs = options.timeoutMs ?? COMMAND_TIMEOUT_MS
  let pending: PendingCommand

  const promise = new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      removePendingCommand(key, pending)
      reject(new DeviceServiceError('Timed out waiting for device acknowledgement', 'MQTT_TIMEOUT'))
    }, timeoutMs)

    pending = {
      deviceIdentifier,
      paramCode,
      slotNumber,
      orderId: options.orderId,
      timeout,
      resolve,
      reject,
    }

    const commands = pendingCommands.get(key) ?? []
    commands.push(pending)
    pendingCommands.set(key, commands)
  })

  return {
    promise,
    cancel: () => {
      clearTimeout(pending.timeout)
      removePendingCommand(key, pending)
    },
  }
}

async function handleDeviceMessage(topic: string, rawPayload: Buffer): Promise<void> {
  const rawDeviceIdentifier = extractDeviceIdentifier(topic)
  if (!rawDeviceIdentifier) {
    logger?.warn({ topic }, 'Ignoring MQTT message from unknown topic')
    return
  }
  const deviceIdentifier = normalizeDeviceIdentifierForMqtt(rawDeviceIdentifier)

  const payload = parsePayload(rawPayload)
  if (!payload) {
    logger?.warn({ topic, payload: rawPayload.toString('utf8') }, 'Ignoring invalid MQTT JSON payload')
    return
  }

  const box = await findOrRegisterBox(deviceIdentifier)
  if (!box) {
    logger?.warn({ topic, deviceIdentifier, payload }, 'MQTT response received for unknown box and auto-registration is unavailable')
    return
  }

  await prisma.$transaction([
    prisma.box.update({
      where: { id: box.id },
      data: {
        status: statusFromDevicePayload(payload),
        lastSeenAt: new Date(),
      },
    }),
    prisma.deviceEvent.create({
      data: {
        boxId: box.id,
        eventType: payload.paramValue === 'success' ? 'dispense_result' : 'device_status',
        payload: {
          topic,
          response: payload,
        },
      },
    }),
  ])

  if (typeof payload.paramCode === 'string' && payload.paramValue === 'success') {
    await resolveSuccessfulDispense(box.id, deviceIdentifier, payload.paramCode)
  }
}

async function resolveSuccessfulDispense(boxId: string, deviceIdentifier: string, paramCode: string): Promise<void> {
  const resolvedPending = await resolvePendingCommand(deviceIdentifier, paramCode)
  if (resolvedPending) return

  const slotNumber = slotNumberFromParamCode(paramCode)
  if (!slotNumber) return

  const order = await prisma.order.findFirst({
    where: {
      boxId,
      status: 'dispensing',
      slot: { slotNumber },
    },
    orderBy: { paidAt: 'desc' },
  })

  if (!order) return

  await completeDispenseAfterDeviceSuccess(order)
}

async function resolvePendingCommand(deviceIdentifier: string, paramCode: string): Promise<boolean> {
  const key = pendingKey(deviceIdentifier, paramCode)
  const command = pendingCommands.get(key)?.shift()
  if (!command) return false

  if (pendingCommands.get(key)?.length === 0) {
    pendingCommands.delete(key)
  }

  clearTimeout(command.timeout)

  if (command.orderId) {
    const order = await prisma.order.findUnique({
      where: { id: command.orderId },
    })

    if (order && ['paid', 'dispensing'].includes(order.status)) {
      await completeDispenseAfterDeviceSuccess(order)
    }
  }

  command.resolve()
  return true
}

type OrderForDispenseCompletion = {
  id: string
  slotId: string
  amount: unknown
  paymentMethod: string | null
  paymentId: string | null
}

async function completeDispenseAfterDeviceSuccess(order: OrderForDispenseCompletion): Promise<void> {
  if (isTipTopPayDualOrder(order)) {
    try {
      await confirmTipTopPayPayment(order.paymentId, order.amount)
    } catch (error) {
      logger?.error({ error, orderId: order.id, paymentId: order.paymentId }, 'TipTopPay dual capture failed after device success')
      await markOrderCaptureFailedAndSlotEmpty(order.id, order.slotId)
      return
    }
  }

  await markOrderDispensedAndSlotEmpty(order.id, order.slotId)
}

async function markOrderDispensedAndSlotEmpty(orderId: string, slotId: string): Promise<void> {
  await prisma.$transaction([
    prisma.order.updateMany({
      where: {
        id: orderId,
        status: { in: ['paid', 'dispensing'] },
      },
      data: {
        status: 'dispensed',
        dispensedAt: new Date(),
      },
    }),
    prisma.slot.update({
      where: { id: slotId },
      data: {
        status: 'empty',
        productId: null,
      },
    }),
  ])
}

async function markOrderCaptureFailedAndSlotEmpty(orderId: string, slotId: string): Promise<void> {
  await prisma.$transaction([
    prisma.order.updateMany({
      where: {
        id: orderId,
        status: { in: ['paid', 'dispensing'] },
      },
      data: {
        status: 'capture_failed',
        dispensedAt: new Date(),
      },
    }),
    prisma.slot.update({
      where: { id: slotId },
      data: {
        status: 'empty',
        productId: null,
      },
    }),
  ])
}

function isTipTopPayDualOrder(order: OrderForDispenseCompletion): order is OrderForDispenseCompletion & { paymentId: string } {
  return isTipTopPayDualSchema() && order.paymentMethod === 'tiptoppay' && Boolean(order.paymentId)
}

function removePendingCommand(key: string, command: PendingCommand): void {
  const commands = pendingCommands.get(key)
  if (!commands) return

  const nextCommands = commands.filter((item) => item !== command)
  if (nextCommands.length === 0) pendingCommands.delete(key)
  else pendingCommands.set(key, nextCommands)
}

function assertValidSlot(slotNumber: number): void {
  if (!Number.isInteger(slotNumber) || slotNumber < 1 || slotNumber > VENDABLE_SLOT_COUNT) {
    throw new DeviceServiceError(`Slot number must be between 1 and ${VENDABLE_SLOT_COUNT}`, 'INVALID_SLOT')
  }
}

function extractDeviceIdentifier(topic: string): string | null {
  const escapedPrefix = MQTT_TOPIC_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = topic.match(new RegExp(`^${escapedPrefix}/update/([^/]+)$`))
  return match?.[1] ?? null
}

async function findBoxByDeviceIdentifier(deviceIdentifier: string) {
  for (const candidate of deviceIdentifierCandidates(deviceIdentifier)) {
    const box = await prisma.box.findUnique({ where: { id: candidate } })
    if (box) return box
  }

  return null
}

async function findOrRegisterBox(deviceIdentifier: string) {
  const box = await findBoxByDeviceIdentifier(deviceIdentifier)
  if (box) return box

  if (!AUTO_REGISTER_BOXES) return null

  const hotel = await findAutoRegisterHotel()
  if (!hotel) return null

  const canonicalDeviceId = canonicalDeviceIdForStorage(deviceIdentifier)

  const created = await prisma.box.create({
    data: {
      id: canonicalDeviceId,
      hotelId: hotel.id,
      location: `Auto-registered ${canonicalDeviceId}`,
      status: statusFromDevicePayload({ paramValue: 'online' }),
      lastSeenAt: new Date(),
      slots: {
        create: Array.from({ length: VENDABLE_SLOT_COUNT }, (_, index) => ({
          slotNumber: index + 1,
          status: 'empty',
        })),
      },
    },
  })

  logger?.info(
    { boxId: created.id, hotelId: hotel.id },
    'Auto-registered MQTT box',
  )

  return created
}

async function findAutoRegisterHotel() {
  const configuredHotelId = process.env.AUTO_REGISTER_HOTEL_ID
  if (configuredHotelId) {
    const hotel = await prisma.hotel.findUnique({ where: { id: configuredHotelId } })
    if (hotel) return hotel

    logger?.warn({ hotelId: configuredHotelId }, 'AUTO_REGISTER_HOTEL_ID does not match any hotel')
  }

  const hotel = await prisma.hotel.findFirst({ orderBy: { createdAt: 'asc' } })
  if (!hotel) {
    logger?.warn({ service: 'mqtt' }, 'Cannot auto-register MQTT box because no hotel exists')
  }

  return hotel
}

function startOfflineWatchdog(): void {
  if (offlineWatchdog) return

  void markStaleBoxesOffline()
  offlineWatchdog = setInterval(() => {
    void markStaleBoxesOffline()
  }, BOX_OFFLINE_CHECK_MS)
}

function startDispenseTimeoutWatchdog(): void {
  if (dispenseTimeoutWatchdog) return

  void resolveTimedOutDispenses()
  dispenseTimeoutWatchdog = setInterval(() => {
    void resolveTimedOutDispenses()
  }, DISPENSE_TIMEOUT_CHECK_MS)
}

async function resolveTimedOutDispenses(): Promise<void> {
  const cutoff = new Date(Date.now() - DISPENSE_TIMEOUT_MS)

  try {
    const orders = await prisma.order.findMany({
      where: {
        status: 'dispensing',
        paidAt: { lt: cutoff },
      },
      include: { box: true, slot: true },
    })

    for (const order of orders) {
      if (isTipTopPayDualOrder(order)) {
        try {
          await voidTipTopPayPayment(order.paymentId)
        } catch (error) {
          logger?.error({ error, orderId: order.id, paymentId: order.paymentId }, 'TipTopPay dual void failed after dispense timeout')
          continue
        }
      }

      await prisma.$transaction([
        prisma.order.updateMany({
          where: {
            id: order.id,
            status: 'dispensing',
          },
          data: {
            status: 'dispense_failed',
          },
        }),
        prisma.slot.update({
          where: { id: order.slotId },
          data: { status: 'locked' },
        }),
        prisma.deviceEvent.create({
          data: {
            boxId: order.boxId,
            eventType: 'dispense_timeout',
            payload: {
              orderId: order.id,
              slotNumber: order.slot.slotNumber,
              paymentMethod: order.paymentMethod,
              paymentId: order.paymentId,
              timeoutMs: DISPENSE_TIMEOUT_MS,
            },
          },
        }),
      ])

      logger?.warn({ orderId: order.id, boxId: order.boxId }, 'Marked dispense as failed after timeout')
    }
  } catch (error) {
    logger?.error({ error }, 'Failed to resolve timed out dispenses')
  }
}

async function markStaleBoxesOffline(): Promise<void> {
  const cutoff = new Date(Date.now() - BOX_OFFLINE_AFTER_MS)

  try {
    const staleBoxes = await prisma.box.findMany({
      where: {
        status: 'online',
        lastSeenAt: { lt: cutoff },
      },
      select: { id: true, lastSeenAt: true },
    })

    if (staleBoxes.length === 0) return

    await prisma.$transaction(
      staleBoxes.flatMap((box) => [
        prisma.box.update({
          where: { id: box.id },
          data: { status: 'offline' },
        }),
        prisma.deviceEvent.create({
          data: {
            boxId: box.id,
            eventType: 'device_status',
            payload: {
              status: 'offline',
              reason: 'last_seen_timeout',
              lastSeenAt: box.lastSeenAt?.toISOString() ?? null,
              offlineAfterMs: BOX_OFFLINE_AFTER_MS,
            },
          },
        }),
      ]),
    )

    logger?.info({ count: staleBoxes.length, cutoff }, 'Marked stale boxes offline')
  } catch (error) {
    logger?.error({ error }, 'Failed to mark stale boxes offline')
  }
}

function statusFromDevicePayload(payload: DeviceResponsePayload): string {
  const paramValue = typeof payload.paramValue === 'string' ? payload.paramValue.toLowerCase() : null

  if (paramValue === 'error' || paramValue === 'fail' || paramValue === 'failed') return 'error'
  if (paramValue === 'offline' || paramValue === 'disconnected') return 'offline'

  return 'online'
}

function deviceIdentifierCandidates(deviceIdentifier: string): string[] {
  const normalized = normalizeDeviceIdentifierForMqtt(deviceIdentifier)
  const compact = compactMacAddress(deviceIdentifier)
  const colon = compact.length === 12 ? compact.match(/.{1,2}/g)?.join(':') : null

  return Array.from(
    new Set([deviceIdentifier, deviceIdentifier.toUpperCase(), normalized, compact, colon].filter((value): value is string => Boolean(value))),
  )
}

function canonicalDeviceIdForStorage(deviceIdentifier: string): string {
  const compact = compactMacAddress(deviceIdentifier)
  if (compact.length === 12) return compact

  return deviceIdentifier.toUpperCase()
}

function normalizeDeviceIdentifierForMqtt(deviceIdentifier: string): string {
  const compact = compactMacAddress(deviceIdentifier)
  if (compact.length === 12) return compact

  return deviceIdentifier.toUpperCase()
}

function compactMacAddress(value: string): string {
  return value.replace(/[^a-fA-F0-9]/g, '').toUpperCase()
}

function positiveNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function parsePayload(rawPayload: Buffer): DeviceResponsePayload | null {
  try {
    const parsed: unknown = JSON.parse(rawPayload.toString('utf8'))
    return parsed && typeof parsed === 'object' ? (parsed as DeviceResponsePayload) : null
  } catch {
    return null
  }
}

function pendingKey(deviceIdentifier: string, paramCode: string): string {
  return `${deviceIdentifier}:${paramCode}`
}

function slotNumberFromParamCode(paramCode: string): number | null {
  const match = paramCode.match(/^L([1-6])$/)
  return match ? Number(match[1]) : null
}

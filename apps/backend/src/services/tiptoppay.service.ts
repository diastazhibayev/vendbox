type TipTopPayApiResponse = {
  Success?: boolean
  Message?: string
  Model?: unknown
}

export class TipTopPayApiError extends Error {
  constructor(
    message: string,
    public readonly response?: TipTopPayApiResponse,
  ) {
    super(message)
  }
}

const TIPTOPPAY_API_BASE_URL = process.env.TIPTOPPAY_API_BASE_URL ?? 'https://api.tiptoppay.kz'

export function isTipTopPayDualSchema(): boolean {
  return (process.env.TIPTOPPAY_PAYMENT_SCHEMA ?? 'Single').toLowerCase() === 'dual'
}

export async function confirmTipTopPayPayment(transactionId: string, amount: unknown): Promise<void> {
  await callTipTopPayApi('/payments/confirm', {
    TransactionId: transactionId,
    Amount: Number(amount),
  })
}

export async function voidTipTopPayPayment(transactionId: string): Promise<void> {
  await callTipTopPayApi('/payments/void', {
    TransactionId: transactionId,
  })
}

async function callTipTopPayApi(path: string, body: Record<string, unknown>): Promise<TipTopPayApiResponse> {
  const publicTerminalId = process.env.TIPTOPPAY_PUBLIC_TERMINAL_ID
  const apiSecret = process.env.TIPTOPPAY_API_SECRET

  if (!publicTerminalId || !apiSecret) {
    throw new TipTopPayApiError('TipTopPay API credentials are not configured')
  }

  const response = await fetch(`${TIPTOPPAY_API_BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${publicTerminalId}:${apiSecret}`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })

  const parsed = (await response.json().catch(() => null)) as TipTopPayApiResponse | null

  if (!response.ok || !parsed?.Success) {
    throw new TipTopPayApiError(parsed?.Message ?? `TipTopPay API request failed with HTTP ${response.status}`, parsed ?? undefined)
  }

  return parsed
}

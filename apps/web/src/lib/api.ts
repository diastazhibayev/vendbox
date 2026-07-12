const BASE = '/api/v1'

export type Slot = {
  id: string
  slotNumber: number
  status: string
  product: { id: string; name: string; price: number; currency: string; imageUrl?: string; description?: string } | null
}

export type BoxData = {
  box: { id: string; location: string; status: string }
  slots: Slot[]
}

export type Order = {
  id: string
  status: string
  amount: number
  currency: string
  product: { name: string; price: number }
  payment: TipTopPayPayment | null
}

export type TipTopPayPayment = {
  provider: 'tiptoppay'
  publicTerminalId: string
  paymentSchema: string
  culture: string
  amount: number
  currency: string
  externalId: string
  description: string
  retryPayment: boolean
}

export type OrderStatus = {
  id: string
  status: string
  amount: number
  currency: string
  slotNumber: number
  location: string
  createdAt: string
  paidAt?: string
  dispensedAt?: string
}

async function req<T>(path: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...opts
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error((body as { error?: string }).error || `HTTP ${res.status}`)
  }
  return res.json() as Promise<T>
}

export const api = {
  getBoxSlots: (boxId: string) => req<BoxData>(`/boxes/${boxId}/slots`),
  createOrder: (slotId: string) =>
    req<Order>('/orders', { method: 'POST', body: JSON.stringify({ slotId }) }),
  getOrderStatus: (orderId: string) => req<OrderStatus>(`/orders/${orderId}`)
}

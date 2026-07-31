const BASE = '/api/v1'

function getToken() {
  return localStorage.getItem('accessToken')
}

async function req<T>(path: string, opts?: RequestInit): Promise<T> {
  const token = getToken()
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...opts
  })
  if (res.status === 401) {
    localStorage.removeItem('accessToken')
    localStorage.removeItem('refreshToken')
    window.location.href = '/login'
    throw new Error('Unauthorized')
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error((body as { error?: string }).error || `HTTP ${res.status}`)
  }
  return res.json() as Promise<T>
}

export type Staff = {
  id: string
  email: string
  role: string
  hotelId: string | null
  name: string
}

export type Box = {
  id: string
  location: string
  status: string
  macAddress: string
  mqttDeviceId?: string | null
  hotel: { name: string }
  slotCount: number
  lastSeenAt?: string
}

export type SlotWithProduct = {
  id: string
  slotNumber: number
  status: string
  product: { id: string; name: string; price: number; currency: string } | null
}

export type Product = {
  id: string
  name: string
  price: number
  currency: string
}

export type BoxSlotsResponse = {
  id: string
  location: string
  status: string
  macAddress?: string
  mqttDeviceId?: string | null
  slots: SlotWithProduct[]
}

export type LoginResponse = {
  accessToken: string
  refreshToken: string
  user: Staff
}

export const api = {
  login: (email: string, password: string) =>
    fetch(`${BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    }).then(async (r) => {
      if (!r.ok) {
        const body = await r.json().catch(() => ({}))
        throw new Error((body as { error?: string }).error || 'Login failed')
      }
      return r.json() as Promise<LoginResponse>
    }),

  getBoxes: () => req<Box[]>('/restock/boxes'),

  getBoxSlots: (boxId: string) =>
    req<BoxSlotsResponse>(`/restock/boxes/${boxId}/slots`),

  updateSlot: (slotId: string, productId: string) =>
    req<unknown>(`/restock/slots/${slotId}`, {
      method: 'PUT',
      body: JSON.stringify({ productId, status: 'available' })
    }),

  clearSlot: (slotId: string) =>
    req<unknown>(`/restock/slots/${slotId}/product`, { method: 'DELETE' }),

  unlockSlot: (boxId: string, slotNumber: number) =>
    req<unknown>(`/restock/boxes/${boxId}/unlock/${slotNumber}`, {
      method: 'POST'
    }),

  getProducts: () => req<Product[]>('/restock/products')
}

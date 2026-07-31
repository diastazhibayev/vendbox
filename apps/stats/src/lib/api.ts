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

export type LoginResponse = {
  accessToken: string
  refreshToken: string
  user: Staff
}

export type Overview = {
  totalBoxes: number
  onlineBoxes: number
  pendingOrders: number
  dispensedToday: number
  revenueToday: number
}

export type BoxSummary = {
  id: string
  location: string | null
  hotel: { id: string; name: string }
  status: string
  lastSeenAt?: string | null
  macAddress: string
  mqttDeviceId?: string | null
  slotCount: number
  orderCount: number
  firmwareVersion?: string | null
}

export type BoxDetail = {
  id: string
  location: string
  hotel: { name: string }
  status: string
  macAddress: string
  mqttDeviceId?: string | null
  firmwareVersion?: string
  slotCount: number
  lastSeenAt?: string
  orders: number
  slots: Array<{
    id: string
    slotNumber: number
    status: string
    product: { id: string; name: string; price: number; currency: string } | null
  }>
}

export type OrderRow = {
  id: string
  status: string
  amount: number
  currency: string
  paymentMethod?: string | null
  createdAt: string
  paidAt?: string | null
  dispensedAt?: string | null
  slotNumber: number
  boxLocation: string | null
  hotelName: string
  box?: { location: string | null; hotel?: { name: string } }
  slot?: { slotNumber: number }
}

export type OrdersResponse = {
  orders: OrderRow[]
  total: number
  page: number
  limit: number
}

export type DayData = {
  date: string
  revenue: number
  count: number
}

export type AnalyticsData = {
  chart: DayData[]
  totalRevenue: number
  totalOrders: number
}

export type DeviceEvent = {
  id: string
  boxId: string
  boxLocation: string
  eventType: string
  payload: Record<string, unknown>
  createdAt: string
}

export type DeviceEventsResponse = {
  events: DeviceEvent[]
  total: number
  page: number
  limit: number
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

  getOverview: () => req<Overview>('/stats/overview'),

  getBoxes: () => req<BoxSummary[]>('/stats/boxes'),

  getBox: (id: string) => req<BoxDetail>(`/stats/boxes/${id}`),

  getOrders: (params?: {
    status?: string
    boxId?: string
    page?: number
    limit?: number
  }) => {
    const qs = new URLSearchParams()
    if (params?.status) qs.set('status', params.status)
    if (params?.boxId) qs.set('boxId', params.boxId)
    if (params?.page != null) qs.set('page', String(params.page))
    if (params?.limit != null) qs.set('limit', String(params.limit))
    const query = qs.toString()
    return req<OrdersResponse>(`/stats/orders${query ? `?${query}` : ''}`)
  },

  getAnalytics: (days?: number) =>
    req<AnalyticsData>(`/stats/analytics${days != null ? `?days=${days}` : ''}`),

  getDeviceEvents: (params?: { boxId?: string; page?: number; limit?: number }) => {
    const qs = new URLSearchParams()
    if (params?.boxId) qs.set('boxId', params.boxId)
    if (params?.page != null) qs.set('page', String(params.page))
    if (params?.limit != null) qs.set('limit', String(params.limit))
    const query = qs.toString()
    return req<DeviceEventsResponse>(
      `/stats/device-events${query ? `?${query}` : ''}`
    )
  }
}

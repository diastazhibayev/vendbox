import { create } from 'zustand'

type Staff = {
  id: string
  email: string
  role: string
  hotelId: string | null
  name: string
}

type AuthStore = {
  user: Staff | null
  setUser: (user: Staff) => void
  logout: () => void
}

function decodeJwtPayload(token: string): Staff | null {
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const payload = parts[1]
    // Pad base64url to standard base64
    const padded = payload.replace(/-/g, '+').replace(/_/g, '/').padEnd(
      payload.length + ((4 - (payload.length % 4)) % 4),
      '='
    )
    const decoded = JSON.parse(atob(padded)) as Record<string, unknown>
    if (
      typeof decoded.id === 'string' &&
      typeof decoded.email === 'string' &&
      typeof decoded.role === 'string' &&
      typeof decoded.name === 'string'
    ) {
      return {
        id: decoded.id,
        email: decoded.email,
        role: decoded.role,
        hotelId: typeof decoded.hotelId === 'string' ? decoded.hotelId : null,
        name: decoded.name
      }
    }
    return null
  } catch {
    return null
  }
}

function loadUserFromStorage(): Staff | null {
  const token = localStorage.getItem('accessToken')
  if (!token) return null
  return decodeJwtPayload(token)
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: loadUserFromStorage(),
  setUser: (user) => set({ user }),
  logout: () => {
    localStorage.removeItem('accessToken')
    localStorage.removeItem('refreshToken')
    set({ user: null })
  }
}))

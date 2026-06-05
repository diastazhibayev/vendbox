import { NavLink, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/auth'

const links = [
  { to: '/dashboard', icon: '🏠', label: 'Dashboard' },
  { to: '/boxes',     icon: '📦', label: 'Боксы' },
  { to: '/orders',    icon: '🧾', label: 'Заказы' },
  { to: '/analytics', icon: '📈', label: 'Аналитика' },
]

export default function Sidebar() {
  const navigate = useNavigate()
  const logout = useAuthStore(s => s.logout)
  const user = useAuthStore(s => s.user)

  return (
    <aside className="w-56 bg-white border-r border-gray-200 flex flex-col h-screen sticky top-0">
      <div className="p-5 border-b border-gray-100">
        <div className="text-lg font-bold text-gray-800">📊 Stats</div>
        <div className="text-xs text-gray-400 mt-0.5">Hotel Vend</div>
      </div>

      <nav className="flex-1 p-3 space-y-1">
        {links.map(l => (
          <NavLink
            key={l.to}
            to={l.to}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isActive ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-50'
              }`
            }
          >
            <span>{l.icon}</span>
            {l.label}
          </NavLink>
        ))}
      </nav>

      <div className="p-4 border-t border-gray-100">
        <p className="text-xs text-gray-500 truncate">{user?.name}</p>
        <p className="text-xs text-gray-400 truncate">{user?.email}</p>
        <button
          onClick={() => { logout(); navigate('/login') }}
          className="mt-2 text-xs text-gray-400 hover:text-red-500 underline"
        >
          Выйти
        </button>
      </div>
    </aside>
  )
}

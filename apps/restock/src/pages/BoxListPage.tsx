import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { api, type Box } from '../lib/api'
import { useAuthStore } from '../store/auth'

function StatusDot({ status }: { status: string }) {
  return (
    <span className={`inline-block w-2.5 h-2.5 rounded-full ${status === 'online' ? 'bg-green-500' : 'bg-gray-400'}`} />
  )
}

function BoxCard({ box, onClick }: { box: Box; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="w-full bg-white border border-gray-200 rounded-2xl p-4 text-left shadow-sm active:scale-98 transition-transform"
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="font-semibold text-gray-800">{box.location || 'Без названия'}</p>
          <p className="text-sm text-gray-500 mt-0.5">{box.hotel?.name}</p>
        </div>
        <StatusDot status={box.status} />
      </div>
      <div className="mt-3 flex gap-4 text-xs text-gray-500">
        <span>🔒 {box.slotCount} слотов</span>
        {box.lastSeenAt && (
          <span>⏱ {new Date(box.lastSeenAt).toLocaleDateString('ru-KZ')}</span>
        )}
      </div>
    </button>
  )
}

export default function BoxListPage() {
  const navigate = useNavigate()
  const logout = useAuthStore(s => s.logout)
  const user = useAuthStore(s => s.user)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['restock-boxes'],
    queryFn: api.getBoxes,
    refetchOnWindowFocus: true,
  })

  return (
    <div className="min-h-screen bg-gray-100">
      <div className="bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between sticky top-0 z-10">
        <div>
          <h1 className="font-bold text-gray-800">Мои боксы</h1>
          <p className="text-xs text-gray-400">{user?.name}</p>
        </div>
        <button onClick={() => { logout(); navigate('/login') }} className="text-sm text-gray-500 underline">
          Выйти
        </button>
      </div>

      <div className="p-4 space-y-3">
        {isLoading && (
          <div className="text-center py-12 text-gray-400">Загрузка...</div>
        )}

        {error && (
          <div className="text-center py-12">
            <p className="text-red-500">Ошибка загрузки</p>
            <button onClick={() => refetch()} className="mt-2 text-blue-600 underline text-sm">Повторить</button>
          </div>
        )}

        {data?.map(box => (
          <BoxCard key={box.id} box={box} onClick={() => navigate(`/boxes/${box.id}`)} />
        ))}

        {data?.length === 0 && (
          <div className="text-center py-12 text-gray-400">Нет доступных боксов</div>
        )}
      </div>
    </div>
  )
}

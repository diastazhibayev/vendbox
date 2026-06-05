import { useQuery } from '@tanstack/react-query'
import { api, type Overview, type BoxSummary } from '../lib/api'

function KpiCard({ icon, label, value, sub }: { icon: string; label: string; value: string | number; sub?: string }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <div className="flex items-center gap-2 text-gray-500 text-sm mb-2">
        <span>{icon}</span>{label}
      </div>
      <div className="text-2xl font-bold text-gray-800">{value}</div>
      {sub && <div className="text-xs text-gray-400 mt-0.5">{sub}</div>}
    </div>
  )
}

export default function DashboardPage() {
  const { data: ov, isLoading: ovLoading } = useQuery<Overview>({
    queryKey: ['overview'],
    queryFn: api.getOverview,
    refetchInterval: 30_000,
  })

  const { data: boxes } = useQuery<BoxSummary[]>({
    queryKey: ['boxes'],
    queryFn: api.getBoxes,
    refetchInterval: 30_000,
  })

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-xl font-bold text-gray-800">Dashboard</h1>

      {ovLoading ? (
        <div className="text-gray-400">Загрузка...</div>
      ) : ov ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard icon="📦" label="Всего боксов" value={ov.totalBoxes} sub={`${ov.totalBoxes - ov.onlineBoxes} оффлайн`} />
          <KpiCard icon="🟢" label="Онлайн" value={ov.onlineBoxes} />
          <KpiCard icon="🧾" label="Выдано сегодня" value={ov.dispensedToday} sub={`${ov.pendingOrders} ожидают`} />
          <KpiCard icon="💰" label="Выручка сегодня" value={`${Number(ov.revenueToday).toLocaleString('ru-KZ')} ₸`} />
        </div>
      ) : null}

      <div>
        <h2 className="text-base font-semibold text-gray-700 mb-3">Статус боксов</h2>
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Место</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Отель</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Статус</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Последний раз онлайн</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {boxes?.map(box => (
                <tr key={box.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-800">{box.location || '—'}</td>
                  <td className="px-4 py-3 text-gray-500">{box.hotel?.name}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      box.status === 'online' ? 'bg-green-100 text-green-700' :
                      box.status === 'error' ? 'bg-red-100 text-red-700' :
                      'bg-gray-100 text-gray-500'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        box.status === 'online' ? 'bg-green-500' :
                        box.status === 'error' ? 'bg-red-500' : 'bg-gray-400'
                      }`} />
                      {box.status === 'online' ? 'Онлайн' : box.status === 'error' ? 'Ошибка' : 'Оффлайн'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-400">
                    {box.lastSeenAt ? new Date(box.lastSeenAt).toLocaleString('ru-KZ') : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

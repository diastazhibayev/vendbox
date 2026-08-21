import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api, type OrderRow } from '../lib/api'

const STATUS_BADGE: Record<string, string> = {
  pending:    'bg-yellow-100 text-yellow-700',
  paid:       'bg-blue-100 text-blue-700',
  dispensing: 'bg-blue-100 text-blue-700',
  dispensed:  'bg-green-100 text-green-700',
  failed:     'bg-red-100 text-red-700',
  dispense_failed: 'bg-red-100 text-red-700',
  capture_failed:  'bg-red-100 text-red-700',
  refunded:   'bg-gray-100 text-gray-500',
}

const STATUS_LABELS: Record<string, string> = {
  pending: 'Ожидание', paid: 'Оплачен', dispensing: 'Открывается',
  dispensed: 'Выдан', failed: 'Ошибка', dispense_failed: 'Не выдан',
  capture_failed: 'Ошибка списания', refunded: 'Возврат',
}

export default function OrdersPage() {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)

  const { data, isLoading } = useQuery({
    queryKey: ['orders', status, page],
    queryFn: () => api.getOrders({ status: status || undefined, page, limit: 20 }),
  })

  const totalPages = data ? Math.ceil(data.total / 20) : 1

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-800">Заказы</h1>
        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-500">Статус:</label>
          <select
            value={status}
            onChange={e => { setStatus(e.target.value); setPage(1) }}
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none"
          >
            <option value="">Все</option>
            {Object.entries(STATUS_LABELS).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-left px-4 py-3 font-medium text-gray-500">ID</th>
              <th className="text-left px-4 py-3 font-medium text-gray-500">Место / Отель</th>
              <th className="text-left px-4 py-3 font-medium text-gray-500">Слот</th>
              <th className="text-left px-4 py-3 font-medium text-gray-500">Сумма</th>
              <th className="text-left px-4 py-3 font-medium text-gray-500">Статус</th>
              <th className="text-left px-4 py-3 font-medium text-gray-500">Дата</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {isLoading && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">Загрузка...</td></tr>
            )}
            {data?.orders.map((o: OrderRow) => (
              <tr key={o.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-mono text-xs text-gray-500">{o.id.slice(-8)}</td>
                <td className="px-4 py-3">
                  <div className="font-medium text-gray-800">{o.boxLocation || '—'}</div>
                  <div className="text-xs text-gray-400">{o.hotelName}</div>
                </td>
                <td className="px-4 py-3 text-gray-600">#{o.slotNumber}</td>
                <td className="px-4 py-3 font-semibold text-gray-800">
                  {Number(o.amount).toLocaleString('ru-KZ')} ₸
                </td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_BADGE[o.status] ?? 'bg-gray-100 text-gray-500'}`}>
                    {STATUS_LABELS[o.status] ?? o.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-400 text-xs">
                  {new Date(o.createdAt).toLocaleString('ru-KZ')}
                </td>
              </tr>
            ))}
            {data?.orders.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">Заказов нет</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-gray-500">Всего: {data?.total}</span>
          <div className="flex gap-2">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-3 py-1.5 border border-gray-300 rounded-lg disabled:opacity-40"
            >
              ←
            </button>
            <span className="px-3 py-1.5 text-gray-600">{page} / {totalPages}</span>
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="px-3 py-1.5 border border-gray-300 rounded-lg disabled:opacity-40"
            >
              →
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

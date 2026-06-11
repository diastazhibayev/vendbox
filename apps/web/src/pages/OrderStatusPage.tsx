import { useParams, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'

const STATUS_CONFIG: Record<string, { label: string; color: string; done?: boolean }> = {
  pending:    { label: 'Ожидание оплаты',       color: 'bg-yellow-100 text-yellow-800' },
  paid:       { label: 'Оплачено, открываем...', color: 'bg-blue-100 text-blue-800' },
  dispensing: { label: 'Открываем слот...',      color: 'bg-blue-100 text-blue-800' },
  dispensed:  { label: 'Заберите товар!',        color: 'bg-green-100 text-green-800', done: true },
  failed:     { label: 'Ошибка',                 color: 'bg-red-100 text-red-800',     done: true },
  refunded:   { label: 'Средства возвращены',    color: 'bg-gray-100 text-gray-600',   done: true },
}

export default function OrderStatusPage() {
  const { orderId } = useParams<{ orderId: string }>()
  const navigate = useNavigate()

  const { data, error } = useQuery({
    queryKey: ['order', orderId],
    queryFn: () => api.getOrderStatus(orderId!),
    enabled: !!orderId,
    refetchInterval: (query) => {
      const status = query.state.data?.status
      if (!status) return 2000
      return STATUS_CONFIG[status]?.done ? false : 2000
    },
  })

  const cfg = data ? STATUS_CONFIG[data.status] ?? STATUS_CONFIG.pending : null

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-sm p-6">
        {!data && !error && (
          <div className="text-center text-gray-500">
            <div className="w-8 h-8 border-2 border-gray-300 border-t-gray-600 rounded-full animate-spin mx-auto" />
            <p className="mt-2">Загрузка...</p>
          </div>
        )}

        {error && (
          <div className="text-center">
            <p className="text-gray-600">Заказ не найден</p>
          </div>
        )}

        {data && cfg && (
          <>
            <div className="text-center mb-6">
              <span className={`inline-block px-4 py-2 rounded-full text-sm font-semibold ${cfg.color}`}>
                {cfg.label}
              </span>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Слот</span>
                <span className="font-medium">№{data.slotNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Место</span>
                <span className="font-medium">{data.location || '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Сумма</span>
                <span className="font-bold text-blue-600">
                  {Number(data.amount).toLocaleString('ru-KZ')} ₸
                </span>
              </div>
            </div>

            {!cfg.done && (
              <p className="text-center text-xs text-gray-400 mt-5">Обновляется автоматически...</p>
            )}

            {cfg.done && (
              <button
                onClick={() => navigate('/')}
                className="mt-6 w-full bg-gray-800 text-white py-3 rounded-xl font-semibold"
              >
                На главную
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}

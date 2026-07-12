import { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useMutation } from '@tanstack/react-query'
import { api, type Slot, type TipTopPayPayment } from '../lib/api'

declare global {
  interface Window {
    tiptop?: {
      Widget: new () => {
        start: (params: Record<string, unknown>) => Promise<unknown>
      }
    }
  }
}

function SlotCard({ slot, onBuy, loading }: { slot: Slot; onBuy: () => void; loading: boolean }) {
  if (!slot.product || slot.status === 'empty' || slot.status === 'locked') {
    return (
      <div className="border border-gray-200 rounded-xl p-3 flex flex-col items-center justify-center min-h-[140px] bg-gray-50">
        <span className="text-xs text-gray-400 mt-1">Слот {slot.slotNumber}</span>
        <span className="text-xs text-gray-400">{slot.status === 'locked' ? 'Заблокирован' : 'Пусто'}</span>
      </div>
    )
  }

  return (
    <div className="border border-gray-200 rounded-xl p-3 flex flex-col bg-white shadow-sm">
      <div className="text-xs text-gray-400 mb-1">Слот {slot.slotNumber}</div>
      <div className="text-sm font-semibold text-gray-800 leading-tight mt-1">{slot.product.name}</div>
      <div className="text-blue-600 font-bold mt-1">
        {Number(slot.product.price).toLocaleString('ru-KZ')} ₸
      </div>
      <button
        onClick={onBuy}
        disabled={loading}
        className="mt-2 w-full bg-blue-600 text-white py-2 rounded-lg text-sm font-semibold disabled:opacity-50 active:scale-95 transition-transform"
      >
        {loading ? '...' : 'Купить'}
      </button>
    </div>
  )
}

export default function BoxPage() {
  const { boxId } = useParams<{ boxId: string }>()
  const navigate = useNavigate()
  const [buyingSlotId, setBuyingSlotId] = useState<string | null>(null)

  const { data, isLoading, error } = useQuery({
    queryKey: ['box', boxId],
    queryFn: () => api.getBoxSlots(boxId!),
    enabled: !!boxId,
  })

  const createOrder = useMutation({
    mutationFn: (slotId: string) => api.createOrder(slotId),
    onSuccess: async (order) => {
      if (!order.payment) {
        alert('Оплата временно недоступна')
        navigate(`/order/${order.id}`)
        return
      }

      try {
        await startTipTopPayWidget(order.payment)
      } catch (error) {
        alert(error instanceof Error ? error.message : 'Не удалось открыть оплату')
      } finally {
        navigate(`/order/${order.id}`)
      }
    },
    onError: (err: Error) => { alert(err.message); setBuyingSlotId(null) },
  })

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center text-gray-500">
          <div className="w-8 h-8 border-2 border-gray-300 border-t-gray-600 rounded-full animate-spin" />
          <p className="mt-2">Загрузка...</p>
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center">
          <div className="text-4xl mb-2"></div>
          <p className="text-gray-600">Бокс не найден</p>
          <button onClick={() => navigate('/')} className="mt-4 text-blue-600 underline">Назад</button>
        </div>
      </div>
    )
  }

  const available = data.slots.filter(s => s.status === 'available' && s.product)

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white border-b border-gray-200 px-4 py-3 flex items-center gap-3 sticky top-0 z-10">
        <button onClick={() => navigate('/')} className="text-blue-600 text-lg">←</button>
        <div>
          <h1 className="font-bold text-gray-800">{data.box.location || 'Вендинг-бокс'}</h1>
          <p className="text-xs text-gray-400">{available.length} товаров доступно</p>
        </div>
        <div className={`ml-auto w-2 h-2 rounded-full ${data.box.status === 'online' ? 'bg-green-500' : 'bg-gray-400'}`} />
      </div>

      <div className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
        {data.slots.map(slot => (
          <SlotCard
            key={slot.id}
            slot={slot}
            onBuy={() => {
              setBuyingSlotId(slot.id)
              createOrder.mutate(slot.id)
            }}
            loading={createOrder.isPending && buyingSlotId === slot.id}
          />
        ))}
      </div>

      <div className="px-4 pb-6 text-center">
        <Link to="/legal" className="text-xs text-gray-400 underline">
          Правовая информация и условия оплаты
        </Link>
      </div>
    </div>
  )
}

async function startTipTopPayWidget(payment: TipTopPayPayment): Promise<void> {
  if (!window.tiptop?.Widget) {
    throw new Error('Платежный виджет не загружен')
  }

  const widget = new window.tiptop.Widget()

  await widget.start({
    publicTerminalId: payment.publicTerminalId,
    description: payment.description,
    paymentSchema: payment.paymentSchema,
    currency: payment.currency,
    culture: payment.culture,
    amount: payment.amount,
    externalId: payment.externalId,
    retryPayment: payment.retryPayment,
  })
}

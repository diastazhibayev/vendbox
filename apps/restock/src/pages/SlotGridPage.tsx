import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api, type SlotWithProduct } from '../lib/api'

const STATUS_COLOR: Record<string, string> = {
  available: 'bg-green-100 border-green-300 text-green-800',
  empty:     'bg-gray-100 border-gray-300 text-gray-500',
  locked:    'bg-red-100 border-red-300 text-red-700',
  occupied:  'bg-yellow-100 border-yellow-300 text-yellow-800',
}

function SlotButton({ slot, onTap, onUnlock }: {
  slot: SlotWithProduct
  onTap: () => void
  onUnlock: () => void
}) {
  const colorClass = STATUS_COLOR[slot.status] ?? STATUS_COLOR.empty
  return (
    <div className={`border-2 rounded-2xl p-3 flex flex-col gap-1 ${colorClass}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold">Слот {slot.slotNumber}</span>
        <button
          onClick={(event) => {
            event.stopPropagation()
            onUnlock()
          }}
          title="Открыть принудительно"
          className="text-xs opacity-50 hover:opacity-100"
        >
          🔓
        </button>
      </div>
      <button onClick={onTap} className="flex-1 text-left">
        {slot.product ? (
          <>
            <p className="text-sm font-semibold leading-tight">{slot.product.name}</p>
            <p className="text-xs">{Number(slot.product.price).toLocaleString('ru-KZ')} ₸</p>
          </>
        ) : (
          <p className="text-sm italic">Пусто</p>
        )}
      </button>
    </div>
  )
}

export default function SlotGridPage() {
  const { boxId } = useParams<{ boxId: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [toast, setToast] = useState('')

  const { data, isLoading, error } = useQuery({
    queryKey: ['box-slots', boxId],
    queryFn: () => api.getBoxSlots(boxId!),
    enabled: !!boxId,
  })

  const unlock = useMutation({
    mutationFn: (slotNumber: number) => api.unlockSlot(boxId!, slotNumber),
    onSuccess: () => {
      setToast('Команда отправлена')
      setTimeout(() => setToast(''), 2500)
    },
    onError: (error: Error) => {
      setToast(error.message)
      setTimeout(() => setToast(''), 3500)
    },
  })

  if (isLoading) return <div className="min-h-screen flex items-center justify-center text-gray-400">Загрузка...</div>
  if (error || !data) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3">
      <p className="text-red-500">Ошибка загрузки бокса</p>
      <button onClick={() => navigate('/')} className="text-blue-600 underline text-sm">Назад</button>
    </div>
  )

  return (
    <div className="min-h-screen bg-gray-100">
      <div className="bg-white border-b border-gray-200 px-4 py-3 flex items-center gap-3 sticky top-0 z-10">
        <button onClick={() => navigate('/')} className="text-blue-600 text-lg">←</button>
        <div>
          <h1 className="font-bold text-gray-800">{data.location || 'Бокс'}</h1>
          <p className="text-xs text-gray-400">
            {data.slots.filter(s => s.status === 'available').length} / {data.slots.length} заполнено
          </p>
        </div>
      </div>

      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 bg-gray-800 text-white text-sm px-4 py-2 rounded-full z-50">
          {toast}
        </div>
      )}

      <div className="p-4 grid grid-cols-3 gap-3">
        {data.slots.map(slot => (
          <SlotButton
            key={slot.id}
            slot={slot}
            onTap={() => navigate(`/boxes/${boxId}/slots/${slot.id}`)}
            onUnlock={() => unlock.mutate(slot.slotNumber)}
          />
        ))}
      </div>

      <div className="px-4 pb-6">
        <div className="bg-white rounded-xl p-3 text-xs text-gray-500 space-y-1">
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded bg-green-200 border border-green-300 inline-block" /> Заполнен</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded bg-gray-200 border border-gray-300 inline-block" /> Пустой</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded bg-red-200 border border-red-300 inline-block" /> Заблокирован</div>
        </div>
      </div>
    </div>
  )
}

import { useParams, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api, type Product } from '../lib/api'

export default function ProductPickerPage() {
  const { boxId, slotId } = useParams<{ boxId: string; slotId: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const { data: boxData } = useQuery({
    queryKey: ['box-slots', boxId],
    queryFn: () => api.getBoxSlots(boxId!),
    enabled: !!boxId,
  })

  const { data: products, isLoading } = useQuery({
    queryKey: ['products'],
    queryFn: api.getProducts,
  })

  const currentSlot = boxData?.slots.find(s => s.id === slotId)

  const assign = useMutation({
    mutationFn: (productId: string) => api.updateSlot(slotId!, productId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['box-slots', boxId] })
      navigate(`/boxes/${boxId}`)
    },
  })

  const clear = useMutation({
    mutationFn: () => api.clearSlot(slotId!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['box-slots', boxId] })
      navigate(`/boxes/${boxId}`)
    },
  })

  return (
    <div className="min-h-screen bg-gray-100">
      <div className="bg-white border-b border-gray-200 px-4 py-3 flex items-center gap-3 sticky top-0 z-10">
        <button onClick={() => navigate(`/boxes/${boxId}`)} className="text-blue-600 text-lg">←</button>
        <div>
          <h1 className="font-bold text-gray-800">
            Слот {currentSlot?.slotNumber ?? ''}
          </h1>
          <p className="text-xs text-gray-400">Выберите товар</p>
        </div>
      </div>

      <div className="p-4">
        {currentSlot?.product && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 mb-4">
            <p className="text-xs text-blue-600 font-medium mb-0.5">Текущий товар</p>
            <p className="font-semibold text-gray-800">{currentSlot.product.name}</p>
            <p className="text-sm text-gray-500">{Number(currentSlot.product.price).toLocaleString('ru-KZ')} ₸</p>
          </div>
        )}

        {isLoading && <p className="text-center text-gray-400 py-8">Загрузка...</p>}

        <div className="space-y-2">
          {products?.map((p: Product) => (
            <button
              key={p.id}
              onClick={() => assign.mutate(p.id)}
              disabled={assign.isPending}
              className="w-full bg-white border border-gray-200 rounded-xl p-4 text-left flex items-center justify-between active:scale-98 transition-transform disabled:opacity-50"
            >
              <div>
                <p className="font-semibold text-gray-800">{p.name}</p>
                <p className="text-sm text-gray-500">{Number(p.price).toLocaleString('ru-KZ')} ₸</p>
              </div>
              {currentSlot?.product?.id === p.id && (
                <span className="text-green-500 text-xl">✓</span>
              )}
            </button>
          ))}
        </div>

        {currentSlot?.product && (
          <button
            onClick={() => clear.mutate()}
            disabled={clear.isPending}
            className="mt-4 w-full bg-red-50 border border-red-200 text-red-600 py-3 rounded-xl font-semibold disabled:opacity-50"
          >
            {clear.isPending ? 'Очищаю...' : '🗑 Очистить слот'}
          </button>
        )}
      </div>
    </div>
  )
}

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api, type BoxSummary } from '../lib/api'

export default function BoxesPage() {
  const [copiedId, setCopiedId] = useState<string | null>(null)

  function copyId(id: string) {
    navigator.clipboard.writeText(id).then(() => {
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 1500)
    })
  }

  const { data, isLoading } = useQuery<BoxSummary[]>({
    queryKey: ['boxes'],
    queryFn: api.getBoxes,
  })

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-xl font-bold text-gray-800">Боксы</h1>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-left px-4 py-3 font-medium text-gray-500">ID бокса</th>
              <th className="text-left px-4 py-3 font-medium text-gray-500">Место</th>
              <th className="text-left px-4 py-3 font-medium text-gray-500">Отель</th>
              <th className="text-left px-4 py-3 font-medium text-gray-500">MAC</th>
              <th className="text-left px-4 py-3 font-medium text-gray-500">Статус</th>
              <th className="text-left px-4 py-3 font-medium text-gray-500">Слоты</th>
              <th className="text-left px-4 py-3 font-medium text-gray-500">Заказы</th>
              <th className="text-left px-4 py-3 font-medium text-gray-500">Последний онлайн</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {isLoading && (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-400">Загрузка...</td></tr>
            )}
            {data?.map((box: BoxSummary) => (
              <tr key={box.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">
                  <button
                    onClick={() => copyId(box.id)}
                    title={box.id}
                    className="font-mono text-xs text-gray-400 hover:text-blue-600 hover:bg-blue-50 px-1.5 py-0.5 rounded transition-colors"
                  >
                    {copiedId === box.id ? 'Скопировано!' : `${box.id.slice(0, 8)}…`}
                  </button>
                </td>
                <td className="px-4 py-3 font-medium text-gray-800">{box.location || '—'}</td>
                <td className="px-4 py-3 text-gray-500">{box.hotel?.name}</td>
                <td className="px-4 py-3 font-mono text-xs text-gray-400">{box.macAddress}</td>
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
                <td className="px-4 py-3 text-gray-600">{box.slotCount}</td>
                <td className="px-4 py-3 text-gray-600">{box.orderCount}</td>
                <td className="px-4 py-3 text-gray-400 text-xs">
                  {box.lastSeenAt ? new Date(box.lastSeenAt).toLocaleString('ru-KZ') : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

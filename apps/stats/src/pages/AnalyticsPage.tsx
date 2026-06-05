import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { api, type AnalyticsData } from '../lib/api'

export default function AnalyticsPage() {
  const [days, setDays] = useState(7)

  const { data, isLoading } = useQuery<AnalyticsData>({
    queryKey: ['analytics', days],
    queryFn: () => api.getAnalytics(days),
  })

  const avg = data && data.totalOrders > 0
    ? Math.round(data.totalRevenue / data.totalOrders)
    : 0

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-800">Аналитика</h1>
        <div className="flex gap-2">
          {[7, 30].map(d => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                days === d ? 'bg-blue-600 text-white' : 'bg-white border border-gray-300 text-gray-600'
              }`}
            >
              {d} дней
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-sm text-gray-500 mb-1">💰 Выручка</p>
          <p className="text-2xl font-bold text-gray-800">
            {isLoading ? '...' : `${Number(data?.totalRevenue ?? 0).toLocaleString('ru-KZ')} ₸`}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-sm text-gray-500 mb-1">🧾 Заказов</p>
          <p className="text-2xl font-bold text-gray-800">{isLoading ? '...' : data?.totalOrders ?? 0}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-sm text-gray-500 mb-1">📊 Средний чек</p>
          <p className="text-2xl font-bold text-gray-800">
            {isLoading ? '...' : `${avg.toLocaleString('ru-KZ')} ₸`}
          </p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h2 className="text-sm font-semibold text-gray-600 mb-4">Выручка по дням</h2>
        {isLoading ? (
          <div className="h-64 flex items-center justify-center text-gray-400">Загрузка...</div>
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={data?.chart ?? []} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
              <defs>
                <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2563eb" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11, fill: '#9ca3af' }}
                tickFormatter={d => new Date(d).toLocaleDateString('ru-KZ', { day: '2-digit', month: '2-digit' })}
              />
              <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} tickFormatter={v => `${v} ₸`} />
              <Tooltip
                formatter={(v: number) => [`${v.toLocaleString('ru-KZ')} ₸`, 'Выручка']}
                labelFormatter={l => new Date(l as string).toLocaleDateString('ru-KZ')}
              />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke="#2563eb"
                strokeWidth={2}
                fill="url(#colorRevenue)"
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  )
}

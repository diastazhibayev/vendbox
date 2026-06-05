import { Routes, Route } from 'react-router-dom'
import ScanPage from './pages/ScanPage'
import BoxPage from './pages/BoxPage'
import OrderStatusPage from './pages/OrderStatusPage'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<ScanPage />} />
      <Route path="/box/:boxId" element={<BoxPage />} />
      <Route path="/order/:orderId" element={<OrderStatusPage />} />
    </Routes>
  )
}

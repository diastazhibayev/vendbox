import { Routes, Route } from 'react-router-dom'
import ScanPage from './pages/ScanPage'
import BoxPage from './pages/BoxPage'
import OrderStatusPage from './pages/OrderStatusPage'
import LegalPage from './pages/LegalPage'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<ScanPage />} />
      <Route path="/box/:boxId" element={<BoxPage />} />
      <Route path="/order/:orderId" element={<OrderStatusPage />} />
      <Route path="/legal" element={<LegalPage />} />
    </Routes>
  )
}

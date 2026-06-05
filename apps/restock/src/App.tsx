import { Routes, Route, Navigate } from 'react-router-dom'
import LoginPage from './pages/LoginPage'
import BoxListPage from './pages/BoxListPage'
import SlotGridPage from './pages/SlotGridPage'
import ProductPickerPage from './pages/ProductPickerPage'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const token = localStorage.getItem('accessToken')
  if (!token) {
    return <Navigate to="/login" replace />
  }
  return <>{children}</>
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <BoxListPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/boxes/:boxId"
        element={
          <ProtectedRoute>
            <SlotGridPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/boxes/:boxId/slots/:slotId"
        element={
          <ProtectedRoute>
            <ProductPickerPage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

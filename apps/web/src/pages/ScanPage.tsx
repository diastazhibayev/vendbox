import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Html5QrcodeScanner } from 'html5-qrcode'

export default function ScanPage() {
  const navigate = useNavigate()
  const [scanning, setScanning] = useState(false)
  const [manualId, setManualId] = useState('')
  const [error, setError] = useState('')
  const scannerRef = useRef<Html5QrcodeScanner | null>(null)
  const divRef = useRef<HTMLDivElement>(null)

  const extractBoxId = (text: string): string | null => {
    const urlMatch = text.match(/\/box\/([a-zA-Z0-9_-]+)/)
    if (urlMatch) return urlMatch[1]
    // If it looks like a plain ID (cuid/uuid pattern)
    if (/^[a-zA-Z0-9_-]{10,}$/.test(text.trim())) return text.trim()
    return null
  }

  useEffect(() => {
    if (!scanning) return
    const scanner = new Html5QrcodeScanner(
      'qr-reader',
      { fps: 10, qrbox: { width: 250, height: 250 } },
      false
    )
    scanner.render(
      (text) => {
        const boxId = extractBoxId(text)
        if (boxId) {
          scanner.clear().catch(() => {})
          navigate(`/box/${boxId}`)
        } else {
          setError('QR-код не распознан. Попробуйте ещё раз.')
        }
      },
      () => {}
    )
    scannerRef.current = scanner
    return () => { scanner.clear().catch(() => {}) }
  }, [scanning, navigate])

  const handleManual = () => {
    const id = manualId.trim()
    if (!id) { setError('Введите ID бокса'); return }
    navigate(`/box/${id}`)
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="text-5xl mb-3">🏨</div>
          <h1 className="text-2xl font-bold text-gray-800">Hotel Vend</h1>
          <p className="text-gray-500 mt-1">Отсканируйте QR-код на боксе</p>
        </div>

        {!scanning ? (
          <button
            onClick={() => setScanning(true)}
            className="w-full bg-blue-600 text-white py-4 rounded-xl text-lg font-semibold shadow-md active:scale-95 transition-transform"
          >
            📷 Сканировать QR-код
          </button>
        ) : (
          <div>
            <div id="qr-reader" ref={divRef} className="rounded-xl overflow-hidden" />
            <button
              onClick={() => setScanning(false)}
              className="mt-3 w-full text-gray-500 underline text-sm"
            >
              Отмена
            </button>
          </div>
        )}

        {error && <p className="mt-3 text-red-500 text-sm text-center">{error}</p>}

        <div className="mt-8">
          <p className="text-center text-gray-400 text-sm mb-2">или введите ID вручную</p>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualId}
              onChange={e => setManualId(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleManual()}
              placeholder="ID бокса"
              className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              onClick={handleManual}
              className="bg-gray-800 text-white px-4 py-2 rounded-lg text-sm font-medium"
            >
              Перейти
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

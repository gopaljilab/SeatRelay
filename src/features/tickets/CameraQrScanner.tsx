import { useEffect, useRef, useState } from 'react'
import type { IScannerControls } from '@zxing/browser'

export function CameraQrScanner({ onRead, onClose }: { onRead: (value: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<'starting' | 'ready' | 'error'>('starting')

  useEffect(() => {
    let closed = false
    let stream: MediaStream | undefined
    let controls: IScannerControls | undefined
    const video = videoRef.current

    async function start() {
      const { createQrReader } = await import('./qr-decoder')
      if (closed || !video) return
      const camera = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } })
      if (closed) {
        camera.getTracks().forEach((track) => track.stop())
        return
      }
      stream = camera
      const scanner = await createQrReader().decodeFromStream(camera, video, (result, _error, active) => {
        if (!result || closed) return
        closed = true
        active.stop()
        camera.getTracks().forEach((track) => track.stop())
        onRead(result.getText())
      })
      if (closed) scanner.stop()
      else {
        controls = scanner
        setState('ready')
      }
    }

    void start().catch(() => {
      stream?.getTracks().forEach((track) => track.stop())
      if (!closed) setState('error')
    })
    return () => {
      closed = true
      controls?.stop()
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [onRead])

  return (
    <div className="qr-scanner">
      <video ref={videoRef} muted playsInline aria-label="Live camera preview" />
      {state === 'starting' && <p role="status">Opening camera…</p>}
      {state === 'ready' && <p>Place the ticket QR code in the camera frame.</p>}
      {state === 'error' && <p role="alert" className="field-error">Camera unavailable. Open a QR image or enter the ticket code.</p>}
      <button className="button button-outline" type="button" onClick={onClose}>Close camera</button>
    </div>
  )
}

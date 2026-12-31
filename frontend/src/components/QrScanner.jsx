import React, { useEffect, useRef, useState } from 'react';
import { Button } from './ui';

/**
 * Zero-dependency camera QR scanner powered by the browser BarcodeDetector API.
 * Gracefully falls back with clear guidance when unsupported or denied.
 */
export function QrScanner({ onScan, buttonLabel = 'Scan QR with Camera' }) {
  const [scanning, setScanning] = useState(false);
  const [status, setStatus] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const intervalRef = useRef(null);

  const stopCamera = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const handleStart = async () => {
    setStatus('');

    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setStatus('Camera access is not available in this browser. Paste the token manually instead.');
      return;
    }

    if (!('BarcodeDetector' in window)) {
      setStatus('Live QR camera scanning is supported in Chrome/Edge/Android browsers. Paste the token manually on this browser.');
      return;
    }

    try {
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setScanning(true);

      // Attach stream after render
      requestAnimationFrame(async () => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      });

      intervalRef.current = setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const raw = codes?.[0]?.rawValue?.trim();
          if (raw) {
            stopCamera();
            setStatus('QR code captured.');
            if (onScan) onScan(raw);
          }
        } catch {
          // Ignore single-frame decode errors
        }
      }, 300);
    } catch (err) {
      stopCamera();
      setStatus(`Camera unavailable: ${err.message || 'Permission denied'}. You can paste the token manually.`);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '0.5rem' }}>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
        {scanning ? (
          <Button type="button" variant="secondary" size="sm" onClick={stopCamera}>
            Stop Camera
          </Button>
        ) : (
          <Button type="button" variant="secondary" size="sm" onClick={handleStart}>
            {buttonLabel}
          </Button>
        )}
        {status && (
          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{status}</span>
        )}
      </div>

      {scanning && (
        <video
          ref={videoRef}
          muted
          playsInline
          style={{
            width: '100%',
            maxWidth: '340px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border-color)',
            backgroundColor: '#000000',
          }}
        />
      )}
    </div>
  );
}

export default QrScanner;

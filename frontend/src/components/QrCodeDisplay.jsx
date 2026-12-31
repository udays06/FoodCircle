import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/**
 * Renders a scannable QR code data URL for a single-use handover token.
 */
export function QrCodeDisplay({ token, label, caption }) {
  const [dataUrl, setDataUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setDataUrl('');
      return () => {};
    }

    QRCode.toDataURL(token, {
      width: 180,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) {
          setDataUrl(url);
          setError('');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Unable to generate QR code preview.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  if (!token) return null;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '0.5rem',
        padding: '0.9rem',
        borderRadius: 'var(--radius-md)',
        backgroundColor: '#ffffff',
        color: '#0f172a',
        border: '1px solid var(--border-color)',
      }}
    >
      {label && <strong style={{ fontSize: '0.84rem', color: '#06571a' }}>{label}</strong>}
      {dataUrl ? (
        <img src={dataUrl} alt={label || 'Handover QR code'} width={160} height={160} />
      ) : error ? (
        <span style={{ fontSize: '0.8rem', color: '#b91c1c' }}>{error}</span>
      ) : (
        <span style={{ fontSize: '0.8rem', color: '#475569' }}>Generating QR...</span>
      )}
      <code
        style={{
          fontSize: '0.7rem',
          wordBreak: 'break-all',
          textAlign: 'center',
          maxWidth: '240px',
          backgroundColor: '#f1f5f9',
          padding: '0.25rem 0.45rem',
          borderRadius: '4px',
          color: '#0f172a',
        }}
      >
        {token}
      </code>
      {caption && (
        <span style={{ fontSize: '0.74rem', color: '#64748b', textAlign: 'center' }}>
          {caption}
        </span>
      )}
    </div>
  );
}

export default QrCodeDisplay;

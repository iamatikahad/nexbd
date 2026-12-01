'use client';

import { useEffect } from 'react';
import { reportClientError } from '@/lib/error-report';

// Root-level error boundary — catches failures even in the root layout.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    reportClientError({
      kind: 'boundary:global',
      message: error?.message,
      stack: error?.stack,
      componentStack: (error as { componentStack?: string })?.componentStack,
      extra: { digest: error?.digest },
    });
  }, [error]);

  return (
    <html lang="bn">
      <body style={{ fontFamily: "system-ui, 'Segoe UI', sans-serif", margin: 0, minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f6f8fc', color: '#17233d' }}>
        <div style={{ textAlign: 'center', maxWidth: 420, padding: 24 }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>⚠️</div>
          <h1 style={{ fontSize: 20, margin: '0 0 8px' }}>Something went wrong</h1>
          <p style={{ color: '#5b6b85', fontSize: 14, margin: '0 0 20px' }}>
            An unexpected error occurred. Your data is safe — try again.
          </p>
          <button onClick={reset} style={{ padding: '10px 22px', borderRadius: 10, border: 'none', background: '#3478d4', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}

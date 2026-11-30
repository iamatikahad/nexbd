'use client';

// Route-group error boundary — one page crashing no longer takes down the shell.
export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="card" style={{ maxWidth: 520, margin: '48px auto', textAlign: 'center', padding: 32 }}>
      <div style={{ fontSize: 36, marginBottom: 8 }}>⚠️</div>
      <h2 style={{ margin: '0 0 8px', fontSize: 18 }}>This page hit an error</h2>
      <p className="muted" style={{ fontSize: 14, margin: '0 0 20px' }}>
        The rest of NexBD is still working. Try reloading this page.
      </p>
      <button className="btn primary" onClick={reset}>Try again</button>
    </div>
  );
}

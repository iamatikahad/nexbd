'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Spinner } from '@/components/ui';

interface CertResult {
  valid: boolean;
  certificateCode: string;
  certType: string;
  title: string;
  issuedAt: string;
  holderName: string;
  bloodGroup?: string;
}

export default function VerifyCertPage() {
  const { code } = useParams<{ code: string }>();
  const [result, setResult] = useState<CertResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<CertResult>(`/blood/certificates/verify/${encodeURIComponent(code)}`)
      .then(setResult)
      .catch((e) => setError(e instanceof Error ? e.message : 'Verification failed'))
      .finally(() => setLoading(false));
  }, [code]);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg, #f6f7fb)', padding: 16 }}>
      <div className="card" style={{ maxWidth: 420, width: '100%', textAlign: 'center', padding: 32 }}>
        <h2 style={{ marginTop: 0 }}>NexBD Certificate Verification</h2>
        {loading ? <Spinner /> : error ? (
          <p className="error-text">{error}</p>
        ) : result ? (
          <>
            <div style={{ fontSize: 40, margin: '12px 0' }}>{result.valid ? '✓' : '✕'}</div>
            <Badge tone={result.valid ? 'ok' : 'danger'}>{result.valid ? 'Valid' : 'Revoked'}</Badge>
            <h3 style={{ margin: '12px 0 4px' }}>{result.title}</h3>
            <p className="muted" style={{ fontSize: 13 }}>
              Issued to {result.holderName} · {new Date(result.issuedAt).toLocaleDateString()}
              {result.bloodGroup ? ` · ${result.bloodGroup}` : ''}
            </p>
            <p className="muted" style={{ fontSize: 12, wordBreak: 'break-all', marginTop: 12 }}>{result.certificateCode}</p>
          </>
        ) : null}
      </div>
    </div>
  );
}

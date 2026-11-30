'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Spinner } from '@/components/ui';

interface VerifyResult {
  valid: boolean;
  donorId: number;
  name: string;
  bloodGroup: string;
  status: string;
  verified: boolean;
  verifiedDonationCount: number;
}

export default function VerifyBloodPage() {
  const { code } = useParams<{ code: string }>();
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<VerifyResult>(`/blood/donors/verify/${encodeURIComponent(code)}`)
      .then(setResult)
      .catch((e) => setError(e instanceof Error ? e.message : 'Verification failed'))
      .finally(() => setLoading(false));
  }, [code]);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg, #f6f7fb)', padding: 16 }}>
      <div className="card" style={{ maxWidth: 420, width: '100%', textAlign: 'center', padding: 32 }}>
        <h2 style={{ marginTop: 0 }}>NexBD Blood Donor Verification</h2>
        {loading ? <Spinner /> : error ? (
          <p className="error-text">{error}</p>
        ) : result ? (
          <>
            <div style={{ fontSize: 40, margin: '12px 0' }}>{result.valid ? '✓' : '✕'}</div>
            <Badge tone={result.verified ? 'ok' : 'warn'}>{result.status}</Badge>{' '}
            <Badge tone="danger">{result.bloodGroup}</Badge>
            <h3 style={{ margin: '12px 0 4px' }}>{result.name}</h3>
            <p className="muted" style={{ fontSize: 13 }}>
              {result.verifiedDonationCount} verified donation{result.verifiedDonationCount === 1 ? '' : 's'}
            </p>
            <p className="muted" style={{ fontSize: 12, marginTop: 16 }}>
              This page shows limited public information only. For emergencies, contact the donor through a blood request in the NexBD app.
            </p>
          </>
        ) : null}
      </div>
    </div>
  );
}

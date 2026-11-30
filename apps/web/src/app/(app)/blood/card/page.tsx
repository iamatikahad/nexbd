'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { apiFetch } from '@/lib/api';
import { Avatar, Badge, Empty, ErrorBox, PageHeader, Spinner } from '@/components/ui';

interface Card {
  donorId: number; name: string; bloodGroup: string; avatarUrl?: string;
  status: string; verifiedDonationCount: number; districtName?: string;
  upazilaName?: string; verifyCode: string;
}

export default function DonorCardPage() {
  const [card, setCard] = useState<Card | null>(null);
  const [qr, setQr] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    apiFetch<Card>('/blood/donors/me/card')
      .then(async (c) => {
        setCard(c);
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        setQr(await QRCode.toDataURL(`${origin}/verify/blood/${encodeURIComponent(c.verifyCode)}`, { width: 220, margin: 1 }));
      })
      .catch(setError)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div><PageHeader title="Donor Card" /><Spinner /></div>;
  if (error || !card) return <div><PageHeader title="Donor Card" /><ErrorBox error={error ?? new Error('Register as a donor first')} /></div>;

  return (
    <div>
      <PageHeader title="Digital Donor Card" sub="Show this card at donation camps or hospitals — QR verifies your donor identity" />
      <div style={{ maxWidth: 420 }}>
        <div className="card" style={{ textAlign: 'center', padding: 24 }}>
          <Avatar name={card.name} src={card.avatarUrl} size="xl" />
          <h2 style={{ margin: '12px 0 4px' }}>{card.name}</h2>
          <Badge tone="danger" >{card.bloodGroup}</Badge>{' '}
          <Badge tone={card.status === 'VERIFIED' ? 'ok' : 'warn'}>{card.status}</Badge>
          <div className="muted" style={{ fontSize: 13, marginTop: 8 }}>
            {[card.upazilaName, card.districtName].filter(Boolean).join(', ')}
          </div>
          <div style={{ fontSize: 13, marginTop: 6 }}>{card.verifiedDonationCount} verified donation{card.verifiedDonationCount === 1 ? '' : 's'}</div>
          {qr && <img src={qr} alt="Donor QR code" style={{ marginTop: 14, borderRadius: 8 }} />}
          <div className="muted" style={{ fontSize: 11, marginTop: 8, wordBreak: 'break-all' }}>{card.verifyCode}</div>
          <div className="muted" style={{ fontSize: 11, marginTop: 12 }}>Scan to verify — only limited public info is shown. Never share medical details.</div>
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn primary" onClick={() => window.print()}>Print / save card</button>
        </div>
      </div>
    </div>
  );
}

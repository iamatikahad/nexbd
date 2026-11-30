'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { PremiumIcon } from '@/components/premium-icons';

const items = [
  { href: '/moments?tab=feed', label: 'For You', icon: 'moments', tab: 'feed' },
  { href: '/moments?tab=following', label: 'Following', icon: 'friends', tab: 'following' },
  { href: '/moments?tab=trending', label: 'Explore', icon: 'community', tab: 'trending' },
  { href: '/moments?tab=stories', label: 'Stories', icon: 'notifications', tab: 'stories' },
  { href: '/moments?tab=saved', label: 'Saved', icon: 'vault', tab: 'saved' },
  { href: '/moments?tab=studio', label: 'Creator Studio', icon: 'studio', tab: 'studio' },
];

export default function MomentsSidebar() {
  const pathname = usePathname();
  const params = useSearchParams();
  const activeTab = params.get('tab') || 'feed';

  return (
    <aside className="moments-sidebar" style={{
      width: 220, background: 'var(--bg-card)', borderRight: '1px solid var(--border)',
      padding: 16, position: 'sticky', top: 64, height: 'calc(100vh - 64px)', overflowY: 'auto',
    }}>
      <div style={{ marginBottom: 20 }}>
        <Link href="/moments" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10 }}>
          <PremiumIcon name="moments" size={28} />
          <span style={{ fontSize: 18, fontWeight: 700, color: 'var(--text)' }}>Moments</span>
        </Link>
      </div>
      <nav style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {items.map((item) => {
          const active = pathname === '/moments' && activeTab === item.tab;
          return (
            <Link key={item.label} href={item.href} style={{
              display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px',
              borderRadius: 10, textDecoration: 'none', fontSize: 14, fontWeight: active ? 600 : 400,
              color: active ? 'var(--brand)' : 'var(--text)',
              background: active ? 'var(--bg-secondary)' : 'transparent',
            }}>
              <PremiumIcon name={item.icon} size={18} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

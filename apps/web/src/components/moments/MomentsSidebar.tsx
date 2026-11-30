'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PremiumIcon } from '@/components/premium-icons';

interface MomentsSidebarProps {
  activeTab?: string;
}

export default function MomentsSidebar({ activeTab = 'feed' }: MomentsSidebarProps) {
  const pathname = usePathname();
  
  const navItems = [
    { href: '/moments', label: 'Moments Home', icon: 'moments', tab: 'feed' },
    { href: '/moments?tab=feed', label: 'For You', icon: 'star', tab: 'feed' },
    { href: '/moments?tab=feed', label: 'Following', icon: 'users', tab: 'feed' },
    { href: '/moments?tab=trending', label: 'Explore', icon: 'explore', tab: 'trending' },
    { href: '/moments?tab=feed', label: 'Stories', icon: 'moments', tab: 'feed' },
    { href: '/moments?tab=studio', label: 'Creator Studio', icon: 'studio', tab: 'studio' },
  ];

  const isActive = (tab: string) => activeTab === tab;

  return (
    <aside className="moments-sidebar" style={{
      width: '240px',
      background: 'var(--bg-card)',
      borderRight: '1px solid var(--border)',
      padding: '16px',
      position: 'sticky',
      top: '64px',
      height: 'calc(100vh - 64px)',
      overflowY: 'auto',
    }}>
      <div style={{ marginBottom: '24px' }}>
        <Link href="/moments" style={{ textDecoration: 'none' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <PremiumIcon name="moments" size={32} />
            <span style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text)' }}>Moments</span>
          </div>
        </Link>
      </div>

      <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {navItems.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '10px 12px',
              borderRadius: '8px',
              textDecoration: 'none',
              color: isActive(item.tab) ? 'var(--brand)' : 'var(--text)',
              background: isActive(item.tab) ? 'var(--brand-bg)' : 'transparent',
              fontWeight: isActive(item.tab) ? 600 : 500,
              transition: 'all 0.2s ease',
            }}
          >
            <PremiumIcon name={item.icon} size={20} />
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>

      <div style={{ marginTop: '32px', paddingTop: '24px', borderTop: '1px solid var(--border)' }}>
        <div className="section-title" style={{ marginBottom: '16px', fontSize: '14px' }}>
          Trending Topics
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {['#NexBD', '#Technology', '#Design', '#Community', '#Creator'].map((tag) => (
            <Link
              key={tag}
              href={`/moments?tab=trending&tag=${tag}`}
              style={{
                color: 'var(--text-muted)',
                textDecoration: 'none',
                fontSize: '14px',
                padding: '6px 8px',
                borderRadius: '6px',
                transition: 'all 0.2s ease',
              }}
            >
              {tag}
            </Link>
          ))}
        </div>
      </div>

      <div style={{ marginTop: '32px', paddingTop: '24px', borderTop: '1px solid var(--border)' }}>
        <div className="card" style={{ padding: '16px', background: 'var(--brand-bg)' }}>
          <div style={{ fontWeight: 600, marginBottom: '8px' }}>Become a Creator</div>
          <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '12px' }}>
            Share your content and grow your audience
          </div>
          <Link href="/moments?tab=studio" className="btn sm" style={{ textDecoration: 'none' }}>
            Start Creating
          </Link>
        </div>
      </div>

      <div style={{ marginTop: '24px', paddingTop: '24px', borderTop: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {['Settings', 'Help & Support', 'Privacy'].map((item) => (
            <Link
              key={item}
              href="#"
              style={{
                color: 'var(--text-muted)',
                textDecoration: 'none',
                fontSize: '14px',
                padding: '8px 12px',
                borderRadius: '6px',
                transition: 'all 0.2s ease',
              }}
            >
              {item}
            </Link>
          ))}
        </div>
      </div>
    </aside>
  );
}

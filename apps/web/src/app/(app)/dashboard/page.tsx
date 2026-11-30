'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/icons';

interface RecentItem { href: string; label: string }
const RECENT_ICONS: Record<string, string> = {
  '/chat': 'chat', '/calls': 'phonecall', '/friends': 'friends', '/moments': 'moments',
  '/community': 'users', '/notifications': 'alerts', '/studio': 'video2', '/video': 'video',
  '/wallet': 'wallet', '/payments': 'payments', '/rewards': 'gift',
  '/market': 'market', '/deals': 'tag', '/food': 'food', '/services': 'wrench',
  '/rides': 'rides', '/travel': 'plane', '/business': 'business',
  '/blood': 'blood', '/health': 'stetho', '/emergency': 'siren', '/learn': 'book',
  '/ai': 'bot', '/family': 'baby', '/miniapps': 'miniapps', '/developers': 'keysquare',
  '/vault': 'fingerprint', '/profile': 'profile', '/support': 'help',
  '/account': 'account', '/settings': 'settings', '/dashboard': 'home', '/explore': 'grid',
};

const DOCK_GRADIENTS: Record<string, string> = {
  Connect: 'linear-gradient(180deg,#6cb2ff 0%,#2f7de1 55%,#1d5cb8 100%)',
  Pay: 'linear-gradient(180deg,#7fdcb4 0%,#2fae7d 55%,#1d8a5f 100%)',
  Market: 'linear-gradient(180deg,#ffc473 0%,#f5851f 55%,#d96a0b 100%)',
  Life: 'linear-gradient(180deg,#b79bff 0%,#7c5cf0 55%,#5b3ec4 100%)',
  'My Space': 'linear-gradient(180deg,#aab4ff 0%,#5f6df0 55%,#3f49c8 100%)',
  Admin: 'linear-gradient(180deg,#9db0cc 0%,#5f7392 55%,#43557a 100%)',
};

const CORES = [
  { label: 'Connect', items: [{ href: '/chat', label: 'Chats', icon: 'chat' }, { href: '/calls', label: 'Calls', icon: 'phonecall' }, { href: '/friends', label: 'People', icon: 'friends' }] },
  { label: 'Pay', items: [{ href: '/wallet', label: 'Wallet', icon: 'wallet' }, { href: '/payments', label: 'Payments', icon: 'payments' }, { href: '/rewards', label: 'Rewards', icon: 'gift' }] },
  { label: 'Market', items: [{ href: '/market', label: 'Market', icon: 'market' }, { href: '/deals', label: 'Deals', icon: 'tag' }, { href: '/food', label: 'Food', icon: 'food' }] },
  { label: 'Life', items: [{ href: '/blood', label: 'Blood', icon: 'blood' }, { href: '/health', label: 'Health', icon: 'stetho' }, { href: '/emergency', label: 'Emergency', icon: 'siren' }] },
];

export default function DashboardPage() {
  const [recent, setRecent] = useState<RecentItem[]>([]);

  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('nexbd_recent') || '[]') as RecentItem[];
      setRecent(raw.filter((r) => r.href !== '/dashboard').slice(0, 8));
    } catch { /* ignore */ }
  }, []);

  return (
    <div>
      {/* Nav dock — only on dashboard */}
      <div className="nav-dock" aria-label="Core navigation">
        {CORES.map((section) => {
          const first = section.items[0];
          return (
            <Link key={section.label} href={first.href} className="nav-dock-card" style={{ textDecoration: 'none' }}>
              <span className="dock-ico" style={{ background: DOCK_GRADIENTS[section.label] }}>
                <Icon name={first.icon ?? 'dot'} size={15} />
              </span>
              <div className="dock-main">
                <div className="dock-title">{section.label}</div>
                <div className="dock-sub">{section.items.map((i) => i.label).join(' • ')}</div>
              </div>
              <span className="dock-go">Go <Icon name="arrowright" size={12} /></span>
            </Link>
          );
        })}
        <Link href="/profile" className="nav-dock-card" style={{ textDecoration: 'none' }}>
          <span className="dock-ico" style={{ background: DOCK_GRADIENTS['My Space'] }}>
            <Icon name="usercircle" size={15} />
          </span>
          <div className="dock-main">
            <div className="dock-title">My Space</div>
            <div className="dock-sub">Profile • Settings • Support</div>
          </div>
          <span className="dock-go">Go <Icon name="arrowright" size={12} /></span>
        </Link>
      </div>

      {/* Recently used services */}
      {recent.length > 0 && (
        <div className="card mt-2">
          <div className="section-title">Recently used</div>
          <div className="recent-row">
            {recent.map((r) => {
              const base = '/' + r.href.split('/').filter(Boolean)[0];
              const icon = RECENT_ICONS[r.href] ?? RECENT_ICONS[base] ?? 'dot';
              return (
                <Link key={r.href} href={r.href} className="recent-chip">
                  <span className="recent-ico"><Icon name={icon} size={15} /></span>
                  {r.label}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

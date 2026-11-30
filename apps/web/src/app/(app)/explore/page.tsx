'use client';

import Link from 'next/link';
import { PageHeader } from '@/components/ui';
import PremiumIcon from '@/components/premium-icons';

const CORES: { name: string; sub: string; items: { href: string; title: string; sub: string; icon: string }[] }[] = [
  {
    name: 'Nex Connect', sub: 'Communication & social',
    items: [
      { href: '/chat', title: 'Chat', sub: 'Messages, calls, contacts', icon: 'chat' },
      { href: '/moments', title: 'Moments', sub: 'Posts, stories, creator studio', icon: 'moments' },
      { href: '/community', title: 'Community', sub: 'Local groups & listings', icon: 'community' },
      { href: '/notifications', title: 'Notifications', sub: 'Alerts & updates', icon: 'notifications' },
    ],
  },
  {
    name: 'Nex Pay', sub: 'Money & rewards',
    items: [
      { href: '/wallet', title: 'Wallet', sub: 'Balance, send & top up', icon: 'wallet' },
      { href: '/payments', title: 'Payments', sub: 'bKash · Nagad · Rocket', icon: 'payments' },
      { href: '/rewards', title: 'Rewards', sub: 'Points & achievements', icon: 'rewards' },
    ],
  },
  {
    name: 'Nex Market', sub: 'Commerce & business',
    items: [
      { href: '/market', title: 'Market', sub: 'Shop, deals, auctions, orders', icon: 'market' },
      { href: '/food', title: 'Food', sub: 'Restaurants & delivery', icon: 'food' },
      { href: '/services', title: 'Services', sub: 'Local service bookings', icon: 'services' },
      { href: '/rides', title: 'Ride', sub: 'Book rides, driver panel', icon: 'rides' },
      { href: '/travel', title: 'Travel', sub: 'Hotels & bookings', icon: 'travel' },
      { href: '/business', title: 'Business', sub: 'Profiles, ads, analytics', icon: 'business' },
    ],
  },
  {
    name: 'Nex Life', sub: 'Health, learning & more',
    items: [
      { href: '/blood', title: 'Blood', sub: 'Donors, requests & camps', icon: 'blood' },
      { href: '/health', title: 'Health', sub: 'Doctors, records, appointments', icon: 'health' },
      { href: '/emergency', title: 'Emergency', sub: 'Contacts & hospitals', icon: 'emergency' },
      { href: '/learn', title: 'Learn', sub: 'Courses & quizzes', icon: 'learn' },
      { href: '/ai', title: 'AI', sub: 'Assistant & tools', icon: 'ai' },
      { href: '/family', title: 'Family', sub: 'Circle & shared items', icon: 'family' },
      { href: '/miniapps', title: 'Mini Apps', sub: 'Directory & console', icon: 'miniapps' },
      { href: '/vault', title: 'Vault', sub: 'Documents & records', icon: 'vault' },
    ],
  },
];

export default function ExplorePage() {
  return (
    <div>
      <PageHeader title="Explore NexBD" sub="Everything connected — pick a core" />

      {CORES.map((core) => (
        <div className="card mt-2" key={core.name}>
          <div className="section-title">
            {core.name} <span className="muted" style={{ fontWeight: 500, fontSize: 'var(--fs-sm)' }}>— {core.sub}</span>
          </div>
          <div className="product-grid">
            {core.items.map((s) => (
              <Link key={s.href} href={s.href} className="card product-card" style={{ color: 'inherit', padding: 16 }}>
                <div className="row" style={{ gap: 12, alignItems: 'center' }}>
                  <PremiumIcon name={s.icon} size={44} />
                  <div style={{ fontWeight: 700, fontSize: 'var(--fs-md)' }}>{s.title}</div>
                </div>
                <div className="muted" style={{ fontSize: 'var(--fs-sm)' }}>{s.sub}</div>
              </Link>
            ))}
          </div>
        </div>
      ))}

      <div className="card mt-2">
        <div className="section-title">My Space</div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {[
            { href: '/profile', label: 'Profile' },
            { href: '/account', label: 'Account & Security' },
            { href: '/settings', label: 'Settings' },
            { href: '/support', label: 'Help & Support' },
          ].map((l) => (
            <Link key={l.href} href={l.href} className="btn ghost" style={{ textDecoration: 'none' }}>{l.label}</Link>
          ))}
        </div>
      </div>
    </div>
  );
}

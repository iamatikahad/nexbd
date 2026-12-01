'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { apiFetch, initAuthFromStorage, setAuthFailureHandler, setTokens } from '@/lib/api';
import { Avatar, ToastProvider } from '@/components/ui';
import { Icon } from '@/components/icons';

interface Me {
  id: number;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  roles: string[];
}

type NavItem = { href: string; label: string; icon: string };

// Four-core super-app navigation. Every existing route is preserved — the cores
// are product groupings only; backend modules and pages are unchanged.
const NAV_SECTIONS: { label: string | null; items: NavItem[] }[] = [
  { label: null, items: [
    { href: '/dashboard', label: 'Home', icon: 'home' },
  ]},
  { label: 'Connect', items: [
    { href: '/chat', label: 'Chat', icon: 'chat' },
    { href: '/moments', label: 'Moments', icon: 'moments' },
    { href: '/community', label: 'Community', icon: 'users' },
    { href: '/notifications', label: 'Notifications', icon: 'alerts' },
  ]},
  { label: 'Pay', items: [
    { href: '/wallet', label: 'Wallet', icon: 'wallet' },
    { href: '/payments', label: 'Payments', icon: 'payments' },
    { href: '/rewards', label: 'Rewards', icon: 'gift' },
  ]},
  { label: 'Market', items: [
    { href: '/market', label: 'Market', icon: 'market' },
    { href: '/food', label: 'Food', icon: 'food' },
    { href: '/services', label: 'Services', icon: 'wrench' },
    { href: '/rides', label: 'Rides', icon: 'rides' },
    { href: '/travel', label: 'Travel', icon: 'plane' },
    { href: '/business', label: 'Business', icon: 'business' },
  ]},
  { label: 'Life', items: [
    { href: '/blood', label: 'Blood', icon: 'blood' },
    { href: '/health', label: 'Health', icon: 'stetho' },
    { href: '/emergency', label: 'Emergency', icon: 'siren' },
    { href: '/learn', label: 'Learn', icon: 'book' },
    { href: '/ai', label: 'AI', icon: 'bot' },
    { href: '/family', label: 'Family', icon: 'baby' },
    { href: '/miniapps', label: 'Mini Apps', icon: 'miniapps' },
    { href: '/developers', label: 'Developers', icon: 'keysquare' },
    { href: '/vault', label: 'Vault', icon: 'fingerprint' },
  ]},
  { label: 'My Space', items: [
    { href: '/profile', label: 'Profile', icon: 'profile' },
    { href: '/support', label: 'Support', icon: 'help' },
    { href: '/account', label: 'Account', icon: 'account' },
    { href: '/settings', label: 'Settings', icon: 'settings' },
  ]},
];

// Glossy 3D gradient per dock card — one identity color per core.
const DOCK_GRADIENTS: Record<string, string> = {
  Connect: 'linear-gradient(180deg,#6cb2ff 0%,#2f7de1 55%,#1d5cb8 100%)',
  Pay: 'linear-gradient(180deg,#7fdcb4 0%,#2fae7d 55%,#1d8a5f 100%)',
  Market: 'linear-gradient(180deg,#ffc473 0%,#f5851f 55%,#d96a0b 100%)',
  Life: 'linear-gradient(180deg,#b79bff 0%,#7c5cf0 55%,#5b3ec4 100%)',
  'My Space': 'linear-gradient(180deg,#aab4ff 0%,#5f6df0 55%,#3f49c8 100%)',
  Admin: 'linear-gradient(180deg,#9db0cc 0%,#5f7392 55%,#43557a 100%)',
  Home: 'linear-gradient(180deg,#c7d2fe 0%,#818cf8 55%,#4f46e5 100%)',
};

const MOBILE_NAV_LINKS = [
  { href: '/dashboard', label: 'Home', icon: 'home' },
  { href: '/chat', label: 'Chats', icon: 'chat' },
  { href: '/market', label: 'Market', icon: 'market' },
  { href: '/wallet', label: 'Wallet', icon: 'wallet' },
];

// Flat list of every top-level page for global search quick links.
const SEARCHABLE_PAGES: NavItem[] = NAV_SECTIONS.flatMap((s) => s.items);

interface SearchUser { username: string | null; display_name: string | null; avatar_url: string | null }

function GlobalSearch({ onNavigate }: { onNavigate?: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [users, setUsers] = useState<SearchUser[]>([]);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setOpen(false); setQ(''); }, [pathname]);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);
  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) { setUsers([]); return; }
    const t = setTimeout(() => {
      apiFetch<SearchUser[]>(`/users/search?q=${encodeURIComponent(query)}&limit=5`)
        .then(setUsers).catch(() => setUsers([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const query = q.trim().toLowerCase();
  const pageHits = query
    ? SEARCHABLE_PAGES.filter((p) => p.label.toLowerCase().includes(query) || p.href.includes(query)).slice(0, 6)
    : [];
  const userHits = query.length >= 2 ? users.filter((u) => u.username).slice(0, 5) : [];

  function go(href: string) {
    setOpen(false);
    setQ('');
    onNavigate?.();
    router.push(href);
  }

  return (
    <div className="global-search" ref={boxRef}>
      <div className="gs-box">
        <Icon name="search" size={16} className="gs-ico" />
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder="Search people and pages"
          aria-label="Global search"
        />
        {q && (
          <button type="button" className="gs-clear" aria-label="Clear search" onClick={() => setQ('')}>
            <Icon name="close" size={14} />
          </button>
        )}
      </div>
      {open && query && (pageHits.length > 0 || userHits.length > 0) && (
        <div className="search-drop" role="listbox">
          {userHits.length > 0 && <div className="sd-label">People</div>}
          {userHits.map((u) => (
            <button key={u.username} type="button" className="sd-item" onClick={() => go(`/u/${u.username}`)}>
              <Avatar name={u.display_name || u.username || '?'} src={u.avatar_url} size="sm" />
              <span className="sd-main">
                <strong>{u.display_name || u.username}</strong>
                {u.username && <span className="muted tiny">@{u.username}</span>}
              </span>
            </button>
          ))}
          {pageHits.length > 0 && <div className="sd-label">Pages</div>}
          {pageHits.map((p) => (
            <button key={p.href} type="button" className="sd-item" onClick={() => go(p.href)}>
              <span className="sd-ico"><Icon name={p.icon} size={15} /></span>
              <span className="sd-main"><strong>{p.label}</strong><span className="muted tiny">{p.href}</span></span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function AppHeader({ me, theme, onToggleTheme }: {
  me: Me;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}) {
  const [unread, setUnread] = useState(0);
  const pathname = usePathname();

  useEffect(() => {
    let alive = true;
    const load = () => apiFetch<{ count: number }>('/notifications/unread-count')
      .then((r) => { if (alive) setUnread(r?.count ?? 0); })
      .catch(() => {});
    load();
    const t = setInterval(load, 60000);
    return () => { alive = false; clearInterval(t); };
  }, [pathname]);

  const name = me.display_name || me.username || 'Account';
  return (
    <header className="app-header">
      <GlobalSearch />
      <div className="header-actions">
        <Link href="/notifications" className="icon-btn" aria-label={`Notifications${unread ? ` (${unread} unread)` : ''}`} title="Notifications">
          <Icon name="alerts" size={17} />
          {unread > 0 && <span className="notif-badge">{unread > 99 ? '99+' : unread}</span>}
        </Link>
        <Link href="/chat" className="icon-btn" aria-label="Messages" title="Messages">
          <Icon name="chat" size={17} />
        </Link>
        <button type="button" className="icon-btn" onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}>
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
        </button>
        <Link href="/profile" className="avatar-btn" aria-label="Open profile" title={name}>
          <Avatar name={name} src={me.avatar_url} size="sm" />
        </Link>
      </div>
    </header>
  );
}

function isActive(pathname: string, href: string) {
  return pathname === href || (href !== '/dashboard' && pathname.startsWith(href));
}

function Shell({ me, children }: { me: Me; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  // SSR-safe default; real theme applied after mount to avoid hydration mismatch.
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  }, []);
  // null/'' = sidebar nav hidden. Set to a section label to show ONLY that section.
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [mobileSearch, setMobileSearch] = useState(false);
  // Mobile (<=860px): sidebar becomes an overlay drawer toggled by the FAB.
  const [isMobile, setIsMobile] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 860px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  useEffect(() => { setMobileSearch(false); }, [pathname]);

  // Record visited pages for the dashboard "Recently used" rail.
  useEffect(() => {
    const label =
      SEARCHABLE_PAGES.find((p) => pathname === p.href || (p.href !== '/dashboard' && pathname.startsWith(p.href)))?.label
      ?? pathname.split('/').filter(Boolean).pop()?.replace(/[[\]]/g, '') ?? 'Page';
    try {
      const raw = JSON.parse(localStorage.getItem('nexbd_recent') || '[]') as { href: string; label: string }[];
      const next = [{ href: pathname, label }, ...raw.filter((r) => r.href !== pathname)].slice(0, 10);
      localStorage.setItem('nexbd_recent', JSON.stringify(next));
    } catch { /* storage unavailable */ }
  }, [pathname]);

  // Dashboard "Explore" cards ask the shell to open a core section.
  useEffect(() => {
    const onOpenCore = (e: Event) => {
      const label = (e as CustomEvent<string>).detail;
      if (!label) return;
      setOpenSection(label);
      if (isMobile) setMobileNav(true);
    };
    window.addEventListener('nexbd:open-core', onOpenCore);
    return () => window.removeEventListener('nexbd:open-core', onOpenCore);
  }, [isMobile]);

  const sidebarVisible = isMobile ? mobileNav : !sidebarHidden;
  function toggleSidebar() {
    if (isMobile) setMobileNav((v) => !v);
    else setSidebarHidden((v) => !v);
  }

  function toggleSection(label: string, currentlyOpen: boolean) {
    setOpenSection(currentlyOpen ? '' : label);
  }

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next === 'dark' ? 'dark' : '';
    localStorage.setItem('nexbd_theme', next);
    apiFetch('/settings', { method: 'PUT', body: JSON.stringify({ theme: next }) }).catch(() => {});
  }

  async function logout() {
    const rt = localStorage.getItem('nexbd_refresh');
    if (rt) {
      try {
        await apiFetch('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken: rt }) });
      } catch { /* ignore */ }
    }
    setTokens(null, null);
    router.push('/login');
  }

  const name = me.display_name || me.username || 'Account';
  const isAdmin = me.roles?.includes('ADMIN') || me.roles?.includes('SUPER_ADMIN');
  const navSections = isAdmin
    ? [...NAV_SECTIONS, { label: 'Admin', items: [{ href: '/admin', label: 'Admin', icon: 'admin' }] }]
    : NAV_SECTIONS;

  return (
    <div className={`app-shell${!sidebarVisible ? ' no-sidebar' : ''}${isMobile && mobileNav ? ' mobile-nav' : ''}`}>
      <div className="mobile-topbar">
        <Link href="/profile" className="avatar-btn" aria-label="Open profile" title="Profile">
          <Avatar name={name} src={me.avatar_url} size="sm" />
        </Link>
        <span className="logo"><img className="mark-img" src="/nexbd-logo.png" alt="NexBD" />NexBD</span>
        <div className="topbar-actions">
          <button onClick={() => setMobileSearch((v) => !v)} aria-label="Search" title="Search"
            aria-expanded={mobileSearch}>
            <Icon name="search" size={17} />
          </button>
          <button onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={theme === 'dark' ? 'Light mode' : 'Dark mode'}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={17} />
          </button>
          <Link href="/chat" aria-label="New message" title="New message"><Icon name="squarepen" size={17} /></Link>
        </div>
        {mobileSearch && (
          <div className="mobile-search-row">
            <GlobalSearch onNavigate={() => setMobileSearch(false)} />
          </div>
        )}
      </div>

      <aside className="sidebar" aria-hidden={!sidebarVisible}>
        <div className="sidebar-head">
          <Link href="/dashboard" className="logo" aria-label="NexBD home">
            <span className="mark"><img src="/nexbd-logo.png" alt="" /></span>
            <span className="logo-text">NexBD</span>
          </Link>
          <button type="button" className="icon-btn sidebar-collapse-btn"
            onClick={toggleSidebar}
            aria-label={sidebarVisible ? 'Hide sidebar' : 'Show sidebar'}
            title={sidebarVisible ? 'Hide sidebar' : 'Show sidebar'}>
            <Icon name={sidebarVisible ? 'panel' : 'panelopen'} size={16} />
          </button>
        </div>
        <div className="sidebar-nav" id="sidebar-nav"
          onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setMobileNav(false); }}>
          {navSections
            // Hidden by default — only the dock-card-selected section shows.
            .filter((section) => !!openSection && (section.label ?? 'Home') === openSection)
            .map((section) => {
            const label = section.label ?? 'main';
            const hasActive = section.items.some((item) => isActive(pathname, item.href));
            const effective = openSection === null ? (hasActive ? label : null) : openSection;
            const open = section.label === null ? true : effective === label;
            return (
              <div key={label} className={`nav-section${open ? ' open' : ' closed'}`}>
                {section.label && (
                  <button type="button" className="nav-group nav-group-btn"
                    onClick={() => toggleSection(label, open)}
                    aria-expanded={open}>
                    {section.label}
                    <Icon name="down" size={12} className={`nav-caret${open ? ' open' : ''}`} />
                  </button>
                )}
                <div className="nav-items">
                  {section.items.map((item) => (
                    <Link key={item.href} href={item.href}
                      className={isActive(pathname, item.href) ? 'active' : ''}
                      aria-label={item.label} title={item.label}>
                      <Icon name={item.icon} size={19} className="ic" solid={isActive(pathname, item.href)} />
                      <span className="nav-label">{item.label}</span>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <div className="user-card">
          <button className="icon-btn" onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
          </button>
          <div className="who">
            <strong>{name}</strong>
            {me.username && <span>@{me.username}</span>}
          </div>
          <Link href="/profile" className="avatar-btn" aria-label="Open profile" title={`${name} — profile`}>
            <Avatar name={name} src={me.avatar_url} size="md" />
          </Link>
          <button className="icon-btn" onClick={logout} aria-label="Log out" title="Log out">
            <Icon name="logout" size={15} />
          </button>
        </div>
      </aside>

      <main className="main">
        <AppHeader me={me} theme={theme} onToggleTheme={toggleTheme} />
        {pathname === '/dashboard' && (
          <div className="card banner-card dash-hero">
            <picture>
              <source srcSet="/nxbd2.webp" type="image/webp" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/nxbd2.jpg" alt="NexBD — Bangladesh's All-in-One Super App" className="banner-bg" />
            </picture>
            <div className="banner-veil" />
            <div className="banner-text">
              <h1 className="banner-title">Welcome to <span className="bn-nex">Nex</span><span className="bn-bd">BD</span></h1>
              <p className="banner-tag">Your Digital, All in One place</p>
              <div className="banner-user">{me.username ? `@${me.username}` : name}</div>
              <Link href="/explore" className="btn primary banner-cta">
                Explore Now <Icon name="arrowright" size={16} />
              </Link>
            </div>
          </div>
        )}
        {children}
      </main>

      {isMobile && mobileNav && (
        <div className="nav-backdrop" onClick={() => setMobileNav(false)} />
      )}
      <nav className="mobile-bottomnav">
        {MOBILE_NAV_LINKS.map((item) => (
          <Link key={item.href} href={item.href} className={isActive(pathname, item.href) ? 'active' : ''}>
            <Icon name={item.icon} size={19} className="ic" solid={isActive(pathname, item.href)} />{item.label}
          </Link>
        ))}
        <button type="button" className={mobileNav ? 'active' : ''} onClick={toggleSidebar} aria-label="Open menu">
          <Icon name="list" size={19} className="ic" />Menu
        </button>
      </nav>
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    initAuthFromStorage();
    setAuthFailureHandler(() => router.push('/login'));
    apiFetch<Me>('/users/me')
      .then(setMe)
      .catch(() => router.push('/login'))
      .finally(() => setReady(true));
    apiFetch<{ theme?: string; fontSize?: string }>('/settings')
      .then((s) => {
        if (s?.theme) {
          document.documentElement.dataset.theme = s.theme === 'light' ? '' : s.theme;
          localStorage.setItem('nexbd_theme', s.theme);
        }
        if (s?.fontSize === 'large') document.documentElement.style.fontSize = '18px';
        else if (s?.fontSize === 'small') document.documentElement.style.fontSize = '14px';
      })
      .catch(() => {});
  }, [router]);

  if (!ready) {
    return (
      <div className="auth-wrap">
        <div style={{ width: 320 }}>
          <div className="skeleton" style={{ height: 22, width: '50%', margin: '0 auto 24px' }} />
          <div className="card"><SkeletonLines /></div>
        </div>
      </div>
    );
  }
  if (!me) return null;

  return (
    <ToastProvider>
      <Shell me={me}>{children}</Shell>
    </ToastProvider>
  );
}

function SkeletonLines() {
  return (
    <>
      {[100, 90, 75, 85, 60].map((w, i) => (
        <div key={i} className="skeleton" style={{ height: 12, width: `${w}%`, margin: '10px 0' }} />
      ))}
    </>
  );
}

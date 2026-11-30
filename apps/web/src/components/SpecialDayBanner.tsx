'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

interface DayEvent {
  id: number;
  title: string;
  greeting?: string | null;
  theme?: string | null;
  imageUrl?: string | null;
}

interface ThemeStyle { bg: string; fg: string; accent: string }

const THEMES: Record<string, ThemeStyle> = {
  independence: { bg: 'linear-gradient(120deg,#006a4e 0%,#f42a41 55%,#006a4e 100%)', fg: '#ffffff', accent: '#ffd166' },
  victory: { bg: 'linear-gradient(120deg,#0a3d2c 0%,#006a4e 60%,#f42a41 130%)', fg: '#ffffff', accent: '#ffd166' },
  genocide: { bg: 'linear-gradient(120deg,#1a1a1a 0%,#3a3a3a 100%)', fg: '#e8e8e8', accent: '#8a8a8a' },
  language: { bg: 'linear-gradient(120deg,#111111 0%,#2b2b2b 100%)', fg: '#f5f5f5', accent: '#c8c8c8' },
  boishakh: { bg: 'linear-gradient(120deg,#c8102e 0%,#e63950 55%,#f4f1de 130%)', fg: '#ffffff', accent: '#ffe8a3' },
  newyear: { bg: 'linear-gradient(120deg,#1b3a6b 0%,#274b8f 60%,#f4b41a 140%)', fg: '#ffffff', accent: '#ffe08a' },
  somoy: { bg: 'linear-gradient(120deg,#3d2c5e 0%,#5b3d8f 60%,#e8b4b8 140%)', fg: '#ffffff', accent: '#f0d9a8' },
  workers: { bg: 'linear-gradient(120deg,#b3261e 0%,#d64541 60%,#f2c14e 140%)', fg: '#ffffff', accent: '#ffe9a8' },
  uprising: { bg: 'linear-gradient(120deg,#123c69 0%,#1d5c99 60%,#f2c14e 140%)', fg: '#ffffff', accent: '#ffd166' },
  womens: { bg: 'linear-gradient(120deg,#7a1f5c 0%,#a63d7f 55%,#e8a0bf 130%)', fg: '#ffffff', accent: '#ffd6ec' },
  armedforces: { bg: 'linear-gradient(120deg,#1f3a5f 0%,#2e5a8f 60%,#e8c56b 140%)', fg: '#ffffff', accent: '#f0d9a8' },
  eid: { bg: 'linear-gradient(120deg,#0e4d3a 0%,#146b4f 55%,#f2c14e 135%)', fg: '#ffffff', accent: '#ffe9a8' },
  ramadan: { bg: 'linear-gradient(120deg,#123a6d 0%,#1c5399 60%,#f2c14e 140%)', fg: '#ffffff', accent: '#ffe9a8' },
  puja: { bg: 'linear-gradient(120deg,#6d1a3f 0%,#a12653 55%,#f2b64e 135%)', fg: '#ffffff', accent: '#ffd6a8' },
  buddha: { bg: 'linear-gradient(120deg,#f4f1de 0%,#e8d9b0 55%,#c9a86a 130%)', fg: '#4a3b22', accent: '#8a6d3b' },
  christmas: { bg: 'linear-gradient(120deg,#0d3b2e 0%,#14532d 55%,#c0392b 135%)', fg: '#ffffff', accent: '#f2c14e' },
  default: { bg: 'linear-gradient(120deg,#2b64b4 0%,#3478d4 60%,#f2c14e 140%)', fg: '#ffffff', accent: '#ffe9a8' },
};

function dhakaToday(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
}

// One fetch per Dhaka-date per session — no repeated API calls across pages.
let cache: { date: string; ev: DayEvent | null } | null = null;
let inflight: Promise<DayEvent | null> | null = null;

function loadToday(): Promise<DayEvent | null> {
  const today = dhakaToday();
  if (cache?.date === today) return Promise.resolve(cache.ev);
  if (!inflight) {
    inflight = apiFetch<DayEvent | null>('/special-days/today')
      .then((ev) => { cache = { date: today, ev: ev ?? null }; return cache.ev; })
      .catch(() => null)
      .finally(() => { inflight = null; });
  }
  return inflight;
}

export function SpecialDayBanner() {
  const [ev, setEv] = useState<DayEvent | null>(null);

  useEffect(() => {
    let alive = true;
    loadToday().then((e) => { if (alive) setEv(e); });
    return () => { alive = false; };
  }, []);

  if (!ev) return null;
  const t = THEMES[ev.theme ?? 'default'] ?? THEMES.default;

  return (
    <div
      className="day-banner"
      role="status"
      aria-live="polite"
      style={{
        background: ev.imageUrl ? `url(${ev.imageUrl}) center/cover no-repeat, ${t.bg}` : t.bg,
        color: t.fg,
      }}
    >
      <div className="day-banner-inner">
        <div className="day-banner-title" style={{ color: t.accent }}>{ev.title}</div>
        {ev.greeting ? <div className="day-banner-msg">{ev.greeting}</div> : null}
      </div>
    </div>
  );
}

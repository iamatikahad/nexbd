// NexBD sound engine — six independently managed events.
// Uses WebAudio oscillators (no audio files, no external URLs, tiny footprint).
// Preferences persist via localStorage; per-chat mute handled by caller.

export type SoundEvent =
  | 'incomingVideoCall' | 'outgoingVideoCall'
  | 'incomingAudioCall' | 'outgoingAudioCall'
  | 'incomingMessage' | 'outgoingMessage';

export interface SoundPrefs {
  master: boolean;
  incomingVideoCall: boolean;
  outgoingVideoCall: boolean;
  incomingAudioCall: boolean;
  outgoingAudioCall: boolean;
  incomingMessage: boolean;
  outgoingMessage: boolean;
}

const KEY = 'nexbd_sound_prefs';
const DEFAULTS: SoundPrefs = {
  master: true,
  incomingVideoCall: true,
  outgoingVideoCall: true,
  incomingAudioCall: true,
  outgoingAudioCall: true,
  incomingMessage: true,
  outgoingMessage: false, // opt-in — avoid noise
};

export function getSoundPrefs(): SoundPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : { ...DEFAULTS };
  } catch { return { ...DEFAULTS }; }
}
export function setSoundPrefs(p: Partial<SoundPrefs>) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...getSoundPrefs(), ...p })); } catch {}
}

let ctx: AudioContext | null = null;
let loopNodes: { osc: OscillatorNode; gain: GainNode }[] = [];

function ac(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, when = 0) {
  const c = ac(); const t = c.currentTime + when;
  const o = c.createOscillator(); const g = c.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + dur + 0.05);
}

function pattern(notes: [number, number, OscillatorType?][]) {
  notes.forEach(([f, d, ty], i) => {
    let off = 0;
    for (let j = 0; j < i; j++) off += notes[j][1];
    tone(f, d, ty ?? 'sine');
    void off;
  });
}

/** One-shot sounds (messages, ringback cadence handled by loop). */
export function playOnce(ev: SoundEvent) {
  const p = getSoundPrefs();
  if (!p.master || !p[ev]) return;
  switch (ev) {
    case 'incomingMessage':
      pattern([[880, 0.12], [1320, 0.18]]); break;
    case 'outgoingMessage':
      pattern([[660, 0.08]]); break;
    default: break;
  }
}

/** Looping ringtone/ringback — returns a stop function. Only one loop at a time. */
export function playLoop(ev: SoundEvent): () => void {
  stopLoop();
  const p = getSoundPrefs();
  if (!p.master || !p[ev] || typeof window === 'undefined') return () => {};
  const c = ac();
  const g = c.createGain(); g.gain.value = 0; g.connect(c.destination);
  const oscs = [0, 1].map(() => { const o = c.createOscillator(); o.connect(g); o.start(); return o; });
  loopNodes = oscs.map((o) => ({ osc: o, gain: g }));
  const seq = ev.includes('incoming') ? [[440, 880]] : [[440, 480]]; // incoming ring vs ringback
  let i = 0;
  const tick = () => {
    const now = c.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.12, now + 0.05);
    g.gain.setValueAtTime(0.12, now + 1.0);
    g.gain.linearRampToValueAtTime(0, now + 1.4);
    oscs.forEach((o) => { o.frequency.setValueAtTime(seq[i % seq.length][0], now); o.frequency.setValueAtTime(seq[i % seq.length][1], now + 0.05); });
    i++;
  };
  tick();
  const iv = setInterval(tick, 1400);
  return () => { clearInterval(iv); stopLoop(); };
}

export function stopLoop() {
  loopNodes.forEach(({ osc }) => { try { osc.stop(); osc.disconnect(); } catch {} });
  loopNodes = [];
}

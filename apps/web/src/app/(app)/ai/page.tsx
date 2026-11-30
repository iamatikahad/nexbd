'use client';

import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, PageHeader, Spinner, toast } from '@/components/ui';
import { Icon } from '@/components/icons';

interface Msg { id: number; role: string; content: string; createdat: string }
interface Status { configured: boolean; provider: string }
interface UserHit { id: number; username?: string; display_name?: string; displayName?: string }

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

const MOODS = [
  { id: 'neutral', label: 'Neutral' },
  { id: 'friendly', label: '😊 Friendly' },
  { id: 'professional', label: '💼 Professional' },
  { id: 'playful', label: '🎉 Playful' },
  { id: 'bangla', label: 'বাংলা-first' },
];

const SKILLS = [
  { id: 'CHAT', label: 'Chat' },
  { id: 'TRANSLATE', label: 'Translate' },
  { id: 'WRITE', label: 'Write' },
  { id: 'STUDY', label: 'Study' },
];

const COMMANDS = [
  { cmd: '/chat', feature: 'CHAT', hint: 'Normal conversation' },
  { cmd: '/translate', feature: 'TRANSLATE', hint: 'Translate text' },
  { cmd: '/write', feature: 'WRITE', hint: 'Writing help' },
  { cmd: '/study', feature: 'STUDY', hint: 'Study & explain' },
  { cmd: '/clear', feature: 'CHAT', hint: 'Clear conversation' },
  { cmd: '/help', feature: 'CHAT', hint: 'Show commands' },
];

const MODELS: Record<string, { id: string; label: string }[]> = {
  ollama: [
    { id: 'auto', label: 'NexBD Assistant' },
    { id: 'llama3.1:8b', label: 'NexBD Balanced' },
    { id: 'llama3.2:3b', label: 'NexBD Swift' },
    { id: 'qwen2.5:7b', label: 'NexBD Multilingual' },
    { id: 'qwen3.8:27b', label: 'NexBD Deep' },
    { id: 'mistral:7b', label: 'NexBD Creative' },
  ],
  devin: [{ id: 'auto', label: 'NexBD Agent' }],
  openai: [{ id: 'auto', label: 'NexBD Assistant' }, { id: 'gpt-4o-mini', label: 'NexBD Mini' }, { id: 'gpt-4o', label: 'NexBD Pro' }],
  anthropic: [{ id: 'auto', label: 'NexBD Assistant' }, { id: 'claude-3-5-haiku-latest', label: 'NexBD Swift' }, { id: 'claude-3-5-sonnet-latest', label: 'NexBD Pro' }],
  groq: [{ id: 'auto', label: 'NexBD Assistant' }, { id: 'llama-3.1-8b-instant', label: 'NexBD Swift' }, { id: 'llama-3.3-70b-versatile', label: 'NexBD Pro' }],
  google: [{ id: 'auto', label: 'NexBD Assistant' }, { id: 'gemini-1.5-flash', label: 'NexBD Swift' }, { id: 'gemini-1.5-pro', label: 'NexBD Pro' }],
  gemini: [{ id: 'auto', label: 'NexBD Assistant' }, { id: 'gemini-1.5-flash', label: 'NexBD Swift' }, { id: 'gemini-1.5-pro', label: 'NexBD Pro' }],
};

interface Attachment { name: string; text: string }

export default function AiPage() {
  const [status, setStatus] = useState<Status | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [convId, setConvId] = useState<number | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [streaming, setStreaming] = useState('');
  const [mood, setMood] = useState('neutral');
  const [model, setModel] = useState('auto');
  const [skill, setSkill] = useState('CHAT');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [mentionQ, setMentionQ] = useState('');
  const [mentionHits, setMentionHits] = useState<UserHit[]>([]);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const convRef = useRef<number | null>(null);

  useEffect(() => {
    apiFetch<Status>('/ai/status').then(setStatus).catch(() => setStatus({ configured: false, provider: 'none' }));
    // Resume the most recent conversation so messages persist across reloads.
    apiFetch<{ id: number }[]>('/ai/conversations')
      .then(async (convs) => {
        const latest = Array.isArray(convs) ? convs[0] : null;
        if (!latest?.id) return;
        convRef.current = latest.id;
        setConvId(latest.id);
        const history = await apiFetch<Msg[]>(`/ai/conversations/${latest.id}/messages`);
        if (Array.isArray(history)) setMsgs(history.slice(-100));
      })
      .catch(() => {});
  }, []);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, streaming]);

  // @mention detection: '@' followed by non-space chars at end of input
  useEffect(() => {
    const m = input.match(/@([\w.]*)$/);
    if (m && status?.configured) {
      setMentionQ(m[1]);
      setMentionOpen(true);
    } else {
      setMentionOpen(false);
      setMentionHits([]);
    }
  }, [input, status?.configured]);

  useEffect(() => {
    if (!mentionOpen || !mentionQ && mentionQ !== '') return;
    const t = setTimeout(() => {
      apiFetch<UserHit[]>(`/users/search?q=${encodeURIComponent(mentionQ)}&limit=6`)
        .then((r) => setMentionHits(Array.isArray(r) ? r : []))
        .catch(() => setMentionHits([]));
    }, 250);
    return () => clearTimeout(t);
  }, [mentionQ, mentionOpen]);

  // '/' command menu
  useEffect(() => {
    setCmdOpen(input.startsWith('/') && !input.includes(' '));
  }, [input]);

  async function ensureConv(): Promise<number> {
    if (convId) return convId;
    const conv = await apiFetch<{ id: number }>('/ai/conversations', { method: 'POST', body: JSON.stringify({ title: 'Chat' }) });
    convRef.current = conv.id;
    setConvId(conv.id);
    return conv.id;
  }

  function applyCommand(c: typeof COMMANDS[number]) {
    setSkill(c.feature);
    setInput('');
    if (c.cmd === '/clear') { setMsgs([]); setConvId(null); convRef.current = null; }
    if (c.cmd === '/help') {
      setMsgs((m) => [...m, { id: Date.now(), role: 'assistant', content: 'Commands: ' + COMMANDS.map((x) => `${x.cmd} — ${x.hint}`).join(' · '), createdat: new Date().toISOString() }]);
    }
  }

  function pickMention(u: UserHit) {
    const name = u.username ?? u.display_name ?? u.displayName ?? `user${u.id}`;
    setInput((v) => v.replace(/@[\w.]*$/, `@${name} `));
    setMentionOpen(false);
  }

  async function onAttach(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > 512 * 1024) { toast('File too large (max 512 KB)', 'err'); return; }
    const text = await f.text();
    setAttachments((a) => [...a, { name: f.name, text: text.slice(0, 24000) }]);
  }

  function buildContent(text: string) {
    if (!attachments.length) return text;
    const atts = attachments.map((a) => `\n\n[Attached file: ${a.name}]\n\`\`\`\n${a.text}\n\`\`\``).join('');
    return text + atts;
  }

  async function send() {
    let text = input.trim();
    if (!text && !attachments.length) return;
    if (text.startsWith('/')) {
      const c = COMMANDS.find((x) => x.cmd === text.split(' ')[0]);
      if (c) { applyCommand(c); return; }
    }
    const content = buildContent(text);
    setInput(''); setAttachments([]); setBusy(true); setStreaming('');
    setMsgs((m) => [...m, { id: Date.now(), role: 'user', content: text || `${attachments.length} file(s) attached`, createdat: new Date().toISOString() }]);
    const streamId = Date.now() + 1;
    try {
      const cid = await ensureConv();
      const params = new URLSearchParams({ content, feature: skill, mood, model: model === 'auto' ? '' : model });
      const token = typeof window !== 'undefined' ? localStorage.getItem('nexbd_access') : null;
      const res = await fetch(`${API_URL}/ai/conversations/${cid}/messages/stream?${params}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok || !res.body) throw new Error(`Stream failed (${res.status})`);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let acc = '';
      let finalReply = '';
      setMsgs((m) => [...m, { id: streamId, role: 'assistant', content: '', createdat: new Date().toISOString() }]);
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          try {
            const ev = JSON.parse(line.slice(5).trim());
            if (ev.type === 'chunk' && ev.text) {
              acc += ev.text;
              setStreaming(acc);
            } else if (ev.type === 'done') {
              finalReply = ev.reply ?? acc;
            } else if (ev.type === 'error') {
              throw new Error(ev.message ?? 'AI error');
            }
          } catch (e) {
            if (e instanceof SyntaxError) continue;
            throw e;
          }
        }
      }
      const reply = finalReply || acc;
      setMsgs((m) => m.map((x) => x.id === streamId ? { ...x, content: reply || '_(empty response)_' } : x));
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Request failed';
      toast(msg, 'err');
      setMsgs((m) => {
        const has = m.some((x) => x.id === streamId);
        const errMsg: Msg = { id: streamId, role: 'assistant', content: '⚠ ' + msg, createdat: new Date().toISOString() };
        return has ? m.map((x) => x.id === streamId ? errMsg : x) : [...m, errMsg];
      });
    } finally {
      setBusy(false); setStreaming('');
    }
  }

  const providerKey = (status?.provider ?? 'none').toLowerCase();
  const modelOptions = MODELS[providerKey] ?? MODELS.devin;
  const filteredCmds = COMMANDS.filter((c) => c.cmd.startsWith(input.split(' ')[0] ?? ''));
  const cmdMatches = cmdOpen ? filteredCmds : [];

  return (
    <div style={{ maxWidth: 780, margin: '0 auto', display: 'flex', flexDirection: 'column', height: 'calc(100vh - 140px)' }}>
      <PageHeader title="NexBD AI" sub={status ? (status.configured ? 'Powered by NexBD AI' : 'No AI provider configured') : 'Checking…'} />
      {status && !status.configured && (
        <div className="card" style={{ marginBottom: 12, textAlign: 'center' }}>
          <Icon name="bot" size={32} />
          <p className="muted" style={{ marginTop: 8 }}>
            The AI assistant needs a provider. Set <code>AI_PROVIDER</code> + credentials in the backend environment (openai, anthropic, groq, google, or devin CLI).
          </p>
        </div>
      )}

      {/* controls */}
      {status?.configured && (
        <div className="card" style={{ marginBottom: 10, padding: '8px 12px', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <label className="muted" style={{ fontSize: 12 }}>Mood</label>
          <select className="input" style={{ width: 'auto', padding: '4px 8px', fontSize: 13 }} value={mood} onChange={(e) => setMood(e.target.value)}>
            {MOODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          <label className="muted" style={{ fontSize: 12 }}>Model</label>
          <select className="input" style={{ width: 'auto', padding: '4px 8px', fontSize: 13 }} value={model} onChange={(e) => setModel(e.target.value)}>
            {modelOptions.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          <span style={{ flex: 1 }} />
          {SKILLS.map((s) => (
            <button key={s.id} className={`btn sm ${skill === s.id ? 'primary' : 'ghost'}`} onClick={() => setSkill(s.id)}>{s.label}</button>
          ))}
        </div>
      )}

      <div className="card" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, padding: 12, position: 'relative' }}>
        {msgs.length === 0 && !streaming && <Empty>{status?.configured ? 'Say hello — Bangla or English. Try / for commands, @ for mentions.' : 'AI provider not connected.'}</Empty>}
        {msgs.map((m) => (
          <div key={m.id} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '80%', padding: '8px 12px', borderRadius: 14, background: m.role === 'user' ? 'var(--accent)' : 'var(--bg2, #f3f4f6)', color: m.role === 'user' ? '#fff' : 'inherit', whiteSpace: 'pre-wrap' }}>
            {m.content}
          </div>
        ))}
        {streaming && (
          <div style={{ alignSelf: 'flex-start', maxWidth: '80%', padding: '8px 12px', borderRadius: 14, background: 'var(--bg2, #f3f4f6)', whiteSpace: 'pre-wrap' }}>
            {streaming}<span style={{ opacity: 0.5 }}>▍</span>
          </div>
        )}
        {busy && !streaming && <div className="muted" style={{ fontSize: 13 }}>Thinking…</div>}
        <div ref={bottomRef} />

        {/* command menu */}
        {cmdMatches.length > 0 && (
          <div className="card" style={{ position: 'absolute', bottom: 8, left: 12, right: 12, padding: 4, zIndex: 5 }}>
            {cmdMatches.map((c) => (
              <div key={c.cmd} className="list-item" style={{ cursor: 'pointer' }} role="button" tabIndex={0}
                onClick={() => applyCommand(c)}
                onKeyDown={(e) => { if (e.key === 'Enter') applyCommand(c); }}>
                <div className="who"><div className="name">{c.cmd}</div><div className="sub">{c.hint}</div></div>
              </div>
            ))}
          </div>
        )}

        {/* mention menu */}
        {mentionOpen && mentionHits.length > 0 && (
          <div className="card" style={{ position: 'absolute', bottom: 8, left: 12, right: 12, padding: 4, zIndex: 5 }}>
            {mentionHits.map((u) => (
              <div key={u.id} className="list-item" style={{ cursor: 'pointer' }} role="button" tabIndex={0}
                onClick={() => pickMention(u)}
                onKeyDown={(e) => { if (e.key === 'Enter') pickMention(u); }}>
                <div className="who"><div className="name">{u.display_name ?? u.username ?? `User #${u.id}`}</div><div className="sub">@{u.username}</div></div>
              </div>
            ))}
          </div>
        )}
      </div>

      {attachments.length > 0 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
          {attachments.map((a, i) => (
            <Badge key={i}><Icon name="attach" size={12} /> {a.name} <button style={{ border: 'none', background: 'none', cursor: 'pointer', marginLeft: 4 }} onClick={() => setAttachments((x) => x.filter((_, j) => j !== i))}>✕</button></Badge>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <input ref={fileRef} type="file" accept=".txt,.md,.csv,.json,.log" style={{ display: 'none' }} onChange={onAttach} />
        <button className="btn ghost" title="Attach text file" aria-label="Attach file" disabled={!status?.configured} onClick={() => fileRef.current?.click()}><Icon name="attach" size={16} /></button>
        <input className="input" placeholder={status?.configured ? 'Message… (/ commands · @ mentions)' : 'AI not configured'} value={input} disabled={!status?.configured}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
          style={{ flex: 1 }} />
        <button className="btn primary" onClick={send} disabled={busy || (!status?.configured)}><Icon name="send" size={16} /></button>
      </div>
      {status?.provider === 'devin' && <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>Agent mode — complex tasks only; replies can take longer.</div>}
    </div>
  );
}

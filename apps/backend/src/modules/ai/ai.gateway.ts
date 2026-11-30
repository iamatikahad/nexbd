import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import * as os from 'node:os';
import * as path from 'node:path';

const execFileAsync = promisify(execFile);

export interface AiProvider {
  name: string;
  chat(messages: { role: string; content: string }[], opts?: { temperature?: number }): Promise<{ content: string; promptTokens: number; completionTokens: number }>;
}

/**
 * Provider-independent AI adapter.
 * Reads AI_PROVIDER + provider credentials from env. When no provider is
 * configured it reports unavailable — callers must surface that honestly
 * and never fabricate assistant responses.
 */
@Injectable()
export class AiGateway {
  constructor(private readonly config: ConfigService) {}

  get providerName(): string {
    return this.config.get<string>('AI_PROVIDER') ?? 'none';
  }

  isConfigured(): boolean {
    const p = this.providerName.toLowerCase();
    if (p === 'openai') return !!this.config.get<string>('OPENAI_API_KEY');
    if (p === 'anthropic') return !!this.config.get<string>('ANTHROPIC_API_KEY');
    if (p === 'groq') return !!this.config.get<string>('GROQ_API_KEY');
    if (p === 'google' || p === 'gemini') return !!this.config.get<string>('GOOGLE_AI_API_KEY') || !!this.config.get<string>('GEMINI_API_KEY');
    if (p === 'devin') return true; // CLI presence/auth is verified at call time
    if (p === 'ollama') return true; // local server assumed; failure surfaces honestly at call time
    return false;
  }

  async chat(messages: { role: string; content: string }[], opts?: { temperature?: number; model?: string }) {
    if (!this.isConfigured()) {
      return {
        available: false as const,
        provider: this.providerName,
        message: 'AI provider is not configured. Set AI_PROVIDER and the corresponding API key in the backend environment.',
      };
    }
    const provider = this.providerName.toLowerCase();
    try {
      if (provider === 'openai') return await this.openAi(messages, opts);
      if (provider === 'anthropic') return await this.anthropic(messages, opts);
      if (provider === 'groq') return await this.groq(messages, opts);
      if (provider === 'google' || provider === 'gemini') return await this.gemini(messages, opts);
      if (provider === 'devin') return await this.devin(messages, opts);
      if (provider === 'ollama') return await this.ollama(messages, opts);
      return { available: false as const, provider, message: `Provider "${provider}" is not supported yet.` };
    } catch (err) {
      return {
        available: false as const,
        provider,
        message: `AI provider request failed: ${(err as Error).message}`,
      };
    }
  }

  private async openAi(messages: { role: string; content: string }[], opts?: { temperature?: number; model?: string }) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.getOrThrow<string>('OPENAI_API_KEY')}`,
      },
      body: JSON.stringify({
        model: opts?.model ?? this.config.get<string>('OPENAI_MODEL') ?? 'gpt-4o-mini',
        messages,
        temperature: opts?.temperature ?? 0.7,
      }),
    });
    if (!res.ok) throw new Error(`OpenAI ${res.status}`);
    const data = (await res.json()) as {
      choices: { message: { content: string } }[];
      usage?: { prompt_tokens: number; completion_tokens: number };
    };
    return {
      available: true as const, provider: 'openai',
      content: data.choices[0]?.message?.content ?? '',
      promptTokens: data.usage?.prompt_tokens ?? 0,
      completionTokens: data.usage?.completion_tokens ?? 0,
    };
  }

  private async anthropic(messages: { role: string; content: string }[], opts?: { temperature?: number; model?: string }) {
    const system = messages.find((m) => m.role === 'system')?.content;
    const msgs = messages.filter((m) => m.role !== 'system').map((m) => ({ role: m.role, content: m.content }));
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.config.getOrThrow<string>('ANTHROPIC_API_KEY'),
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: opts?.model ?? this.config.get<string>('ANTHROPIC_MODEL') ?? 'claude-3-5-haiku-latest',
        max_tokens: 1024,
        temperature: opts?.temperature ?? 0.7,
        ...(system ? { system } : {}),
        messages: msgs,
      }),
    });
    if (!res.ok) throw new Error(`Anthropic ${res.status}`);
    const data = (await res.json()) as {
      content: { type: string; text?: string }[];
      usage?: { input_tokens: number; output_tokens: number };
    };
    return {
      available: true as const, provider: 'anthropic',
      content: data.content.filter((c) => c.type === 'text').map((c) => c.text).join(''),
      promptTokens: data.usage?.input_tokens ?? 0,
      completionTokens: data.usage?.output_tokens ?? 0,
    };
  }

  private async groq(messages: { role: string; content: string }[], opts?: { temperature?: number; model?: string }) {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.getOrThrow<string>('GROQ_API_KEY')}`,
      },
      body: JSON.stringify({
        model: opts?.model ?? this.config.get<string>('GROQ_MODEL') ?? 'llama-3.1-8b-instant',
        messages,
        temperature: opts?.temperature ?? 0.7,
      }),
    });
    if (!res.ok) throw new Error(`Groq ${res.status}`);
    const data = (await res.json()) as {
      choices: { message: { content: string } }[];
      usage?: { prompt_tokens: number; completion_tokens: number };
    };
    return {
      available: true as const, provider: 'groq',
      content: data.choices[0]?.message?.content ?? '',
      promptTokens: data.usage?.prompt_tokens ?? 0,
      completionTokens: data.usage?.completion_tokens ?? 0,
    };
  }

  private async gemini(messages: { role: string; content: string }[], opts?: { temperature?: number; model?: string }) {
    const key = this.config.getOrThrow<string>('GOOGLE_AI_API_KEY') || this.config.getOrThrow<string>('GEMINI_API_KEY');
    const system = messages.find((m) => m.role === 'system')?.content;
    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${opts?.model ?? this.config.get<string>('GEMINI_MODEL') ?? 'gemini-1.5-flash'}:generateContent?key=${key}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents,
          ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
          generationConfig: { temperature: opts?.temperature ?? 0.7 },
        }),
      });
    if (!res.ok) throw new Error(`Gemini ${res.status}`);
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    return {
      available: true as const, provider: 'gemini',
      content: data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '',
      promptTokens: data.usageMetadata?.promptTokenCount ?? 0,
      completionTokens: data.usageMetadata?.candidatesTokenCount ?? 0,
    };
  }

  /** Local Ollama — OpenAI-compatible API, no auth, 100% free. */
  private ollamaBase() {
    return this.config.get<string>('OLLAMA_BASE_URL') ?? 'http://localhost:11434/v1';
  }
  private ollamaModel(opts?: { model?: string }) {
    return opts?.model && opts.model !== 'auto'
      ? opts.model
      : this.config.get<string>('OLLAMA_MODEL') ?? 'llama3.1:8b';
  }

  private async ollama(messages: { role: string; content: string }[], opts?: { temperature?: number; model?: string }) {
    const res = await fetch(`${this.ollamaBase()}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.ollamaModel(opts),
        messages,
        temperature: opts?.temperature ?? 0.7,
        stream: false,
      }),
    });
    if (!res.ok) throw new Error(`Ollama ${res.status} — is 'ollama serve' running?`);
    const data = (await res.json()) as {
      choices: { message: { content: string } }[];
      usage?: { prompt_tokens: number; completion_tokens: number };
    };
    return {
      available: true as const, provider: 'ollama',
      content: data.choices[0]?.message?.content ?? '',
      promptTokens: data.usage?.prompt_tokens ?? 0,
      completionTokens: data.usage?.completion_tokens ?? 0,
    };
  }

  private async *ollamaStream(messages: { role: string; content: string }[], opts?: { temperature?: number; model?: string }) {
    const res = await fetch(`${this.ollamaBase()}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.ollamaModel(opts),
        messages,
        temperature: opts?.temperature ?? 0.7,
        stream: true,
      }),
    });
    if (!res.ok || !res.body) throw new Error(`Ollama ${res.status} — is 'ollama serve' running?`);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() ?? '';
      for (const line of lines) {
        const t = line.trim();
        if (!t.startsWith('data:')) continue;
        const data = t.slice(5).trim();
        if (data === '[DONE]') continue;
        try {
          const j = JSON.parse(data) as { choices?: { delta?: { content?: string } }[] };
          const delta = j.choices?.[0]?.delta?.content;
          if (delta) yield { type: 'chunk' as const, text: delta };
        } catch { /* partial json */ }
      }
    }
    yield { type: 'done' as const, available: true, provider: 'ollama' };
  }

  /**
   * Devin CLI provider — shells out to `devin -p` (single-turn, non-interactive).
   * Requires the CLI to be installed and authenticated (`devin auth login`).
   * Each call spawns a full agent session, so it is slow and ACU-billed —
   * intended for demo/admin use, not high-volume chat.
   */
  private async devin(messages: { role: string; content: string }[], _opts?: { temperature?: number; model?: string }) {
    const cli = this.config.get<string>('DEVIN_CLI_PATH')
      ?? 'C:\\Users\\Atik\\AppData\\Local\\Programs\\Devin\\resources\\app\\extensions\\windsurf\\devin\\bin\\devin.exe';
    const timeoutMs = Number(this.config.get<string>('DEVIN_TIMEOUT_MS') ?? 120000);
    const system = messages.find((m) => m.role === 'system')?.content;
    const transcript = messages
      .filter((m) => m.role !== 'system')
      .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.content}`)
      .join('\n\n');
    const prompt = [
      system ? `System instructions: ${system}\n\n` : '',
      'You are the NexBD AI assistant. Reply concisely in the user\'s language (Bangla or English).\n\n',
      transcript,
      '\n\nAssistant:',
    ].join('');

    const modelArg = this.config.get<string>('DEVIN_MODEL');
    const { stdout } = await execFileAsync(cli, [
      '--respect-workspace-trust', 'false',
      ...(modelArg ? ['--model', modelArg] : []),
      '-p', prompt,
    ], {
      timeout: timeoutMs,
      maxBuffer: 1024 * 1024,
      cwd: os.tmpdir(), // neutral cwd — never the repo
      windowsHide: true,
    });
    const content = stdout.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '').trim(); // strip ANSI
    if (!content) throw new Error('Devin CLI returned an empty response');
    return { available: true as const, provider: 'devin', content, promptTokens: 0, completionTokens: 0 };
  }

  /**
   * Streaming chat. Yields {type:'chunk'|'done'|'error'} events.
   * - devin: streams devin.exe stdout progressively (agent progress + final text)
   * - openai/groq: streams OpenAI-compatible SSE deltas
   * - others: falls back to a single chunk from chat()
   */
  async *chatStream(
    messages: { role: string; content: string }[],
    opts?: { temperature?: number; model?: string },
  ): AsyncGenerator<{ type: 'chunk' | 'done' | 'error'; text?: string; available?: boolean; provider?: string; message?: string }> {
    const provider = this.providerName.toLowerCase();
    if (!this.isConfigured()) {
      yield { type: 'error' as const, message: 'AI provider is not configured.' };
      return;
    }
    try {
      if (provider === 'devin') {
        yield* this.devinStream(messages);
      } else if (provider === 'ollama') {
        yield* this.ollamaStream(messages, opts);
      } else if (provider === 'openai' || provider === 'groq') {
        yield* this.openAiCompatStream(messages, opts);
      } else {
        const r = await this.chat(messages, opts);
        if ('content' in r && r.available) {
          yield { type: 'chunk' as const, text: r.content };
          yield { type: 'done' as const, available: true, provider: r.provider };
        } else {
          yield { type: 'error' as const, message: ('message' in r ? r.message : 'No response') as string };
        }
      }
    } catch (err) {
      yield { type: 'error' as const, message: `AI provider request failed: ${(err as Error).message}` };
    }
  }

  private stripAnsi(s: string) { return s.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, ''); }

  private devinPrompt(messages: { role: string; content: string }[]) {
    const system = messages.find((m) => m.role === 'system')?.content;
    const transcript = messages
      .filter((m) => m.role !== 'system')
      .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.content}`)
      .join('\n\n');
    return [
      system ? `System instructions: ${system}\n\n` : '',
      'You are the NexBD AI assistant. Reply concisely in the user\'s language (Bangla or English).\n\n',
      transcript,
      '\n\nAssistant:',
    ].join('');
  }

  private async *devinStream(messages: { role: string; content: string }[]) {
    const cli = this.config.get<string>('DEVIN_CLI_PATH')
      ?? 'C:\\Users\\Atik\\AppData\\Local\\Programs\\Devin\\resources\\app\\extensions\\windsurf\\devin\\bin\\devin.exe';
    const timeoutMs = Number(this.config.get<string>('DEVIN_TIMEOUT_MS') ?? 120000);
    const prompt = this.devinPrompt(messages);
    const pending: string[] = [];
    const modelArg = this.config.get<string>('DEVIN_MODEL');
    const child = spawn(cli, ['--respect-workspace-trust', 'false', ...(modelArg ? ['--model', modelArg] : []), '-p', prompt], {
      cwd: os.tmpdir(), windowsHide: true,
    });
    const timer = setTimeout(() => { try { child.kill(); } catch { /* noop */ } }, timeoutMs);
    let raw = '';
    let sentLen = 0;
    let stderrTail = '';
    child.stdout.on('data', (d: Buffer) => {
      raw += d.toString('utf8');
      const clean = this.stripAnsi(raw);
      if (clean.length > sentLen) {
        const delta = clean.slice(sentLen);
        sentLen = clean.length;
        // yield via a microtask-safe push
        pending.push(delta);
      }
    });
    child.stderr.on('data', (d: Buffer) => { stderrTail = (stderrTail + d.toString('utf8')).slice(-2000); });
    await new Promise<void>((resolve) => {
      child.on('close', (code) => {
        clearTimeout(timer);
        resolve();
        void code;
      });
      child.on('error', () => { clearTimeout(timer); resolve(); });
    });
    // drain remaining buffered output
    const clean = this.stripAnsi(raw);
    if (clean.length > sentLen) pending.push(clean.slice(sentLen));
    for (const t of pending) yield { type: 'chunk' as const, text: t };
    const content = clean.trim();
    if (!content) {
      yield { type: 'error' as const, message: stderrTail.trim() || 'Devin CLI returned an empty response (is `devin auth login` done?)' };
      return;
    }
    yield { type: 'done' as const, available: true, provider: 'devin' };
  }

  private async *openAiCompatStream(
    messages: { role: string; content: string }[],
    opts?: { temperature?: number; model?: string },
  ) {
    const provider = this.providerName.toLowerCase();
    const isGroq = provider === 'groq';
    const url = isGroq ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://api.openai.com/v1/chat/completions';
    const key = isGroq ? this.config.getOrThrow<string>('GROQ_API_KEY') : this.config.getOrThrow<string>('OPENAI_API_KEY');
    const model = opts?.model
      ?? (isGroq ? this.config.get<string>('GROQ_MODEL') ?? 'llama-3.1-8b-instant' : this.config.get<string>('OPENAI_MODEL') ?? 'gpt-4o-mini');
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, messages, temperature: opts?.temperature ?? 0.7, stream: true }),
    });
    if (!res.ok || !res.body) throw new Error(`${isGroq ? 'Groq' : 'OpenAI'} ${res.status}`);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() ?? '';
      for (const line of lines) {
        const t = line.trim();
        if (!t.startsWith('data:')) continue;
        const data = t.slice(5).trim();
        if (data === '[DONE]') continue;
        try {
          const j = JSON.parse(data) as { choices?: { delta?: { content?: string } }[] };
          const delta = j.choices?.[0]?.delta?.content;
          if (delta) yield { type: 'chunk' as const, text: delta };
        } catch { /* partial json */ }
      }
    }
    yield { type: 'done' as const, available: true, provider };
  }
}

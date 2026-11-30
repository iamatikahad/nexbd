import { test } from '@playwright/test';
import { api, loginAs } from './helpers';

const BN = 'বাংলাদেশ আমার দেশ। আমি NexBD ব্যবহার করছি। ঢাকা একটি সুন্দর শহর।';
const EMOJI = '❤️ 😂 😍 👍 🎉 🇧🇩';
const BOTH = 'হ্যালো! কেমন আছো? ❤️ আজ ঢাকায় দেখা হবে। 🇧🇩';

test('unicode round-trip', async ({ page }) => {
  const auth = await loginAs(page, '01712345678', 'test1234');
  const convs = await api(auth.accessToken, 'GET', '/chat/conversations');
  const direct = (convs.data as any[]).find((c) => c.type === 'DIRECT')!;
  const tag = `uni-${Date.now()}`;
  for (const [label, text] of [['bn', BN], ['emoji', EMOJI], ['both', BOTH]] as const) {
    await api(auth.accessToken, 'POST', `/chat/conversations/${direct.id}/messages`, { msgType: 'TEXT', content: `${tag}-${label} ${text}` });
  }
  const msgs = await api(auth.accessToken, 'GET', `/chat/conversations/${direct.id}/messages?limit=10`);
  const rows = (msgs.data?.messages || msgs.data || []) as any[];
  for (const label of ['bn', 'emoji', 'both']) {
    const m = rows.find((r) => String(r.content).includes(`${tag}-${label}`));
    console.log(`--- ${label} ---`);
    console.log('SENT :', { bn: BN, emoji: EMOJI, both: BOTH }[label]);
    console.log('GOT  :', m?.content);
    console.log('MATCH:', m?.content?.includes(({ bn: BN, emoji: EMOJI, both: BOTH }[label] as string)));
  }
});

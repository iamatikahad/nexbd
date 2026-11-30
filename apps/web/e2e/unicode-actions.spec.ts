import { test, expect } from '@playwright/test';
import { api, loginAs } from './helpers';

const BN = 'বাংলাদেশ আমার দেশ।';
const EMOJI = '❤️😂😍👍🎉🇧🇩';

test('unicode: reaction, edit, forward, profile', async ({ page }) => {
  const auth = await loginAs(page, '01712345678', 'test1234');
  const convs = await api(auth.accessToken, 'GET', '/chat/conversations');
  const direct = (convs.data as any[]).find((c) => c.type === 'DIRECT')!;
  const tag = `u2-${Date.now()}`;
  // send message
  const sent = await api(auth.accessToken, 'POST', `/chat/conversations/${direct.id}/messages`, { msgType: 'TEXT', content: `${tag} ${BN}` });
  const mid = sent.data?.id || sent.data?.message?.id;
  // react with emoji
  await api(auth.accessToken, 'POST', `/chat/messages/${mid}/reactions`, { emoji: '❤️' });
  const reacts = await api(auth.accessToken, 'GET', `/chat/conversations/${direct.id}/reactions`);
  const reactStr = JSON.stringify(reacts.data);
  expect(reactStr).toContain('❤️');
  // edit with combined text
  await api(auth.accessToken, 'PUT', `/chat/messages/${mid}`, { content: `${tag} ${BN} ${EMOJI}` });
  // forward to same conv
  await api(auth.accessToken, 'POST', `/chat/messages/${mid}/forward/${direct.id}`, {});
  // read back
  const msgs = await api(auth.accessToken, 'GET', `/chat/conversations/${direct.id}/messages?limit=10`);
  const rows = (msgs.data?.messages || msgs.data || []) as any[];
  const edited = rows.find((r) => String(r.content).includes(`${tag} ${BN} ${EMOJI}`) && r.is_edited);
  const fwd = rows.filter((r) => String(r.content).includes(tag)).length;
  console.log('edited found:', !!edited, '| tag msgs:', fwd, '| reacted:', reactStr.includes('❤️'));
  expect(edited).toBeTruthy();
  expect(fwd).toBeGreaterThanOrEqual(2);
  // profile display name round-trip (NVARCHAR2)
  await api(auth.accessToken, 'PUT', '/users/me', { displayName: `${tag} বাংলা নাম` });
  const me = await api(auth.accessToken, 'GET', '/users/me');
  expect(me.data.display_name).toContain('বাংলা');
  await api(auth.accessToken, 'PUT', '/users/me', { displayName: 'Atik Test' }); // restore
});

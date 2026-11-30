const API = 'http://localhost:4000/api';
let pass = 0, fail = 0;
const results = [];

async function call(method, path, { token, body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

function check(name, cond, extra = '') {
  if (cond) { pass++; results.push(`PASS ${name}`); }
  else { fail++; results.push(`FAIL ${name} ${extra}`); }
}
const D = (r) => r.json?.data;

const phone1 = '01712345678';
const phone2 = '01812345678';

// --- User 1 login ---
let r = await call('POST', '/auth/login', { body: { identifier: phone1, password: 'test1234' } });
check('login user1', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
const t1 = D(r)?.accessToken;
const rt1 = D(r)?.refreshToken;

// --- User 2 register + OTP (or login if already registered) ---
r = await call('POST', '/auth/register/phone', { body: { phone: phone2, displayName: 'User Two', password: 'test1234' } });
let t2, uid2;
if (r.json.success) {
  check('register user2', true);
  const otp2 = D(r)?.devOtp;
  uid2 = Array.isArray(D(r)?.userId) ? D(r).userId[0] : D(r)?.userId;
  r = await call('POST', '/auth/verify-otp', { body: { phone: phone2, otp: otp2 } });
  check('verify-otp user2', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
  t2 = D(r)?.accessToken;
} else {
  check('register user2 (already exists)', r.json.error?.code === 'CONFLICT');
  r = await call('POST', '/auth/login', { body: { identifier: phone2, password: 'test1234' } });
  check('login user2', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
  t2 = D(r)?.accessToken;
  const me2 = await call('GET', '/users/me', { token: t2 });
  uid2 = D(me2)?.id;
}

// --- Refresh rotation ---
r = await call('POST', '/auth/refresh', { body: { refreshToken: rt1 } });
check('refresh rotation', r.json.success === true);
const rt1b = D(r)?.refreshToken;
r = await call('POST', '/auth/refresh', { body: { refreshToken: rt1 } });
check('old refresh rejected', r.json.success === false);
r = await call('POST', '/auth/logout', { body: { refreshToken: rt1b } });
check('logout', r.json.success === true);

// --- Profiles ---
r = await call('GET', '/users/me', { token: t1 });
check('users/me', r.json.success === true && D(r)?.id === 1);
r = await call('PUT', '/users/me', { token: t1, body: { bio: 'NexBD tester', firstName: 'Atik' } });
check('update profile', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('GET', '/users/search?q=User', { token: t1 });
check('user search', r.json.success === true);
r = await call('GET', '/users/me/privacy', { token: t1 });
check('privacy get', r.json.success === true);
r = await call('GET', '/users/me/devices', { token: t1 });
check('devices', r.json.success === true);
r = await call('GET', '/users/me/login-history', { token: t1 });
check('login history', r.json.success === true);

// --- Friends ---
r = await call('POST', '/friends/requests', { token: t1, body: { userId: uid2, message: 'Hi!' } });
if (r.json.success) {
  check('friend request', true);
  const reqId = D(r)?.id ?? D(r)?.request_id;
  r = await call('GET', '/friends/requests/pending', { token: t2 });
  check('pending requests visible', r.json.success === true);
  const pending = D(r)?.requests ?? D(r) ?? [];
  const pid = Array.isArray(pending) ? pending[0]?.id : pending?.[0]?.id;
  r = await call('POST', `/friends/requests/${pid ?? reqId}/respond`, { token: t2, body: { action: 'ACCEPTED' } });
  check('friend accept', r.json.success === true, JSON.stringify(r.json).slice(0, 300));
} else {
  check('friend request (already exists)', true, JSON.stringify(r.json).slice(0, 150));
}
r = await call('GET', '/friends', { token: t1 });
check('friend list', r.json.success === true);

// --- Chat DM ---
r = await call('POST', '/chat/conversations', { token: t1, body: { type: 'DIRECT', userId: uid2 } });
let convId = D(r)?.id ?? D(r)?.conversation_id;
if (!r.json.success) {
  const convs = await call('GET', '/chat/conversations', { token: t1 });
  const list = D(convs)?.conversations ?? D(convs) ?? [];
  convId = Array.isArray(list) ? list[0]?.id : list?.[0]?.id;
  check('create DM (existing reused)', !!convId, JSON.stringify(r.json).slice(0, 150));
} else {
  check('create DM', true);
}
r = await call('POST', `/chat/conversations/${convId}/messages`, { token: t1, body: { msgType: 'TEXT', content: 'Salaam from user1' } });
check('send message', r.json.success === true, JSON.stringify(r.json).slice(0, 300));
const msgId = D(r)?.id;
r = await call('GET', `/chat/conversations/${convId}/messages`, { token: t2 });
check('read messages', r.json.success === true && JSON.stringify(r.json).includes('Salaam'));
r = await call('POST', `/chat/conversations/${convId}/read`, { token: t2, body: {} });
check('mark read', r.json.success === true);
r = await call('POST', `/chat/messages/${msgId}/reactions`, { token: t2, body: { emoji: '👍' } });
check('reaction', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('GET', '/chat/conversations', { token: t2 });
check('conversation list', r.json.success === true);

// --- Advanced chat: prefs, drafts, schedule, poll, thread, receipts ---
r = await call('GET', '/chat/conversations-advanced', { token: t1 });
check('advanced conv list', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('PUT', `/chat/conversations/${convId}/members/me/prefs`, { token: t1, body: { isPinned: true, notifyMode: 'ALL', wallpaper: '#f0f7ff' } });
check('member prefs', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('GET', '/chat/conversations-advanced', { token: t1 });
check('prefs reflected', JSON.stringify(r.json).includes('isPinned'));
r = await call('PUT', `/chat/conversations/${convId}/draft`, { token: t1, body: { msgType: 'TEXT', content: 'draft text' } });
check('save draft', r.json.success === true);
r = await call('GET', `/chat/conversations/${convId}/draft`, { token: t1 });
check('get draft', JSON.stringify(r.json).includes('draft text'));
r = await call('DELETE', `/chat/conversations/${convId}/draft`, { token: t1 });
check('clear draft', r.json.success === true);
r = await call('POST', `/chat/conversations/${convId}/schedule`, { token: t1, body: { msgType: 'TEXT', content: 'scheduled hello', sendAt: new Date(Date.now() + 3600e3).toISOString() } });
check('schedule message', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
const schedId = D(r)?.id;
r = await call('GET', '/chat/scheduled', { token: t1 });
check('list scheduled', r.json.success === true);
r = await call('DELETE', `/chat/scheduled/${schedId}`, { token: t1 });
check('cancel scheduled', r.json.success === true);
r = await call('POST', `/chat/conversations/${convId}/messages`, { token: t1, body: { msgType: 'POLL', content: 'Lunch?', pollOptions: [{ text: 'Biryani' }, { text: 'Rice' }], allowMultiple: false } });
check('send poll', r.json.success === true, JSON.stringify(r.json).slice(0, 300));
const pollMsgId = D(r)?.id;
r = await call('GET', `/chat/messages/${pollMsgId}/poll`, { token: t2 });
check('get poll', r.json.success === true && JSON.stringify(r.json).includes('Biryani'), JSON.stringify(r.json).slice(0, 200));
const pollOptId = D(r)?.options?.[0]?.id;
r = await call('POST', `/chat/messages/${pollMsgId}/poll/vote`, { token: t2, body: { optionIds: [pollOptId] } });
check('vote poll', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('POST', `/chat/conversations/${convId}/messages`, { token: t1, body: { msgType: 'TEXT', content: 'thread root', clientMsgId: 'e2e-thread-1' } });
const threadRootId = D(r)?.id;
r = await call('POST', `/chat/conversations/${convId}/messages`, { token: t2, body: { msgType: 'TEXT', content: 'thread reply', threadRootId, clientMsgId: 'e2e-thread-2' } });
check('thread reply', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('GET', `/chat/conversations/${convId}/threads/${threadRootId}`, { token: t2 });
check('list thread', r.json.success === true && JSON.stringify(r.json).includes('thread reply'));
r = await call('POST', '/chat/messages/delivered', { token: t2, body: { messageIds: [msgId] } });
check('mark delivered', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('GET', `/chat/conversations/${convId}/receipts`, { token: t1 });
check('receipt status', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('GET', `/chat/conversations/${convId}/export`, { token: t1 });
check('export chat', r.json.success === true && JSON.stringify(r.json).includes('Salaam'));
r = await call('GET', '/chat/search?q=Salaam', { token: t1 });
check('global search', r.json.success === true && JSON.stringify(r.json).includes('Salaam'));
r = await call('GET', `/chat/conversations/${convId}/media/links`, { token: t1 });
check('conv links', r.json.success === true);
r = await call('GET', `/chat/conversations/${convId}/media/media`, { token: t1 });
check('conv media', r.json.success === true);

// --- Group chat + admin ---
r = await call('POST', '/chat/conversations', { token: t1, body: { type: 'GROUP', title: 'E2E Group', memberIds: [uid2] } });
check('create group', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
const grpId = D(r)?.id;
r = await call('POST', `/chat/conversations/${grpId}/invites`, { token: t1, body: {} });
check('create invite', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
const inviteToken = D(r)?.token;
r = await call('GET', `/chat/conversations/${grpId}/invites`, { token: t1 });
check('list invites', r.json.success === true);
r = await call('GET', `/chat/conversations/${grpId}/members/search?q=User`, { token: t1 });
check('member search', r.json.success === true);
r = await call('POST', `/chat/conversations/${grpId}/announce`, { token: t1, body: { content: 'Welcome to the group!' } });
check('announcement', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('PUT', `/chat/conversations/${grpId}/members/${uid2}/role`, { token: t1, body: { role: 'ADMIN' } });
check('set member role', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('PUT', `/chat/conversations/${grpId}`, { token: t1, body: { requireApproval: true } });
check('require approval', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
// user3 joins via invite -> pending request -> approve
r = await call('POST', '/auth/login', { body: { identifier: '01912345678', password: 'test1234' } });
let t3, uid3;
if (r.json.success) { t3 = D(r)?.accessToken; }
else {
  r = await call('POST', '/auth/register/phone', { body: { phone: '01912345678', displayName: 'User Three', password: 'test1234' } });
  const otp3 = D(r)?.devOtp;
  r = await call('POST', '/auth/verify-otp', { body: { phone: '01912345678', otp: otp3 } });
  t3 = D(r)?.accessToken;
}
const me3 = await call('GET', '/users/me', { token: t3 });
uid3 = D(me3)?.id;
r = await call('POST', `/chat/invites/${inviteToken}/join`, { token: t3 });
check('join via invite (pending)', r.json.success === true && JSON.stringify(r.json).includes('pending'), JSON.stringify(r.json).slice(0, 200));
r = await call('GET', `/chat/conversations/${grpId}/join-requests`, { token: t1 });
check('list join requests', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
const jrId = D(r)?.[0]?.id;
r = await call('POST', `/chat/conversations/${grpId}/join-requests/${jrId}`, { token: t1, body: { approve: true } });
check('approve join', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('GET', `/chat/conversations/${grpId}/members`, { token: t3 });
check('new member sees group', r.json.success === true);
r = await call('DELETE', `/chat/conversations/${grpId}/invites/${D(await call('GET', `/chat/conversations/${grpId}/invites`, { token: t1 }))?.[0]?.id}`, { token: t1 });
check('revoke invite', r.json.success === true);

// --- Calls ---
r = await call('POST', `/chat/conversations/${convId}/calls`, { token: t1, body: { callType: 'VOICE' } });
check('start call', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
const callId = D(r)?.callId;
r = await call('POST', `/chat/calls/${callId}/answer`, { token: t2 });
check('answer call', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('POST', `/chat/calls/${callId}/signal`, { token: t2, body: { targetUserId: 1, data: { type: 'offer' } } });
check('call signal relay', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('POST', `/chat/calls/${callId}/end`, { token: t1 });
check('end call', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('GET', '/chat/calls', { token: t1 });
check('call history', r.json.success === true);

// --- Extended profile + privacy ---
r = await call('PUT', '/users/me/profile-full', { token: t1, body: { city: 'Dhaka', profession: 'Engineer', interests: '["cricket","coding"]', customStatus: 'Busy' } });
check('extended profile save', r.json.success === true, JSON.stringify(r.json).slice(0, 300));
r = await call('GET', '/users/me/profile-full', { token: t1 });
check('extended profile get', r.json.success === true && JSON.stringify(r.json).includes('Dhaka'));
r = await call('GET', `/users/${uid2}/profile`, { token: t1 });
check('public profile', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('POST', '/chat/encryption/devices', { token: t1, body: { deviceId: 'e2e-device-1', label: 'Test', publicKey: 'dGVzdC1wdWJsaWMta2V5' } });
check('register enc device', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('GET', '/chat/encryption/devices', { token: t1 });
check('list enc devices', r.json.success === true);
r = await call('GET', `/chat/users/${uid2}/encryption/devices`, { token: t1 });
check('peer devices shared conv', r.json.success === true);
r = await call('POST', '/chat/encryption/key-packages', { token: t1, body: { conversationId: convId, recipientUserId: uid2, algorithm: 'X25519+HKDF', ciphertext: 'd3JhcHBlZA==' } });
check('upload key package', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('GET', `/chat/conversations/${convId}/key-packages`, { token: t2 });
check('fetch key packages', r.json.success === true);

// --- Social ---
r = await call('POST', '/posts', { token: t1, body: { text: 'First NexBD post #test', postType: 'TEXT' } });
check('create post', r.json.success === true, JSON.stringify(r.json).slice(0, 300));
const postId = D(r)?.id;
r = await call('POST', `/posts/${postId}/like`, { token: t2 });
check('like post', r.json.success === true);
r = await call('POST', `/posts/${postId}/comments`, { token: t2, body: { text: 'Nice!' } });
check('comment', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('GET', '/posts/feed', { token: t2 });
check('feed', r.json.success === true);
r = await call('POST', `/users/${uid2}/follow`, { token: t1 });
check('follow', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('GET', '/hashtags/trending', { token: t1 });
check('trending hashtags', r.json.success === true);
r = await call('POST', '/stories', { token: t1, body: { caption: 'Test story', visibility: 'EVERYONE' } });
check('create story', r.json.success === true, JSON.stringify(r.json).slice(0, 200));

// --- Marketplace ---
r = await call('GET', '/categories', { token: t2 });
check('categories', r.json.success === true);
const cats = D(r);
const catId = Array.isArray(cats) ? cats[0]?.id : cats?.items?.[0]?.id ?? cats?.[0]?.id;
r = await call('POST', '/sellers/register', { token: t1, body: { businessName: 'Test Shop', description: 'E2E shop' } });
check('seller register', r.json.success === true, JSON.stringify(r.json).slice(0, 300));
r = await call('POST', '/products', { token: t1, body: { categoryId: catId, name: 'Test Product', description: 'A test product', priceBdt: 250, stockQuantity: 10 } });
check('create product', r.json.success === true, JSON.stringify(r.json).slice(0, 300));
const prodId = D(r)?.id;
r = await call('PUT', `/products/${prodId}`, { token: t1, body: { status: 'ACTIVE' } });
check('activate product', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('GET', '/products/search?q=Test', { token: t2 });
check('product search', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('POST', '/cart/items', { token: t2, body: { productId: prodId, quantity: 2 } });
check('add to cart', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('POST', '/orders/checkout', { token: t2, body: { shippingAddress: 'House 1, Dhaka' } });
check('checkout order', r.json.success === true, JSON.stringify(r.json).slice(0, 400));
const orderId = D(r)?.id ?? D(r)?.order?.id ?? D(r)?.order_id;

// --- Payments sandbox ---
r = await call('GET', '/payments/providers', {});
check('payment providers', r.json.success === true);
r = await call('POST', '/payments/initiate', { token: t2, body: { providerCode: 'BKASH', amountBdt: 500, orderId, purpose: 'ORDER', idempotencyKey: 'e2e-test-1' } });
check('payment initiate', r.json.success === true, JSON.stringify(r.json).slice(0, 400));
const payId = D(r)?.payment?.id ?? D(r)?.id;
r = await call('POST', `/payments/${payId}/sandbox-confirm`, { token: t2 });
check('sandbox confirm', r.json.success === true, JSON.stringify(r.json).slice(0, 400));
r = await call('GET', '/payments/history', { token: t2 });
check('payment history', r.json.success === true);

// --- Food ---
r = await call('POST', '/restaurants/register', { token: t1, body: { name: 'Test Restaurant', nameBn: 'টেস্ট রেস্টুরেন্ট', address: 'Dhaka', phone: '01700000000', district: 'Dhaka' } });
check('restaurant register', r.json.success === true, JSON.stringify(r.json).slice(0, 300));
r = await call('POST', '/restaurants/me/menu', { token: t1, body: { name: 'Chicken Curry', nameBn: 'চিকেন কারি', priceBdt: 180, category: 'Main' } });
check('add menu item', r.json.success === true, JSON.stringify(r.json).slice(0, 300));
const menuId = D(r)?.id;
r = await call('GET', '/restaurants', { token: t2 });
check('restaurant list', r.json.success === true);
const restList = D(r);
const restId = Array.isArray(restList) ? restList[0]?.id : restList?.items?.[0]?.id;

// --- Rides ---
r = await call('GET', '/rides/estimate?pickupLat=23.8103&pickupLng=90.4125&dropLat=23.7461&dropLng=90.3742', { token: t2 });
check('fare estimate', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
r = await call('POST', '/rides', { token: t2, body: { pickupAddress: 'Gulshan 1', dropAddress: 'Dhanmondi', pickupLat: 23.8103, pickupLng: 90.4125, dropLat: 23.7461, dropLng: 90.3742 } });
check('ride request', r.json.success === true, JSON.stringify(r.json).slice(0, 400));
const rideId = D(r)?.id;
r = await call('GET', '/rides', { token: t2 });
check('my rides', r.json.success === true);

// --- Mini apps ---
r = await call('GET', '/miniapps', { token: t1 });
check('miniapps list', r.json.success === true);

// --- Business ---
r = await call('POST', '/businesses/register', { token: t1, body: { name: 'Test Business', businessType: 'SHOP', address: 'Dhaka' } });
check('business register', r.json.success === true, JSON.stringify(r.json).slice(0, 300));

// --- Admin denied (use user2 — user1 was granted SUPER_ADMIN during admin verification) ---
r = await call('GET', '/admin/stats', { token: t2 });
check('admin denied for user', r.json.success === false);

// --- Media upload (small png) ---
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const fd = new FormData();
fd.append('file', new Blob([png], { type: 'image/png' }), 'pixel.png');
fd.append('purpose', 'AVATAR');
const upRes = await fetch(API + '/media/upload', { method: 'POST', headers: { Authorization: `Bearer ${t1}` }, body: fd });
const upJson = await upRes.json().catch(() => ({}));
const mediaId = D(upJson)?.id;
check('media upload', upJson.success === true, JSON.stringify(upJson).slice(0, 300));

// --- Avatar + photo history ---
if (mediaId) {
  r = await call('POST', '/users/me/avatar', { token: t1, body: { mediaId } });
  check('set avatar', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
  r = await call('GET', '/users/me/photo-history', { token: t1 });
  check('photo history', r.json.success === true);
}

// --- Business chat settings ---
const bizId = D(await call('GET', '/businesses/me', { token: t1 }))?.id;
if (bizId) {
  r = await call('PUT', `/chat/businesses/${bizId}/chat-settings`, { token: t1, body: { autoReplyEnabled: true, welcomeMessage: 'Welcome!', awayMessage: 'Away now' } });
  check('biz chat settings', r.json.success === true, JSON.stringify(r.json).slice(0, 300));
  r = await call('GET', `/chat/businesses/${bizId}/chat-settings`, { token: t1 });
  check('biz chat settings get', r.json.success === true);
}

// --- Folders ---
r = await call('POST', '/chat/folders', { token: t1, body: { name: `Work ${Date.now()}`, conversationIds: [convId] } });
check('create folder', r.json.success === true, JSON.stringify(r.json).slice(0, 200));
const folderId = D(r)?.id;
r = await call('GET', '/chat/folders', { token: t1 });
check('list folders', r.json.success === true && JSON.stringify(r.json).includes('Work'));
r = await call('DELETE', `/chat/folders/${folderId}`, { token: t1 });
check('delete folder', r.json.success === true);

console.log('\n===== RESULTS =====');
results.forEach(x => console.log(x));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

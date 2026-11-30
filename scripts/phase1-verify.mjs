// Phase 1 workflow verification — real API + Oracle checks. Safe: additive test data only.
import oracledb from 'oracledb';

const API = 'http://localhost:4000/api';
const results = [];
const ok = (name, cond, extra = '') => { results.push({ name, pass: !!cond, extra }); console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };

async function login(identifier, password) {
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier, password }) });
  const j = await r.json();
  if (!j.success) throw new Error('login failed ' + identifier + ': ' + JSON.stringify(j));
  return j.data.accessToken;
}
const api = (t, m, p, b) => fetch(`${API}${p}`, { method: m, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: b === undefined ? undefined : JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
const data = (r) => r.body?.data;

const conn = await oracledb.getConnection({ user: 'NEXBD', password: 'nexbd_123', connectString: 'localhost:1521/MNC' });
const q = async (sql, binds = {}) => (await conn.execute(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT })).rows;
const one = async (sql, binds = {}) => (await q(sql, binds))[0];

const ADMIN = await login('01712345678', 'test1234');   // SUPER_ADMIN, seller owner, business owner
const BUYER = await login('01812345678', 'test1234');   // USER, buyer
console.log('logged in');

// ---------- 1. VARIANTS → CART → CHECKOUT ----------
{
  const v = await api(ADMIN, 'POST', '/products/2/variants', { name: 'P1-Verify-Blue', priceBdt: 300, stockQty: 10 });
  const variantId = data(v)?.id ?? data(v)?.[0]?.id;
  ok('variant create', v.status === 201 || v.status === 200, `status=${v.status} id=${variantId}`);
  const stockBefore = Number((await one('SELECT stock_qty AS s FROM product_variants WHERE id = :i', { i: variantId }))?.S ?? -1);
  globalThis.__stockBefore = stockBefore;

  const cart = await api(BUYER, 'POST', '/cart/items', { productId: 2, quantity: 1, variantId });
  ok('cart add w/ variant', cart.status === 201 || cart.status === 200, `status=${cart.status}`);
  const cartRow = await one('SELECT variant_id AS v, quantity AS q FROM cart_items WHERE user_id = 2 AND product_id = 2 AND variant_id = :v', { v: variantId });
  ok('cart row has variant', Number(cartRow?.V) === Number(variantId) && Number(cartRow?.Q) === 1);

  const co = await api(BUYER, 'POST', '/orders/checkout', {});
  const order = data(co);
  ok('checkout', co.status === 201 || co.status === 200, `status=${co.status} order=${order?.id ?? order?.orderId}`);
  const orderId = order?.id ?? order?.orderId;
  const item = await one('SELECT variant_id AS v, variant_name AS vn, unit_price_bdt AS p, quantity AS q FROM order_items WHERE order_id = :o', { o: orderId });
  ok('order item variant snapshot', item && Number(item.V) === Number(variantId) && item.VN === 'P1-Verify-Red', JSON.stringify(item));
  ok('variant price used', Number(item?.P) === 300, `price=${item?.P}`);
  const stockAfter = Number((await one('SELECT stock_qty AS s FROM product_variants WHERE id = :i', { i: variantId }))?.S ?? -1);
  ok('variant stock decremented', stockAfter === stockBefore - 1, `${stockBefore}→${stockAfter}`);
  globalThis.__orderId = orderId; globalThis.__variantId = variantId;
}

// ---------- 2. RETURNS ----------
{
  const oid = globalThis.__orderId;
  for (const st of ['CONFIRMED', 'SHIPPED', 'DELIVERED']) {
    const r = await api(ADMIN, 'POST', `/orders/${oid}/status`, { status: st });
    if (r.status >= 400) ok(`order status ${st}`, false, JSON.stringify(r.body));
  }
  const st = await one('SELECT status AS s FROM orders WHERE id = :o', { o: oid });
  ok('order delivered', st?.S === 'DELIVERED', st?.S);

  // unauthorized: admin (not buyer) cannot request return
  const bad = await api(ADMIN, 'POST', `/orders/${oid}/return`, { reason: 'DEFECTIVE' });
  ok('return non-owner rejected', bad.status === 403, `status=${bad.status}`);

  const ret = await api(BUYER, 'POST', `/orders/${oid}/return`, { reason: 'DEFECTIVE', details: 'verify' });
  const retId = data(ret)?.id ?? data(ret)?.ID;
  ok('return request', ret.status === 201 || ret.status === 200, `status=${ret.status} id=${retId}`);

  const dup = await api(BUYER, 'POST', `/orders/${oid}/return`, { reason: 'OTHER' });
  ok('duplicate return rejected', dup.status === 400, `status=${dup.status}`);

  // buyer cannot review own return
  const selfReview = await api(BUYER, 'POST', `/returns/${retId}/review`, { action: 'APPROVE' });
  ok('buyer cannot approve own return', selfReview.status === 403, `status=${selfReview.status}`);

  const appr = await api(ADMIN, 'POST', `/returns/${retId}/review`, { action: 'APPROVE' });
  ok('seller/admin approve', appr.status === 200 || appr.status === 201, `status=${appr.status}`);
  const retRow = await one('SELECT status AS s, refund_amount_bdt AS amt, resolved_by AS rb FROM returns WHERE id = :i', { i: retId });
  ok('return APPROVED + amount', retRow?.S === 'APPROVED' && Number(retRow?.AMT) > 0, JSON.stringify(retRow));
  const ordRow = await one('SELECT status AS s FROM orders WHERE id = :o', { o: oid });
  ok('order RETURNED', ordRow?.S === 'RETURNED', ordRow?.S);
  const vstock = Number((await one('SELECT stock_qty AS s FROM product_variants WHERE id = :i', { i: globalThis.__variantId }))?.S ?? -1);
  ok('variant stock restored', vstock === globalThis.__stockBefore, `stock=${vstock} expected=${globalThis.__stockBefore}`);
  globalThis.__returnId = retId;
}

// ---------- 3. COUPONS ----------
{
  const couponCode = `VERIFY${Date.now() % 100000}`;
  const c = await api(ADMIN, 'POST', '/coupons', { code: couponCode, discountType: 'PERCENT', discountValue: 10, perUserLimit: 1, minOrderBdt: 100 });
  const cid = data(c)?.id;
  ok('coupon create', c.status === 201 || c.status === 200, `status=${c.status} id=${cid}`);

  // add a cheap item to cart and checkout with coupon
  await api(BUYER, 'POST', '/cart/items', { productId: 3, quantity: 1 });
  const co = await api(BUYER, 'POST', '/orders/checkout', { couponCode: couponCode });
  const order = data(co);
  ok('checkout w/ coupon', co.status === 201 || co.status === 200, `status=${co.status}`);
  const disc = await one('SELECT discount_bdt AS d, coupon_id AS c, total_bdt AS t FROM orders WHERE id = :o', { o: order?.id ?? order?.orderId });
  ok('discount applied', disc && Number(disc.C) === Number(cid) && Number(disc.D) > 0, JSON.stringify(disc));

  // per-user limit: second use must fail
  await api(BUYER, 'POST', '/cart/items', { productId: 3, quantity: 1 });
  const co2 = await api(BUYER, 'POST', '/orders/checkout', { couponCode: couponCode });
  ok('per-user limit enforced', co2.status === 400, `status=${co2.status} ${JSON.stringify(data(co2) ?? co2.body)?.slice(0, 120)}`);

  // disable coupon → validation fails
  await api(ADMIN, 'PUT', `/coupons/${cid}`, { isActive: false });
  await api(BUYER, 'POST', '/cart/items', { productId: 3, quantity: 1 });
  const co3 = await api(BUYER, 'POST', '/orders/checkout', { couponCode: couponCode });
  ok('inactive coupon rejected', co3.status === 400, `status=${co3.status}`);
  await api(ADMIN, 'PUT', `/coupons/${cid}`, { isActive: true });
}

// ---------- 4. FOOD ----------
{
  const menu = await api(BUYER, 'GET', '/restaurants/3/menu');
  const items = data(menu) ?? [];
  const mi = items.find((m) => Number(m.is_available) === 1) ?? items[0];
  ok('restaurant menu', items.length > 0, `${items.length} items`);

  const in2h = new Date(Date.now() + 2 * 3600e3).toISOString();
  const in10m = new Date(Date.now() + 10 * 60e3).toISOString();
  const addr = 'Verify Addr, Dhaka';

  const bad = await api(BUYER, 'POST', '/food/orders', { restaurantId: 3, items: [{ menuId: mi.id, quantity: 1 }], deliveryAddress: addr, scheduledFor: in10m });
  ok('scheduled <30min rejected', bad.status === 400, `status=${bad.status} ${JSON.stringify(bad.body)?.slice(0, 140)}`);

  const sched = await api(BUYER, 'POST', '/food/orders', { restaurantId: 3, items: [{ menuId: mi.id, quantity: 1 }], deliveryAddress: addr, scheduledFor: in2h });
  const sOrder = data(sched);
  ok('scheduled order placed', sched.status === 201 || sched.status === 200, `status=${sched.status} id=${sOrder?.id}`);
  const srow = await one('SELECT scheduled_for AS sf, status AS s FROM food_orders WHERE id = :i', { i: sOrder?.id });
  ok('scheduled_for persisted', srow?.SF != null, `sf=${srow?.SF} status=${srow?.S}`);

  // review on non-DELIVERED order must fail
  const rev = await api(BUYER, 'POST', `/food/orders/${sOrder?.id}/review`, { rating: 5, comment: 'x' });
  ok('review non-delivered rejected', rev.status === 400 || rev.status === 403 || rev.status === 404, `status=${rev.status}`);
}

// ---------- 5. RIDES ----------
{
  // register + approve driver (admin user becomes driver)
  const drv = await api(ADMIN, 'POST', '/driver/register', { vehicleType: 'MOTORBIKE', vehicleModel: 'VerifyBike', vehicleNumber: 'VERIFY-1', licenseNumber: 'LIC-1' });
  ok('driver register', drv.status === 201 || drv.status === 200 || drv.status === 409, `status=${drv.status}`);
  // approve via admin pending endpoint
  const pend = await api(ADMIN, 'GET', '/admin/pending/drivers');
  const pendList = data(pend) ?? [];
  const myDriver = pendList.find((d) => Number(d.user_id) === 1);
  if (myDriver) {
    const ap = await api(ADMIN, 'POST', `/admin/entities/drivers/${myDriver.id}/status`, { status: 'ACTIVE' });
    ok('driver approved', ap.status === 200 || ap.status === 201, `status=${ap.status} ${JSON.stringify(ap.body)?.slice(0, 120)}`);
  } else {
    const dm = await api(ADMIN, 'GET', '/driver/me');
    ok('driver approved', data(dm)?.status === 'ACTIVE', `already ${data(dm)?.status}`);
  }
  await api(ADMIN, 'POST', '/driver/online', { online: true, lat: 23.7808, lng: 90.4198 });

  const ride = await api(BUYER, 'POST', '/rides', { pickupAddress: 'Verify Pickup', dropAddress: 'Verify Drop', pickupLat: 23.78, pickupLng: 90.41, dropLat: 23.75, dropLng: 90.38 });
  const rideId = data(ride)?.id ?? data(ride)?.rideId;
  ok('ride requested', ride.status === 201 || ride.status === 200, `status=${ride.status} id=${rideId}`);

  // rating before completion must fail
  const early = await api(BUYER, 'POST', `/rides/${rideId}/rate`, { score: 5 });
  ok('rating non-completed rejected', early.status === 400, `status=${early.status}`);

  const acc = await api(ADMIN, 'POST', `/driver/rides/${rideId}/accept`);
  ok('driver accept', acc.status === 200 || acc.status === 201, `status=${acc.status} ${JSON.stringify(acc.body)?.slice(0, 120)}`);
  for (const st of ['STARTED', 'COMPLETED']) {
    const r = await api(ADMIN, 'POST', `/rides/${rideId}/status`, { status: st });
    if (r.status >= 400) ok(`ride status ${st}`, false, JSON.stringify(r.body)?.slice(0, 150));
  }
  const rr = await one('SELECT status AS s FROM rides WHERE id = :i', { i: rideId });
  ok('ride COMPLETED', rr?.S === 'COMPLETED', rr?.S);

  const rate1 = await api(BUYER, 'POST', `/rides/${rideId}/rate`, { score: 5, comment: 'good' });
  ok('rider rates driver', rate1.status === 201 || rate1.status === 200, `status=${rate1.status}`);
  const dup = await api(BUYER, 'POST', `/rides/${rideId}/rate`, { score: 4 });
  // re-rating is an idempotent UPDATE, not a duplicate row — verify row count stays 2
  const cntAfterDup = await one('SELECT COUNT(*) AS c FROM ride_ratings WHERE ride_id = :i AND rater_id = 2', { i: rideId });
  ok('duplicate rating is update not insert', Number(cntAfterDup?.C) === 1, `rater2 rows=${cntAfterDup?.C}`);
  const rate2 = await api(ADMIN, 'POST', `/rides/${rideId}/rate`, { score: 4, comment: 'ok rider' });
  ok('driver rates rider', rate2.status === 201 || rate2.status === 200, `status=${rate2.status}`);
  const cnt = await one('SELECT COUNT(*) AS c FROM ride_ratings WHERE ride_id = :i', { i: rideId });
  ok('2 rating rows', Number(cnt?.C) === 2, `count=${cnt?.C}`);
}

// ---------- 6. BUSINESS STAFF ----------
{
  // business id=1 owner=user1; staff endpoints are owner-scoped under /business/staff
  const add = await api(ADMIN, 'POST', '/business/staff', { userId: 2, staffRole: 'MANAGER' });
  ok('add staff', add.status === 201 || add.status === 200, `status=${add.status} ${JSON.stringify(add.body)?.slice(0, 120)}`);
  const me2 = await api(BUYER, 'GET', '/businesses/me');
  ok('staff sees business', data(me2)?.id === 1, `myRole=${data(me2)?.myRole} status=${me2.status}`);

  const staffList = await api(ADMIN, 'GET', '/business/staff');
  const staffRow = (data(staffList) ?? []).find((s) => Number(s.user_id) === 2);
  ok('staff listed', !!staffRow && staffRow.role === 'MANAGER', JSON.stringify(staffRow)?.slice(0, 140));

  if (staffRow) {
    // role change = upsert via POST /business/staff
    const ch = await api(ADMIN, 'POST', '/business/staff', { userId: 2, staffRole: 'STAFF' });
    ok('role change', ch.status === 201 || ch.status === 200, `status=${ch.status}`);
    const me2r = await api(BUYER, 'GET', '/businesses/me');
    ok('role reflected', data(me2r)?.myRole === 'STAFF', `myRole=${data(me2r)?.myRole}`);
    const rm = await api(ADMIN, 'POST', `/business/staff/${staffRow.id}/remove`);
    ok('staff removed', rm.status === 200 || rm.status === 201 || rm.status === 204, `status=${rm.status}`);
    const me2b = await api(BUYER, 'GET', '/businesses/me');
    ok('access revoked', data(me2b) == null, `got=${JSON.stringify(data(me2b))?.slice(0, 80)}`);
  }
}

// ---------- 7. CHAT MENTIONS ----------
{
  // find or create DM between user1 and user2
  let convs = data(await api(BUYER, 'GET', '/chat/conversations')) ?? [];
  let conv = convs.find((c) => Number(c.other_user_id) === 1 || Number(c.peer_user_id) === 1);
  if (!conv) {
    const cr = await api(BUYER, 'POST', '/chat/conversations', { type: 'DIRECT', userId: 1 });
    conv = data(cr);
  }
  const convId = conv?.id ?? conv?.conversation_id;
  ok('DM conversation', !!convId, `id=${convId}`);

  const uname2 = (await one('SELECT username AS u FROM users WHERE id = 2'))?.U;
  const msg = await api(ADMIN, 'POST', `/chat/conversations/${convId}/messages`, { msgType: 'TEXT', content: `hello @${uname2} verify mention`, clientMsgId: crypto.randomUUID() });
  ok('mention message sent', msg.status === 201 || msg.status === 200, `status=${msg.status}`);

  await new Promise((r) => setTimeout(r, 800));
  const notifs = data(await api(BUYER, 'GET', '/notifications?limit=10')) ?? [];
  const mention = notifs.find((n) => (n.type === 'CHAT_MENTION' || n.notification_type === 'CHAT_MENTION') && String(n.title ?? n.body ?? '').includes('mentioned'));
  ok('CHAT_MENTION notification', !!mention, JSON.stringify(mention)?.slice(0, 160));

  // invalid mention: @nonexistent → no crash, normal CHAT_MESSAGE notif path
  const bad = await api(ADMIN, 'POST', `/chat/conversations/${convId}/messages`, { msgType: 'TEXT', content: 'hi @nosuchuser999', clientMsgId: crypto.randomUUID() });
  ok('invalid mention tolerated', bad.status === 201 || bad.status === 200, `status=${bad.status}`);
}

// ---------- 8. CONTACT SYNC ----------
{
  const phone1 = (await one('SELECT phone AS p FROM users WHERE id = 1'))?.P;
  const res = await api(BUYER, 'POST', '/friends/contacts/sync', { contacts: [
    { phone: phone1, name: 'Admin User' },
    { phone: '+8801000000000', name: 'Nobody' },
  ] });
  const d = data(res);
  ok('sync response', res.status === 200 || res.status === 201, `status=${res.status}`);
  ok('matched count', Number(d?.matched) === 1, `matched=${d?.matched} synced=${d?.synced}`);
  const matchedUser = (d?.users ?? [])[0];
  ok('matched profile privacy-safe', matchedUser && matchedUser.id === 1 && !('phone' in matchedUser), JSON.stringify(matchedUser));
  ok('unmatched not exposed', !(d?.users ?? []).some((u) => u.id !== 1), JSON.stringify(d?.users));

  // duplicate sync idempotent
  const res2 = await api(BUYER, 'POST', '/friends/contacts/sync', { contacts: [{ phone: phone1, name: 'Admin User' }] });
  ok('resync idempotent', data(res2)?.matched === 1, `matched=${data(res2)?.matched}`);
}

await conn.close();
const fails = results.filter((r) => !r.pass);
console.log(`\n==== ${results.length - fails.length}/${results.length} checks passed ====`);
if (fails.length) { console.log('FAILURES:'); fails.forEach((f) => console.log(' -', f.name, f.extra)); process.exit(1); }

'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { localizedName } from '@/lib/text';
import { PageHeader, Badge, Empty, ErrorBox, Field, Spinner, Tabs, fmtBdt, statusTone, timeAgo } from '@/components/ui';

interface Restaurant {
  id: number; name: string; name_bn?: string | null; cuisine_type?: string | null;
  district?: string | null; upazila?: string | null; address?: string | null; phone?: string | null;
  rating_avg?: number | null; rating_count?: number; min_order_bdt?: number; delivery_fee_bdt?: number;
  is_open?: number; status: string; logo_media_id?: number | null;
}
interface MenuItem { id: number; category?: string | null; name: string; name_bn?: string | null; description?: string | null; price_bdt: number; is_available: number; is_vegetarian?: number }
interface FoodOrder {
  id: number; order_number: string; status: string; total_bdt: number; subtotal_bdt?: number;
  delivery_fee_bdt?: number; delivery_address?: string; restaurant_name?: string; customer_name?: string;
  items?: string; placed_at?: string; created_at?: string;
  scheduled_for?: string | null; rating?: number | null; review_comment?: string | null;
}

const ORDER_FLOW = ['PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED'];

type Tab = 'browse' | 'orders' | 'restaurant';

export default function FoodPage() {
  const [tab, setTab] = useState<Tab>('browse');
  const [q, setQ] = useState('');
  const [district, setDistrict] = useState('');
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<number | string | null>(null);

  const [selected, setSelected] = useState<Restaurant | null>(null);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [cart, setCart] = useState<Record<number, number>>({});
  const [deliveryAddr, setDeliveryAddr] = useState('');
  const [instructions, setInstructions] = useState('');
  const [scheduledFor, setScheduledFor] = useState('');
  const [reviewForm, setReviewForm] = useState<Record<number, { rating: number; comment: string }>>({});

  const [myOrders, setMyOrders] = useState<FoodOrder[]>([]);
  const [myRestaurant, setMyRestaurant] = useState<Restaurant | null>(null);
  const [restOrders, setRestOrders] = useState<FoodOrder[]>([]);
  const [restMenu, setRestMenu] = useState<MenuItem[]>([]);

  const [showReg, setShowReg] = useState(false);
  const [regForm, setRegForm] = useState({ name: '', nameBn: '', cuisineType: '', address: '', district: '', upazila: '', phone: '', description: '', minOrderBdt: '0', deliveryFeeBdt: '0' });
  const [showMenuForm, setShowMenuForm] = useState(false);
  const [menuForm, setMenuForm] = useState({ name: '', nameBn: '', category: 'Main', priceBdt: '', description: '', isVegetarian: false });

  const loadRestaurants = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (district) params.set('district', district);
      setRestaurants(await apiFetch<Restaurant[]>(`/restaurants?${params}`));
    } catch (e) { setError(e); }
    finally { setLoading(false); }
  }, [q, district]);

  const loadOrders = useCallback(async () => {
    try { setMyOrders(await apiFetch<FoodOrder[]>('/food/orders')); } catch (e) { setError(e); }
  }, []);

  const loadRestaurantSide = useCallback(async () => {
    try {
      const r = await apiFetch<Restaurant | null>('/restaurants/me');
      setMyRestaurant(r);
      if (r) {
        const [m, o] = await Promise.all([
          apiFetch<MenuItem[]>(`/restaurants/${r.id}/menu?all=1`),
          apiFetch<FoodOrder[]>('/restaurants/me/orders'),
        ]);
        setRestMenu(m); setRestOrders(o);
      }
    } catch (e) { setError(e); }
  }, []);

  useEffect(() => { loadRestaurants(); loadOrders(); loadRestaurantSide(); }, [loadRestaurants, loadOrders, loadRestaurantSide]);

  function switchTab(t: Tab) {
    setTab(t);
    if (t === 'orders') loadOrders();
    if (t === 'restaurant') loadRestaurantSide();
  }

  async function openRestaurant(r: Restaurant) {
    setSelected(r); setCart({});
    try { setMenu(await apiFetch<MenuItem[]>(`/restaurants/${r.id}/menu`)); }
    catch (e) { setError(e); }
  }

  const cartItems = Object.entries(cart).filter(([, qty]) => qty > 0);
  const cartTotal = cartItems.reduce((s, [mid, qty]) => {
    const m = menu.find((x) => x.id === Number(mid));
    return s + (m ? m.price_bdt * qty : 0);
  }, 0);
  const deliveryFee = selected ? Number(selected.delivery_fee_bdt ?? 0) : 0;

  async function placeOrder() {
    if (!selected || cartItems.length === 0 || !deliveryAddr.trim()) return;
    setBusy('order');
    try {
      await apiFetch('/food/orders', {
        method: 'POST',
        body: JSON.stringify({
          restaurantId: selected.id,
          items: cartItems.map(([menuId, quantity]) => ({ menuId: Number(menuId), quantity })),
          deliveryAddress: deliveryAddr,
          deliveryInstructions: instructions || undefined,
          scheduledFor: scheduledFor ? new Date(scheduledFor).toISOString() : undefined,
        }),
      });
      setSelected(null); setCart({}); setDeliveryAddr(''); setInstructions(''); setScheduledFor('');
      await loadOrders();
      setTab('orders');
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function registerRestaurant() {
    setBusy('reg');
    try {
      await apiFetch('/restaurants/register', {
        method: 'POST',
        body: JSON.stringify({
          ...regForm,
          minOrderBdt: Number(regForm.minOrderBdt) || 0,
          deliveryFeeBdt: Number(regForm.deliveryFeeBdt) || 0,
        }),
      });
      setShowReg(false); await loadRestaurantSide();
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function addMenuItem() {
    setBusy('menu');
    try {
      await apiFetch('/restaurants/me/menu', {
        method: 'POST',
        body: JSON.stringify({ ...menuForm, priceBdt: Number(menuForm.priceBdt), isVegetarian: menuForm.isVegetarian }),
      });
      setShowMenuForm(false);
      setMenuForm({ name: '', nameBn: '', category: 'Main', priceBdt: '', description: '', isVegetarian: false });
      await loadRestaurantSide();
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function toggleMenu(id: number, available: boolean) {
    try { await apiFetch(`/restaurants/me/menu/${id}/availability`, { method: 'PUT', body: JSON.stringify({ available }) }); await loadRestaurantSide(); }
    catch (e) { setError(e); }
  }

  async function submitReview(orderId: number) {
    const f = reviewForm[orderId] ?? { rating: 5, comment: '' };
    setBusy(`rev-${orderId}`);
    try {
      await apiFetch(`/food/orders/${orderId}/review`, {
        method: 'POST',
        body: JSON.stringify({ rating: f.rating, comment: f.comment || undefined }),
      });
      await loadOrders();
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function orderStatus(id: number, status: string) {
    try { await apiFetch(`/food/orders/${id}/status`, { method: 'POST', body: JSON.stringify({ status }) }); await loadRestaurantSide(); }
    catch (e) { setError(e); }
  }

  const parseItems = (items?: string) => {
    try { return items ? JSON.parse(items) as { menuId: number; name: string; price: number; qty: number }[] : []; }
    catch { return []; }
  };

  if (loading) return <Spinner />;

  return (
    <div>
      <PageHeader title={"Food & Delivery"} />
      <ErrorBox error={error} />

      <Tabs tabs={[
        { id: 'browse', label: 'Restaurants' },
        { id: 'orders', label: `My Orders (${myOrders.length})` },
        { id: 'restaurant', label: 'Restaurant Dashboard' },
      ]} active={tab} onChange={switchTab} />

      {tab === 'browse' && !selected && (
        <>
          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <input className="input" placeholder="Search restaurants or cuisine…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && loadRestaurants()} />
            <input className="input" placeholder="District" value={district} onChange={(e) => setDistrict(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && loadRestaurants()} style={{ maxWidth: 180 }} />
            <button className="btn" onClick={loadRestaurants}>Search</button>
          </div>
          {restaurants.length === 0 && <Empty>No restaurants found.</Empty>}
          <div className="grid cols-3">
            {restaurants.map((r) => (
              <div className="card" key={r.id} style={{ cursor: 'pointer' }} onClick={() => openRestaurant(r)}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                  <div>
                    <div style={{ fontWeight: 700 }}>{localizedName(r.name_bn, r.name)}</div>
                    <div className="muted" style={{ fontSize: 13 }}>{r.cuisine_type} · {r.district}{r.upazila ? `, ${r.upazila}` : ''}</div>
                  </div>
                  <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                </div>
                <div className="muted" style={{ fontSize: 13, marginTop: 8 }}>
                  ★ {r.rating_avg ? Number(r.rating_avg).toFixed(1) : '—'} ({r.rating_count ?? 0}) · min {fmtBdt(r.min_order_bdt)} · delivery {fmtBdt(r.delivery_fee_bdt)}
                </div>
                <div style={{ marginTop: 8 }}>{r.is_open ? <Badge>Open</Badge> : <Badge tone="muted">Closed</Badge>}</div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'browse' && selected && (
        <div className="food-detail">
          <div>
            <button className="btn ghost sm" onClick={() => setSelected(null)}>← All restaurants</button>
            <div className="card" style={{ marginTop: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <div>
                  <h3 style={{ margin: 0 }}>{localizedName(selected.name_bn, selected.name)}</h3>
                  <div className="muted" style={{ fontSize: 13 }}>{selected.cuisine_type} · {selected.address} {selected.district}</div>
                </div>
                <Badge tone={statusTone(selected.status)}>{selected.status}</Badge>
              </div>
            </div>
            {menu.length === 0 && <Empty>No menu items available.</Empty>}
            {Array.from(new Set(menu.map((m) => m.category || 'Other'))).map((cat) => (
              <div key={cat} style={{ marginTop: 16 }}>
                <div className="section-title">{cat}</div>
                {menu.filter((m) => (m.category || 'Other') === cat).map((m) => (
                  <div className="card list-item" key={m.id}>
                    <div className="who">
                      <div className="name">{localizedName(m.name_bn, m.name)} {m.is_vegetarian ? <Badge>veg</Badge> : null}</div>
                      {m.description && <div className="sub">{m.description}</div>}
                    </div>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <strong>{fmtBdt(m.price_bdt)}</strong>
                      <button className="btn sm secondary" onClick={() => setCart((c) => ({ ...c, [m.id]: (c[m.id] ?? 0) + 1 }))}>+ Add</button>
                      {(cart[m.id] ?? 0) > 0 && (
                        <span style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                          <button className="btn sm ghost" onClick={() => setCart((c) => ({ ...c, [m.id]: Math.max(0, (c[m.id] ?? 0) - 1) }))}>−</button>
                          {cart[m.id]}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="card" style={{ alignSelf: 'start', position: 'sticky', top: 16 }}>
            <div className="section-title">Your order</div>
            {cartItems.length === 0 && <Empty>Cart is empty.</Empty>}
            {cartItems.map(([mid, qty]) => {
              const m = menu.find((x) => x.id === Number(mid));
              if (!m) return null;
              return (
                <div className="list-item" key={mid}>
                  <div className="who"><div className="name">{localizedName(m.name_bn, m.name)}</div><div className="sub">x{qty}</div></div>
                  <strong>{fmtBdt(m.price_bdt * qty)}</strong>
                </div>
              );
            })}
            {cartItems.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div className="list-item"><span>Items</span><span>{fmtBdt(cartTotal)}</span></div>
                <div className="list-item"><span>Delivery</span><span>{fmtBdt(deliveryFee)}</span></div>
                <div className="list-item"><strong>Total</strong><strong>{fmtBdt(cartTotal + deliveryFee)}</strong></div>
                <Field label="Delivery address *"><input className="input" value={deliveryAddr} onChange={(e) => setDeliveryAddr(e.target.value)} placeholder="House, road, area" /></Field>
                <Field label="Instructions"><input className="input" value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Optional" /></Field>
                <Field label="Schedule for later (optional)"><input className="input" type="datetime-local" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} /></Field>
                {scheduledFor && <div className="muted" style={{ fontSize: 12 }}>Order will be sent to the restaurant at the scheduled time (min. 30 min ahead).</div>}
                <button className="btn block" style={{ marginTop: 10 }} disabled={busy === 'order' || !deliveryAddr.trim()} onClick={placeOrder}>
                  {busy === 'order' ? 'Placing…' : `Place order · ${fmtBdt(cartTotal + deliveryFee)}`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div className="card">
          {myOrders.length === 0 && <Empty>No food orders yet.</Empty>}
          {myOrders.map((o) => (
            <div className="card" key={o.id} style={{ marginBottom: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong>{o.order_number}</strong> <span className="muted">· {o.restaurant_name}</span>
                  <div className="muted" style={{ fontSize: 13 }}>{o.delivery_address} · {timeAgo(o.created_at)}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <strong>{fmtBdt(o.total_bdt)}</strong><br />
                  <Badge tone={statusTone(o.status)}>{o.status}</Badge>
                  {o.scheduled_for ? <div><Badge tone="warn">Scheduled</Badge></div> : null}
                </div>
              </div>
              {o.scheduled_for ? <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Scheduled for {new Date(o.scheduled_for).toLocaleString('en-BD', { timeZone: 'Asia/Dhaka' })}</div> : null}
              <div style={{ marginTop: 8, fontSize: 13 }}>
                {parseItems(o.items).map((it, i) => <div key={i}>• {it.name} x{it.qty} — {fmtBdt(it.price * it.qty)}</div>)}
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Subtotal {fmtBdt(o.subtotal_bdt)} + delivery {fmtBdt(o.delivery_fee_bdt)}</div>
              {o.status === 'DELIVERED' && !o.rating && (
                <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                  <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>Rate your order</div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <select className="input" style={{ width: 'auto' }} value={reviewForm[o.id]?.rating ?? 5}
                      onChange={(e) => setReviewForm((f) => ({ ...f, [o.id]: { rating: Number(e.target.value), comment: f[o.id]?.comment ?? '' } }))}>
                      {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}
                    </select>
                    <input className="input" style={{ flex: 1, minWidth: 140 }} placeholder="Comment (optional)"
                      value={reviewForm[o.id]?.comment ?? ''}
                      onChange={(e) => setReviewForm((f) => ({ ...f, [o.id]: { rating: f[o.id]?.rating ?? 5, comment: e.target.value } }))} />
                    <button className="btn sm secondary" disabled={busy === `rev-${o.id}`} onClick={() => submitReview(o.id)}>Submit</button>
                  </div>
                </div>
              )}
              {o.rating ? <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Your rating: {'★'.repeat(o.rating)}{o.review_comment ? ` — ${o.review_comment}` : ''}</div> : null}
            </div>
          ))}
        </div>
      )}

      {tab === 'restaurant' && (
        <div>
          {!myRestaurant ? (
            <div className="card" style={{ maxWidth: 640 }}>
              <div className="section-title">Register your restaurant</div>
              <p className="muted">Restaurants are reviewed by admins before appearing to customers.</p>
              {showReg ? (
                <div className="form-grid">
                  <div className="form-row">
                    <Field label="Name (English) *"><input className="input" value={regForm.name} onChange={(e) => setRegForm({ ...regForm, name: e.target.value })} /></Field>
                    <Field label="Name (বাংলা)"><input className="input" value={regForm.nameBn} onChange={(e) => setRegForm({ ...regForm, nameBn: e.target.value })} /></Field>
                  </div>
                  <div className="form-row">
                    <Field label="Cuisine"><input className="input" value={regForm.cuisineType} onChange={(e) => setRegForm({ ...regForm, cuisineType: e.target.value })} placeholder="e.g. Bengali, Chinese" /></Field>
                    <Field label="Phone"><input className="input" value={regForm.phone} onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })} /></Field>
                  </div>
                  <Field label="Address"><input className="input" value={regForm.address} onChange={(e) => setRegForm({ ...regForm, address: e.target.value })} /></Field>
                  <div className="form-row">
                    <Field label="District"><input className="input" value={regForm.district} onChange={(e) => setRegForm({ ...regForm, district: e.target.value })} /></Field>
                    <Field label="Upazila"><input className="input" value={regForm.upazila} onChange={(e) => setRegForm({ ...regForm, upazila: e.target.value })} /></Field>
                  </div>
                  <Field label="Description"><textarea className="input" rows={2} value={regForm.description} onChange={(e) => setRegForm({ ...regForm, description: e.target.value })} /></Field>
                  <div className="form-row">
                    <Field label="Min order (৳)"><input className="input" type="number" min={0} value={regForm.minOrderBdt} onChange={(e) => setRegForm({ ...regForm, minOrderBdt: e.target.value })} /></Field>
                    <Field label="Delivery fee (৳)"><input className="input" type="number" min={0} value={regForm.deliveryFeeBdt} onChange={(e) => setRegForm({ ...regForm, deliveryFeeBdt: e.target.value })} /></Field>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn" disabled={busy === 'reg' || !regForm.name.trim()} onClick={registerRestaurant}>Submit for review</button>
                    <button className="btn ghost" onClick={() => setShowReg(false)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <button className="btn" onClick={() => setShowReg(true)}>Register restaurant</button>
              )}
            </div>
          ) : (
            <>
              <div className="stat-grid">
                <div className="card"><div className="muted" style={{ fontSize: 12 }}>Restaurant</div><div style={{ fontWeight: 700 }}>{localizedName(myRestaurant.name_bn, myRestaurant.name)}</div><Badge tone={statusTone(myRestaurant.status)}>{myRestaurant.status}</Badge></div>
                <div className="card"><div className="muted" style={{ fontSize: 12 }}>Menu items</div><div style={{ fontSize: 24, fontWeight: 700 }}>{restMenu.length}</div></div>
                <div className="card"><div className="muted" style={{ fontSize: 12 }}>Active orders</div><div style={{ fontSize: 24, fontWeight: 700 }}>{restOrders.filter((o) => !['DELIVERED', 'CANCELLED'].includes(o.status)).length}</div></div>
              </div>
              {myRestaurant.status !== 'ACTIVE' && <div className="card" style={{ marginBottom: 14 }}><Badge tone="warn">Pending admin approval</Badge></div>}

              <div className="grid cols-2">
                <div className="card">
                  <div className="section-title">Menu</div>
                  <button className="btn sm secondary" style={{ marginBottom: 10 }} onClick={() => setShowMenuForm(!showMenuForm)}>{showMenuForm ? 'Close' : '+ Add item'}</button>
                  {showMenuForm && (
                    <div className="form-grid" style={{ marginBottom: 14, padding: 12, border: '1px solid var(--border)', borderRadius: 8 }}>
                      <div className="form-row">
                        <Field label="Name (EN) *"><input className="input" value={menuForm.name} onChange={(e) => setMenuForm({ ...menuForm, name: e.target.value })} /></Field>
                        <Field label="Name (বাংলা)"><input className="input" value={menuForm.nameBn} onChange={(e) => setMenuForm({ ...menuForm, nameBn: e.target.value })} /></Field>
                      </div>
                      <div className="form-row">
                        <Field label="Category"><input className="input" value={menuForm.category} onChange={(e) => setMenuForm({ ...menuForm, category: e.target.value })} /></Field>
                        <Field label="Price (৳) *"><input className="input" type="number" min={0} value={menuForm.priceBdt} onChange={(e) => setMenuForm({ ...menuForm, priceBdt: e.target.value })} /></Field>
                      </div>
                      <label style={{ display: 'flex', gap: 8, fontSize: 14 }}><input type="checkbox" checked={menuForm.isVegetarian} onChange={(e) => setMenuForm({ ...menuForm, isVegetarian: e.target.checked })} /> Vegetarian</label>
                      <button className="btn sm" disabled={busy === 'menu' || !menuForm.name.trim() || !Number(menuForm.priceBdt) && menuForm.priceBdt !== '0'} onClick={addMenuItem}>Add item</button>
                    </div>
                  )}
                  {restMenu.length === 0 && <Empty>No menu items.</Empty>}
                  {restMenu.map((m) => (
                    <div className="list-item" key={m.id}>
                      <div className="who">
                        <div className="name">{localizedName(m.name_bn, m.name)} {m.is_vegetarian ? <Badge>veg</Badge> : null}</div>
                        <div className="sub">{m.category} · {fmtBdt(m.price_bdt)}</div>
                      </div>
                      <button className={`btn sm ${m.is_available ? 'ghost' : ''}`} onClick={() => toggleMenu(m.id, m.is_available !== 1)}>
                        {m.is_available ? 'Available ✓' : 'Unavailable'}
                      </button>
                    </div>
                  ))}
                </div>
                <div className="card">
                  <div className="section-title">Orders</div>
                  {restOrders.length === 0 && <Empty>No orders yet.</Empty>}
                  {restOrders.map((o) => {
                    const idx = ORDER_FLOW.indexOf(o.status);
                    const next = idx >= 0 && idx < ORDER_FLOW.length - 1 ? ORDER_FLOW[idx + 1] : null;
                    return (
                      <div className="card" key={o.id} style={{ marginBottom: 10, padding: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <div><strong>{o.order_number}</strong><div className="muted" style={{ fontSize: 12 }}>{o.customer_name} · {o.delivery_address}</div></div>
                          <Badge tone={statusTone(o.status)}>{o.status}</Badge>
                        </div>
                        <div style={{ fontSize: 13, marginTop: 6 }}>
                          {parseItems(o.items).map((it, i) => <div key={i}>• {it.name} x{it.qty}</div>)}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                          <strong>{fmtBdt(o.total_bdt)}</strong>
                          {next && <button className="btn sm" onClick={() => orderStatus(o.id, next)}>Mark {next.replace(/_/g, ' ')}</button>}
                          {o.status !== 'DELIVERED' && o.status !== 'CANCELLED' && (
                            <button className="btn sm danger" onClick={() => orderStatus(o.id, 'CANCELLED')}>Cancel</button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

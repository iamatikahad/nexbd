'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { PageHeader, Badge, Empty, ErrorBox, Field, Modal, SignedImage, Spinner, Tabs, fmtBdt, statusTone, timeAgo } from '@/components/ui';

interface Category { id: number; name_en: string; name_bn: string | null }
interface Product {
  id: number; name: string; price_bdt: number; compare_at_price?: number | null;
  stock_quantity: number; rating_avg?: number | null; rating_count?: number;
  seller_name?: string; category_name?: string; status?: string; description?: string | null;
  image_ids?: string | null; image_media_id?: number | null; seller_ref?: number; seller_id?: number;
}
interface CartItem { id: number; product_id: number; quantity: number; name: string; price_bdt: number; stock_quantity: number; seller_name: string; primary_image: number | null; variant_id?: number | null; variant_name?: string | null }
interface Order { id: number; order_number: string; status: string; total_bdt: number; seller_name?: string; created_at: string }
interface OrderDetail extends Order { items?: { id: number; product_name: string; quantity: number; unit_price_bdt: number; line_total_bdt: number; variant_name?: string | null }[]; shipping_address?: string; subtotal_bdt?: number; delivery_fee_bdt?: number; discount_bdt?: number }
interface Seller { id: number; business_name: string; status: string; rating_avg?: number; rating_count?: number }
interface Review { id: number; rating: number; title?: string; comment?: string; username?: string; display_name?: string; created_at: string }
interface Variant { id: number; name: string; sku?: string | null; price_bdt: number; stock_quantity: number; is_active: number }
interface WishlistItem { id: number; product_id: number; name: string; price_bdt: number; stock_quantity: number; seller_name?: string; seller_id?: number }
interface ReturnReq { id: number; order_id: number; order_number?: string; reason: string; details?: string | null; status: string; refund_amount_bdt?: number | null; created_at: string; buyer_name?: string; seller_name?: string }
interface Coupon { id: number; code: string; description?: string | null; discount_type: string; discount_value: number; min_order_bdt?: number | null; max_uses?: number | null; used_count?: number; per_user_limit?: number; valid_from?: string | null; valid_to?: string | null; is_active: number }
interface Auction { id: number; title: string; productname: string; sellername: string; startingpricedt?: number; starting_price_bdt?: number; current_price_bdt?: number; currentpricedt?: number; endsat?: string; ends_at?: string; status: string; buy_now_price_bdt?: number }
interface Flash { id: number; productname?: string; name?: string; sale_price_bdt?: number; salepricedt?: number; price_bdt?: number; startsat?: string; endsat?: string; ends_at?: string }
interface Store { id: number; name: string; slug: string; isverified?: number; is_published?: number }
interface Dispute { id: number; order_id: number; ordernumber?: string; reason: string; status: string; resolution?: string; createdat?: string; created_at?: string }
interface MyBid { id: number; auction_id: number; amount_bdt?: number; amount?: number; is_winning?: number; iswinning?: number }

type Tab = 'shop' | 'wishlist' | 'cart' | 'orders' | 'seller' | 'deals';

export default function MarketPage() {
  const [tab, setTab] = useState<Tab>('shop');
  const [categories, setCategories] = useState<Category[]>([]);
  const [catId, setCatId] = useState<number | undefined>();
  const [q, setQ] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<number | string | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [shipAddr, setShipAddr] = useState('');
  const [coupon, setCoupon] = useState('');

  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const [wishIds, setWishIds] = useState<Set<number>>(new Set());
  const [returns, setReturns] = useState<ReturnReq[]>([]);
  const [sellerReturns, setSellerReturns] = useState<ReturnReq[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [returnForm, setReturnForm] = useState({ orderId: 0, reason: '', details: '' });
  const [couponForm, setCouponForm] = useState({ code: '', discountType: 'PERCENT', discountValue: '', minOrderBdt: '', maxUses: '', perUserLimit: '1', validFrom: '', validTo: '', description: '' });
  const [showCouponForm, setShowCouponForm] = useState(false);
  const [variantFor, setVariantFor] = useState<number | null>(null);
  const [productVariants, setProductVariants] = useState<Record<number, Variant[]>>({});
  const [variantForm, setVariantForm] = useState({ name: '', sku: '', priceBdt: '', stockQty: '0' });

  const [seller, setSeller] = useState<Seller | null>(null);
  const [myProducts, setMyProducts] = useState<Product[]>([]);
  const [sellerOrders, setSellerOrders] = useState<Order[]>([]);

  // deals state
  const [auctions, setAuctions] = useState<Auction[]>([]);
  const [flash, setFlash] = useState<Flash[]>([]);
  const [store, setStore] = useState<Store | null>(null);
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [myBids, setMyBids] = useState<MyBid[]>([]);
  const [dealTab, setDealTab] = useState('Auctions');
  const [bidAmt, setBidAmt] = useState<Record<number, string>>({});
  const [showAuctionForm, setShowAuctionForm] = useState(false);
  const [auctionForm, setAuctionForm] = useState({ productId: '', title: '', startPrice: '', endDate: '' });
  const [showFlashForm, setShowFlashForm] = useState(false);
  const [flashForm, setFlashForm] = useState({ productId: '', salePrice: '', startDate: '', endDate: '' });
  const [showStoreForm, setShowStoreForm] = useState(false);
  const [storeFormData, setStoreFormData] = useState({ name: '', slug: '', description: '' });
  const [showDisputeForm, setShowDisputeForm] = useState(false);
  const [disputeFormData, setDisputeFormData] = useState({ orderId: '', reason: '' });

  // product detail
  const [viewId, setViewId] = useState<number | null>(null);
  const [viewProduct, setViewProduct] = useState<Product | null>(null);
  const [viewVariants, setViewVariants] = useState<Variant[]>([]);
  const [selectedVariant, setSelectedVariant] = useState<number | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewForm, setReviewForm] = useState({ rating: 5, title: '', comment: '' });
  const [qty, setQty] = useState(1);

  // new product / seller forms
  const [showSellerForm, setShowSellerForm] = useState(false);
  const [sellerForm, setSellerForm] = useState({ businessName: '', description: '' });
  const [showProductForm, setShowProductForm] = useState(false);
  const [productForm, setProductForm] = useState({ categoryId: 0, name: '', description: '', priceBdt: '', stockQuantity: '10', sku: '' });

  const loadShop = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (catId) params.set('categoryId', String(catId));
      params.set('limit', '30');
      const res = await apiFetch<{ items: Product[]; total: number }>(`/products/search?${params}`);
      setProducts(res.items); setTotal(res.total);
    } catch (e) { setError(e); }
    finally { setLoading(false); }
  }, [q, catId]);

  const loadCart = useCallback(async () => {
    try { setCart(await apiFetch<CartItem[]>('/cart')); } catch (e) { setError(e); }
  }, []);

  const loadOrders = useCallback(async () => {
    try { setOrders(await apiFetch<Order[]>('/orders')); } catch (e) { setError(e); }
  }, []);

  const loadSeller = useCallback(async () => {
    try {
      const s = await apiFetch<Seller | null>('/sellers/me');
      setSeller(s);
      if (s) {
        const [prods, sorders, sret, cpn] = await Promise.all([
          apiFetch<Product[]>('/products/mine'),
          apiFetch<Order[]>('/seller/orders'),
          apiFetch<ReturnReq[]>('/seller/returns').catch(() => [] as ReturnReq[]),
          apiFetch<Coupon[]>('/coupons').catch(() => [] as Coupon[]),
        ]);
        setMyProducts(prods); setSellerOrders(sorders); setSellerReturns(sret); setCoupons(cpn);
      }
    } catch (e) { setError(e); }
  }, []);

  const loadWishlist = useCallback(async () => {
    try {
      const items = await apiFetch<WishlistItem[]>('/wishlist');
      setWishlist(items);
      setWishIds(new Set(items.map((i) => i.product_id)));
    } catch (e) { setError(e); }
  }, []);

  const loadReturns = useCallback(async () => {
    try { setReturns(await apiFetch<ReturnReq[]>('/returns/mine')); } catch (e) { setError(e); }
  }, []);

  const loadDeals = useCallback(async () => {
    try {
      const [a, f, s, d, b] = await Promise.all([
        apiFetch<Auction[]>('/auctions?status=ACTIVE').catch(() => [] as Auction[]),
        apiFetch<Flash[]>('/flash-sales').catch(() => [] as Flash[]),
        apiFetch<Store | null>('/storefront/me').catch(() => null),
        apiFetch<Dispute[]>('/disputes/mine').catch(() => [] as Dispute[]),
        apiFetch<MyBid[]>('/auctions/me/bids').catch(() => [] as MyBid[]),
      ]);
      setAuctions(a); setFlash(f); setStore(s); setDisputes(d); setMyBids(b);
    } catch (e) { setError(e); }
  }, []);

  useEffect(() => {
    apiFetch<Category[]>('/categories').then(setCategories).catch(() => {});
    loadShop(); loadCart(); loadOrders(); loadSeller(); loadWishlist(); loadReturns();
  }, [loadShop, loadCart, loadOrders, loadSeller, loadWishlist, loadReturns]);

  function switchTab(t: Tab) {
    setTab(t);
    if (t === 'cart') loadCart();
    if (t === 'orders') { loadOrders(); loadReturns(); }
    if (t === 'wishlist') loadWishlist();
    if (t === 'seller') loadSeller();
    if (t === 'deals') loadDeals();
  }

  async function toggleWishlist(productId: number) {
    try {
      const res = await apiFetch<{ inWishlist: boolean }>('/wishlist/' + productId, { method: 'POST' });
      setWishIds((prev) => {
        const next = new Set(prev);
        if (res.inWishlist) next.add(productId); else next.delete(productId);
        return next;
      });
      if (tab === 'wishlist') loadWishlist();
    } catch (e) { setError(e); }
  }

  async function addToCart(productId: number, variantId?: number | null) {
    setBusy(productId);
    try { await apiFetch('/cart/items', { method: 'POST', body: JSON.stringify({ productId, quantity: qty, variantId: variantId ?? undefined }) }); await loadCart(); }
    catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function cartQty(item: CartItem, delta: number) {
    const nq = item.quantity + delta;
    if (nq < 1) { await apiFetch(`/cart/items/${item.id}`, { method: 'DELETE' }); }
    else { await apiFetch(`/cart/items/${item.id}`, { method: 'PUT', body: JSON.stringify({ quantity: nq }) }); }
    await loadCart();
  }

  async function clearCart() {
    try { await apiFetch('/cart', { method: 'DELETE' }); await loadCart(); } catch (e) { setError(e); }
  }

  async function checkout() {
    setBusy('checkout');
    try {
      const order = await apiFetch<OrderDetail>('/orders/checkout', {
        method: 'POST',
        body: JSON.stringify({ shippingAddress: shipAddr || undefined, couponCode: coupon || undefined }),
      });
      setDetail(order); setShipAddr(''); setCoupon(''); await loadCart(); await loadOrders(); setTab('orders');
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function openOrder(id: number) {
    try { setDetail(await apiFetch<OrderDetail>(`/orders/${id}`)); } catch (e) { setError(e); }
  }

  async function sellerStatus(orderId: number, status: string) {
    try { await apiFetch(`/orders/${orderId}/status`, { method: 'POST', body: JSON.stringify({ status }) }); await loadSeller(); }
    catch (e) { setError(e); }
  }

  async function registerSeller() {
    setBusy('seller');
    try { await apiFetch('/sellers/register', { method: 'POST', body: JSON.stringify(sellerForm) }); setShowSellerForm(false); await loadSeller(); }
    catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function createProduct() {
    setBusy('product');
    try {
      await apiFetch('/products', {
        method: 'POST',
        body: JSON.stringify({
          ...productForm,
          categoryId: productForm.categoryId || categories[0]?.id,
          priceBdt: Number(productForm.priceBdt),
          stockQuantity: Number(productForm.stockQuantity) || 0,
          sku: productForm.sku || undefined,
          description: productForm.description || undefined,
        }),
      });
      setShowProductForm(false); setProductForm({ categoryId: 0, name: '', description: '', priceBdt: '', stockQuantity: '10', sku: '' });
      await loadSeller();
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function setProductStatus(id: number, status: string) {
    try { await apiFetch(`/products/${id}`, { method: 'PUT', body: JSON.stringify({ status }) }); await loadSeller(); }
    catch (e) { setError(e); }
  }

  async function openProduct(id: number) {
    setViewId(id);
    setSelectedVariant(null);
    try {
      const [p, rv, vr] = await Promise.all([
        apiFetch<Product>(`/products/${id}`),
        apiFetch<Review[]>(`/products/${id}/reviews`),
        apiFetch<Variant[]>(`/products/${id}/variants`).catch(() => [] as Variant[]),
      ]);
      setViewProduct(p); setReviews(rv); setViewVariants(vr.filter((v) => v.is_active));
    } catch (e) { setError(e); }
  }

  async function requestReturn(orderId: number) {
    setBusy('return');
    try {
      await apiFetch(`/orders/${orderId}/return`, {
        method: 'POST',
        body: JSON.stringify({ reason: returnForm.reason, details: returnForm.details || undefined }),
      });
      setReturnForm({ orderId: 0, reason: '', details: '' });
      await loadReturns();
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function reviewReturn(id: number, action: 'APPROVE' | 'REJECT') {
    setBusy(`ret-${id}`);
    try { await apiFetch(`/returns/${id}/review`, { method: 'POST', body: JSON.stringify({ action }) }); await loadSeller(); }
    catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function saveCoupon() {
    setBusy('coupon');
    try {
      const body = {
        code: couponForm.code, description: couponForm.description || undefined,
        discountType: couponForm.discountType, discountValue: Number(couponForm.discountValue),
        minOrderBdt: couponForm.minOrderBdt ? Number(couponForm.minOrderBdt) : undefined,
        maxUses: couponForm.maxUses ? Number(couponForm.maxUses) : undefined,
        perUserLimit: Number(couponForm.perUserLimit) || 1,
        validFrom: couponForm.validFrom || undefined, validTo: couponForm.validTo || undefined,
      };
      await apiFetch('/coupons', { method: 'POST', body: JSON.stringify(body) });
      setShowCouponForm(false);
      setCouponForm({ code: '', discountType: 'PERCENT', discountValue: '', minOrderBdt: '', maxUses: '', perUserLimit: '1', validFrom: '', validTo: '', description: '' });
      await loadSeller();
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function toggleCoupon(id: number, isActive: boolean) {
    try { await apiFetch(`/coupons/${id}`, { method: 'PUT', body: JSON.stringify({ isActive }) }); await loadSeller(); }
    catch (e) { setError(e); }
  }

  async function loadVariants(productId: number) {
    try {
      const vs = await apiFetch<Variant[]>(`/products/${productId}/variants`);
      setProductVariants((prev) => ({ ...prev, [productId]: vs }));
    } catch (e) { setError(e); }
  }

  function toggleVariantPanel(productId: number) {
    if (variantFor === productId) { setVariantFor(null); return; }
    setVariantFor(productId); setVariantForm({ name: '', sku: '', priceBdt: '', stockQty: '0' });
    if (!productVariants[productId]) loadVariants(productId);
  }

  async function addVariant(productId: number) {
    setBusy(`var-${productId}`);
    try {
      await apiFetch(`/products/${productId}/variants`, {
        method: 'POST',
        body: JSON.stringify({
          name: variantForm.name,
          sku: variantForm.sku || undefined,
          priceBdt: variantForm.priceBdt ? Number(variantForm.priceBdt) : undefined,
          stockQty: Number(variantForm.stockQty) || 0,
        }),
      });
      setVariantForm({ name: '', sku: '', priceBdt: '', stockQty: '0' });
      await loadVariants(productId);
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  async function updateVariant(productId: number, variantId: number, patch: { stockQty?: number; isActive?: boolean; priceBdt?: number }) {
    try {
      await apiFetch(`/products/${productId}/variants/${variantId}`, { method: 'PUT', body: JSON.stringify(patch) });
      await loadVariants(productId);
    } catch (e) { setError(e); }
  }

  async function submitReview() {
    if (!viewId) return;
    setBusy('review');
    try {
      await apiFetch(`/products/${viewId}/reviews`, { method: 'POST', body: JSON.stringify(reviewForm) });
      setReviewForm({ rating: 5, title: '', comment: '' });
      setReviews(await apiFetch<Review[]>(`/products/${viewId}/reviews`));
      openProduct(viewId);
    } catch (e) { setError(e); }
    finally { setBusy(null); }
  }

  // Deals functions
  const n = (...vals: unknown[]) => { for (const v of vals) if (v != null) return Number(v); return 0; };
  const curBid = (a: Auction) => n(a.current_price_bdt, a.currentpricedt, a.starting_price_bdt, a.startingpricedt);
  const aEnd = (a: Auction) => a.ends_at ?? a.endsat;
  const fName = (f: Flash) => f.productname ?? f.name ?? 'Flash item';
  const fPrice = (f: Flash) => n(f.sale_price_bdt, f.salepricedt, f.price_bdt);
  const fEnd = (f: Flash) => f.ends_at ?? f.endsat;
  const dWhen = (d: Dispute) => d.createdat ?? d.created_at;

  async function placeBid(a: Auction) {
    const amt = +(bidAmt[a.id] || '');
    if (!amt) { setError(new Error('Enter bid amount')); return; }
    try { await apiFetch(`/auctions/${a.id}/bids`, { method: 'POST', body: JSON.stringify({ amountBdt: amt }) }); await loadDeals(); }
    catch (e) { setError(e); }
  }

  async function createAuction() {
    try {
      await apiFetch('/auctions', { method: 'POST', body: JSON.stringify({ productId: +auctionForm.productId, title: auctionForm.title || undefined, startingPriceBdt: +auctionForm.startPrice, startsAt: new Date().toISOString(), endsAt: new Date(auctionForm.endDate).toISOString() }) });
      setShowAuctionForm(false); setAuctionForm({ productId: '', title: '', startPrice: '', endDate: '' }); await loadDeals();
    } catch (e) { setError(e); }
  }

  async function createFlash() {
    try {
      await apiFetch('/flash-sales', { method: 'POST', body: JSON.stringify({ productId: +flashForm.productId, salePriceBdt: +flashForm.salePrice, startsAt: new Date(flashForm.startDate || Date.now()).toISOString(), endsAt: new Date(flashForm.endDate).toISOString() }) });
      setShowFlashForm(false); setFlashForm({ productId: '', salePrice: '', startDate: '', endDate: '' }); await loadDeals();
    } catch (e) { setError(e); }
  }

  async function saveStore() {
    try {
      await apiFetch('/storefront', { method: 'POST', body: JSON.stringify({ name: storeFormData.name, slug: storeFormData.slug, description: storeFormData.description || undefined }) });
      setShowStoreForm(false); setStoreFormData({ name: '', slug: '', description: '' }); await loadDeals();
    } catch (e) { setError(e); }
  }

  async function createDispute() {
    try {
      await apiFetch(`/orders/${disputeFormData.orderId}/dispute`, { method: 'POST', body: JSON.stringify({ reason: disputeFormData.reason }) });
      setShowDisputeForm(false); setDisputeFormData({ orderId: '', reason: '' }); await loadDeals();
    } catch (e) { setError(e); }
  }

  const cartTotal = cart.reduce((s, i) => s + i.price_bdt * i.quantity, 0);
  const firstImageId = (p: Product) => {
    const ids = p.image_ids?.split(',').filter(Boolean) ?? (p.image_media_id ? [String(p.image_media_id)] : []);
    return ids[0] ?? null;
  };

  if (loading && tab === 'shop') return <div><PageHeader title={"Marketplace"} /><Spinner /></div>;

  return (
    <div>
      <PageHeader title={"Marketplace"} />
      <ErrorBox error={error} />

      <Tabs tabs={[
        { id: 'shop', label: 'Shop' },
        { id: 'wishlist', label: `Wishlist (${wishlist.length})` },
        { id: 'cart', label: `Cart (${cart.length})` },
        { id: 'orders', label: `Orders (${orders.length})` },
        { id: 'deals', label: 'Deals' },
        { id: 'seller', label: 'Seller Dashboard' },
      ]} active={tab} onChange={switchTab} />

      {tab === 'shop' && (
        <div className="market-shop">
          <div className="card" style={{ alignSelf: 'start' }}>
            <div className="section-title">Categories</div>
            <div className="list-item" style={{ cursor: 'pointer' }} role="button" tabIndex={0}
              onClick={() => setCatId(undefined)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setCatId(undefined); } }}>
              <span>All products {!catId && <Badge>✓</Badge>}</span>
            </div>
            {categories.map((c) => (
              <div className="list-item" key={c.id} style={{ cursor: 'pointer' }} role="button" tabIndex={0}
                onClick={() => setCatId(c.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setCatId(c.id); } }}>
                <span>{c.name_en}</span>
                {catId === c.id && <Badge>✓</Badge>}
              </div>
            ))}
          </div>
          <div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <input className="input" placeholder="Search products…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && loadShop()} />
              <button className="btn" onClick={loadShop}>Search</button>
            </div>
            <div className="muted" style={{ marginBottom: 10 }}>{total} product{total === 1 ? '' : 's'} found</div>
            {products.length === 0 && <Empty>No products found.</Empty>}
            <div className="product-grid">
              {products.map((p) => {
                const imgId = firstImageId(p);
                return (
                  <div className="card product-card" key={p.id}>
                    {imgId ? <SignedImage media={imgId} alt="" style={{ width: '100%', height: 140, objectFit: 'cover', borderRadius: 8 }} /> : <div style={{ height: 140, background: 'var(--brand-light)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--brand-dark)', fontWeight: 700 }}>{p.name.slice(0, 2)}</div>}
                    <div style={{ fontWeight: 600 }}>{p.name}</div>
                    <div className="muted" style={{ fontSize: 12 }}>{p.seller_name} {p.category_name ? `· ${p.category_name}` : ''}</div>
                    <div className="price">{fmtBdt(p.price_bdt)} {p.compare_at_price ? <span className="muted" style={{ textDecoration: 'line-through', fontWeight: 400, fontSize: 13 }}>{fmtBdt(p.compare_at_price)}</span> : null}</div>
                    <div className="muted" style={{ fontSize: 12 }}>★ {p.rating_avg ? Number(p.rating_avg).toFixed(1) : '—'} ({p.rating_count ?? 0}) · stock {p.stock_quantity}</div>
                    <div className="actions">
                      <button className="btn sm" onClick={() => openProduct(p.id)}>View</button>
                      <button className="btn sm secondary" disabled={busy === p.id || p.stock_quantity < 1} onClick={() => { openProduct(p.id); }}>Add to cart</button>
                      <button className="btn sm ghost" title={wishIds.has(p.id) ? 'Remove from wishlist' : 'Save to wishlist'} onClick={() => toggleWishlist(p.id)}>{wishIds.has(p.id) ? '♥' : '♡'}</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'wishlist' && (
        <div className="card">
          <div className="section-title">My wishlist</div>
          {wishlist.length === 0 && <Empty>No saved products yet. Tap ♡ on any product to save it here.</Empty>}
          <div className="product-grid">
            {wishlist.map((p) => (
              <div className="card product-card" key={p.id}>
                <div style={{ fontWeight: 600 }}>{p.name}</div>
                <div className="muted" style={{ fontSize: 12 }}>{p.seller_name}</div>
                <div className="price">{fmtBdt(p.price_bdt)}</div>
                <div className="muted" style={{ fontSize: 12 }}>stock {p.stock_quantity}</div>
                <div className="actions">
                  <button className="btn sm" onClick={() => openProduct(p.product_id)}>View</button>
                  <button className="btn sm ghost" onClick={() => toggleWishlist(p.product_id)}>Remove</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'cart' && (
        <div className="card">
          {cart.length === 0 && <Empty>Your cart is empty. <a href="#" onClick={(e) => { e.preventDefault(); setTab('shop'); }}>Browse the shop</a></Empty>}
          {cart.map((i) => (
            <div className="list-item" key={i.id}>
              <div className="who">
                <div className="name">{i.name}{i.variant_name ? <span className="muted" style={{ fontWeight: 400 }}> · {i.variant_name}</span> : null}</div>
                <div className="sub">{i.seller_name} · {fmtBdt(i.price_bdt)} each</div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button className="btn sm ghost" aria-label="Decrease quantity" onClick={() => cartQty(i, -1)}>−</button>
                <span aria-live="polite">{i.quantity}</span>
                <button className="btn sm ghost" aria-label="Increase quantity" onClick={() => cartQty(i, 1)}>+</button>
                <strong>{fmtBdt(i.price_bdt * i.quantity)}</strong>
              </div>
            </div>
          ))}
          {cart.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <div className="form-row">
                <Field label="Shipping address (optional)"><input className="input" value={shipAddr} onChange={(e) => setShipAddr(e.target.value)} placeholder="House, road, area, district" /></Field>
                <Field label="Coupon code (optional)"><input className="input" value={coupon} onChange={(e) => setCoupon(e.target.value)} /></Field>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
                <div><span className="muted">Subtotal: </span><strong>{fmtBdt(cartTotal)}</strong> <span className="muted">+ ৳60 delivery</span></div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn ghost" onClick={clearCart}>Clear</button>
                  <button className="btn" disabled={busy === 'checkout'} onClick={checkout}>{busy === 'checkout' ? 'Placing…' : 'Checkout'}</button>
                </div>
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Orders contain items from a single seller. You'll pay via bKash/Nagad/Rocket after ordering.</div>
            </div>
          )}
        </div>
      )}

      {tab === 'orders' && (
        <div className="grid cols-2">
          <div className="card">
            <div className="section-title">My orders</div>
            {orders.length === 0 && <Empty>No orders yet.</Empty>}
            {orders.map((o) => (
              <div className="list-item" key={o.id} style={{ cursor: 'pointer' }} role="button" tabIndex={0}
                onClick={() => openOrder(o.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openOrder(o.id); } }}>
                <div className="who">
                  <div className="name">{o.order_number}</div>
                  <div className="sub">{o.seller_name} · {timeAgo(o.created_at)}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div>{fmtBdt(o.total_bdt)}</div>
                  <Badge tone={statusTone(o.status)}>{o.status}</Badge>
                </div>
              </div>
            ))}
          </div>
          <div className="card">
            <div className="section-title">Order detail</div>
            {!detail && <Empty>Select an order.</Empty>}
            {detail && (
              <div>
                <div className="list-item"><div className="who"><div className="name">{detail.order_number}</div><div className="sub">{detail.seller_name} · {detail.shipping_address}</div></div><Badge tone={statusTone(detail.status)}>{detail.status}</Badge></div>
                {(detail.items ?? []).map((it) => (
                  <div className="list-item" key={it.id}>
                    <div className="who"><div className="name">{it.product_name}</div><div className="sub">x{it.quantity} @ {fmtBdt(it.unit_price_bdt)}</div></div>
                    <div>{fmtBdt(it.line_total_bdt)}</div>
                  </div>
                ))}
                <hr className="divider" />
                <div className="list-item"><span>Subtotal</span><span>{fmtBdt(detail.subtotal_bdt)}</span></div>
                <div className="list-item"><span>Delivery</span><span>{fmtBdt(detail.delivery_fee_bdt)}</span></div>
                {(detail.discount_bdt ?? 0) > 0 && <div className="list-item"><span>Discount</span><span>−{fmtBdt(detail.discount_bdt)}</span></div>}
                <div className="list-item"><strong>Total</strong><strong>{fmtBdt(detail.total_bdt)}</strong></div>
                {detail.status === 'DELIVERED' && (
                  <div style={{ marginTop: 12 }}>
                    <div className="section-title" style={{ fontSize: 14 }}>Request a return</div>
                    <div className="form-grid">
                      <Field label="Reason">
                        <select className="input" value={returnForm.orderId === detail.id ? returnForm.reason : ''}
                          onChange={(e) => setReturnForm({ orderId: detail.id, reason: e.target.value, details: returnForm.orderId === detail.id ? returnForm.details : '' })}>
                          <option value="">Select a reason…</option>
                          <option value="CHANGE_OF_MIND">Change of mind</option>
                          <option value="DEFECTIVE">Defective / damaged</option>
                          <option value="WRONG_ITEM">Wrong item sent</option>
                          <option value="NOT_AS_DESCRIBED">Not as described</option>
                          <option value="LATE_DELIVERY">Late delivery</option>
                          <option value="OTHER">Other</option>
                        </select>
                      </Field>
                      <Field label="Details (optional)"><input className="input" value={returnForm.orderId === detail.id ? returnForm.details : ''} onChange={(e) => setReturnForm({ ...returnForm, orderId: detail.id, details: e.target.value })} /></Field>
                      <button className="btn sm secondary" disabled={busy === 'return' || (returnForm.orderId === detail.id && returnForm.reason.trim().length < 3)} onClick={() => requestReturn(detail.id)}>Submit return request</button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="card">
            <div className="section-title">Return requests</div>
            {returns.length === 0 && <Empty>No return requests.</Empty>}
            {returns.map((r) => (
              <div className="list-item" key={r.id}>
                <div className="who">
                  <div className="name">{r.order_number ?? `Order #${r.order_id}`}</div>
                  <div className="sub">{r.reason} · {timeAgo(r.created_at)}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  {r.refund_amount_bdt ? <div>{fmtBdt(r.refund_amount_bdt)}</div> : null}
                  <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'seller' && (
        <div>
          {!seller ? (
            <div className="card" style={{ maxWidth: 560 }}>
              <div className="section-title">Become a seller</div>
              <p className="muted">Register a shop to list products. Your seller account is reviewed by admins before products go live.</p>
              {showSellerForm ? (
                <div className="form-grid">
                  <Field label="Business name"><input className="input" value={sellerForm.businessName} onChange={(e) => setSellerForm({ ...sellerForm, businessName: e.target.value })} /></Field>
                  <Field label="Description"><textarea className="input" rows={3} value={sellerForm.description} onChange={(e) => setSellerForm({ ...sellerForm, description: e.target.value })} /></Field>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn" disabled={busy === 'seller' || sellerForm.businessName.trim().length < 2} onClick={registerSeller}>Register</button>
                    <button className="btn ghost" onClick={() => setShowSellerForm(false)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <button className="btn" onClick={() => setShowSellerForm(true)}>Register as seller</button>
              )}
            </div>
          ) : (
            <>
              <div className="stat-grid">
                <div className="card"><div className="muted" style={{ fontSize: 12 }}>Shop</div><div style={{ fontWeight: 700 }}>{seller.business_name}</div><Badge tone={statusTone(seller.status)}>{seller.status}</Badge></div>
                <div className="card"><div className="muted" style={{ fontSize: 12 }}>Products</div><div style={{ fontSize: 24, fontWeight: 700 }}>{myProducts.length}</div></div>
                <div className="card"><div className="muted" style={{ fontSize: 12 }}>Open orders</div><div style={{ fontSize: 24, fontWeight: 700 }}>{sellerOrders.filter((o) => !['DELIVERED', 'CANCELLED', 'REFUNDED'].includes(o.status)).length}</div></div>
              </div>
              {seller.status !== 'ACTIVE' && <div className="card" style={{ marginBottom: 14 }}><Badge tone="warn">Pending admin approval</Badge> <span className="muted">Products can be drafted now but only appear in the shop after your seller account is activated.</span></div>}

              <div className="grid cols-2">
                <div className="card">
                  <div className="section-title">My products</div>
                  <button className="btn sm secondary" style={{ marginBottom: 10 }} onClick={() => setShowProductForm(!showProductForm)}>{showProductForm ? 'Close' : '+ Add product'}</button>
                  {showProductForm && (
                    <div className="form-grid" style={{ marginBottom: 14, padding: 12, border: '1px solid var(--border)', borderRadius: 8 }}>
                      <Field label="Name"><input className="input" value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} /></Field>
                      <div className="form-row">
                        <Field label="Category">
                          <select className="input" value={productForm.categoryId} onChange={(e) => setProductForm({ ...productForm, categoryId: Number(e.target.value) })}>
                            <option value={0}>Select…</option>
                            {categories.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}
                          </select>
                        </Field>
                        <Field label="Price (৳)"><input className="input" type="number" min={0} value={productForm.priceBdt} onChange={(e) => setProductForm({ ...productForm, priceBdt: e.target.value })} /></Field>
                      </div>
                      <div className="form-row">
                        <Field label="Stock"><input className="input" type="number" min={0} value={productForm.stockQuantity} onChange={(e) => setProductForm({ ...productForm, stockQuantity: e.target.value })} /></Field>
                        <Field label="SKU (optional)"><input className="input" value={productForm.sku} onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })} /></Field>
                      </div>
                      <Field label="Description"><textarea className="input" rows={2} value={productForm.description} onChange={(e) => setProductForm({ ...productForm, description: e.target.value })} /></Field>
                      <button className="btn sm" disabled={busy === 'product' || productForm.name.trim().length < 2 || !Number(productForm.priceBdt) && productForm.priceBdt !== '0'} onClick={createProduct}>Create product</button>
                    </div>
                  )}
                  {myProducts.length === 0 && !showProductForm && <Empty>No products yet.</Empty>}
                  {myProducts.map((p) => (
                    <div key={p.id}>
                      <div className="list-item">
                        <div className="who">
                          <div className="name">{p.name}</div>
                          <div className="sub">{fmtBdt(p.price_bdt)} · stock {p.stock_quantity} · ★{p.rating_avg ? Number(p.rating_avg).toFixed(1) : '—'}</div>
                        </div>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <Badge tone={statusTone(p.status)}>{p.status}</Badge>
                          <button className="btn sm ghost" onClick={() => toggleVariantPanel(p.id)}>{variantFor === p.id ? 'Hide' : 'Variants'}</button>
                          {p.status === 'DRAFT' && <button className="btn sm" onClick={() => setProductStatus(p.id, 'ACTIVE')}>Activate</button>}
                          {p.status === 'ACTIVE' && <button className="btn sm ghost" onClick={() => setProductStatus(p.id, 'PAUSED')}>Pause</button>}
                          {p.status === 'PAUSED' && <button className="btn sm" onClick={() => setProductStatus(p.id, 'ACTIVE')}>Resume</button>}
                        </div>
                      </div>
                      {variantFor === p.id && (
                        <div style={{ padding: '8px 12px 12px', borderLeft: '3px solid var(--brand)', margin: '0 8px 8px' }}>
                          {(productVariants[p.id] ?? []).map((v) => (
                            <div className="list-item" key={v.id} style={{ padding: '6px 0' }}>
                              <div className="who">
                                <div className="name">{v.name} <span className="muted" style={{ fontSize: 12 }}>{v.sku ?? ''}</span></div>
                                <div className="sub">{fmtBdt(v.price_bdt)} · stock {v.stock_quantity}</div>
                              </div>
                              <div style={{ display: 'flex', gap: 6 }}>
                                <button className="btn sm ghost" onClick={() => updateVariant(p.id, v.id, { isActive: !v.is_active })}>{v.is_active ? 'Disable' : 'Enable'}</button>
                              </div>
                            </div>
                          ))}
                          <div className="form-row" style={{ marginTop: 6 }}>
                            <input className="input" placeholder="Variant name (e.g. Red / 500ml)" value={variantForm.name} onChange={(e) => setVariantForm({ ...variantForm, name: e.target.value })} />
                            <input className="input" placeholder="SKU" value={variantForm.sku} onChange={(e) => setVariantForm({ ...variantForm, sku: e.target.value })} />
                            <input className="input" type="number" placeholder="Price ৳" value={variantForm.priceBdt} onChange={(e) => setVariantForm({ ...variantForm, priceBdt: e.target.value })} />
                            <input className="input" type="number" placeholder="Stock" value={variantForm.stockQty} onChange={(e) => setVariantForm({ ...variantForm, stockQty: e.target.value })} />
                            <button className="btn sm" disabled={busy === `var-${p.id}` || variantForm.name.trim().length < 1} onClick={() => addVariant(p.id)}>Add</button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <div className="card">
                  <div className="section-title">Seller orders</div>
                  {sellerOrders.length === 0 && <Empty>No orders yet.</Empty>}
                  {sellerOrders.map((o) => (
                    <div className="list-item" key={o.id}>
                      <div className="who">
                        <div className="name">{o.order_number}</div>
                        <div className="sub">{(o as { buyer_name?: string }).buyer_name ?? ''} · {timeAgo(o.created_at)}</div>
                      </div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <strong>{fmtBdt(o.total_bdt)}</strong>
                        <Badge tone={statusTone(o.status)}>{o.status}</Badge>
                        {o.status === 'PENDING' && <button className="btn sm" onClick={() => sellerStatus(o.id, 'CONFIRMED')}>Confirm</button>}
                        {o.status === 'CONFIRMED' && <button className="btn sm" onClick={() => sellerStatus(o.id, 'SHIPPED')}>Ship</button>}
                        {o.status === 'SHIPPED' && <button className="btn sm" onClick={() => sellerStatus(o.id, 'DELIVERED')}>Delivered</button>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid cols-2" style={{ marginTop: 14 }}>
                <div className="card">
                  <div className="section-title">Return requests</div>
                  {sellerReturns.length === 0 && <Empty>No return requests.</Empty>}
                  {sellerReturns.map((r) => (
                    <div className="list-item" key={r.id}>
                      <div className="who">
                        <div className="name">{r.order_number ?? `Order #${r.order_id}`}</div>
                        <div className="sub">{r.buyer_name ?? 'Buyer'} · {r.reason}{r.details ? ` — ${r.details}` : ''}</div>
                      </div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                        {r.status === 'REQUESTED' && (
                          <>
                            <button className="btn sm" disabled={busy === `ret-${r.id}`} onClick={() => reviewReturn(r.id, 'APPROVE')}>Approve</button>
                            <button className="btn sm ghost" disabled={busy === `ret-${r.id}`} onClick={() => reviewReturn(r.id, 'REJECT')}>Reject</button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="card">
                  <div className="section-title">Coupons</div>
                  <button className="btn sm secondary" style={{ marginBottom: 10 }} onClick={() => setShowCouponForm(!showCouponForm)}>{showCouponForm ? 'Close' : '+ New coupon'}</button>
                  {showCouponForm && (
                    <div className="form-grid" style={{ marginBottom: 14, padding: 12, border: '1px solid var(--border)', borderRadius: 8 }}>
                      <div className="form-row">
                        <Field label="Code"><input className="input" value={couponForm.code} onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })} placeholder="SAVE10" /></Field>
                        <Field label="Type">
                          <select className="input" value={couponForm.discountType} onChange={(e) => setCouponForm({ ...couponForm, discountType: e.target.value })}>
                            <option value="PERCENT">Percent %</option>
                            <option value="FIXED">Fixed ৳</option>
                          </select>
                        </Field>
                      </div>
                      <div className="form-row">
                        <Field label={couponForm.discountType === 'PERCENT' ? 'Percent (1-100)' : 'Amount (৳)'}><input className="input" type="number" min={0} value={couponForm.discountValue} onChange={(e) => setCouponForm({ ...couponForm, discountValue: e.target.value })} /></Field>
                        <Field label="Min order (৳, optional)"><input className="input" type="number" min={0} value={couponForm.minOrderBdt} onChange={(e) => setCouponForm({ ...couponForm, minOrderBdt: e.target.value })} /></Field>
                      </div>
                      <div className="form-row">
                        <Field label="Max uses (optional)"><input className="input" type="number" min={1} value={couponForm.maxUses} onChange={(e) => setCouponForm({ ...couponForm, maxUses: e.target.value })} /></Field>
                        <Field label="Per user limit"><input className="input" type="number" min={1} value={couponForm.perUserLimit} onChange={(e) => setCouponForm({ ...couponForm, perUserLimit: e.target.value })} /></Field>
                      </div>
                      <div className="form-row">
                        <Field label="Valid from"><input className="input" type="date" value={couponForm.validFrom} onChange={(e) => setCouponForm({ ...couponForm, validFrom: e.target.value })} /></Field>
                        <Field label="Valid to"><input className="input" type="date" value={couponForm.validTo} onChange={(e) => setCouponForm({ ...couponForm, validTo: e.target.value })} /></Field>
                      </div>
                      <Field label="Description (optional)"><input className="input" value={couponForm.description} onChange={(e) => setCouponForm({ ...couponForm, description: e.target.value })} /></Field>
                      <button className="btn sm" disabled={busy === 'coupon' || couponForm.code.trim().length < 3 || !Number(couponForm.discountValue)} onClick={saveCoupon}>Create coupon</button>
                    </div>
                  )}
                  {coupons.length === 0 && !showCouponForm && <Empty>No coupons yet.</Empty>}
                  {coupons.map((c) => (
                    <div className="list-item" key={c.id}>
                      <div className="who">
                        <div className="name">{c.code} <Badge tone={c.is_active ? 'ok' : 'muted'}>{c.is_active ? 'Active' : 'Inactive'}</Badge></div>
                        <div className="sub">
                          {c.discount_type === 'PERCENT' ? `${c.discount_value}%` : `৳${c.discount_value}`} off
                          {c.min_order_bdt ? ` · min ৳${c.min_order_bdt}` : ''}
                          {c.max_uses ? ` · ${c.used_count ?? 0}/${c.max_uses} used` : ''}
                          {c.valid_to ? ` · till ${String(c.valid_to).slice(0, 10)}` : ''}
                        </div>
                      </div>
                      <button className="btn sm ghost" onClick={() => toggleCoupon(c.id, !c.is_active)}>{c.is_active ? 'Disable' : 'Enable'}</button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'deals' && (
        <div>
          <div className="card" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div className="section-title">Deals & Auctions</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn sm" onClick={() => setShowAuctionForm(true)}>+ Auction</button>
                <button className="btn sm" onClick={() => setShowFlashForm(true)}>+ Flash Sale</button>
                <button className="btn sm" onClick={() => setShowStoreForm(true)}>{store ? 'Edit Store' : '+ Store'}</button>
                <button className="btn sm" onClick={() => setShowDisputeForm(true)}>+ Dispute</button>
              </div>
            </div>
            {store && <div className="card" style={{ padding: 12, marginBottom: 12 }}><Badge tone="ok">Your store</Badge> <strong>{store.name}</strong> <code>/{store.slug}</code></div>}
            <Tabs tabs={[
              { id: 'Auctions', label: 'Auctions' },
              { id: 'Flash Sales', label: 'Flash Sales' },
              { id: 'Disputes', label: 'Disputes' },
              { id: 'My Bids', label: 'My Bids' },
            ]} active={dealTab} onChange={setDealTab} />
          </div>

          {dealTab === 'Auctions' && (
            <div className="grid-2" style={{ marginTop: 12 }}>
              {auctions.length === 0 ? <Empty>No active auctions</Empty> : auctions.map((a) => (
                <div key={a.id} className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><strong>{a.title || a.productname}</strong><Badge tone="warn">{a.status}</Badge></div>
                  <div className="muted" style={{ fontSize: 13 }}>{a.sellername} · ends {aEnd(a) ? new Date(aEnd(a)!).toLocaleString() : '—'}</div>
                  <div style={{ margin: '6px 0' }}><strong>{fmtBdt(curBid(a))}</strong><span className="muted" style={{ fontSize: 12 }}> current bid{a.buy_now_price_bdt ? ` · buy now ${fmtBdt(a.buy_now_price_bdt)}` : ''}</span></div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="input" type="number" placeholder="Bid ৳" value={bidAmt[a.id] ?? ''} onChange={(e) => setBidAmt({ ...bidAmt, [a.id]: e.target.value })} style={{ width: 110 }} />
                    <button className="btn primary sm" onClick={() => placeBid(a)}>Bid</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {dealTab === 'Flash Sales' && (
            <div className="grid-2" style={{ marginTop: 12 }}>
              {flash.length === 0 ? <Empty>No active flash sales</Empty> : flash.map((f, i) => (
                <div key={i} className="card">
                  <strong>{fName(f)}</strong>
                  <div><span style={{ color: 'red', fontWeight: 700 }}>{fmtBdt(fPrice(f))}</span></div>
                  <div className="muted" style={{ fontSize: 12 }}>Ends {fEnd(f) ? new Date(fEnd(f)!).toLocaleString() : '—'}</div>
                </div>
              ))}
            </div>
          )}

          {dealTab === 'Disputes' && (
            <div className="card" style={{ marginTop: 12 }}>
              {disputes.length === 0 ? <Empty>No disputes</Empty> : disputes.map((d) => (
                <div key={d.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><strong>Order #{d.ordernumber ?? d.order_id}</strong><Badge tone={d.status === 'RESOLVED' ? 'ok' : 'warn'}>{d.status}</Badge></div>
                  <div className="muted" style={{ fontSize: 13 }}>{d.reason}{d.resolution ? ` · resolved: ${d.resolution}` : ''}</div>
                  <div className="muted" style={{ fontSize: 12 }}>{dWhen(d) ? new Date(dWhen(d)!).toLocaleDateString() : ''}</div>
                </div>
              ))}
            </div>
          )}

          {dealTab === 'My Bids' && (
            <div className="card" style={{ marginTop: 12 }}>
              {myBids.length === 0 ? <Empty>No bids yet</Empty> : myBids.map((b) => (
                <div key={b.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                  <span>Auction #{b.auction_id}</span><span>{fmtBdt(n(b.amount_bdt, b.amount))} {(b.is_winning ?? b.iswinning) ? <Badge tone="ok">winning</Badge> : <Badge tone="muted">outbid</Badge>}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* product detail modal */}
      <Modal open={!!viewId && !!viewProduct} onClose={() => setViewId(null)} title={viewProduct?.name} wide>
        {viewProduct && (
          <>
            {(() => { const imgId = firstImageId(viewProduct); return imgId ? <SignedImage media={imgId} alt="" style={{ width: '100%', borderRadius: 8, marginBottom: 10 }} /> : null; })()}
            <div className="muted" style={{ marginBottom: 8 }}>{viewProduct.seller_name} · {viewProduct.category_name}</div>
            {viewVariants.length > 0 ? (
              <div style={{ marginBottom: 8 }}>
                <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Options</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {viewVariants.map((v) => (
                    <button key={v.id} className={`btn sm ${selectedVariant === v.id ? '' : 'secondary'}`}
                      onClick={() => setSelectedVariant(selectedVariant === v.id ? null : v.id)}>
                      {v.name} · {fmtBdt(v.price_bdt)}{v.stock_quantity < 1 ? ' (out)' : ''}
                    </button>
                  ))}
                </div>
                {selectedVariant != null && (() => {
                  const v = viewVariants.find((x) => x.id === selectedVariant);
                  return v ? <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>SKU {v.sku ?? '—'} · stock {v.stock_quantity}</div> : null;
                })()}
              </div>
            ) : null}
            <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--brand-dark)' }}>
              {fmtBdt(viewVariants.find((v) => v.id === selectedVariant)?.price_bdt ?? viewProduct.price_bdt)}
            </div>
            <p style={{ whiteSpace: 'pre-wrap' }}>{viewProduct.description || 'No description.'}</p>
            <div className="muted" style={{ fontSize: 13, marginBottom: 12 }}>★ {viewProduct.rating_avg ? Number(viewProduct.rating_avg).toFixed(1) : '—'} ({viewProduct.rating_count ?? 0} reviews) · stock {viewProduct.stock_quantity}</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 16 }}>
              <input className="input" type="number" min={1} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value)))} style={{ width: 80 }} />
              <button className="btn" disabled={busy === viewProduct.id} onClick={() => addToCart(viewProduct.id, selectedVariant).then(() => setViewId(null))}>Add to cart</button>
              <button className="btn secondary" onClick={() => toggleWishlist(viewProduct.id)}>{wishIds.has(viewProduct.id) ? '♥ Saved' : '♡ Wishlist'}</button>
            </div>
            <hr className="divider" />
            <div className="section-title">Reviews</div>
            {reviews.map((r) => (
              <div className="list-item" key={r.id}>
                <div className="who">
                  <div className="name">{'★'.repeat(r.rating)} <span className="muted" style={{ fontSize: 12 }}>{r.display_name || r.username} · {timeAgo(r.created_at)}</span></div>
                  {r.title && <div style={{ fontWeight: 600 }}>{r.title}</div>}
                  {r.comment && <div className="sub">{r.comment}</div>}
                </div>
              </div>
            ))}
            {reviews.length === 0 && <Empty>No reviews yet.</Empty>}
            <div className="form-grid" style={{ marginTop: 10 }}>
              <div className="form-row">
                <Field label="Rating">
                  <select className="input" value={reviewForm.rating} onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}>
                    {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}
                  </select>
                </Field>
                <Field label="Title (optional)"><input className="input" value={reviewForm.title} onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })} /></Field>
              </div>
              <Field label="Comment"><textarea className="input" rows={2} value={reviewForm.comment} onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })} /></Field>
              <button className="btn sm" disabled={busy === 'review'} onClick={submitReview}>Submit review</button>
            </div>
          </>
        )}
      </Modal>

      {/* Deals modals */}
      <Modal open={showAuctionForm} onClose={() => setShowAuctionForm(false)} title="Create auction">
        <Field label="Product ID"><input className="input" type="number" value={auctionForm.productId} onChange={(e) => setAuctionForm({ ...auctionForm, productId: e.target.value })} placeholder="From your seller products" /></Field>
        <Field label="Title (optional)"><input className="input" value={auctionForm.title} onChange={(e) => setAuctionForm({ ...auctionForm, title: e.target.value })} /></Field>
        <Field label="Starting price (৳)"><input className="input" type="number" value={auctionForm.startPrice} onChange={(e) => setAuctionForm({ ...auctionForm, startPrice: e.target.value })} /></Field>
        <Field label="Ends at"><input className="input" type="datetime-local" value={auctionForm.endDate} onChange={(e) => setAuctionForm({ ...auctionForm, endDate: e.target.value })} /></Field>
        <button className="btn primary" onClick={createAuction}>Create</button>
      </Modal>

      <Modal open={showFlashForm} onClose={() => setShowFlashForm(false)} title="Create flash sale">
        <Field label="Product ID"><input className="input" type="number" value={flashForm.productId} onChange={(e) => setFlashForm({ ...flashForm, productId: e.target.value })} /></Field>
        <Field label="Sale price (৳)"><input className="input" type="number" value={flashForm.salePrice} onChange={(e) => setFlashForm({ ...flashForm, salePrice: e.target.value })} /></Field>
        <Field label="Starts at"><input className="input" type="datetime-local" value={flashForm.startDate} onChange={(e) => setFlashForm({ ...flashForm, startDate: e.target.value })} /></Field>
        <Field label="Ends at"><input className="input" type="datetime-local" value={flashForm.endDate} onChange={(e) => setFlashForm({ ...flashForm, endDate: e.target.value })} /></Field>
        <button className="btn primary" onClick={createFlash}>Create</button>
      </Modal>

      <Modal open={showStoreForm} onClose={() => setShowStoreForm(false)} title="Storefront">
        <Field label="Store name"><input className="input" value={storeFormData.name} onChange={(e) => setStoreFormData({ ...storeFormData, name: e.target.value })} /></Field>
        <Field label="Slug"><input className="input" value={storeFormData.slug} onChange={(e) => setStoreFormData({ ...storeFormData, slug: e.target.value })} placeholder="my-shop" /></Field>
        <Field label="Description"><input className="input" value={storeFormData.description} onChange={(e) => setStoreFormData({ ...storeFormData, description: e.target.value })} /></Field>
        <button className="btn primary" onClick={saveStore}>Save</button>
      </Modal>

      <Modal open={showDisputeForm} onClose={() => setShowDisputeForm(false)} title="Open dispute">
        <Field label="Order ID"><input className="input" type="number" value={disputeFormData.orderId} onChange={(e) => setDisputeFormData({ ...disputeFormData, orderId: e.target.value })} /></Field>
        <Field label="Reason"><textarea className="input" value={disputeFormData.reason} onChange={(e) => setDisputeFormData({ ...disputeFormData, reason: e.target.value })} rows={3} /></Field>
        <button className="btn primary" onClick={createDispute}>Submit</button>
      </Modal>
    </div>
  );
}

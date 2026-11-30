import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import {
  CartItemDto,
  CheckoutDto,
  CreateProductDto,
  CreateReviewDto,
  CreateSellerDto,
  UpdateProductDto,
} from './dto/commerce.dto';

@Injectable()
export class MarketplaceService {
  constructor(private readonly oracle: OracleService) {}

  // ---------- categories ----------
  async listCategories() {
    return this.oracle.query(
      `SELECT id, parent_id, name_en, name_bn, slug, icon, sort_order
       FROM product_categories WHERE is_active = 1 ORDER BY sort_order, name_en`,
    );
  }

  // ---------- sellers ----------
  async registerSeller(me: AuthUser, dto: CreateSellerDto) {
    const existing = await this.oracle.query<{ id: number; status: string }>(
      `SELECT id, status FROM sellers WHERE user_id = :u AND deleted_at IS NULL`,
      { u: me.id },
    );
    if (existing[0]) return existing[0];

    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO sellers (id, user_id, business_name, description, logo_media_id, status, created_at, updated_at)
         VALUES (sellers_seq.NEXTVAL, :u, :name, :descr, :logo, 'PENDING', SYSTIMESTAMP, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          u: me.id, name: dto.businessName, descr: dto.description ?? null,
          logo: dto.logoMediaId ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id, status: 'PENDING' };
  }

  async mySeller(me: AuthUser) {
    const rows = await this.oracle.query(
      `SELECT * FROM sellers WHERE user_id = :u AND deleted_at IS NULL`,
      { u: me.id },
    );
    return rows[0] ?? null;
  }

  async getSeller(sellerId: number) {
    const rows = await this.oracle.query(
      `SELECT s.*, u.username AS owner_username, u.display_name AS owner_name
       FROM sellers s JOIN users u ON u.id = s.user_id
       WHERE s.id = :id AND s.deleted_at IS NULL`,
      { id: sellerId },
    );
    if (!rows[0]) throw new NotFoundException('Seller not found');
    return rows[0];
  }

  async listSellers(status?: string) {
    return this.oracle.query(
      `SELECT s.id, s.business_name, s.description, s.status, s.rating_avg, s.rating_count,
              s.logo_media_id, s.created_at, u.username AS owner_username, u.display_name AS owner_name
       FROM sellers s JOIN users u ON u.id = s.user_id
       WHERE s.deleted_at IS NULL ${status ? 'AND s.status = :status' : ''}
       ORDER BY s.rating_avg DESC, s.id DESC FETCH FIRST 100 ROWS ONLY`,
      status ? { status } : {},
    );
  }

  // ---------- products ----------
  async createProduct(me: AuthUser, dto: CreateProductDto) {
    const seller = await this.requireActiveSeller(me.id);
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO products (id, seller_id, category_id, name, description, price_bdt,
           compare_at_price, stock_quantity, sku, status, created_at, updated_at)
         VALUES (products_seq.NEXTVAL, :sid, :cat, :name, :descr, :price,
           :compare, :stock, :sku, 'DRAFT', SYSTIMESTAMP, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          sid: seller.id, cat: dto.categoryId, name: dto.name, descr: dto.description ?? null,
          price: dto.priceBdt, compare: dto.compareAtPrice ?? null,
          stock: dto.stockQuantity ?? 0, sku: dto.sku ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      const pid = r.outBinds.newId as number;
      for (const [i, mid] of (dto.imageMediaIds ?? []).entries()) {
        await conn.execute(
          `INSERT INTO product_images (id, product_id, media_id, position, is_primary, created_at)
           VALUES (product_images_seq.NEXTVAL, :pid, :mid, :pos, :prim, SYSTIMESTAMP)`,
          { pid, mid, pos: i, prim: i === 0 ? 1 : 0 },
        );
      }
      return pid;
    });
    return this.getProduct(id);
  }

  async updateProduct(me: AuthUser, productId: number, dto: UpdateProductDto) {
    const seller = await this.requireActiveSeller(me.id);
    const product = await this.getProductRow(productId);
    if (product.seller_id !== seller.id) throw new ForbiddenException('Not your product');

    const fields: string[] = [];
    const binds: Record<string, unknown> = { id: productId };
    const map: Record<string, string> = {
      categoryId: 'category_id', name: 'name', description: 'description',
      priceBdt: 'price_bdt', compareAtPrice: 'compare_at_price',
      stockQuantity: 'stock_quantity', sku: 'sku', status: 'status',
    };
    for (const [k, col] of Object.entries(map)) {
      const v = (dto as Record<string, unknown>)[k];
      if (v !== undefined) { fields.push(`${col} = :${k}`); binds[k] = v; }
    }
    if (!fields.length) return this.getProduct(productId);
    fields.push('updated_at = SYSTIMESTAMP');
    await this.oracle.execute(`UPDATE products SET ${fields.join(', ')} WHERE id = :id`, binds);
    return this.getProduct(productId);
  }

  async getProduct(productId: number) {
    const rows = await this.oracle.query(
      `SELECT p.*, s.business_name AS seller_name, s.id AS seller_ref, s.status AS seller_status,
              c.name_en AS category_name, c.name_bn AS category_name_bn,
              (SELECT LISTAGG(pi.media_id, ',') WITHIN GROUP (ORDER BY pi.position)
               FROM product_images pi WHERE pi.product_id = p.id) AS image_ids
       FROM products p
       JOIN sellers s ON s.id = p.seller_id
       LEFT JOIN product_categories c ON c.id = p.category_id
       WHERE p.id = :id AND p.deleted_at IS NULL`,
      { id: productId },
    );
    if (!rows[0]) throw new NotFoundException('Product not found');
    const variants = await this.listVariants(productId);
    return { ...rows[0], variants } as Record<string, any>;
  }

  private async getProductRow(id: number) {
    const rows = await this.oracle.query<{ id: number; seller_id: number }>(
      `SELECT id, seller_id FROM products WHERE id = :id AND deleted_at IS NULL`,
      { id },
    );
    if (!rows[0]) throw new NotFoundException('Product not found');
    return rows[0];
  }

  async searchProducts(q?: string, categoryId?: number, minPrice?: number, maxPrice?: number, limit = 20, offset = 0) {
    const lim = Math.min(Math.max(limit, 1), 50);
    const off = Math.max(offset, 0);
    const conds: string[] = [`p.status = 'ACTIVE'`, `p.deleted_at IS NULL`, `s.status = 'ACTIVE'`];
    const binds: Record<string, unknown> = { lim, off };
    if (q) { conds.push(`UPPER(p.name) LIKE UPPER(:q)`); binds.q = `%${q}%`; }
    if (categoryId) { conds.push(`p.category_id = :cat`); binds.cat = categoryId; }
    if (minPrice != null) { conds.push(`p.price_bdt >= :minP`); binds.minP = minPrice; }
    if (maxPrice != null) { conds.push(`p.price_bdt <= :maxP`); binds.maxP = maxPrice; }

    const rows = await this.oracle.query(
      `SELECT p.id, p.name, p.price_bdt, p.compare_at_price, p.stock_quantity, p.rating_avg, p.rating_count,
              p.sku, s.business_name AS seller_name, c.name_en AS category_name,
              (SELECT LISTAGG(pi.media_id, ',') WITHIN GROUP (ORDER BY pi.position)
               FROM product_images pi WHERE pi.product_id = p.id) AS image_ids
       FROM products p JOIN sellers s ON s.id = p.seller_id
       LEFT JOIN product_categories c ON c.id = p.category_id
       WHERE ${conds.join(' AND ')}
       ORDER BY p.id DESC OFFSET :off ROWS FETCH NEXT :lim ROWS ONLY`,
      binds,
    );
    const countBinds: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(binds)) {
      if (k !== 'lim' && k !== 'off' && v !== undefined) countBinds[k] = v;
    }
    const countRows = await this.oracle.query<{ c: number }>(
      `SELECT COUNT(*) AS c FROM products p JOIN sellers s ON s.id = p.seller_id
       WHERE ${conds.join(' AND ')}`,
      countBinds,
    );
    return { items: rows, total: countRows[0].c, limit: lim, offset: off };
  }

  async myProducts(me: AuthUser) {
    const seller = await this.mySeller(me);
    if (!seller) return [];
    return this.oracle.query(
      `SELECT p.*, (SELECT LISTAGG(pi.media_id, ',') WITHIN GROUP (ORDER BY pi.position)
         FROM product_images pi WHERE pi.product_id = p.id) AS image_ids
       FROM products p WHERE p.seller_id = :sid AND p.deleted_at IS NULL
       ORDER BY p.id DESC`,
      { sid: (seller as { id: number }).id },
    );
  }

  // ---------- cart ----------
  async getCart(me: AuthUser) {
    return this.oracle.query(
      `SELECT ci.id, ci.product_id, ci.variant_id, ci.quantity, ci.updated_at,
              p.name, p.price_bdt, p.stock_quantity, p.status,
              v.name AS variant_name, v.price_bdt AS variant_price_bdt, v.stock_qty AS variant_stock_qty,
              s.business_name AS seller_name,
              (SELECT pi.media_id FROM product_images pi WHERE pi.product_id = p.id
               AND pi.is_primary = 1 FETCH FIRST 1 ROWS ONLY) AS primary_image
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id AND p.deleted_at IS NULL
       JOIN sellers s ON s.id = p.seller_id
       LEFT JOIN product_variants v ON v.id = ci.variant_id
       WHERE ci.user_id = :u ORDER BY ci.id DESC`,
      { u: me.id },
    );
  }

  /** Resolve purchasable price/stock for a product + optional variant. */
  private async resolvePurchasable(productId: number, variantId?: number | null) {
    const p = await this.getProduct(productId);
    if (p.status !== 'ACTIVE') throw new BadRequestException('Product not available');
    if (!variantId) {
      return {
        productId, variantId: null, variantName: null,
        price: Number(p.price_bdt), stock: Number(p.stock_quantity),
        sellerId: Number(p.seller_ref), name: String(p.name),
      };
    }
    const v = await this.oracle.query<{
      id: number; name: string; price_bdt: number | null; stock_qty: number; is_active: number;
    }>(
      `SELECT id, name, price_bdt, stock_qty, is_active FROM product_variants
       WHERE id = :vid AND product_id = :pid`,
      { vid: variantId, pid: productId },
    );
    if (!v[0] || Number(v[0].is_active) !== 1) {
      throw new BadRequestException('Variant not available');
    }
    return {
      productId, variantId, variantName: String(v[0].name),
      price: v[0].price_bdt != null ? Number(v[0].price_bdt) : Number(p.price_bdt),
      stock: Number(v[0].stock_qty),
      sellerId: Number(p.seller_ref), name: String(p.name),
    };
  }

  async addToCart(me: AuthUser, dto: CartItemDto) {
    const item = await this.resolvePurchasable(dto.productId, dto.variantId ?? null);
    const existing = await this.oracle.query<{ quantity: number }>(
      `SELECT quantity FROM cart_items
       WHERE user_id = :u AND product_id = :pid AND NVL(variant_id, 0) = NVL(:vid, 0)`,
      { u: me.id, pid: dto.productId, vid: dto.variantId ?? null },
    );
    const inCart = Number(existing[0]?.quantity ?? 0);
    if (item.stock < inCart + dto.quantity) {
      throw new BadRequestException(`Only ${item.stock} in stock`);
    }
    await this.oracle.execute(
      `MERGE INTO cart_items ci
       USING (SELECT :u AS user_id, :pid AS product_id, :vid AS variant_id FROM dual) s
       ON (ci.user_id = s.user_id AND ci.product_id = s.product_id
           AND NVL(ci.variant_id, 0) = NVL(s.variant_id, 0))
       WHEN MATCHED THEN UPDATE SET ci.quantity = ci.quantity + :qty, ci.updated_at = SYSTIMESTAMP
       WHEN NOT MATCHED THEN INSERT (id, user_id, product_id, variant_id, quantity, created_at, updated_at)
            VALUES (cart_items_seq.NEXTVAL, :u, :pid, :vid, :qty, SYSTIMESTAMP, SYSTIMESTAMP)`,
      { u: me.id, pid: dto.productId, vid: dto.variantId ?? null, qty: dto.quantity },
    );
    return this.getCart(me);
  }

  async updateCartItem(me: AuthUser, cartItemId: number, quantity: number) {
    if (quantity <= 0) {
      await this.oracle.execute(
        `DELETE FROM cart_items WHERE id = :id AND user_id = :u`,
        { id: cartItemId, u: me.id },
      );
      return this.getCart(me);
    }
    await this.oracle.execute(
      `UPDATE cart_items SET quantity = :qty, updated_at = SYSTIMESTAMP WHERE id = :id AND user_id = :u`,
      { qty: quantity, id: cartItemId, u: me.id },
    );
    return this.getCart(me);
  }

  async removeCartItem(me: AuthUser, cartItemId: number) {
    await this.oracle.execute(
      `DELETE FROM cart_items WHERE id = :id AND user_id = :u`,
      { id: cartItemId, u: me.id },
    );
    return this.getCart(me);
  }

  async clearCart(me: AuthUser) {
    await this.oracle.execute(`DELETE FROM cart_items WHERE user_id = :u`, { u: me.id });
    return { cleared: true };
  }

  // ---------- orders ----------
  async checkout(me: AuthUser, dto: CheckoutDto) {
    // Resolve items: explicit list or saved cart
    let items: {
      productId: number; variantId: number | null; variantName: string | null;
      quantity: number; price: number; name: string; sellerId: number;
    }[] = [];
    if (dto.items?.length) {
      for (const it of dto.items) {
        const p = await this.resolvePurchasable(it.productId, it.variantId ?? null);
        if (p.stock < it.quantity) {
          throw new BadRequestException(`Only ${p.stock} in stock for ${p.name}${p.variantName ? ` (${p.variantName})` : ''}`);
        }
        items.push({
          productId: it.productId, variantId: p.variantId, variantName: p.variantName,
          quantity: it.quantity, price: p.price, name: p.name, sellerId: p.sellerId,
        });
      }
    } else {
      const cart = await this.getCart(me);
      for (const row of cart as Record<string, any>[]) {
        const variantId = row.variant_id != null ? Number(row.variant_id) : null;
        const p = await this.resolvePurchasable(Number(row.product_id), variantId);
        const qty = Number(row.quantity);
        if (p.stock < qty) {
          throw new BadRequestException(`Only ${p.stock} in stock for ${p.name}${p.variantName ? ` (${p.variantName})` : ''}`);
        }
        items.push({
          productId: Number(row.product_id), variantId: p.variantId, variantName: p.variantName,
          quantity: qty, price: p.price, name: p.name, sellerId: p.sellerId,
        });
      }
    }
    if (!items.length) throw new BadRequestException('Cart is empty');

    // Single-seller orders only for now (marketplace standard: one seller per order)
    const sellerIds = [...new Set(items.map((i) => i.sellerId))];
    if (sellerIds.length > 1) {
      throw new BadRequestException('Cart contains items from multiple sellers. Checkout per seller.');
    }
    const sellerId = dto.sellerId ?? sellerIds[0];

    // Coupon
    let discount = 0;
    let couponId: number | null = null;
    if (dto.couponCode) {
      const c = await this.validateCoupon(dto.couponCode, me.id, items.reduce((s, i) => s + i.price * i.quantity, 0), sellerId);
      discount = c.discount;
      couponId = c.id;
    }

    const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
    const deliveryFee = 60; // flat dev fee; configurable later
    const total = Math.max(0, subtotal - discount) + deliveryFee;
    const orderNumber = `NBX-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`;

    const orderId = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO orders (id, order_number, buyer_id, seller_id, status, subtotal_bdt,
           discount_bdt, delivery_fee_bdt, total_bdt, shipping_address, coupon_id, created_at, updated_at)
         VALUES (orders_seq.NEXTVAL, :num, :buyer, :seller, 'PENDING', :sub, :disc, :fee, :total,
           :addr, :coupon, SYSTIMESTAMP, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          num: orderNumber, buyer: me.id, seller: sellerId, sub: subtotal, disc: discount,
          fee: deliveryFee, total, addr: dto.shippingAddress ?? null, coupon: couponId,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      const oid = r.outBinds.newId as number;
      for (const it of items) {
        await conn.execute(
          `INSERT INTO order_items (id, order_id, product_id, variant_id, variant_name, product_name, unit_price_bdt, quantity, line_total_bdt, created_at)
           VALUES (order_items_seq.NEXTVAL, :oid, :pid, :vid, :vname, :name, :price, :qty, :line, SYSTIMESTAMP)`,
          { oid, pid: it.productId, vid: it.variantId, vname: it.variantName, name: it.name, price: it.price, qty: it.quantity, line: it.price * it.quantity },
        );
        // decrement stock — variant stock when a variant was purchased
        if (it.variantId) {
          await conn.execute(
            `UPDATE product_variants SET stock_qty = GREATEST(stock_qty - :qty, 0)
             WHERE id = :vid`,
            { qty: it.quantity, vid: it.variantId },
          );
        } else {
          await conn.execute(
            `UPDATE products SET stock_quantity = GREATEST(stock_quantity - :qty, 0), updated_at = SYSTIMESTAMP
             WHERE id = :pid`,
            { qty: it.quantity, pid: it.productId },
          );
        }
      }
      await conn.execute(
        `INSERT INTO order_status_history (id, order_id, status, note, changed_by, created_at)
         VALUES (order_status_history_seq.NEXTVAL, :oid, 'PENDING', 'Order placed', :usr, SYSTIMESTAMP)`,
        { oid, usr: me.id },
      );
      if (couponId) {
        await conn.execute(
          `UPDATE coupons SET used_count = used_count + 1 WHERE id = :cid`,
          { cid: couponId },
        );
      }
      if (!dto.items?.length) {
        await conn.execute(`DELETE FROM cart_items WHERE user_id = :u`, { u: me.id });
      }
      return oid;
    });

    const order = await this.getOrder(orderId, me.id);
    return order;
  }

  async listMyOrders(me: AuthUser, status?: string) {
    return this.oracle.query(
      `SELECT o.*, s.business_name AS seller_name
       FROM orders o LEFT JOIN sellers s ON s.id = o.seller_id
       WHERE o.buyer_id = :u ${status ? 'AND o.status = :status' : ''}
       ORDER BY o.id DESC FETCH FIRST 100 ROWS ONLY`,
      status ? { u: me.id, status } : { u: me.id },
    );
  }

  async getOrder(orderId: number, viewerId: number) {
    const rows = await this.oracle.query(
      `SELECT o.*, s.business_name AS seller_name, u.username AS buyer_username, u.display_name AS buyer_name
       FROM orders o
       LEFT JOIN sellers s ON s.id = o.seller_id
       JOIN users u ON u.id = o.buyer_id
       WHERE o.id = :id`,
      { id: orderId },
    );
    const order = rows[0] as Record<string, unknown> | undefined;
    if (!order) throw new NotFoundException('Order not found');
    // authorization: buyer, seller owner, or admin handled at controller via roles
    const items = await this.oracle.query(
      `SELECT * FROM order_items WHERE order_id = :id`,
      { id: orderId },
    );
    const history = await this.oracle.query(
      `SELECT * FROM order_status_history WHERE order_id = :id ORDER BY id`,
      { id: orderId },
    );
    return { ...order, items, history, viewerId };
  }

  async sellerOrders(me: AuthUser, status?: string) {
    const seller = await this.mySeller(me);
    if (!seller) return [];
    return this.oracle.query(
      `SELECT o.*, u.display_name AS buyer_name, u.username AS buyer_username
       FROM orders o JOIN users u ON u.id = o.buyer_id
       WHERE o.seller_id = :sid ${status ? 'AND o.status = :status' : ''}
       ORDER BY o.id DESC FETCH FIRST 200 ROWS ONLY`,
      status ? { sid: (seller as { id: number }).id, status } : { sid: (seller as { id: number }).id },
    );
  }

  async updateOrderStatus(me: AuthUser, orderId: number, status: string, note?: string) {
    const seller = await this.mySeller(me);
    const order = await this.oracle.query<{ id: number; seller_id: number; status: string }>(
      `SELECT id, seller_id, status FROM orders WHERE id = :id`,
      { id: orderId },
    );
    if (!order[0]) throw new NotFoundException('Order not found');
    const isAdmin = me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
    if (!isAdmin && (!seller || order[0].seller_id !== (seller as { id: number }).id)) {
      throw new ForbiddenException('Not your order');
    }
    const allowed = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'];
    if (!allowed.includes(status)) throw new BadRequestException('Invalid status');

    const tsCol = status === 'DELIVERED' ? 'delivered_at' : status === 'CANCELLED' ? 'cancelled_at' : null;
    await this.oracle.transaction(async (conn) => {
      await conn.execute(
        `UPDATE orders SET status = :status, updated_at = SYSTIMESTAMP
         ${tsCol ? `, ${tsCol} = SYSTIMESTAMP` : ''} WHERE id = :id`,
        { status, id: orderId },
      );
      await conn.execute(
        `INSERT INTO order_status_history (id, order_id, status, note, changed_by, created_at)
         VALUES (order_status_history_seq.NEXTVAL, :oid, :status, :note, :usr, SYSTIMESTAMP)`,
        { oid: orderId, status, note: note ?? null, usr: me.id },
      );
    });
    return this.getOrder(orderId, me.id);
  }

  // ---------- coupons ----------
  async validateCoupon(code: string, userId: number, orderTotal: number, sellerId: number) {
    const rows = await this.oracle.query<{
      id: number; discount_type: string; discount_value: number;
      min_order_bdt: number | null; max_uses: number | null; used_count: number;
      per_user_limit: number | null; valid_from: Date | null; valid_to: Date | null;
      is_active: number; seller_id: number | null;
    }>(
      `SELECT * FROM coupons WHERE UPPER(code) = UPPER(:code)`,
      { code },
    );
    const c = rows[0];
    if (!c || c.is_active !== 1) throw new BadRequestException('Invalid coupon');
    if (c.seller_id && c.seller_id !== sellerId) throw new BadRequestException('Coupon not valid for this seller');
    if (c.min_order_bdt && orderTotal < Number(c.min_order_bdt)) {
      throw new BadRequestException(`Minimum order ৳${c.min_order_bdt} required`);
    }
    if (c.max_uses && c.used_count >= c.max_uses) throw new BadRequestException('Coupon exhausted');
    if (c.valid_from && new Date(c.valid_from) > new Date()) throw new BadRequestException('Coupon not yet valid');
    if (c.valid_to && new Date(c.valid_to) < new Date()) throw new BadRequestException('Coupon expired');
    if (c.per_user_limit != null) {
      const used = await this.oracle.query<{ c: number }>(
        `SELECT COUNT(*) AS c FROM orders WHERE buyer_id = :u AND coupon_id = :cid
         AND status NOT IN ('CANCELLED')`,
        { u: userId, cid: c.id },
      );
      if (Number(used[0]?.c ?? 0) >= Number(c.per_user_limit)) {
        throw new BadRequestException('You have already used this coupon the maximum number of times');
      }
    }

    const discount = c.discount_type === 'PERCENT'
      ? orderTotal * (Number(c.discount_value) / 100)
      : Number(c.discount_value);
    return { id: c.id, discount: Math.min(discount, orderTotal) };
  }

  // ---------- reviews ----------
  async addReview(me: AuthUser, productId: number, dto: CreateReviewDto) {
    await this.getProduct(productId);
    if (dto.rating < 1 || dto.rating > 5) throw new BadRequestException('Rating must be 1-5');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO product_reviews (id, product_id, user_id, order_id, rating, title, review_comment,
           is_verified_purchase, created_at)
         VALUES (product_reviews_seq.NEXTVAL, :pid, :usr, :oid, :rating, :title, :rcomment, 0, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          pid: productId, usr: me.id, oid: dto.orderId ?? null, rating: dto.rating,
          title: dto.title ?? null, rcomment: dto.comment ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      await conn.execute(
        `UPDATE products SET rating_count = rating_count + 1 WHERE id = :id`,
        { id: productId },
      );
      return r.outBinds.newId as number;
    });
    return { id };
  }

  async productReviews(productId: number, limit = 20) {
    return this.oracle.query(
      `SELECT r.*, u.username, u.display_name, u.avatar_url
       FROM product_reviews r JOIN users u ON u.id = r.user_id
       WHERE r.product_id = :pid ORDER BY r.id DESC FETCH FIRST :lim ROWS ONLY`,
      { pid: productId, lim: Math.min(limit, 50) },
    );
  }

  // ---------- wishlist ----------
  async toggleWishlist(me: AuthUser, productId: number) {
    const existing = await this.oracle.query<{ id: number }>(
      `SELECT id FROM wishlists WHERE user_id = :u AND product_id = :p`, { u: me.id, p: productId });
    if (existing[0]) {
      await this.oracle.execute(`DELETE FROM wishlists WHERE id = :id`, { id: existing[0].id });
      return { saved: false };
    }
    await this.oracle.execute(
      `INSERT INTO wishlists (id, user_id, product_id, created_at)
       VALUES (wishlists_seq.NEXTVAL, :u, :p, SYSTIMESTAMP)`,
      { u: me.id, p: productId });
    return { saved: true };
  }

  wishlist(me: AuthUser) {
    return this.oracle.query(
      `SELECT w.id, w.created_at AS savedAt, p.id AS product_id, p.name, p.price_bdt,
              p.stock_quantity, p.status, p.seller_id, s.business_name AS seller_name
       FROM wishlists w JOIN products p ON p.id = w.product_id
       JOIN sellers s ON s.id = p.seller_id
       WHERE w.user_id = :u ORDER BY w.id DESC FETCH FIRST 200 ROWS ONLY`,
      { u: me.id });
  }

  // ---------- product variants ----------
  async listVariants(productId: number) {
    return this.oracle.query(
      `SELECT id, name, sku, price_bdt AS priceBdt, stock_qty AS stockQty, is_active AS isActive
       FROM product_variants WHERE product_id = :p ORDER BY id`,
      { p: productId });
  }

  async createVariant(me: AuthUser, productId: number, dto: { name?: string; sku?: string; priceBdt?: number; stockQty?: number }) {
    if (!dto.name) throw new BadRequestException('Variant name required');
    const product = await this.getProductRow(productId);
    const seller = await this.mySeller(me);
    if (!seller || Number(product.seller_id) !== seller.id) {
      throw new ForbiddenException('Not your product');
    }
    await this.oracle.execute(
      `INSERT INTO product_variants (id, product_id, name, sku, price_bdt, stock_qty, is_active, created_at)
       VALUES (product_variants_seq.NEXTVAL, :p, :n, :sku, :price, :stock, 1, SYSTIMESTAMP)`,
      { p: productId, n: dto.name, sku: dto.sku ?? null, price: dto.priceBdt ?? null, stock: dto.stockQty ?? 0 });
    return this.listVariants(productId);
  }

  async updateVariant(me: AuthUser, productId: number, variantId: number,
                       dto: { name?: string; sku?: string; priceBdt?: number; stockQty?: number; isActive?: boolean }) {
    const product = await this.getProductRow(productId);
    const seller = await this.mySeller(me);
    if (!seller || Number(product.seller_id) !== seller.id) {
      throw new ForbiddenException('Not your product');
    }
    const fields: string[] = [];
    const binds: Record<string, unknown> = { vid: variantId, pid: productId };
    const map: Record<string, string> = {
      name: 'name', sku: 'sku', priceBdt: 'price_bdt', stockQty: 'stock_qty',
    };
    for (const [k, col] of Object.entries(map)) {
      const v = (dto as Record<string, unknown>)[k];
      if (v !== undefined) { fields.push(`${col} = :${k}`); binds[k] = v; }
    }
    if (dto.isActive !== undefined) { fields.push('is_active = :isActive'); binds.isActive = dto.isActive ? 1 : 0; }
    if (!fields.length) return this.listVariants(productId);
    const affected = await this.oracle.execute(
      `UPDATE product_variants SET ${fields.join(', ')} WHERE id = :vid AND product_id = :pid`,
      binds,
    );
    if (!affected) throw new NotFoundException('Variant not found');
    return this.listVariants(productId);
  }

  async deleteVariant(me: AuthUser, productId: number, variantId: number) {
    // Soft-delete: keep the row so historical order_items.variant_id stays valid.
    return this.updateVariant(me, productId, variantId, { isActive: false });
  }

  // ---------- returns & refunds ----------
  private static readonly RETURN_REASONS = [
    'CHANGE_OF_MIND', 'DEFECTIVE', 'WRONG_ITEM', 'NOT_AS_DESCRIBED', 'LATE_DELIVERY', 'OTHER',
  ];

  async requestReturn(me: AuthUser, orderId: number, dto: { reason: string; details?: string }) {
    const reason = String(dto.reason ?? '').toUpperCase();
    if (!MarketplaceService.RETURN_REASONS.includes(reason)) {
      throw new BadRequestException(`reason must be one of: ${MarketplaceService.RETURN_REASONS.join(', ')}`);
    }
    const order = await this.oracle.query<{
      id: number; buyer_id: number; status: string; total_bdt: number;
    }>(
      `SELECT id, buyer_id, status, total_bdt FROM orders WHERE id = :id`,
      { id: orderId },
    );
    const o = order[0];
    if (!o) throw new NotFoundException('Order not found');
    if (Number(o.buyer_id) !== me.id) throw new ForbiddenException('Not your order');
    if (o.status !== 'DELIVERED') {
      throw new BadRequestException('Returns can only be requested for delivered orders');
    }
    const open = await this.oracle.query<{ id: number }>(
      `SELECT id FROM returns WHERE order_id = :o AND status IN ('PENDING','APPROVED')`,
      { o: orderId },
    );
    if (open[0]) throw new BadRequestException('A return request already exists for this order');

    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO returns (id, order_id, requester_id, reason, details, status, created_at)
         VALUES (returns_seq.NEXTVAL, :o, :u, :reason, :details, 'PENDING', SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          o: orderId, u: me.id, reason, details: dto.details ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return this.getReturn(id);
  }

  async myReturns(me: AuthUser) {
    return this.oracle.query(
      `SELECT r.*, o.order_number, o.status AS order_status, o.total_bdt AS order_total_bdt,
              s.business_name AS seller_name
       FROM returns r
       JOIN orders o ON o.id = r.order_id
       LEFT JOIN sellers s ON s.id = o.seller_id
       WHERE r.requester_id = :u ORDER BY r.id DESC FETCH FIRST 100 ROWS ONLY`,
      { u: me.id },
    );
  }

  async sellerReturns(me: AuthUser) {
    const seller = await this.mySeller(me);
    if (!seller) return [];
    return this.oracle.query(
      `SELECT r.*, o.order_number, o.status AS order_status, o.total_bdt AS order_total_bdt,
              u.display_name AS requester_name, u.username AS requester_username
       FROM returns r
       JOIN orders o ON o.id = r.order_id
       JOIN users u ON u.id = r.requester_id
       WHERE o.seller_id = :sid ORDER BY r.id DESC FETCH FIRST 200 ROWS ONLY`,
      { sid: (seller as { id: number }).id },
    );
  }

  private async getReturn(returnId: number) {
    const rows = await this.oracle.query(
      `SELECT r.*, o.order_number, o.status AS order_status, o.total_bdt AS order_total_bdt,
              s.business_name AS seller_name
       FROM returns r
       JOIN orders o ON o.id = r.order_id
       LEFT JOIN sellers s ON s.id = o.seller_id
       WHERE r.id = :id`,
      { id: returnId },
    );
    if (!rows[0]) throw new NotFoundException('Return request not found');
    return rows[0];
  }

  async reviewReturn(me: AuthUser, returnId: number, action: 'APPROVE' | 'REJECT', note?: string) {
    const act = String(action ?? '').toUpperCase();
    if (act !== 'APPROVE' && act !== 'REJECT') throw new BadRequestException('action must be APPROVE or REJECT');
    const ret = await this.oracle.query<Record<string, any>>(
      `SELECT r.id, r.order_id, r.status, r.requester_id, o.seller_id, o.buyer_id, o.status AS order_status, o.total_bdt
       FROM returns r JOIN orders o ON o.id = r.order_id WHERE r.id = :id`,
      { id: returnId },
    );
    const r = ret[0];
    if (!r) throw new NotFoundException('Return request not found');
    if (String(r.status) !== 'PENDING') throw new BadRequestException('Return already resolved');

    const isAdmin = me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
    const seller = await this.mySeller(me);
    const isSeller = seller && Number(r.seller_id) === Number((seller as { id: number }).id);
    if (!isAdmin && !isSeller) throw new ForbiddenException('Not authorized to review this return');

    const newStatus = act === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    await this.oracle.transaction(async (conn) => {
      await conn.execute(
        `UPDATE returns SET status = :st, refund_amount_bdt = :amt, resolved_by = :usr,
           resolved_at = SYSTIMESTAMP WHERE id = :id`,
        { st: newStatus, amt: act === 'APPROVE' ? Number(r.total_bdt) : null, usr: me.id, id: returnId },
      );
      await conn.execute(
        `INSERT INTO order_status_history (id, order_id, status, note, changed_by, created_at)
         VALUES (order_status_history_seq.NEXTVAL, :oid, :st, :note, :usr, SYSTIMESTAMP)`,
        { oid: Number(r.order_id), st: `RETURN_${newStatus}`, note: note ?? null, usr: me.id },
      );
      if (act === 'APPROVE') {
        // Restock returned items and mark the order returned.
        // NOTE: transaction connections return lowercased row keys.
        const items = await conn.execute(
          `SELECT product_id, variant_id, quantity FROM order_items WHERE order_id = :oid`,
          { oid: Number(r.order_id) },
        );
        for (const it of (items.rows ?? []) as Record<string, any>[]) {
          if (it.variant_id != null) {
            await conn.execute(
              `UPDATE product_variants SET stock_qty = stock_qty + :qty WHERE id = :vid`,
              { qty: Number(it.quantity), vid: Number(it.variant_id) },
            );
          } else {
            await conn.execute(
              `UPDATE products SET stock_quantity = stock_quantity + :qty, updated_at = SYSTIMESTAMP WHERE id = :pid`,
              { qty: Number(it.quantity), pid: Number(it.product_id) },
            );
          }
        }
        await conn.execute(
          `UPDATE orders SET status = 'RETURNED', updated_at = SYSTIMESTAMP WHERE id = :oid`,
          { oid: Number(r.order_id) },
        );
        // If the order was paid, open a refund request against that payment.
        const paid = await conn.execute(
          `SELECT id, amount_bdt FROM payments
           WHERE order_id = :oid AND status = 'PAID' ORDER BY id DESC FETCH FIRST 1 ROWS ONLY`,
          { oid: Number(r.order_id) },
        );
        const pay = (paid.rows ?? [])[0] as Record<string, any> | undefined;
        if (pay) {
          const dup = await conn.execute(
            `SELECT COUNT(*) AS c FROM refunds WHERE payment_id = :pid AND status IN ('PENDING','PROCESSING','COMPLETED')`,
            { pid: Number(pay.id) },
          );
          if (Number((dup.rows?.[0] as Record<string, any>)?.c ?? 0) === 0) {
            await conn.execute(
              `INSERT INTO refunds (id, payment_id, amount_bdt, reason, status, created_at)
               VALUES (refunds_seq.NEXTVAL, :pid, :amt, :reason, 'PENDING', SYSTIMESTAMP)`,
              {
                pid: Number(pay.id), amt: Number(r.total_bdt),
                reason: `Return #${returnId} approved`,
              },
            );
          }
        }
      }
    });
    return this.getReturn(returnId);
  }

  // ---------- coupons (admin / seller administration) ----------
  async listCoupons(me: AuthUser) {
    const isAdmin = me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
    const seller = await this.mySeller(me);
    const sellerId = seller ? Number((seller as { id: number }).id) : null;
    return this.oracle.query(
      `SELECT c.*, s.business_name AS seller_name
       FROM coupons c LEFT JOIN sellers s ON s.id = c.seller_id
       WHERE (:admin = 1 OR c.seller_id = :sid OR c.seller_id IS NULL)
       ORDER BY c.id DESC FETCH FIRST 200 ROWS ONLY`,
      { admin: isAdmin ? 1 : 0, sid: sellerId },
    );
  }

  async upsertCoupon(me: AuthUser, couponId: number | null, dto: {
    code?: string; description?: string; discountType?: string; discountValue?: number;
    minOrderBdt?: number; maxUses?: number; perUserLimit?: number;
    validFrom?: string; validTo?: string; isActive?: boolean; sellerId?: number;
  }) {
    const isAdmin = me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
    let sellerId: number | null = null;
    if (!isAdmin) {
      const seller = await this.requireActiveSeller(me.id);
      sellerId = Number((seller as { id: number }).id);
    } else if (dto.sellerId != null) {
      sellerId = Number(dto.sellerId);
    }
    const code = String(dto.code ?? '').trim().toUpperCase();
    if (code.length < 3 || code.length > 50) throw new BadRequestException('Code must be 3-50 chars');
    const discountType = String(dto.discountType ?? '').toUpperCase();
    if (!['PERCENT', 'FIXED'].includes(discountType)) throw new BadRequestException('discountType must be PERCENT or FIXED');
    const discountValue = Number(dto.discountValue);
    if (!Number.isFinite(discountValue) || discountValue <= 0) throw new BadRequestException('Invalid discountValue');
    if (discountType === 'PERCENT' && discountValue > 100) throw new BadRequestException('Percent discount cannot exceed 100');

    const fields = {
      code, description: dto.description ?? null, discount_type: discountType,
      discount_value: discountValue, min_order_bdt: dto.minOrderBdt ?? null,
      max_uses: dto.maxUses ?? null, per_user_limit: dto.perUserLimit ?? 1,
      valid_from: dto.validFrom ?? null, valid_to: dto.validTo ?? null,
      is_active: dto.isActive === false ? 0 : 1,
      seller_id: sellerId,
    };

    const dup = await this.oracle.query<{ id: number }>(
      `SELECT id FROM coupons WHERE UPPER(code) = UPPER(:code) AND id != :self`,
      { code, self: couponId ?? -1 });
    if (dup[0]) throw new BadRequestException('Coupon code already exists');

    if (couponId == null) {
      const id = await this.oracle.transaction(async (conn) => {
        const r = await conn.execute(
          `INSERT INTO coupons (id, code, description, discount_type, discount_value,
             min_order_bdt, max_uses, used_count, per_user_limit, valid_from, valid_to,
             is_active, seller_id, created_at)
           VALUES (coupons_seq.NEXTVAL, :code, :description, :discount_type, :discount_value,
             :min_order_bdt, :max_uses, 0, :per_user_limit, :valid_from, :valid_to,
             :is_active, :seller_id, SYSTIMESTAMP)
           RETURNING id INTO :newId`,
          { ...fields, newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
        );
        return r.outBinds.newId as number;
      });
      return { id };
    }

    const existing = await this.oracle.query<{ id: number; seller_id: number | null }>(
      `SELECT id, seller_id FROM coupons WHERE id = :id`, { id: couponId });
    if (!existing[0]) throw new NotFoundException('Coupon not found');
    if (!isAdmin && Number(existing[0].seller_id) !== sellerId) {
      throw new ForbiddenException('Not your coupon');
    }
    await this.oracle.execute(
      `UPDATE coupons SET code = :code, description = :description, discount_type = :discount_type,
         discount_value = :discount_value, min_order_bdt = :min_order_bdt, max_uses = :max_uses,
         per_user_limit = :per_user_limit, valid_from = :valid_from, valid_to = :valid_to,
         is_active = :is_active, seller_id = :seller_id WHERE id = :id`,
      { ...fields, id: couponId },
    );
    return { id: couponId, updated: true };
  }

  // ---------- order tracking ----------
  async orderTracking(orderId: number, viewerId: number) {
    const orderRow = await this.getOrder(orderId, viewerId) as Record<string, unknown>;
    const payments = await this.oracle.query(
      `SELECT id, payment_number AS paymentNumber, amount_bdt AS amountBdt, status, paid_at AS paidAt
       FROM payments WHERE order_id = :o ORDER BY id DESC`,
      { o: orderId });
    return {
      orderId: orderRow.id,
      status: orderRow.status,
      history: orderRow.history,
      payments,
      estimatedDelivery: null,
    };
  }

  // ---------- marketplace 2.0: storefronts ----------
  async getStorefront(slug: string) {
    const rows = await this.oracle.query(
      `SELECT s.id, s.slug, s.name, s.description, s.theme, s.is_published AS isPublished,
              se.business_name AS sellerName, se.rating_avg AS sellerRating, se.verified_at AS sellerVerifiedAt,
              se.id AS seller_id
       FROM storefronts s JOIN sellers se ON se.id = s.seller_id
       WHERE s.slug = :slug AND s.is_published = 1 AND se.status = 'ACTIVE' AND se.deleted_at IS NULL`,
      { slug });
    const store = rows[0];
    if (!store) throw new NotFoundException('Storefront not found');
    const products = await this.oracle.query(
      `SELECT id, name, description, price_bdt AS priceBdt, stock_quantity AS stockQuantity,
              status, rating_avg AS ratingAvg, rating_count AS ratingCount
       FROM products WHERE seller_id = :sid AND status = 'ACTIVE' AND deleted_at IS NULL
       ORDER BY id DESC FETCH FIRST 60 ROWS ONLY`,
      { sid: (store as { seller_id: number }).seller_id });
    return { ...(store as Record<string, unknown>), products };
  }

  async myStorefront(me: AuthUser) {
    const seller = await this.mySeller(me);
    if (!seller) return null;
    const sid = Number((seller as { id: number }).id);
    const rows = await this.oracle.query(
      `SELECT id, slug, name, description, theme, is_published AS isPublished, created_at AS createdAt
       FROM storefronts WHERE seller_id = :sid`, { sid });
    return rows[0] ?? null;
  }

  async upsertStorefront(me: AuthUser, dto: {
    slug?: string; name?: string; description?: string; theme?: unknown; isPublished?: boolean;
  }) {
    const seller = await this.requireActiveSeller(me.id);
    const sid = Number((seller as { id: number }).id);
    const slug = String(dto.slug ?? '').trim().toLowerCase();
    if (slug && !/^[a-z0-9][a-z0-9-]{2,60}$/.test(slug)) {
      throw new BadRequestException('Slug must be 3-60 chars: lowercase letters, numbers, hyphens');
    }
    const existing = await this.oracle.query<{ id: number; slug: string }>(
      `SELECT id, slug FROM storefronts WHERE seller_id = :sid`, { sid });
    const finalSlug = slug || existing[0]?.slug || `store-${sid}`;
    const clash = await this.oracle.query<{ id: number }>(
      `SELECT id FROM storefronts WHERE slug = :slug AND seller_id != :sid`,
      { slug: finalSlug, sid });
    if (clash[0]) throw new BadRequestException('Slug already taken');
    const fields = {
      name: dto.name ?? null, description: dto.description ?? null,
      theme: dto.theme == null ? null : (typeof dto.theme === 'string' ? dto.theme : JSON.stringify(dto.theme)),
      is_published: dto.isPublished === undefined ? null : (dto.isPublished ? 1 : 0),
    };
    if (existing[0]) {
      const sets: string[] = ['slug = :slug', 'updated_at = SYSTIMESTAMP'];
      const binds: Record<string, unknown> = { slug: finalSlug, id: existing[0].id };
      for (const [k, v] of Object.entries(fields)) {
        if (v !== undefined && v !== null) { sets.push(`${k} = :${k}`); binds[k] = v; }
      }
      await this.oracle.execute(`UPDATE storefronts SET ${sets.join(', ')} WHERE id = :id`, binds);
      return { id: existing[0].id, slug: finalSlug, updated: true };
    }
    if (!fields.name) throw new BadRequestException('Store name is required');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO storefronts (id, seller_id, slug, name, description, theme, is_published, created_at)
         VALUES (storefronts_seq.NEXTVAL, :sid, :slug, :name, :description, :theme, NVL(:is_published, 0), SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        { sid, slug: finalSlug, ...fields, newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
      );
      return r.outBinds.newId as number;
    });
    return { id, slug: finalSlug };
  }

  // ---------- marketplace 2.0: auctions ----------
  async listAuctions(status?: string) {
    const valid = ['SCHEDULED', 'ACTIVE', 'ENDED', 'SETTLED'];
    const st = status && valid.includes(status) ? status : 'ACTIVE';
    return this.oracle.query(
      `SELECT a.id, a.title, a.description, a.starting_price_bdt AS startingPriceBdt,
              a.current_price_bdt AS currentPriceBdt, a.buy_now_price_bdt AS buyNowPriceBdt,
              a.starts_at AS startsAt, a.ends_at AS endsAt, a.status, a.winner_id AS winnerId,
              p.name AS productName, s.business_name AS sellerName
       FROM auctions a
       JOIN products p ON p.id = a.product_id
       JOIN sellers s ON s.id = a.seller_id
       WHERE a.status = :st
       ORDER BY a.ends_at FETCH FIRST 60 ROWS ONLY`,
      { st });
  }

  async getAuction(id: number, me?: AuthUser) {
    const rows = await this.oracle.query(
      `SELECT a.*, p.name AS productName, s.business_name AS sellerName, s.id AS sellerId
       FROM auctions a JOIN products p ON p.id = a.product_id
       JOIN sellers s ON s.id = a.seller_id WHERE a.id = :id`, { id });
    if (!rows[0]) throw new NotFoundException('Auction not found');
    const bids = await this.oracle.query(
      `SELECT b.id, b.amount_bdt AS amountBdt, b.created_at AS createdAt,
              u.display_name AS bidderName, u.username AS bidderUsername
       FROM auction_bids b JOIN users u ON u.id = b.bidder_id
       WHERE b.auction_id = :id ORDER BY b.amount_bdt DESC, b.id DESC FETCH FIRST 20 ROWS ONLY`,
      { id });
    let myBid: number | null = null;
    if (me) {
      const mb = await this.oracle.query<{ amount_bdt: number }>(
        `SELECT amount_bdt FROM auction_bids WHERE auction_id = :id AND bidder_id = :u
         ORDER BY amount_bdt DESC FETCH FIRST 1 ROWS ONLY`,
        { id, u: me.id });
      myBid = mb[0] ? Number(mb[0].amount_bdt) : null;
    }
    return { ...(rows[0] as Record<string, unknown>), bids, myBid };
  }

  async createAuction(me: AuthUser, dto: {
    productId: number; title?: string; description?: string;
    startingPriceBdt: number; buyNowPriceBdt?: number; startsAt: string; endsAt: string;
  }) {
    const seller = await this.requireActiveSeller(me.id);
    const sid = Number((seller as { id: number }).id);
    const prod = await this.oracle.query<{ id: number; seller_id: number; name: string }>(
      `SELECT id, seller_id, name FROM products WHERE id = :id AND deleted_at IS NULL AND status = 'ACTIVE'`,
      { id: dto.productId });
    if (!prod[0]) throw new NotFoundException('Product not found');
    if (Number(prod[0].seller_id) !== sid) throw new ForbiddenException('Not your product');
    const start = new Date(dto.startsAt);
    const end = new Date(dto.endsAt);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) throw new BadRequestException('Invalid dates');
    if (end.getTime() <= start.getTime()) throw new BadRequestException('endsAt must be after startsAt');
    if (end.getTime() - start.getTime() > 30 * 24 * 3600 * 1000) throw new BadRequestException('Auction cannot exceed 30 days');
    if (!Number.isFinite(dto.startingPriceBdt) || dto.startingPriceBdt <= 0) {
      throw new BadRequestException('Invalid startingPriceBdt');
    }
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO auctions (id, product_id, seller_id, title, description,
           starting_price_bdt, current_price_bdt, buy_now_price_bdt, starts_at, ends_at,
           status, created_at)
         VALUES (auctions_seq.NEXTVAL, :pid, :sid, :t, :d, :sp, :sp, :bn, :st, :en,
           CASE WHEN :st <= SYSTIMESTAMP THEN 'ACTIVE' ELSE 'SCHEDULED' END, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          pid: dto.productId, sid, t: (dto.title ?? prod[0].name).slice(0, 300),
          d: dto.description ?? null, sp: dto.startingPriceBdt, bn: dto.buyNowPriceBdt ?? null,
          st: start, en: end,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id };
  }

  async placeBid(me: AuthUser, auctionId: number, amountBdt: number) {
    const rows = await this.oracle.query<{
      id: number; seller_id: number; status: string; current_price_bdt: number | null;
      starting_price_bdt: number; buy_now_price_bdt: number | null; ends_at: Date;
    }>(
      `SELECT id, seller_id, status, current_price_bdt, starting_price_bdt, buy_now_price_bdt, ends_at
       FROM auctions WHERE id = :id`, { id: auctionId });
    const a = rows[0];
    if (!a) throw new NotFoundException('Auction not found');
    if (a.status !== 'ACTIVE') throw new BadRequestException('Auction is not active');
    if (new Date(a.ends_at).getTime() <= Date.now()) {
      await this.oracle.execute(`UPDATE auctions SET status = 'ENDED' WHERE id = :id AND status = 'ACTIVE'`, { id: auctionId });
      throw new BadRequestException('Auction has ended');
    }
    const seller = await this.mySeller(me);
    if (seller && Number((seller as { id: number }).id) === a.seller_id) {
      throw new ForbiddenException('Sellers cannot bid on their own auctions');
    }
    const amt = Number(amountBdt);
    if (!Number.isFinite(amt) || amt <= 0) throw new BadRequestException('Invalid bid amount');
    const current = Number(a.current_price_bdt ?? a.starting_price_bdt);
    const minBid = current + 1; // minimum increment ৳1
    if (amt < minBid) throw new BadRequestException(`Bid must be at least ৳${minBid}`);
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO auction_bids (id, auction_id, bidder_id, amount_bdt, created_at)
         VALUES (auction_bids_seq.NEXTVAL, :aid, :u, :amt, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        { aid: auctionId, u: me.id, amt, newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
      );
      await conn.execute(
        `UPDATE auctions SET current_price_bdt = :amt, updated_at = SYSTIMESTAMP WHERE id = :aid`,
        { amt, aid: auctionId });
      return r.outBinds.newId as number;
    });
    if (a.buy_now_price_bdt && amt >= Number(a.buy_now_price_bdt)) {
      await this.oracle.execute(
        `UPDATE auctions SET status = 'ENDED', winner_id = :u, updated_at = SYSTIMESTAMP
         WHERE id = :aid AND status = 'ACTIVE'`,
        { u: me.id, aid: auctionId });
    }
    return { id, amountBdt: amt };
  }

  async myBids(me: AuthUser) {
    return this.oracle.query(
      `SELECT b.id, b.auction_id AS auctionId, b.amount_bdt AS amountBdt, b.created_at AS createdAt,
              a.title, a.status AS auctionStatus, a.ends_at AS endsAt
       FROM auction_bids b JOIN auctions a ON a.id = b.auction_id
       WHERE b.bidder_id = :u ORDER BY b.id DESC FETCH FIRST 100 ROWS ONLY`,
      { u: me.id });
  }

  async settleAuction(me: AuthUser, auctionId: number) {
    const rows = await this.oracle.query<{
      id: number; seller_id: number; status: string; winner_id: number | null;
      current_price_bdt: number | null; ends_at: Date;
    }>(
      `SELECT id, seller_id, status, winner_id, current_price_bdt, ends_at FROM auctions WHERE id = :id`,
      { id: auctionId });
    const a = rows[0];
    if (!a) throw new NotFoundException('Auction not found');
    const seller = await this.mySeller(me);
    const isSeller = seller && Number((seller as { id: number }).id) === a.seller_id;
    if (!isSeller && !me.roles.includes('ADMIN') && !me.roles.includes('SUPER_ADMIN')) {
      throw new ForbiddenException('Seller or admin only');
    }
    if (a.status === 'SETTLED') return { id: auctionId, status: 'SETTLED', already: true };
    if (a.status === 'ACTIVE' && new Date(a.ends_at).getTime() > Date.now()) {
      throw new BadRequestException('Auction has not ended yet');
    }
    // winner = highest bidder
    const top = await this.oracle.query<{ bidder_id: number }>(
      `SELECT bidder_id FROM auction_bids WHERE auction_id = :id ORDER BY amount_bdt DESC, id DESC
       FETCH FIRST 1 ROWS ONLY`, { id: auctionId });
    await this.oracle.execute(
      `UPDATE auctions SET status = 'SETTLED', winner_id = :w, updated_at = SYSTIMESTAMP
       WHERE id = :id`, { w: top[0]?.bidder_id ?? null, id: auctionId });
    return { id: auctionId, status: 'SETTLED', winnerId: top[0]?.bidder_id ?? null };
  }

  // ---------- marketplace 2.0: flash sales ----------
  async listFlashSales() {
    const now = new Date();
    return this.oracle.query(
      `SELECT f.id, f.product_id AS productId, f.sale_price_bdt AS salePriceBdt,
              f.starts_at AS startsAt, f.ends_at AS endsAt, f.status,
              p.name AS productName, p.price_bdt AS priceBdt, s.business_name AS sellerName
       FROM flash_sales f
       JOIN products p ON p.id = f.product_id
       JOIN sellers s ON s.id = p.seller_id
       WHERE f.status IN ('SCHEDULED','ACTIVE') AND f.ends_at > :now
       ORDER BY f.starts_at FETCH FIRST 60 ROWS ONLY`,
      { now });
  }

  async createFlashSale(me: AuthUser, dto: {
    productId: number; salePriceBdt: number; startsAt: string; endsAt: string;
  }) {
    const seller = await this.requireActiveSeller(me.id);
    const sid = Number((seller as { id: number }).id);
    const prod = await this.oracle.query<{ id: number; seller_id: number; price_bdt: number }>(
      `SELECT id, seller_id, price_bdt FROM products WHERE id = :id AND deleted_at IS NULL`,
      { id: dto.productId });
    if (!prod[0]) throw new NotFoundException('Product not found');
    if (Number(prod[0].seller_id) !== sid) throw new ForbiddenException('Not your product');
    const start = new Date(dto.startsAt);
    const end = new Date(dto.endsAt);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      throw new BadRequestException('Invalid sale window');
    }
    const salePrice = Number(dto.salePriceBdt);
    if (!Number.isFinite(salePrice) || salePrice <= 0 || salePrice >= Number(prod[0].price_bdt)) {
      throw new BadRequestException('Sale price must be positive and below the regular price');
    }
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO flash_sales (id, product_id, sale_price_bdt, starts_at, ends_at, status, created_at)
         VALUES (flash_sales_seq.NEXTVAL, :pid, :sp, :st, :en,
           CASE WHEN :st <= SYSTIMESTAMP THEN 'ACTIVE' ELSE 'SCHEDULED' END, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        { pid: dto.productId, sp: salePrice, st: start, en: end,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
      );
      return r.outBinds.newId as number;
    });
    return { id };
  }

  // ---------- marketplace 2.0: disputes ----------
  async createDispute(me: AuthUser, orderId: number, dto: { reason: string; details?: string }) {
    if (!dto.reason?.trim()) throw new BadRequestException('reason required');
    const order = await this.oracle.query<{ id: number; buyer_id: number; seller_id: number }>(
      `SELECT id, buyer_id, seller_id FROM orders WHERE id = :id`, { id: orderId });
    const o = order[0];
    if (!o) throw new NotFoundException('Order not found');
    if (o.buyer_id !== me.id && o.seller_id !== me.id && !me.roles.includes('ADMIN')) {
      throw new ForbiddenException('Not a party to this order');
    }
    const respondent = o.buyer_id === me.id ? o.seller_id : o.buyer_id;
    const existing = await this.oracle.query<{ id: number }>(
      `SELECT id FROM disputes WHERE order_id = :o AND status IN ('OPEN','UNDER_REVIEW')`, { o: orderId });
    if (existing[0]) throw new BadRequestException('An open dispute already exists for this order');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO disputes (id, order_id, opener_id, respondent_id, reason, details, status, created_at)
         VALUES (disputes_seq.NEXTVAL, :o, :u, :resp, :r, :d, 'OPEN', SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          o: orderId, u: me.id, resp: respondent, r: dto.reason.trim().slice(0, 100),
          d: dto.details ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id, status: 'OPEN' };
  }

  async myDisputes(me: AuthUser) {
    return this.oracle.query(
      `SELECT d.id, d.order_id AS orderId, d.reason, d.details, d.status, d.resolution,
              d.created_at AS createdAt, d.updated_at AS updatedAt,
              o.order_number AS orderNumber,
              opener.display_name AS openerName, resp.display_name AS respondentName
       FROM disputes d
       JOIN orders o ON o.id = d.order_id
       JOIN users opener ON opener.id = d.opener_id
       LEFT JOIN users resp ON resp.id = d.respondent_id
       WHERE d.opener_id = :u OR d.respondent_id = :u
       ORDER BY d.id DESC FETCH FIRST 100 ROWS ONLY`,
      { u: me.id });
  }

  async reviewDispute(me: AuthUser, disputeId: number, dto: { status: string; resolution?: string }) {
    const rows = await this.oracle.query<{
      id: number; opener_id: number; respondent_id: number | null; status: string;
    }>(
      `SELECT id, opener_id, respondent_id, status FROM disputes WHERE id = :id`, { id: disputeId });
    const d = rows[0];
    if (!d) throw new NotFoundException('Dispute not found');
    const isAdmin = me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
    const isRespondent = d.respondent_id === me.id;
    if (!isAdmin && !isRespondent) throw new ForbiddenException('Only the respondent or admin can review');
    if (!['UNDER_REVIEW', 'RESOLVED', 'REJECTED'].includes(dto.status)) {
      throw new BadRequestException('Invalid status');
    }
    if (['RESOLVED', 'REJECTED'].includes(dto.status) && !dto.resolution?.trim()) {
      throw new BadRequestException('resolution is required when closing a dispute');
    }
    await this.oracle.execute(
      `UPDATE disputes SET status = :s, resolution = NVL(:res, resolution), updated_at = SYSTIMESTAMP
       WHERE id = :id`,
      { s: dto.status, res: dto.resolution ?? null, id: disputeId });
    return { id: disputeId, status: dto.status };
  }

  // ---------- helpers ----------
  private async requireActiveSeller(userId: number) {
    const rows = await this.oracle.query<{ id: number; status: string }>(
      `SELECT id, status FROM sellers WHERE user_id = :u AND deleted_at IS NULL`,
      { u: userId },
    );
    const seller = rows[0];
    if (!seller) throw new ForbiddenException('Register as a seller first');
    if (seller.status === 'SUSPENDED' || seller.status === 'REJECTED') {
      throw new ForbiddenException(`Seller account is ${seller.status}`);
    }
    return seller;
  }
}

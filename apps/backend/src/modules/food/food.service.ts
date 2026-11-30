import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

@Injectable()
export class FoodService {
  constructor(private readonly oracle: OracleService) {}

  async listRestaurants(q?: string, district?: string, limit = 20) {
    const lim = Math.min(Math.max(limit, 1), 50);
    const conds = [`r.deleted_at IS NULL`, `(r.status = 'ACTIVE' OR :isOwner = 1)`];
    const binds: Record<string, unknown> = { lim, isOwner: 0 };
    if (q) { conds.push(`UPPER(r.name) LIKE UPPER(:q)`); binds.q = `%${q}%`; }
    if (district) { conds.push(`UPPER(r.district) = UPPER(:dist)`); binds.dist = district; }
    return this.oracle.query(
      `SELECT r.id, r.name, r.name_bn, r.cuisine_type, r.district, r.upazila, r.address,
              r.phone, r.rating_avg, r.rating_count, r.min_order_bdt, r.delivery_fee_bdt,
              r.is_open, r.status, r.logo_media_id, r.cover_media_id, r.latitude, r.longitude
       FROM restaurants r WHERE ${conds.join(' AND ')}
       ORDER BY r.rating_avg DESC, r.id DESC FETCH FIRST :lim ROWS ONLY`,
      binds,
    );
  }

  async getRestaurant(id: number) {
    const rows = await this.oracle.query(
      `SELECT r.*, u.username AS owner_username, u.display_name AS owner_name
       FROM restaurants r LEFT JOIN users u ON u.id = r.owner_id
       WHERE r.id = :id AND r.deleted_at IS NULL`,
      { id },
    );
    if (!rows[0]) throw new NotFoundException('Restaurant not found');
    return rows[0];
  }

  async menu(restaurantId: number, includeUnavailable = false) {
    await this.getRestaurant(restaurantId);
    return this.oracle.query(
      `SELECT id, category, name, name_bn, description, price_bdt, image_media_id,
              is_available, is_vegetarian
       FROM restaurant_menus
       WHERE restaurant_id = :rid AND deleted_at IS NULL
         ${includeUnavailable ? '' : 'AND is_available = 1'}
       ORDER BY category, name`,
      { rid: restaurantId },
    );
  }

  /** Register as restaurant owner */
  async registerRestaurant(me: AuthUser, dto: Record<string, unknown>) {
    const existing = await this.oracle.query<{ id: number; status: string }>(
      `SELECT id, status FROM restaurants WHERE owner_id = :u AND deleted_at IS NULL`,
      { u: me.id },
    );
    if (existing[0]) return existing[0];
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO restaurants (id, owner_id, name, name_bn, description, cuisine_type, address,
           district, upazila, phone, logo_media_id, cover_media_id, latitude, longitude,
           min_order_bdt, delivery_fee_bdt, status, created_at, updated_at)
         VALUES (restaurants_seq.NEXTVAL, :owner, :name, :nameBn, :descr, :cuisine, :addr,
           :district, :upazila, :phone, :logo, :cover, :lat, :lng,
           :minOrder, :fee, 'PENDING', SYSTIMESTAMP, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          owner: me.id,
          name: dto.name, nameBn: dto.nameBn ?? null, descr: dto.description ?? null,
          cuisine: dto.cuisineType ?? null, addr: dto.address ?? null,
          district: dto.district ?? null, upazila: dto.upazila ?? null, phone: dto.phone ?? null,
          logo: dto.logoMediaId ?? null, cover: dto.coverMediaId ?? null,
          lat: dto.latitude ?? null, lng: dto.longitude ?? null,
          minOrder: dto.minOrderBdt ?? 0, fee: dto.deliveryFeeBdt ?? 0,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id, status: 'PENDING' };
  }

  async myRestaurant(me: AuthUser) {
    const rows = await this.oracle.query(
      `SELECT * FROM restaurants WHERE owner_id = :u AND deleted_at IS NULL`,
      { u: me.id },
    );
    return rows[0] ?? null;
  }

  async addMenuItem(me: AuthUser, dto: Record<string, unknown>) {
    const rest = await this.myRestaurant(me);
    if (!rest) throw new ForbiddenException('No restaurant registered');
    const rid = (rest as { id: number }).id;
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO restaurant_menus (id, restaurant_id, category, name, name_bn, description,
           price_bdt, image_media_id, is_available, is_vegetarian, created_at, updated_at)
         VALUES (restaurant_menus_seq.NEXTVAL, :rid, :cat, :name, :nameBn, :descr,
           :price, :img, :avail, :veg, SYSTIMESTAMP, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          rid, cat: dto.category ?? null, name: dto.name, nameBn: dto.nameBn ?? null,
          descr: dto.description ?? null, price: dto.priceBdt, img: dto.imageMediaId ?? null,
          avail: dto.isAvailable === false ? 0 : 1, veg: dto.isVegetarian ? 1 : 0,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id };
  }

  async updateMenuAvailability(me: AuthUser, menuId: number, available: boolean) {
    const rest = await this.myRestaurant(me);
    if (!rest) throw new ForbiddenException('No restaurant registered');
    await this.oracle.execute(
      `UPDATE restaurant_menus SET is_available = :avail, updated_at = SYSTIMESTAMP
       WHERE id = :id AND restaurant_id = :rid`,
      { avail: available ? 1 : 0, id: menuId, rid: (rest as { id: number }).id },
    );
    return { updated: true };
  }

  /** Place a food order */
  async placeOrder(
    me: AuthUser,
    dto: { restaurantId: number; items: { menuId: number; quantity: number }[]; deliveryAddress: string; deliveryInstructions?: string; scheduledFor?: string },
  ) {
    if (!dto.items?.length) throw new BadRequestException('Order has no items');
    const rest = await this.getRestaurant(dto.restaurantId);
    if (rest.status !== 'ACTIVE') throw new BadRequestException('Restaurant not accepting orders');

    // price server-side from menu
    const priced: { menuId: number; name: string; price: number; qty: number }[] = [];
    let subtotal = 0;
    for (const it of dto.items) {
      const m = await this.oracle.query<{ id: number; name: string; price_bdt: number; is_available: number }>(
        `SELECT id, name, price_bdt, is_available FROM restaurant_menus
         WHERE id = :id AND restaurant_id = :rid AND deleted_at IS NULL`,
        { id: it.menuId, rid: dto.restaurantId },
      );
      if (!m[0] || m[0].is_available !== 1) throw new BadRequestException(`Menu item ${it.menuId} unavailable`);
      if (it.quantity < 1 || it.quantity > 50) throw new BadRequestException('Invalid quantity');
      priced.push({ menuId: it.menuId, name: m[0].name, price: Number(m[0].price_bdt), qty: it.quantity });
      subtotal += Number(m[0].price_bdt) * it.quantity;
    }
    if (Number(rest.min_order_bdt) > 0 && subtotal < Number(rest.min_order_bdt)) {
      throw new BadRequestException(`Minimum order ৳${rest.min_order_bdt}`);
    }
    const deliveryFee = Number(rest.delivery_fee_bdt) || 0;
    const total = subtotal + deliveryFee;
    const orderNumber = `FOOD-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`;
    let scheduledFor: Date | null = null;
    if (dto.scheduledFor) {
      scheduledFor = new Date(dto.scheduledFor);
      const minLead = 30 * 60 * 1000;
      if (isNaN(scheduledFor.getTime()) || scheduledFor.getTime() < Date.now() + minLead) {
        throw new BadRequestException('Scheduled orders must be at least 30 minutes in the future');
      }
      // Scheduled orders may be placed while the restaurant is closed (they
      // execute later), but not further out than 30 days — restaurant must be ACTIVE.
      if (scheduledFor.getTime() > Date.now() + 30 * 24 * 3600 * 1000) {
        throw new BadRequestException('Scheduled orders can be at most 30 days ahead');
      }
    } else if (Number(rest.is_open) !== 1) {
      throw new BadRequestException('Restaurant is currently closed');
    }

    const orderId = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO food_orders (id, order_number, customer_id, restaurant_id, status, items,
           subtotal_bdt, delivery_fee_bdt, total_bdt, delivery_address, delivery_instructions,
           scheduled_for, placed_at, created_at, updated_at)
         VALUES (food_orders_seq.NEXTVAL, :num, :cust, :rid, 'PLACED', :items,
           :sub, :fee, :total, :addr, :instr, :sched, SYSTIMESTAMP, SYSTIMESTAMP, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          num: orderNumber, cust: me.id, rid: dto.restaurantId,
          items: JSON.stringify(priced), sub: subtotal, fee: deliveryFee, total,
          addr: dto.deliveryAddress, instr: dto.deliveryInstructions ?? null,
          sched: scheduledFor,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return this.getFoodOrder(orderId, me);
  }

  async scheduledOrders(me: AuthUser) {
    return this.oracle.query(
      `SELECT fo.*, r.name AS restaurant_name
       FROM food_orders fo JOIN restaurants r ON r.id = fo.restaurant_id
       WHERE fo.customer_id = :u AND fo.scheduled_for IS NOT NULL
         AND fo.status NOT IN ('DELIVERED','CANCELLED')
       ORDER BY fo.scheduled_for FETCH FIRST 100 ROWS ONLY`,
      { u: me.id });
  }

  // ---------- reviews ----------
  async addReview(me: AuthUser, restaurantId: number, dto: { rating: number; review?: string; orderId?: number }) {
    if (!dto.rating || dto.rating < 0.5 || dto.rating > 5) {
      throw new BadRequestException('Rating must be between 0.5 and 5');
    }
    const rest = await this.getRestaurant(restaurantId);
    if (rest.deleted_at) throw new NotFoundException('Restaurant not found');
    // When an order is referenced it must be the reviewer's own delivered order
    // at this restaurant — verified-purchase semantics.
    if (dto.orderId != null) {
      const ord = await this.oracle.query<{ id: number; customer_id: number; restaurant_id: number; status: string }>(
        `SELECT id, customer_id, restaurant_id, status FROM food_orders WHERE id = :id`,
        { id: dto.orderId },
      );
      if (!ord[0] || Number(ord[0].customer_id) !== me.id || Number(ord[0].restaurant_id) !== restaurantId) {
        throw new BadRequestException('Invalid order for this review');
      }
      if (ord[0].status !== 'DELIVERED') {
        throw new BadRequestException('Reviews require a delivered order');
      }
    }
    // one review per user per restaurant (update if exists)
    const existing = await this.oracle.query<{ id: number }>(
      `SELECT id FROM restaurant_reviews WHERE restaurant_id = :r AND user_id = :u`,
      { r: restaurantId, u: me.id });
    let reviewId: number;
    if (existing[0]) {
      reviewId = existing[0].id;
      await this.oracle.execute(
        `UPDATE restaurant_reviews SET rating = :rt, review = :rv WHERE id = :id`,
        { rt: dto.rating, rv: dto.review ?? null, id: reviewId });
    } else {
      reviewId = await this.oracle.transaction(async (conn) => {
        const r = await conn.execute(
          `INSERT INTO restaurant_reviews (id, restaurant_id, user_id, order_id, rating, review, created_at)
           VALUES (restaurant_reviews_seq.NEXTVAL, :r, :u, :o, :rt, :rv, SYSTIMESTAMP)
           RETURNING id INTO :newId`,
          { r: restaurantId, u: me.id, o: dto.orderId ?? null, rt: dto.rating, rv: dto.review ?? null,
            newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } });
        const nid = r.outBinds.newId as number | number[];
        return (Array.isArray(nid) ? nid[0] : nid) as number;
      });
    }
    // refresh aggregate rating
    await this.oracle.execute(
      `UPDATE restaurants SET
         rating_count = (SELECT COUNT(*) FROM restaurant_reviews WHERE restaurant_id = :r),
         rating_avg = NVL((SELECT ROUND(AVG(rating),2) FROM restaurant_reviews WHERE restaurant_id = :r),0),
         updated_at = SYSTIMESTAMP
       WHERE id = :r`,
      { r: restaurantId });
    return { id: reviewId };
  }

  restaurantReviews(restaurantId: number, limit = 50) {
    return this.oracle.query(
      `SELECT rv.id, rv.rating, rv.review, rv.created_at AS createdAt, rv.order_id AS orderId,
              u.username, u.display_name, u.avatar_url
       FROM restaurant_reviews rv JOIN users u ON u.id = rv.user_id
       WHERE rv.restaurant_id = :r ORDER BY rv.id DESC FETCH FIRST :lim ROWS ONLY`,
      { r: restaurantId, lim: Math.min(limit, 100) });
  }

  async myFoodOrders(me: AuthUser) {
    return this.oracle.query(
      `SELECT fo.*, r.name AS restaurant_name, r.phone AS restaurant_phone
       FROM food_orders fo JOIN restaurants r ON r.id = fo.restaurant_id
       WHERE fo.customer_id = :u ORDER BY fo.id DESC FETCH FIRST 100 ROWS ONLY`,
      { u: me.id },
    );
  }

  async restaurantOrders(me: AuthUser) {
    const rest = await this.myRestaurant(me);
    if (!rest) return [];
    return this.oracle.query(
      `SELECT fo.*, u.display_name AS customer_name, u.username AS customer_username, u.phone AS customer_phone
       FROM food_orders fo JOIN users u ON u.id = fo.customer_id
       WHERE fo.restaurant_id = :rid ORDER BY fo.id DESC FETCH FIRST 200 ROWS ONLY`,
      { rid: (rest as { id: number }).id },
    );
  }

  async getFoodOrder(orderId: number, me: AuthUser) {
    const rows = await this.oracle.query(
      `SELECT fo.*, r.name AS restaurant_name, r.owner_id AS restaurant_owner_id,
              u.display_name AS customer_name
       FROM food_orders fo
       JOIN restaurants r ON r.id = fo.restaurant_id
       JOIN users u ON u.id = fo.customer_id
       WHERE fo.id = :id`,
      { id: orderId },
    );
    if (!rows[0]) throw new NotFoundException('Order not found');
    const o = rows[0] as Record<string, any>;
    const isAdmin = me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
    const isCustomer = Number(o.customer_id) === me.id;
    const isOwner = Number(o.restaurant_owner_id) === me.id;
    if (!isAdmin && !isCustomer && !isOwner) {
      throw new ForbiddenException('Not authorized to view this order');
    }
    return o;
  }

  async updateFoodOrderStatus(me: AuthUser, orderId: number, status: string) {
    const rest = await this.myRestaurant(me);
    const order = await this.oracle.query<{ id: number; restaurant_id: number; status: string }>(
      `SELECT id, restaurant_id, status FROM food_orders WHERE id = :id`,
      { id: orderId },
    );
    if (!order[0]) throw new NotFoundException('Order not found');
    const isAdmin = me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
    if (!isAdmin && (!rest || order[0].restaurant_id !== (rest as { id: number }).id)) {
      throw new ForbiddenException('Not your restaurant order');
    }
    const allowed = ['PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'];
    if (!allowed.includes(status)) throw new BadRequestException('Invalid status');
    const tsCol = status === 'DELIVERED' ? 'delivered_at' : status === 'CANCELLED' ? 'cancelled_at' : null;
    await this.oracle.execute(
      `UPDATE food_orders SET status = :status, updated_at = SYSTIMESTAMP
       ${tsCol ? `, ${tsCol} = SYSTIMESTAMP` : ''} WHERE id = :id`,
      { status, id: orderId },
    );
    return this.getFoodOrder(orderId, me);
  }
}

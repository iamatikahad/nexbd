/**
 * NexBD seed runner — idempotent initial data.
 * Usage: node database/scripts/seed.js
 */
const oracledb = require('oracledb');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const PERMISSIONS = [
  'users:read', 'users:write', 'users:manage',
  'chat:read', 'chat:write', 'chat:moderate',
  'social:read', 'social:write', 'social:moderate',
  'marketplace:read', 'marketplace:write', 'marketplace:manage',
  'orders:read', 'orders:manage',
  'payments:read', 'payments:manage',
  'delivery:read', 'delivery:manage',
  'rides:read', 'rides:manage',
  'business:read', 'business:write', 'business:manage',
  'ads:read', 'ads:write', 'ads:manage',
  'miniapps:read', 'miniapps:write', 'miniapps:review',
  'ai:use',
  'admin:access', 'admin:users', 'admin:sellers', 'admin:moderation',
  'admin:reports', 'admin:fraud', 'admin:audit', 'admin:config', 'admin:analytics',
];

async function main() {
  const conn = await oracledb.getConnection({
    user: process.env.ORACLE_USER || 'NEXBD',
    password: process.env.ORACLE_PASSWORD || 'nexbd_123',
    connectString: process.env.ORACLE_CONNECT_STRING || 'localhost:1521/MNC',
  });
  try {
    // Permissions
    for (const code of PERMISSIONS) {
      await conn.execute(
        `MERGE INTO permissions p
         USING (SELECT :code AS code FROM dual) s ON (p.code = s.code)
         WHEN NOT MATCHED THEN INSERT (id, code, created_at)
              VALUES (permissions_seq.NEXTVAL, :code, SYSTIMESTAMP)`,
        { code },
      );
    }
    console.log(`Seeded ${PERMISSIONS.length} permissions.`);

    // Grant all permissions to SUPER_ADMIN and ADMIN-appropriate subsets
    const grants = {
      SUPER_ADMIN: PERMISSIONS,
      ADMIN: PERMISSIONS.filter((p) => !p.startsWith('admin:config')),
      USER: ['users:read', 'users:write', 'chat:read', 'chat:write', 'social:read', 'social:write',
             'marketplace:read', 'orders:read', 'payments:read', 'delivery:read', 'rides:read',
             'business:read', 'ads:read', 'miniapps:read', 'ai:use'],
      SELLER: ['users:read', 'marketplace:read', 'marketplace:write', 'orders:read', 'orders:manage', 'payments:read'],
      MERCHANT: ['users:read', 'business:read', 'business:write', 'orders:read', 'orders:manage'],
      RESTAURANT: ['users:read', 'orders:read', 'orders:manage', 'delivery:read'],
      DELIVERY_PARTNER: ['users:read', 'delivery:read', 'delivery:manage'],
      DRIVER: ['users:read', 'rides:read', 'rides:manage'],
      BUSINESS: ['users:read', 'business:read', 'business:write', 'ads:read', 'ads:write'],
      DEVELOPER: ['users:read', 'miniapps:read', 'miniapps:write'],
      CREATOR: ['users:read', 'social:read', 'social:write'],
    };

    for (const [roleCode, perms] of Object.entries(grants)) {
      const clean = [...new Set(perms.filter(Boolean))];
      for (const perm of clean) {
        await conn.execute(
          `INSERT INTO role_permissions (id, role_id, permission_id, created_at)
           SELECT role_permissions_seq.NEXTVAL, r.id, p.id, SYSTIMESTAMP
           FROM roles r, permissions p
           WHERE r.code = :role AND p.code = :perm
             AND NOT EXISTS (
               SELECT 1 FROM role_permissions rp WHERE rp.role_id = r.id AND rp.permission_id = p.id
             )`,
          { role: roleCode, perm },
        );
      }
    }
    console.log('Seeded role permissions.');

    // Product categories (Bangladesh marketplace)
    const CATEGORIES = [
      ['electronics', 'Electronics', 'ইলেকট্রনিক্স'],
      ['fashion', 'Fashion & Clothing', 'ফ্যাশন ও পোশাক'],
      ['grocery', 'Grocery & Staples', 'মুদি ও নিত্যপ্রয়োজনীয়'],
      ['home', 'Home & Living', 'Home & Living'],
      ['beauty', 'Beauty & Personal Care', 'বিউটি ও পার্সোনাল কেয়ার'],
      ['sports', 'Sports & Outdoors', 'খেলাধুলা'],
      ['books', 'Books & Stationery', 'বই ও স্টেশনারি'],
      ['automotive', 'Automotive', 'অটোমোটিভ'],
      ['kids', 'Baby & Kids', 'শিশু-বাচ্চা'],
      ['pharmacy', 'Pharmacy & Health', 'ফার্মেসি ও স্বাস্থ্য'],
    ];
    let sort = 0;
    for (const [slug, en, bn] of CATEGORIES) {
      sort += 10;
      await conn.execute(
        `INSERT INTO product_categories (id, name_en, name_bn, slug, sort_order, is_active, created_at)
         SELECT product_categories_seq.NEXTVAL, :en, :bn, :slug, :sort, 1, SYSTIMESTAMP FROM dual
         WHERE NOT EXISTS (SELECT 1 FROM product_categories WHERE slug = :slug)`,
        { en, bn, slug, sort },
      );
    }
    console.log(`Seeded ${CATEGORIES.length} product categories.`);
    await conn.commit();
  } finally {
    await conn.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });

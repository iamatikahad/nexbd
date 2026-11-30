-- ============================================================================
-- 017_phase1_commerce.sql — Phase 1: variant-aware cart/orders.
-- ADDITIVE + one constraint swap on cart_items uniqueness.
-- No existing data is modified or deleted.
-- ============================================================================

-- cart_items: a product may now be carted once per variant.
-- variant_id NULL = base product (unchanged behavior for existing rows).
ALTER TABLE cart_items ADD variant_id NUMBER REFERENCES product_variants(id);

-- Old rule: one row per (user, product). New rule: one row per (user, product, variant).
-- Oracle treats NULLs as distinct in UNIQUE constraints, so a function-based
-- unique index on NVL(variant_id,0) is required to keep NULL-variant rows unique.
ALTER TABLE cart_items DROP CONSTRAINT cart_items_uq;
CREATE UNIQUE INDEX cart_items_uq ON cart_items(user_id, product_id, NVL(variant_id, 0));

-- order_items: record which variant was purchased (name denormalized for history).
ALTER TABLE order_items ADD variant_id NUMBER REFERENCES product_variants(id);
ALTER TABLE order_items ADD variant_name VARCHAR2(150);

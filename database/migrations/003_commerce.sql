-- 003_commerce.sql — Marketplace, orders, payments, food, rides, business, mini-apps
-- Plain SQL only. Oracle 12c compatible.

-- ============ MARKETPLACE ============
CREATE TABLE product_categories (
  id NUMBER PRIMARY KEY,
  parent_id NUMBER REFERENCES product_categories(id),
  name_en VARCHAR2(150) NOT NULL,
  name_bn VARCHAR2(150),
  slug VARCHAR2(150) NOT NULL UNIQUE,
  icon VARCHAR2(100),
  sort_order NUMBER DEFAULT 0,
  is_active NUMBER(1) DEFAULT 1 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE product_categories_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE sellers (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id) UNIQUE,
  business_name VARCHAR2(200) NOT NULL,
  description VARCHAR2(2000),
  logo_media_id NUMBER REFERENCES media_files(id),
  status VARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  verified_at TIMESTAMP,
  verified_by NUMBER REFERENCES users(id),
  rating_avg NUMBER(3,2) DEFAULT 0,
  rating_count NUMBER DEFAULT 0,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP,
  CONSTRAINT sellers_status_chk CHECK (status IN ('PENDING','ACTIVE','SUSPENDED','REJECTED'))
);

CREATE SEQUENCE sellers_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE products (
  id NUMBER PRIMARY KEY,
  seller_id NUMBER NOT NULL REFERENCES sellers(id),
  category_id NUMBER REFERENCES product_categories(id),
  name VARCHAR2(300) NOT NULL,
  description CLOB,
  price_bdt NUMBER(14,2) NOT NULL,
  compare_at_price NUMBER(14,2),
  stock_quantity NUMBER DEFAULT 0 NOT NULL,
  sku VARCHAR2(100),
  status VARCHAR2(20) DEFAULT 'DRAFT' NOT NULL,
  rating_avg NUMBER(3,2) DEFAULT 0,
  rating_count NUMBER DEFAULT 0,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP,
  CONSTRAINT products_status_chk CHECK (status IN ('DRAFT','ACTIVE','INACTIVE','OUT_OF_STOCK','REJECTED'))
);

CREATE SEQUENCE products_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_products_seller ON products(seller_id, status);
CREATE INDEX idx_products_category ON products(category_id, status);
CREATE INDEX idx_products_name ON products(UPPER(name));

CREATE TABLE product_images (
  id NUMBER PRIMARY KEY,
  product_id NUMBER NOT NULL REFERENCES products(id),
  media_id NUMBER NOT NULL REFERENCES media_files(id),
  position NUMBER DEFAULT 0 NOT NULL,
  is_primary NUMBER(1) DEFAULT 0 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE product_images_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_product_images_prod ON product_images(product_id);

CREATE TABLE coupons (
  id NUMBER PRIMARY KEY,
  code VARCHAR2(50) NOT NULL UNIQUE,
  description VARCHAR2(300),
  discount_type VARCHAR2(10) NOT NULL,
  discount_value NUMBER(14,2) NOT NULL,
  min_order_bdt NUMBER(14,2),
  max_uses NUMBER,
  used_count NUMBER DEFAULT 0 NOT NULL,
  per_user_limit NUMBER DEFAULT 1,
  valid_from TIMESTAMP,
  valid_to TIMESTAMP,
  is_active NUMBER(1) DEFAULT 1 NOT NULL,
  seller_id NUMBER REFERENCES sellers(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE coupons_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE cart_items (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  product_id NUMBER NOT NULL REFERENCES products(id),
  quantity NUMBER DEFAULT 1 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  CONSTRAINT cart_items_uq UNIQUE (user_id, product_id)
);

CREATE SEQUENCE cart_items_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_cart_user ON cart_items(user_id);

CREATE TABLE orders (
  id NUMBER PRIMARY KEY,
  order_number VARCHAR2(30) NOT NULL UNIQUE,
  buyer_id NUMBER NOT NULL REFERENCES users(id),
  seller_id NUMBER REFERENCES sellers(id),
  status VARCHAR2(30) DEFAULT 'PENDING' NOT NULL,
  subtotal_bdt NUMBER(14,2) NOT NULL,
  discount_bdt NUMBER(14,2) DEFAULT 0 NOT NULL,
  delivery_fee_bdt NUMBER(14,2) DEFAULT 0 NOT NULL,
  total_bdt NUMBER(14,2) NOT NULL,
  currency VARCHAR2(3) DEFAULT 'BDT' NOT NULL,
  shipping_address CLOB,
  coupon_id NUMBER REFERENCES coupons(id),
  placed_at TIMESTAMP,
  delivered_at TIMESTAMP,
  cancelled_at TIMESTAMP,
  cancel_reason VARCHAR2(500),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP
);

CREATE SEQUENCE orders_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_orders_buyer ON orders(buyer_id, created_at);
CREATE INDEX idx_orders_seller ON orders(seller_id, status);
CREATE INDEX idx_orders_status ON orders(status);

CREATE TABLE order_items (
  id NUMBER PRIMARY KEY,
  order_id NUMBER NOT NULL REFERENCES orders(id),
  product_id NUMBER NOT NULL REFERENCES products(id),
  product_name VARCHAR2(300) NOT NULL,
  unit_price_bdt NUMBER(14,2) NOT NULL,
  quantity NUMBER NOT NULL,
  line_total_bdt NUMBER(14,2) NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE order_items_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_order_items_order ON order_items(order_id);

CREATE TABLE order_status_history (
  id NUMBER PRIMARY KEY,
  order_id NUMBER NOT NULL REFERENCES orders(id),
  status VARCHAR2(30) NOT NULL,
  note VARCHAR2(500),
  changed_by NUMBER REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE order_status_history_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_osh_order ON order_status_history(order_id);

CREATE TABLE returns (
  id NUMBER PRIMARY KEY,
  order_id NUMBER NOT NULL REFERENCES orders(id),
  requester_id NUMBER NOT NULL REFERENCES users(id),
  reason VARCHAR2(50) NOT NULL,
  details VARCHAR2(2000),
  status VARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  refund_amount_bdt NUMBER(14,2),
  resolved_by NUMBER REFERENCES users(id),
  resolved_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE returns_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE product_reviews (
  id NUMBER PRIMARY KEY,
  product_id NUMBER NOT NULL REFERENCES products(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  order_id NUMBER REFERENCES orders(id),
  rating NUMBER(2,1) NOT NULL,
  title VARCHAR2(150),
  review_comment VARCHAR2(2000),
  is_verified_purchase NUMBER(1) DEFAULT 0 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  CONSTRAINT reviews_rating_chk CHECK (rating BETWEEN 1 AND 5)
);

CREATE SEQUENCE product_reviews_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_reviews_product ON product_reviews(product_id);

-- ============ PAYMENTS ============
CREATE TABLE payment_providers (
  id NUMBER PRIMARY KEY,
  code VARCHAR2(30) NOT NULL UNIQUE,
  name VARCHAR2(100) NOT NULL,
  is_active NUMBER(1) DEFAULT 1 NOT NULL,
  is_sandbox NUMBER(1) DEFAULT 1 NOT NULL,
  config CLOB,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE payment_providers_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE payments (
  id NUMBER PRIMARY KEY,
  payment_number VARCHAR2(40) NOT NULL UNIQUE,
  payer_id NUMBER NOT NULL REFERENCES users(id),
  provider_id NUMBER NOT NULL REFERENCES payment_providers(id),
  order_id NUMBER REFERENCES orders(id),
  purpose VARCHAR2(50) DEFAULT 'ORDER' NOT NULL,
  amount_bdt NUMBER(14,2) NOT NULL,
  currency VARCHAR2(3) DEFAULT 'BDT' NOT NULL,
  status VARCHAR2(20) DEFAULT 'INITIATED' NOT NULL,
  provider_ref VARCHAR2(200),
  idempotency_key VARCHAR2(100) NOT NULL UNIQUE,
  metadata CLOB,
  paid_at TIMESTAMP,
  failed_at TIMESTAMP,
  failure_reason VARCHAR2(500),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP
);

CREATE SEQUENCE payments_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_payments_payer ON payments(payer_id, created_at);
CREATE INDEX idx_payments_status ON payments(status);
CREATE INDEX idx_payments_order ON payments(order_id);

CREATE TABLE payment_callbacks (
  id NUMBER PRIMARY KEY,
  payment_id NUMBER REFERENCES payments(id),
  provider_code VARCHAR2(30) NOT NULL,
  payload CLOB NOT NULL,
  signature_valid NUMBER(1),
  processed NUMBER(1) DEFAULT 0 NOT NULL,
  received_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE payment_callbacks_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE refunds (
  id NUMBER PRIMARY KEY,
  payment_id NUMBER NOT NULL REFERENCES payments(id),
  amount_bdt NUMBER(14,2) NOT NULL,
  reason VARCHAR2(500),
  status VARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  provider_ref VARCHAR2(200),
  processed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE refunds_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_refunds_payment ON refunds(payment_id);

-- ============ FOOD & GROCERY ============
CREATE TABLE restaurants (
  id NUMBER PRIMARY KEY,
  owner_id NUMBER REFERENCES users(id),
  name VARCHAR2(200) NOT NULL,
  name_bn VARCHAR2(200),
  description VARCHAR2(2000),
  cuisine_type VARCHAR2(100),
  address CLOB,
  district VARCHAR2(100),
  upazila VARCHAR2(100),
  phone VARCHAR2(20),
  logo_media_id NUMBER REFERENCES media_files(id),
  cover_media_id NUMBER REFERENCES media_files(id),
  latitude NUMBER,
  longitude NUMBER,
  rating_avg NUMBER(3,2) DEFAULT 0,
  rating_count NUMBER DEFAULT 0,
  min_order_bdt NUMBER(14,2) DEFAULT 0,
  delivery_fee_bdt NUMBER(14,2) DEFAULT 0,
  is_open NUMBER(1) DEFAULT 1 NOT NULL,
  status VARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP
);

CREATE SEQUENCE restaurants_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_restaurants_district ON restaurants(district, status);
CREATE INDEX idx_restaurants_name ON restaurants(UPPER(name));

CREATE TABLE restaurant_menus (
  id NUMBER PRIMARY KEY,
  restaurant_id NUMBER NOT NULL REFERENCES restaurants(id),
  category VARCHAR2(100),
  name VARCHAR2(300) NOT NULL,
  name_bn VARCHAR2(300),
  description VARCHAR2(1000),
  price_bdt NUMBER(14,2) NOT NULL,
  image_media_id NUMBER REFERENCES media_files(id),
  is_available NUMBER(1) DEFAULT 1 NOT NULL,
  is_vegetarian NUMBER(1) DEFAULT 0 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP
);

CREATE SEQUENCE restaurant_menus_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_menu_restaurant ON restaurant_menus(restaurant_id, is_available);

CREATE TABLE food_orders (
  id NUMBER PRIMARY KEY,
  order_number VARCHAR2(30) NOT NULL UNIQUE,
  customer_id NUMBER NOT NULL REFERENCES users(id),
  restaurant_id NUMBER NOT NULL REFERENCES restaurants(id),
  status VARCHAR2(30) DEFAULT 'PLACED' NOT NULL,
  items CLOB NOT NULL,
  subtotal_bdt NUMBER(14,2) NOT NULL,
  delivery_fee_bdt NUMBER(14,2) DEFAULT 0 NOT NULL,
  total_bdt NUMBER(14,2) NOT NULL,
  delivery_address CLOB,
  delivery_instructions VARCHAR2(500),
  placed_at TIMESTAMP,
  estimated_delivery_at TIMESTAMP,
  delivered_at TIMESTAMP,
  cancelled_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP
);

CREATE SEQUENCE food_orders_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_food_orders_customer ON food_orders(customer_id, created_at);
CREATE INDEX idx_food_orders_restaurant ON food_orders(restaurant_id, status);

-- ============ DELIVERY ============
CREATE TABLE delivery_partners (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id) UNIQUE,
  vehicle_type VARCHAR2(30),
  vehicle_number VARCHAR2(30),
  status VARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  is_online NUMBER(1) DEFAULT 0 NOT NULL,
  current_lat NUMBER,
  current_lng NUMBER,
  last_location_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP
);

CREATE SEQUENCE delivery_partners_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE deliveries (
  id NUMBER PRIMARY KEY,
  delivery_number VARCHAR2(30) NOT NULL UNIQUE,
  order_id NUMBER REFERENCES orders(id),
  food_order_id NUMBER REFERENCES food_orders(id),
  partner_id NUMBER REFERENCES delivery_partners(id),
  status VARCHAR2(30) DEFAULT 'PENDING' NOT NULL,
  pickup_address CLOB,
  drop_address CLOB,
  pickup_lat NUMBER,
  pickup_lng NUMBER,
  drop_lat NUMBER,
  drop_lng NUMBER,
  distance_km NUMBER,
  fee_bdt NUMBER(14,2) DEFAULT 0 NOT NULL,
  assigned_at TIMESTAMP,
  picked_up_at TIMESTAMP,
  delivered_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP
);

CREATE SEQUENCE deliveries_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_deliveries_partner ON deliveries(partner_id, status);
CREATE INDEX idx_deliveries_status ON deliveries(status);

-- ============ RIDES ============
CREATE TABLE drivers (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id) UNIQUE,
  vehicle_type VARCHAR2(30) NOT NULL,
  vehicle_model VARCHAR2(100),
  vehicle_number VARCHAR2(30) NOT NULL,
  license_number VARCHAR2(50),
  status VARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  is_online NUMBER(1) DEFAULT 0 NOT NULL,
  current_lat NUMBER,
  current_lng NUMBER,
  rating_avg NUMBER(3,2) DEFAULT 0,
  rating_count NUMBER DEFAULT 0,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP
);

CREATE SEQUENCE drivers_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_drivers_online ON drivers(is_online, current_lat, current_lng);

CREATE TABLE rides (
  id NUMBER PRIMARY KEY,
  ride_number VARCHAR2(30) NOT NULL UNIQUE,
  rider_id NUMBER NOT NULL REFERENCES users(id),
  driver_id NUMBER REFERENCES drivers(id),
  status VARCHAR2(30) DEFAULT 'REQUESTED' NOT NULL,
  pickup_address VARCHAR2(500),
  drop_address VARCHAR2(500),
  pickup_lat NUMBER,
  pickup_lng NUMBER,
  drop_lat NUMBER,
  drop_lng NUMBER,
  distance_km NUMBER,
  estimated_fare_bdt NUMBER(14,2),
  final_fare_bdt NUMBER(14,2),
  currency VARCHAR2(3) DEFAULT 'BDT' NOT NULL,
  requested_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  accepted_at TIMESTAMP,
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  cancelled_at TIMESTAMP,
  cancel_reason VARCHAR2(300),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP
);

CREATE SEQUENCE rides_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_rides_rider ON rides(rider_id, created_at);
CREATE INDEX idx_rides_driver ON rides(driver_id, status);
CREATE INDEX idx_rides_status ON rides(status);

-- ============ BUSINESS / ADS ============
CREATE TABLE businesses (
  id NUMBER PRIMARY KEY,
  owner_id NUMBER NOT NULL REFERENCES users(id),
  name VARCHAR2(200) NOT NULL,
  name_bn VARCHAR2(200),
  business_type VARCHAR2(100),
  description VARCHAR2(2000),
  address CLOB,
  district VARCHAR2(100),
  upazila VARCHAR2(100),
  phone VARCHAR2(20),
  email VARCHAR2(255),
  logo_media_id NUMBER REFERENCES media_files(id),
  status VARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  verified_at TIMESTAMP,
  verified_by NUMBER REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP
);

CREATE SEQUENCE businesses_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE advertisements (
  id NUMBER PRIMARY KEY,
  advertiser_id NUMBER NOT NULL REFERENCES users(id),
  business_id NUMBER REFERENCES businesses(id),
  title VARCHAR2(200) NOT NULL,
  body VARCHAR2(2000),
  image_media_id NUMBER REFERENCES media_files(id),
  target_url VARCHAR2(500),
  placement VARCHAR2(50) DEFAULT 'FEED' NOT NULL,
  budget_bdt NUMBER(14,2),
  spent_bdt NUMBER(14,2) DEFAULT 0 NOT NULL,
  status VARCHAR2(20) DEFAULT 'PENDING_REVIEW' NOT NULL,
  starts_at TIMESTAMP,
  ends_at TIMESTAMP,
  reviewed_by NUMBER REFERENCES users(id),
  reviewed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE advertisements_seq START WITH 1 INCREMENT BY 1 NOCACHE;

-- ============ MINI PROGRAMS / DEVELOPER ============
CREATE TABLE mini_apps (
  id NUMBER PRIMARY KEY,
  developer_id NUMBER NOT NULL REFERENCES users(id),
  name VARCHAR2(150) NOT NULL,
  name_bn VARCHAR2(150),
  description VARCHAR2(2000),
  icon_media_id NUMBER REFERENCES media_files(id),
  category VARCHAR2(100),
  entry_url VARCHAR2(500) NOT NULL,
  permissions CLOB,
  status VARCHAR2(20) DEFAULT 'DRAFT' NOT NULL,
  version VARCHAR2(20) DEFAULT '1.0.0' NOT NULL,
  install_count NUMBER DEFAULT 0 NOT NULL,
  rating_avg NUMBER(3,2) DEFAULT 0,
  submitted_at TIMESTAMP,
  reviewed_by NUMBER REFERENCES users(id),
  reviewed_at TIMESTAMP,
  review_note VARCHAR2(1000),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP
);

CREATE SEQUENCE mini_apps_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_miniapps_status ON mini_apps(status);

CREATE TABLE mini_app_installs (
  id NUMBER PRIMARY KEY,
  mini_app_id NUMBER NOT NULL REFERENCES mini_apps(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT miniapp_installs_uq UNIQUE (mini_app_id, user_id)
);

CREATE SEQUENCE mini_app_installs_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE mini_app_analytics (
  id NUMBER PRIMARY KEY,
  mini_app_id NUMBER NOT NULL REFERENCES mini_apps(id),
  event_type VARCHAR2(50) NOT NULL,
  user_id NUMBER REFERENCES users(id),
  metadata CLOB,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE mini_app_analytics_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_miniapp_analytics ON mini_app_analytics(mini_app_id, created_at);

-- ============ BANGLADESH GEOGRAPHY ============
CREATE TABLE districts (
  id NUMBER PRIMARY KEY,
  name_en VARCHAR2(100) NOT NULL UNIQUE,
  name_bn VARCHAR2(100),
  division VARCHAR2(100)
);

CREATE SEQUENCE districts_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE upazilas (
  id NUMBER PRIMARY KEY,
  district_id NUMBER NOT NULL REFERENCES districts(id),
  name_en VARCHAR2(100) NOT NULL,
  name_bn VARCHAR2(100),
  CONSTRAINT upazilas_uq UNIQUE (district_id, name_en)
);

CREATE SEQUENCE upazilas_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_upazilas_district ON upazilas(district_id);

-- ============ SEED: PAYMENT PROVIDERS (sandbox-ready) ============
INSERT INTO payment_providers (id, code, name, is_active, is_sandbox) VALUES (1, 'BKASH', 'bKash', 1, 1);
INSERT INTO payment_providers (id, code, name, is_active, is_sandbox) VALUES (2, 'NAGAD', 'Nagad', 1, 1);
INSERT INTO payment_providers (id, code, name, is_active, is_sandbox) VALUES (3, 'ROCKET', 'Rocket', 1, 1);
INSERT INTO payment_providers (id, code, name, is_active, is_sandbox) VALUES (4, 'BANK', 'Bank Gateway', 1, 1);
INSERT INTO payment_providers (id, code, name, is_active, is_sandbox) VALUES (5, 'SANDBOX', 'Sandbox (dev)', 1, 1);

DROP SEQUENCE payment_providers_seq;
CREATE SEQUENCE payment_providers_seq START WITH 100 INCREMENT BY 1 NOCACHE;

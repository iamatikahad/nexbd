-- 004_platform.sql — Notifications, wallet, support, settings, verification,
-- 2FA, trusted devices, wishlist, variants, reviews, ratings, staff, config.
-- Plain SQL only (migration runner does not support PL/SQL blocks).

-- ============ USER SETTINGS & PREFERENCES ============
CREATE TABLE user_settings (
  user_id NUMBER PRIMARY KEY REFERENCES users(id),
  language VARCHAR2(10) DEFAULT 'en' NOT NULL,
  theme VARCHAR2(20) DEFAULT 'light' NOT NULL,
  font_size VARCHAR2(10) DEFAULT 'medium' NOT NULL,
  reduced_motion NUMBER(1) DEFAULT 0 NOT NULL,
  high_contrast NUMBER(1) DEFAULT 0 NOT NULL,
  updated_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE TABLE notification_preferences (
  user_id NUMBER PRIMARY KEY REFERENCES users(id),
  chat NUMBER(1) DEFAULT 1 NOT NULL,
  social NUMBER(1) DEFAULT 1 NOT NULL,
  payments NUMBER(1) DEFAULT 1 NOT NULL,
  promotions NUMBER(1) DEFAULT 0 NOT NULL,
  security NUMBER(1) DEFAULT 1 NOT NULL,
  updated_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

-- ============ NOTIFICATIONS ============
CREATE TABLE notifications (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  type VARCHAR2(40) NOT NULL,
  title VARCHAR2(200) NOT NULL,
  body VARCHAR2(1000),
  link VARCHAR2(300),
  is_read NUMBER(1) DEFAULT 0 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE notifications_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_notifications_user ON notifications(user_id, is_read, created_at);

-- ============ SUPPORT & FAQ ============
CREATE TABLE support_tickets (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  subject VARCHAR2(200) NOT NULL,
  category VARCHAR2(40) DEFAULT 'GENERAL' NOT NULL,
  status VARCHAR2(20) DEFAULT 'OPEN' NOT NULL,
  priority VARCHAR2(10) DEFAULT 'NORMAL' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  closed_at TIMESTAMP,
  CONSTRAINT tickets_status_chk CHECK (status IN ('OPEN','IN_PROGRESS','RESOLVED','CLOSED')),
  CONSTRAINT tickets_priority_chk CHECK (priority IN ('LOW','NORMAL','HIGH','URGENT'))
);
CREATE SEQUENCE support_tickets_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_tickets_user ON support_tickets(user_id, created_at);

CREATE TABLE support_ticket_replies (
  id NUMBER PRIMARY KEY,
  ticket_id NUMBER NOT NULL REFERENCES support_tickets(id),
  author_id NUMBER NOT NULL REFERENCES users(id),
  is_staff NUMBER(1) DEFAULT 0 NOT NULL,
  body CLOB NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE ticket_replies_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_ticket_replies ON support_ticket_replies(ticket_id, created_at);

CREATE TABLE faqs (
  id NUMBER PRIMARY KEY,
  category VARCHAR2(50) DEFAULT 'GENERAL' NOT NULL,
  question VARCHAR2(300) NOT NULL,
  answer CLOB NOT NULL,
  sort_order NUMBER DEFAULT 0,
  is_published NUMBER(1) DEFAULT 1 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE faqs_seq START WITH 1 INCREMENT BY 1 NOCACHE;

-- ============ WALLET ============
CREATE TABLE wallet_accounts (
  user_id NUMBER PRIMARY KEY REFERENCES users(id),
  balance_bdt NUMBER(14,2) DEFAULT 0 NOT NULL,
  pin_hash VARCHAR2(100),
  daily_send_limit_bdt NUMBER(14,2) DEFAULT 50000 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP
);

CREATE TABLE wallet_transactions (
  id NUMBER PRIMARY KEY,
  wallet_user_id NUMBER NOT NULL REFERENCES users(id),
  counterparty_id NUMBER REFERENCES users(id),
  type VARCHAR2(20) NOT NULL,
  amount_bdt NUMBER(14,2) NOT NULL,
  balance_after_bdt NUMBER(14,2) NOT NULL,
  ref_type VARCHAR2(30),
  ref_id NUMBER,
  note VARCHAR2(300),
  status VARCHAR2(15) DEFAULT 'COMPLETED' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT wallet_tx_type_chk CHECK (type IN ('TOPUP','SEND','RECEIVE','WITHDRAW','PAYMENT','REFUND','ADJUSTMENT')),
  CONSTRAINT wallet_tx_status_chk CHECK (status IN ('PENDING','COMPLETED','FAILED','REVERSED'))
);
CREATE SEQUENCE wallet_tx_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_wallet_tx_user ON wallet_transactions(wallet_user_id, created_at);

-- ============ AUTH EXTRAS: 2FA, TRUSTED DEVICES, VERIFICATION ============
CREATE TABLE user_totp (
  user_id NUMBER PRIMARY KEY REFERENCES users(id),
  secret VARCHAR2(64) NOT NULL,
  enabled NUMBER(1) DEFAULT 0 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE TABLE trusted_devices (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  device_id VARCHAR2(100) NOT NULL,
  label VARCHAR2(150),
  trusted_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  last_used_at TIMESTAMP,
  revoked_at TIMESTAMP,
  CONSTRAINT trusted_devices_uq UNIQUE (user_id, device_id)
);
CREATE SEQUENCE trusted_devices_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE user_verifications (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  type VARCHAR2(30) DEFAULT 'PROFILE' NOT NULL,
  status VARCHAR2(15) DEFAULT 'PENDING' NOT NULL,
  note VARCHAR2(500),
  reviewed_by NUMBER REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  reviewed_at TIMESTAMP
);
CREATE SEQUENCE user_verifications_seq START WITH 1 INCREMENT BY 1 NOCACHE;

-- ============ COMMERCE EXTRAS ============
CREATE TABLE wishlists (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  product_id NUMBER NOT NULL REFERENCES products(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT wishlists_uq UNIQUE (user_id, product_id)
);
CREATE SEQUENCE wishlists_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_wishlists_user ON wishlists(user_id);

CREATE TABLE product_variants (
  id NUMBER PRIMARY KEY,
  product_id NUMBER NOT NULL REFERENCES products(id),
  name VARCHAR2(150) NOT NULL,
  sku VARCHAR2(60),
  price_bdt NUMBER(14,2),
  stock_qty NUMBER DEFAULT 0 NOT NULL,
  is_active NUMBER(1) DEFAULT 1 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE product_variants_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_variants_product ON product_variants(product_id);

CREATE TABLE restaurant_reviews (
  id NUMBER PRIMARY KEY,
  restaurant_id NUMBER NOT NULL REFERENCES restaurants(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  order_id NUMBER REFERENCES food_orders(id),
  rating NUMBER(2,1) NOT NULL,
  review CLOB,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT rest_reviews_rating_chk CHECK (rating BETWEEN 0.5 AND 5)
);
CREATE SEQUENCE restaurant_reviews_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_rest_reviews ON restaurant_reviews(restaurant_id);

-- ============ SOCIAL EXTRAS ============
CREATE TABLE story_reactions (
  id NUMBER PRIMARY KEY,
  story_id NUMBER NOT NULL REFERENCES stories(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  reaction VARCHAR2(20) NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT story_reactions_uq UNIQUE (story_id, user_id)
);
CREATE SEQUENCE story_reactions_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE post_mentions (
  id NUMBER PRIMARY KEY,
  post_id NUMBER NOT NULL REFERENCES posts(id),
  mentioned_user_id NUMBER NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT post_mentions_uq UNIQUE (post_id, mentioned_user_id)
);
CREATE SEQUENCE post_mentions_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_post_mentions_user ON post_mentions(mentioned_user_id);

-- ============ MINI APPS EXTRAS ============
CREATE TABLE mini_app_reviews (
  id NUMBER PRIMARY KEY,
  mini_app_id NUMBER NOT NULL REFERENCES mini_apps(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  rating NUMBER(2,1) NOT NULL,
  review CLOB,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT miniapp_reviews_uq UNIQUE (mini_app_id, user_id),
  CONSTRAINT miniapp_reviews_rating_chk CHECK (rating BETWEEN 0.5 AND 5)
);
CREATE SEQUENCE mini_app_reviews_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE mini_app_favorites (
  user_id NUMBER NOT NULL REFERENCES users(id),
  mini_app_id NUMBER NOT NULL REFERENCES mini_apps(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT mini_app_favorites_pk PRIMARY KEY (user_id, mini_app_id)
);

-- ============ RIDE EXTRAS ============
CREATE TABLE ride_ratings (
  id NUMBER PRIMARY KEY,
  ride_id NUMBER NOT NULL REFERENCES rides(id),
  rater_id NUMBER NOT NULL REFERENCES users(id),
  ratee_id NUMBER NOT NULL REFERENCES users(id),
  score NUMBER(2,1) NOT NULL,
  review_text VARCHAR2(500),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT ride_ratings_uq UNIQUE (ride_id, rater_id),
  CONSTRAINT ride_ratings_score_chk CHECK (score BETWEEN 1 AND 5)
);
CREATE SEQUENCE ride_ratings_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_ride_ratings_ratee ON ride_ratings(ratee_id);

-- ============ BUSINESS EXTRAS ============
CREATE TABLE business_staff (
  id NUMBER PRIMARY KEY,
  business_id NUMBER NOT NULL REFERENCES businesses(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  staff_role VARCHAR2(30) DEFAULT 'STAFF' NOT NULL,
  status VARCHAR2(15) DEFAULT 'ACTIVE' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT business_staff_uq UNIQUE (business_id, user_id)
);
CREATE SEQUENCE business_staff_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE business_customers (
  id NUMBER PRIMARY KEY,
  business_id NUMBER NOT NULL REFERENCES businesses(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  total_orders NUMBER DEFAULT 0 NOT NULL,
  total_spent_bdt NUMBER(14,2) DEFAULT 0 NOT NULL,
  last_order_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT business_customers_uq UNIQUE (business_id, user_id)
);
CREATE SEQUENCE business_customers_seq START WITH 1 INCREMENT BY 1 NOCACHE;

-- ============ PLATFORM / ADMIN ============
CREATE TABLE system_config (
  config_key VARCHAR2(100) PRIMARY KEY,
  config_value CLOB,
  description VARCHAR2(300),
  updated_by NUMBER REFERENCES users(id),
  updated_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE TABLE call_history (
  id NUMBER PRIMARY KEY,
  caller_id NUMBER NOT NULL REFERENCES users(id),
  callee_id NUMBER NOT NULL REFERENCES users(id),
  conversation_id NUMBER REFERENCES conversations(id),
  call_type VARCHAR2(10) NOT NULL,
  status VARCHAR2(15) DEFAULT 'MISSED' NOT NULL,
  started_at TIMESTAMP,
  ended_at TIMESTAMP,
  duration_sec NUMBER,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT call_type_chk CHECK (call_type IN ('VOICE','VIDEO')),
  CONSTRAINT call_status_chk CHECK (status IN ('COMPLETED','MISSED','DECLINED','FAILED'))
);
CREATE SEQUENCE call_history_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_call_history_user ON call_history(caller_id, created_at);
CREATE INDEX idx_call_history_callee ON call_history(callee_id, created_at);

-- ============ SAFE COLUMN ADDITIONS (new columns only; verified absent) ============
ALTER TABLE food_orders ADD scheduled_for TIMESTAMP;
ALTER TABLE rides ADD vehicle_type VARCHAR2(20) DEFAULT 'BIKE' NOT NULL;
ALTER TABLE users ADD last_lat NUMBER;
ALTER TABLE users ADD last_lng NUMBER;
ALTER TABLE users ADD last_location_at TIMESTAMP;
ALTER TABLE users ADD is_verified NUMBER(1) DEFAULT 0 NOT NULL;

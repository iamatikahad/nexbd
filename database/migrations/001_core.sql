-- 001_core.sql — Identity, auth, RBAC, media, audit foundation
-- Plain SQL only (no PL/SQL blocks). Oracle 12c compatible.

-- ============ RBAC ============
CREATE TABLE roles (
  id NUMBER PRIMARY KEY,
  code VARCHAR2(50) NOT NULL UNIQUE,
  name VARCHAR2(100) NOT NULL,
  description VARCHAR2(500),
  is_system NUMBER(1) DEFAULT 1 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP
);

CREATE SEQUENCE roles_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE permissions (
  id NUMBER PRIMARY KEY,
  code VARCHAR2(100) NOT NULL UNIQUE,
  description VARCHAR2(500),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE permissions_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE role_permissions (
  id NUMBER PRIMARY KEY,
  role_id NUMBER NOT NULL REFERENCES roles(id),
  permission_id NUMBER NOT NULL REFERENCES permissions(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT role_permissions_uq UNIQUE (role_id, permission_id)
);

CREATE SEQUENCE role_permissions_seq START WITH 1 INCREMENT BY 1 NOCACHE;

-- ============ USERS ============
CREATE TABLE users (
  id NUMBER PRIMARY KEY,
  phone VARCHAR2(20),
  email VARCHAR2(255),
  username VARCHAR2(50),
  display_name VARCHAR2(100),
  first_name VARCHAR2(50),
  last_name VARCHAR2(50),
  bio CLOB,
  password_hash VARCHAR2(255),
  avatar_url VARCHAR2(500),
  cover_url VARCHAR2(500),
  status VARCHAR2(30) DEFAULT 'PENDING_VERIFICATION' NOT NULL,
  locale VARCHAR2(5) DEFAULT 'bn' NOT NULL,
  timezone VARCHAR2(50) DEFAULT 'Asia/Dhaka' NOT NULL,
  is_online NUMBER(1) DEFAULT 0 NOT NULL,
  last_seen_at TIMESTAMP,
  phone_verified_at TIMESTAMP,
  email_verified_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP,
  CONSTRAINT users_phone_uq UNIQUE (phone),
  CONSTRAINT users_email_uq UNIQUE (email),
  CONSTRAINT users_username_uq UNIQUE (username),
  CONSTRAINT users_status_chk CHECK (status IN ('PENDING_VERIFICATION','ACTIVE','SUSPENDED','DEACTIVATED','DELETED'))
);

CREATE SEQUENCE users_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_users_status ON users(status);
-- phone/email/username already indexed via UNIQUE constraints

CREATE TABLE user_roles (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  role_id NUMBER NOT NULL REFERENCES roles(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  deleted_at TIMESTAMP,
  CONSTRAINT user_roles_uq UNIQUE (user_id, role_id)
);

CREATE SEQUENCE user_roles_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_user_roles_user ON user_roles(user_id);

CREATE TABLE user_privacy (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id) UNIQUE,
  profile_visibility VARCHAR2(20) DEFAULT 'EVERYONE' NOT NULL,
  last_seen_visibility VARCHAR2(20) DEFAULT 'FRIENDS' NOT NULL,
  online_status_visibility VARCHAR2(20) DEFAULT 'EVERYONE' NOT NULL,
  story_visibility VARCHAR2(20) DEFAULT 'EVERYONE' NOT NULL,
  message_requests_from VARCHAR2(20) DEFAULT 'EVERYONE' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP
);

CREATE SEQUENCE user_privacy_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE user_devices (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  device_id VARCHAR2(255),
  device_name VARCHAR2(255),
  platform VARCHAR2(50),
  push_token VARCHAR2(500),
  last_seen_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP,
  CONSTRAINT user_devices_uq UNIQUE (user_id, device_id)
);

CREATE SEQUENCE user_devices_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_user_devices_user ON user_devices(user_id);

CREATE TABLE login_history (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  device_id VARCHAR2(255),
  device_name VARCHAR2(255),
  platform VARCHAR2(50),
  ip_address VARCHAR2(64),
  login_method VARCHAR2(30),
  success NUMBER(1) DEFAULT 1 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE login_history_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_login_history_user ON login_history(user_id, created_at);

-- ============ AUTH TOKENS / OTP ============
CREATE TABLE refresh_tokens (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  token_hash VARCHAR2(128) NOT NULL UNIQUE,
  device_id VARCHAR2(255),
  expires_at TIMESTAMP NOT NULL,
  revoked_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE refresh_tokens_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id);

CREATE TABLE otp_codes (
  id NUMBER PRIMARY KEY,
  phone VARCHAR2(20) NOT NULL,
  otp_hash VARCHAR2(128) NOT NULL,
  purpose VARCHAR2(30) DEFAULT 'REGISTER' NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  attempts NUMBER DEFAULT 0 NOT NULL,
  used_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP
);

CREATE SEQUENCE otp_codes_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_otp_codes_phone ON otp_codes(phone, purpose, used_at);

-- ============ MEDIA ============
CREATE TABLE media_files (
  id NUMBER PRIMARY KEY,
  owner_id NUMBER NOT NULL REFERENCES users(id),
  purpose VARCHAR2(50) DEFAULT 'GENERAL' NOT NULL,
  original_name VARCHAR2(255),
  stored_name VARCHAR2(255) NOT NULL,
  mime_type VARCHAR2(100) NOT NULL,
  size_bytes NUMBER,
  checksum_sha256 VARCHAR2(64),
  is_public NUMBER(1) DEFAULT 0 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP
);

CREATE SEQUENCE media_files_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_media_owner ON media_files(owner_id);

-- ============ AUDIT ============
CREATE TABLE audit_logs (
  id NUMBER PRIMARY KEY,
  actor_user_id NUMBER REFERENCES users(id),
  action VARCHAR2(100) NOT NULL,
  entity_type VARCHAR2(50),
  entity_id NUMBER,
  details CLOB,
  ip_address VARCHAR2(64),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE audit_logs_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_audit_actor ON audit_logs(actor_user_id, created_at);
CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id);

-- ============ ACCOUNT LIFECYCLE ============
CREATE TABLE account_deletion_requests (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  reason VARCHAR2(1000),
  status VARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  reviewed_by NUMBER REFERENCES users(id),
  reviewed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE account_deletion_requests_seq START WITH 1 INCREMENT BY 1 NOCACHE;

-- ============ SEED: ROLES ============
INSERT INTO roles (id, code, name, description, is_system) VALUES (1, 'USER', 'User', 'Regular app user', 1);
INSERT INTO roles (id, code, name, description, is_system) VALUES (2, 'SELLER', 'Seller', 'Marketplace seller', 1);
INSERT INTO roles (id, code, name, description, is_system) VALUES (3, 'MERCHANT', 'Merchant', 'Business merchant', 1);
INSERT INTO roles (id, code, name, description, is_system) VALUES (4, 'RESTAURANT', 'Restaurant', 'Restaurant partner', 1);
INSERT INTO roles (id, code, name, description, is_system) VALUES (5, 'DELIVERY_PARTNER', 'Delivery Partner', 'Delivery workforce', 1);
INSERT INTO roles (id, code, name, description, is_system) VALUES (6, 'DRIVER', 'Driver', 'Ride-hailing driver', 1);
INSERT INTO roles (id, code, name, description, is_system) VALUES (7, 'BUSINESS', 'Business', 'Registered business account', 1);
INSERT INTO roles (id, code, name, description, is_system) VALUES (8, 'DEVELOPER', 'Developer', 'Mini-app developer', 1);
INSERT INTO roles (id, code, name, description, is_system) VALUES (9, 'CREATOR', 'Creator', 'Content creator', 1);
INSERT INTO roles (id, code, name, description, is_system) VALUES (10, 'ADMIN', 'Admin', 'Administrator', 1);
INSERT INTO roles (id, code, name, description, is_system) VALUES (11, 'SUPER_ADMIN', 'Super Admin', 'Full system access', 1);

-- Recreate sequence above seeded ids (12c has no RESTART)
DROP SEQUENCE roles_seq;
CREATE SEQUENCE roles_seq START WITH 100 INCREMENT BY 1 NOCACHE;

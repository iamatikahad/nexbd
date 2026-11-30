-- ============================================================================
-- 006_chat_advanced.sql — Advanced chat, profile, presence, privacy, business
-- chat, calls, drafts, scheduled messages, polls, encryption device registry.
-- ADDITIVE ONLY: new tables + new columns; no existing data is modified.
-- ============================================================================

-- ---------- message payload extensions ----------
ALTER TABLE messages ADD thread_root_id NUMBER REFERENCES messages(id);
ALTER TABLE messages ADD client_msg_id VARCHAR2(64);
ALTER TABLE messages ADD is_silent NUMBER(1) DEFAULT 0 NOT NULL;
ALTER TABLE messages ADD is_announcement NUMBER(1) DEFAULT 0 NOT NULL;
ALTER TABLE messages ADD contact_user_id NUMBER REFERENCES users(id);
ALTER TABLE messages ADD ref_type VARCHAR2(30);
ALTER TABLE messages ADD ref_id NUMBER;
ALTER TABLE messages ADD poll_id NUMBER;
CREATE INDEX idx_messages_thread ON messages(thread_root_id);
-- client_msg_id dedupe is enforced in application code (re-send safety);
-- a non-unique index keeps lookups fast without blocking legacy NULL rows.
CREATE INDEX idx_messages_client ON messages(conversation_id, sender_id, client_msg_id);

ALTER TABLE messages DROP CONSTRAINT messages_type_chk;
ALTER TABLE messages ADD CONSTRAINT messages_type_chk CHECK (msg_type IN (
  'TEXT','IMAGE','VIDEO','VOICE','FILE','AUDIO','LOCATION','CONTACT','SYSTEM','STICKER',
  'POLL','QUIZ','PRODUCT','ORDER','MINIAPP','PAYMENT_REQUEST','BUSINESS_CARD','LIVE_LOCATION'
));

-- ---------- per-member chat organization ----------
ALTER TABLE conversation_members ADD is_pinned NUMBER(1) DEFAULT 0 NOT NULL;
ALTER TABLE conversation_members ADD is_archived NUMBER(1) DEFAULT 0 NOT NULL;
ALTER TABLE conversation_members ADD is_muted NUMBER(1) DEFAULT 0 NOT NULL;
ALTER TABLE conversation_members ADD muted_until TIMESTAMP;
ALTER TABLE conversation_members ADD wallpaper VARCHAR2(500);
ALTER TABLE conversation_members ADD notify_mode VARCHAR2(20) DEFAULT 'ALL' NOT NULL;
-- notify_mode: ALL (default), MENTIONS (only @mentions), NONE (silent)

CREATE TABLE chat_folders (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  name VARCHAR2(100) NOT NULL,
  sort_order NUMBER DEFAULT 0 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP
);
CREATE SEQUENCE chat_folders_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE UNIQUE INDEX uq_chat_folders ON chat_folders(user_id, name);

CREATE TABLE chat_folder_members (
  folder_id NUMBER NOT NULL REFERENCES chat_folders(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  conversation_id NUMBER NOT NULL REFERENCES conversations(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT chat_folder_members_pk PRIMARY KEY (folder_id, conversation_id)
);
CREATE INDEX idx_folder_members_user ON chat_folder_members(user_id, conversation_id);

-- ---------- drafts & scheduled messages ----------
CREATE TABLE message_drafts (
  user_id NUMBER NOT NULL REFERENCES users(id),
  conversation_id NUMBER NOT NULL REFERENCES conversations(id),
  msg_type VARCHAR2(20) DEFAULT 'TEXT' NOT NULL,
  content CLOB,
  media_id NUMBER REFERENCES media_files(id),
  updated_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT message_drafts_pk PRIMARY KEY (user_id, conversation_id)
);

CREATE TABLE scheduled_messages (
  id NUMBER PRIMARY KEY,
  conversation_id NUMBER NOT NULL REFERENCES conversations(id),
  sender_id NUMBER NOT NULL REFERENCES users(id),
  msg_type VARCHAR2(20) DEFAULT 'TEXT' NOT NULL,
  content CLOB,
  media_id NUMBER REFERENCES media_files(id),
  reply_to_id NUMBER REFERENCES messages(id),
  send_at TIMESTAMP NOT NULL,
  status VARCHAR2(15) DEFAULT 'PENDING' NOT NULL,
  message_id NUMBER REFERENCES messages(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT scheduled_status_chk CHECK (status IN ('PENDING','SENT','CANCELLED','FAILED'))
);
CREATE SEQUENCE scheduled_messages_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_scheduled_due ON scheduled_messages(status, send_at);

-- ---------- polls / quizzes ----------
CREATE TABLE polls (
  id NUMBER PRIMARY KEY,
  message_id NUMBER NOT NULL REFERENCES messages(id) UNIQUE,
  question CLOB NOT NULL,
  allow_multiple NUMBER(1) DEFAULT 0 NOT NULL,
  is_quiz NUMBER(1) DEFAULT 0 NOT NULL,
  correct_option_id NUMBER,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE polls_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE poll_options (
  id NUMBER PRIMARY KEY,
  poll_id NUMBER NOT NULL REFERENCES polls(id),
  text VARCHAR2(500) NOT NULL,
  sort_order NUMBER DEFAULT 0 NOT NULL
);
CREATE SEQUENCE poll_options_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_poll_options_poll ON poll_options(poll_id, sort_order);

CREATE TABLE poll_votes (
  poll_id NUMBER NOT NULL REFERENCES polls(id),
  option_id NUMBER NOT NULL REFERENCES poll_options(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  voted_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT poll_votes_uq UNIQUE (poll_id, option_id, user_id)
);
CREATE INDEX idx_poll_votes_poll ON poll_votes(poll_id);

-- ---------- delivery receipts ----------
CREATE TABLE message_receipts (
  message_id NUMBER NOT NULL REFERENCES messages(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  delivered_at TIMESTAMP,
  read_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT message_receipts_pk PRIMARY KEY (message_id, user_id)
);
CREATE INDEX idx_receipts_user ON message_receipts(user_id);

-- ---------- group invites & join approval ----------
CREATE TABLE group_invites (
  id NUMBER PRIMARY KEY,
  conversation_id NUMBER NOT NULL REFERENCES conversations(id),
  token VARCHAR2(64) NOT NULL UNIQUE,
  created_by NUMBER NOT NULL REFERENCES users(id),
  max_uses NUMBER,
  use_count NUMBER DEFAULT 0 NOT NULL,
  expires_at TIMESTAMP,
  revoked_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE group_invites_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_invites_conv ON group_invites(conversation_id);

CREATE TABLE group_join_requests (
  id NUMBER PRIMARY KEY,
  conversation_id NUMBER NOT NULL REFERENCES conversations(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  status VARCHAR2(15) DEFAULT 'PENDING' NOT NULL,
  decided_by NUMBER REFERENCES users(id),
  decided_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT join_req_status_chk CHECK (status IN ('PENDING','APPROVED','DECLINED')),
  CONSTRAINT join_req_uq UNIQUE (conversation_id, user_id)
);
CREATE SEQUENCE group_join_requests_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_join_req_conv ON group_join_requests(conversation_id, status);

-- ---------- calls (extends legacy call_history for 1:1; groups use this) ----------
CREATE TABLE calls (
  id NUMBER PRIMARY KEY,
  conversation_id NUMBER NOT NULL REFERENCES conversations(id),
  caller_id NUMBER NOT NULL REFERENCES users(id),
  call_type VARCHAR2(10) NOT NULL,
  status VARCHAR2(15) DEFAULT 'RINGING' NOT NULL,
  is_group NUMBER(1) DEFAULT 0 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  answered_at TIMESTAMP,
  ended_at TIMESTAMP,
  CONSTRAINT calls_type_chk CHECK (call_type IN ('VOICE','VIDEO')),
  CONSTRAINT calls_status_chk CHECK (status IN ('RINGING','ACTIVE','COMPLETED','MISSED','DECLINED','FAILED','CANCELLED'))
);
CREATE SEQUENCE calls_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_calls_conv ON calls(conversation_id, created_at);
CREATE INDEX idx_calls_caller ON calls(caller_id, created_at);

CREATE TABLE call_participants (
  call_id NUMBER NOT NULL REFERENCES calls(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  invited_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  joined_at TIMESTAMP,
  left_at TIMESTAMP,
  CONSTRAINT call_participants_pk PRIMARY KEY (call_id, user_id)
);

-- ---------- business chat ----------
CREATE TABLE business_chat_settings (
  business_id NUMBER PRIMARY KEY REFERENCES businesses(id),
  auto_reply_enabled NUMBER(1) DEFAULT 0 NOT NULL,
  welcome_message CLOB,
  away_message CLOB,
  away_from VARCHAR2(5),
  away_to VARCHAR2(5),
  quick_replies CLOB, -- JSON array of {label, text}
  updated_at TIMESTAMP
);

CREATE TABLE business_chat_agents (
  business_id NUMBER NOT NULL REFERENCES businesses(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  is_primary NUMBER(1) DEFAULT 0 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT business_chat_agents_pk PRIMARY KEY (business_id, user_id)
);

CREATE TABLE chat_customer_labels (
  conversation_id NUMBER NOT NULL REFERENCES conversations(id),
  label VARCHAR2(50) NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT chat_labels_pk PRIMARY KEY (conversation_id, label)
);

CREATE TABLE chat_assignments (
  conversation_id NUMBER PRIMARY KEY REFERENCES conversations(id),
  agent_user_id NUMBER NOT NULL REFERENCES users(id),
  assigned_by NUMBER REFERENCES users(id),
  assigned_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

-- ---------- extended user profile ----------
CREATE TABLE user_profiles (
  user_id NUMBER PRIMARY KEY REFERENCES users(id),
  date_of_birth TIMESTAMP,
  gender VARCHAR2(20),
  country VARCHAR2(100),
  city VARCHAR2(100),
  profession VARCHAR2(100),
  education VARCHAR2(200),
  website VARCHAR2(500),
  social_links CLOB,        -- JSON {facebook, instagram, ...}
  interests CLOB,           -- JSON array of strings
  relationship_status VARCHAR2(30),
  custom_status VARCHAR2(150),
  profile_theme VARCHAR2(30) DEFAULT 'default',
  phone_visibility VARCHAR2(20) DEFAULT 'FRIENDS',
  birthday_visibility VARCHAR2(20) DEFAULT 'FRIENDS',
  friends_visibility VARCHAR2(20) DEFAULT 'FRIENDS',
  updated_at TIMESTAMP
);

CREATE TABLE profile_photo_history (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  media_id NUMBER NOT NULL REFERENCES media_files(id),
  set_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE profile_photo_history_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_photo_history_user ON profile_photo_history(user_id, set_at);

CREATE TABLE user_featured (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  item_type VARCHAR2(20) NOT NULL, -- POST, PHOTO, LINK
  item_id NUMBER NOT NULL,
  sort_order NUMBER DEFAULT 0 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE user_featured_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE UNIQUE INDEX uq_user_featured ON user_featured(user_id, item_type, item_id);

-- ---------- encryption device registry (key material stays client-side) ----------
CREATE TABLE encryption_devices (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  device_id VARCHAR2(128) NOT NULL,
  label VARCHAR2(150),
  public_key CLOB NOT NULL,
  fingerprint VARCHAR2(128),
  verified_at TIMESTAMP,
  verified_by NUMBER REFERENCES users(id),
  revoked_at TIMESTAMP,
  last_seen_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT enc_devices_uq UNIQUE (user_id, device_id)
);
CREATE SEQUENCE encryption_devices_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_enc_devices_user ON encryption_devices(user_id);

CREATE TABLE conversation_key_packages (
  id NUMBER PRIMARY KEY,
  conversation_id NUMBER NOT NULL REFERENCES conversations(id),
  sender_user_id NUMBER NOT NULL REFERENCES users(id),
  recipient_user_id NUMBER NOT NULL REFERENCES users(id),
  algorithm VARCHAR2(30) NOT NULL,  -- e.g. X25519+HKDF+AES-GCM
  ciphertext CLOB NOT NULL,         -- wrapped conversation key; server never decrypts
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE conversation_key_packages_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_keypkg_conv ON conversation_key_packages(conversation_id, recipient_user_id);

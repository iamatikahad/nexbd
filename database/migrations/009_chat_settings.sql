-- 009_chat_settings.sql — Per-conversation nickname/quick-emoji, read receipts,
-- and user-level restrict list. All additive, backward-compatible.

ALTER TABLE conversation_members ADD nickname VARCHAR2(100);
ALTER TABLE conversation_members ADD quick_emoji VARCHAR2(10);

ALTER TABLE user_settings ADD read_receipts NUMBER(1) DEFAULT 1 NOT NULL;

CREATE TABLE user_restrictions (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  restricted_user_id NUMBER NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT uq_user_restrictions UNIQUE (user_id, restricted_user_id)
);
CREATE SEQUENCE user_restrictions_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_user_restrictions ON user_restrictions(user_id);

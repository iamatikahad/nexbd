-- ============================================================================
-- 011_messenger.sql — Messenger workspace: DM message requests, per-member
-- disappearing messages, and 24h user notes.
-- ADDITIVE ONLY: new columns + one new table; no existing data is modified.
-- ============================================================================

-- Message requests: request_state lives on the RECIPIENT's membership row.
--   NULL/'ACCEPTED' = normal inbox member
--   'PENDING'        = message request awaiting accept (hidden from inbox)
--   'DECLINED'       = declined; conversation hidden until sender messages again
ALTER TABLE conversation_members ADD request_state VARCHAR2(15);
ALTER TABLE conversation_members ADD request_spam NUMBER(1) DEFAULT 0 NOT NULL;

-- Per-member disappearing-messages override (seconds). Falls back to the
-- conversation-level conversations.disappearing_seconds when NULL.
ALTER TABLE conversation_members ADD disappearing_seconds NUMBER;

-- Messenger-style notes: one short note per user, visible to accepted friends,
-- expires 24h after the last update. VARCHAR2(60 CHAR) matches the 60-char UI cap.
CREATE TABLE user_notes (
  user_id NUMBER PRIMARY KEY REFERENCES users(id),
  content VARCHAR2(60 CHAR) NOT NULL,
  updated_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

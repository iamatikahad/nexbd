-- ============================================================================
-- 016_friend_lists_snooze.sql — friend list types + snooze.
-- ADDITIVE ONLY. friendships has one row per direction, so friend_list is
-- private to each user.
-- ============================================================================

ALTER TABLE friendships ADD friend_list VARCHAR2(20) DEFAULT 'FRIEND' NOT NULL;

CREATE TABLE snoozed_users (
  id               NUMBER PRIMARY KEY,
  user_id          NUMBER NOT NULL REFERENCES users(id),
  snoozed_user_id  NUMBER NOT NULL REFERENCES users(id),
  until_at         TIMESTAMP NOT NULL,
  created_at       TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT snoozed_users_uq UNIQUE (user_id, snoozed_user_id),
  CONSTRAINT snoozed_users_chk CHECK (user_id != snoozed_user_id)
);
CREATE SEQUENCE snoozed_users_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_snoozed_user ON snoozed_users(user_id, until_at);

-- ============================================================================
-- 015_post_interactions.sql — reactions, pin/archive/edit flags for posts.
-- ADDITIVE ONLY.
-- ============================================================================

ALTER TABLE posts ADD is_pinned NUMBER(1) DEFAULT 0 NOT NULL;
ALTER TABLE posts ADD is_archived NUMBER(1) DEFAULT 0 NOT NULL;
ALTER TABLE posts ADD edited_at TIMESTAMP;

CREATE TABLE post_reactions (
  id          NUMBER PRIMARY KEY,
  post_id     NUMBER NOT NULL REFERENCES posts(id),
  user_id     NUMBER NOT NULL REFERENCES users(id),
  reaction    VARCHAR2(10) NOT NULL,
  created_at  TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT post_reactions_uq UNIQUE (post_id, user_id),
  CONSTRAINT post_reactions_chk CHECK (reaction IN ('LIKE','LOVE','CARE','HAHA','WOW','SAD','ANGRY'))
);
CREATE SEQUENCE post_reactions_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_post_reactions_post ON post_reactions(post_id);

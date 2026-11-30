-- 021_live_streams.sql — LiveKit-backed live streaming sessions (reversible)
-- Rollback: DROP TABLE live_streams; DROP SEQUENCE live_streams_seq;
-- Trigger trg_live_streams_id applied separately (PL/SQL not supported by migrate.js)
CREATE TABLE live_streams (
  id           NUMBER PRIMARY KEY,
  host_id      NUMBER NOT NULL,
  title        VARCHAR2(200) NOT NULL,
  room_name    VARCHAR2(120) NOT NULL UNIQUE,
  status       VARCHAR2(20) DEFAULT 'LIVE' NOT NULL,
  started_at   TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  ended_at     TIMESTAMP,
  viewer_count NUMBER DEFAULT 0,
  FOREIGN KEY (host_id) REFERENCES users(id)
);
CREATE INDEX idx_live_streams_status ON live_streams(status, started_at DESC);
CREATE SEQUENCE live_streams_seq START WITH 1 INCREMENT BY 1;

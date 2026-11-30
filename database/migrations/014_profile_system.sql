-- ============================================================================
-- 014_profile_system.sql — Facebook-level profile system.
-- ADDITIVE ONLY:
--   users: temporary avatar, professional mode, profile lock
--   albums / album_photos: user photo albums
-- ============================================================================

ALTER TABLE users ADD temp_avatar_media_id NUMBER;
ALTER TABLE users ADD temp_avatar_expires_at TIMESTAMP;
ALTER TABLE users ADD professional_mode NUMBER DEFAULT 0;
ALTER TABLE users ADD professional_category VARCHAR2(60);
ALTER TABLE users ADD profile_locked NUMBER DEFAULT 0;

CREATE TABLE albums (
  id             NUMBER PRIMARY KEY,
  owner_id       NUMBER NOT NULL,
  title          VARCHAR2(120) NOT NULL,
  description    VARCHAR2(500),
  cover_media_id NUMBER,
  privacy        VARCHAR2(20) DEFAULT 'FRIENDS',
  sort_order     NUMBER DEFAULT 0,
  created_at     TIMESTAMP DEFAULT SYSTIMESTAMP,
  updated_at     TIMESTAMP,
  deleted_at     TIMESTAMP,
  CONSTRAINT albums_owner_fk FOREIGN KEY (owner_id) REFERENCES users(id)
);
CREATE SEQUENCE albums_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX albums_owner_idx ON albums(owner_id, deleted_at);

CREATE TABLE album_photos (
  id         NUMBER PRIMARY KEY,
  album_id   NUMBER NOT NULL,
  media_id   NUMBER NOT NULL,
  sort_order NUMBER DEFAULT 0,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP,
  CONSTRAINT album_photos_album_fk FOREIGN KEY (album_id) REFERENCES albums(id),
  CONSTRAINT album_photos_media_fk FOREIGN KEY (media_id) REFERENCES media_files(id),
  CONSTRAINT album_photos_unique UNIQUE (album_id, media_id)
);
CREATE SEQUENCE album_photos_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX album_photos_album_idx ON album_photos(album_id, sort_order);

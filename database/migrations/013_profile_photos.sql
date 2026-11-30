-- ============================================================================
-- 013_profile_photos.sql — focal-point positioning for cover + avatar photos.
-- ADDITIVE/WIDENING ONLY: cover_position widened for "x,y,zoom" strings,
-- avatar_position added. Existing NULL/'top'/'center'/'bottom' values remain
-- valid and render as before.
-- ============================================================================

ALTER TABLE users MODIFY cover_position VARCHAR2(20);
ALTER TABLE users ADD avatar_position VARCHAR2(20);

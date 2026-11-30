-- ============================================================================
-- 012_profile_cover.sql — cover photo focal position for the profile banner.
-- ADDITIVE ONLY: one nullable column; existing rows keep NULL (= center).
-- ============================================================================

ALTER TABLE users ADD cover_position VARCHAR2(10);

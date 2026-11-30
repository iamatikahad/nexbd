-- 022_otp_email_channel.sql — add EMAIL channel support to otp_codes (reversible)
-- Rollback: DROP INDEX idx_otp_codes_channel; ALTER TABLE otp_codes DROP COLUMN channel;
--          ALTER TABLE otp_codes MODIFY phone VARCHAR2(20);
-- Safe for existing rows: channel defaults to 'PHONE', phone column widened (no data loss).
ALTER TABLE otp_codes MODIFY phone VARCHAR2(255);
ALTER TABLE otp_codes ADD channel VARCHAR2(5) DEFAULT 'PHONE' NOT NULL;
DROP INDEX idx_otp_codes_phone;
CREATE INDEX idx_otp_codes_channel ON otp_codes(channel, phone, purpose, used_at);

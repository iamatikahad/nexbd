-- 005_rides_fix.sql — drivers.last_location_at was referenced by the rides
-- service but never created (004 added it to users by mistake).

ALTER TABLE drivers ADD last_location_at TIMESTAMP;

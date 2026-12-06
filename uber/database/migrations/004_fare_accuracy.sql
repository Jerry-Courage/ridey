-- Per-vehicle pricing, a platform booking fee, rush-hour and busy-time pricing,
-- and price rounding. Safe to run more than once.
ALTER TABLE fare_rates
  ADD COLUMN IF NOT EXISTS booking_fee DECIMAL(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bike_multiplier DECIMAL(5, 3) NOT NULL DEFAULT 0.6,
  ADD COLUMN IF NOT EXISTS keke_multiplier DECIMAL(5, 3) NOT NULL DEFAULT 0.8,
  ADD COLUMN IF NOT EXISTS rush_hour_multiplier DECIMAL(5, 3) NOT NULL DEFAULT 1.0,
  ADD COLUMN IF NOT EXISTS surge_max DECIMAL(5, 3) NOT NULL DEFAULT 1.5,
  ADD COLUMN IF NOT EXISTS rounding_step DECIMAL(12, 2) NOT NULL DEFAULT 0.5,
  ADD COLUMN IF NOT EXISTS time_zone TEXT NOT NULL DEFAULT 'Africa/Accra';

-- The price of every vehicle class for this route, e.g. {"car": 23.5, "keke": 19, "bike": 14.5},
-- plus how it was worked out (rush hour, busy-time multipliers, booking fee).
ALTER TABLE ride_quotes
  ADD COLUMN IF NOT EXISTS vehicle_fares JSONB,
  ADD COLUMN IF NOT EXISTS pricing JSONB;

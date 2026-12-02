-- Additive migration for Ridey driver onboarding, review, and cash/MoMo ride flow.
-- Apply once to the Ridey Neon database. All statements are safe to re-run.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS account_intent VARCHAR(12) NOT NULL DEFAULT 'rider',
  ADD COLUMN IF NOT EXISTS country_code CHAR(2);

DO $$ BEGIN
  ALTER TABLE users ADD CONSTRAINT users_account_intent_check
    CHECK (account_intent IN ('rider', 'driver'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE drivers
  ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS vehicle_make VARCHAR(80),
  ADD COLUMN IF NOT EXISTS vehicle_model VARCHAR(80),
  ADD COLUMN IF NOT EXISTS vehicle_year SMALLINT,
  ADD COLUMN IF NOT EXISTS vehicle_color VARCHAR(40),
  ADD COLUMN IF NOT EXISTS license_plate VARCHAR(24),
  ADD COLUMN IF NOT EXISTS is_online BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_suspended BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS drivers_user_id_unique_idx
  ON drivers(user_id) WHERE user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS driver_applications (
  id BIGSERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  country_code CHAR(2) NOT NULL,
  legal_first_name VARCHAR(80) NOT NULL,
  legal_last_name VARCHAR(80) NOT NULL,
  date_of_birth DATE,
  address TEXT NOT NULL,
  license_number VARCHAR(80) NOT NULL,
  license_expiry DATE NOT NULL,
  vehicle_make VARCHAR(80) NOT NULL,
  vehicle_model VARCHAR(80) NOT NULL,
  vehicle_year SMALLINT NOT NULL CHECK (vehicle_year BETWEEN 1980 AND 2100),
  vehicle_color VARCHAR(40) NOT NULL,
  license_plate VARCHAR(24) NOT NULL,
  vehicle_seats SMALLINT NOT NULL CHECK (vehicle_seats BETWEEN 1 AND 16),
  status VARCHAR(20) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'submitted', 'in_review', 'needs_changes', 'approved', 'rejected', 'suspended')),
  review_reason TEXT,
  reviewer_clerk_id VARCHAR(64),
  submitted_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS driver_applications_review_queue_idx
  ON driver_applications(status, submitted_at)
  WHERE status IN ('submitted', 'in_review', 'needs_changes');

CREATE TABLE IF NOT EXISTS driver_documents (
  id BIGSERIAL PRIMARY KEY,
  application_id BIGINT NOT NULL REFERENCES driver_applications(id) ON DELETE CASCADE,
  document_type VARCHAR(32) NOT NULL
    CHECK (document_type IN ('identity', 'license', 'registration', 'insurance', 'inspection')),
  object_key TEXT NOT NULL UNIQUE,
  original_file_name VARCHAR(255) NOT NULL,
  content_type VARCHAR(100) NOT NULL,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes BETWEEN 1 AND 15000000),
  expires_on DATE,
  status VARCHAR(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  upload_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  reviewer_clerk_id VARCHAR(64),
  review_reason TEXT,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS driver_documents_application_idx
  ON driver_documents(application_id, document_type, uploaded_at DESC);

CREATE TABLE IF NOT EXISTS driver_document_reviews (
  id BIGSERIAL PRIMARY KEY,
  document_id BIGINT NOT NULL REFERENCES driver_documents(id) ON DELETE CASCADE,
  reviewer_clerk_id VARCHAR(64) NOT NULL,
  action VARCHAR(16) NOT NULL CHECK (action IN ('approved', 'rejected')),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS driver_document_reviews_doc_created_idx
  ON driver_document_reviews(document_id, created_at DESC);

CREATE TABLE IF NOT EXISTS driver_application_reviews (
  id BIGSERIAL PRIMARY KEY,
  application_id BIGINT NOT NULL REFERENCES driver_applications(id) ON DELETE CASCADE,
  actor_clerk_id VARCHAR(64) NOT NULL,
  action VARCHAR(24) NOT NULL
    CHECK (action IN ('submitted', 'started_review', 'approved', 'rejected', 'needs_changes', 'suspended', 'reactivated')),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS driver_reviews_application_created_idx
  ON driver_application_reviews(application_id, created_at DESC);

CREATE TABLE IF NOT EXISTS driver_locations (
  driver_id INTEGER PRIMARY KEY REFERENCES drivers(id) ON DELETE CASCADE,
  latitude DECIMAL(9, 6) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DECIMAL(9, 6) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  heading SMALLINT CHECK (heading BETWEEN 0 AND 360),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE rides
  ADD COLUMN IF NOT EXISTS status VARCHAR(24),
  ADD COLUMN IF NOT EXISTS currency_code CHAR(3),
  ADD COLUMN IF NOT EXISTS route_distance_m INTEGER,
  ADD COLUMN IF NOT EXISTS settlement_method VARCHAR(20),
  ADD COLUMN IF NOT EXISTS settlement_status VARCHAR(24),
  ADD COLUMN IF NOT EXISTS ride_preferences JSONB NOT NULL DEFAULT '{}'::JSONB,
  ADD COLUMN IF NOT EXISTS requested_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS arrived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancellation_reason TEXT;

-- The legacy paid flow created completed rides. Preserve those records as history.
UPDATE rides
SET status = CASE WHEN LOWER(COALESCE(payment_status, '')) = 'paid' THEN 'completed' ELSE 'requested' END
WHERE status IS NULL;
UPDATE rides SET currency_code = CASE WHEN LOWER(COALESCE(payment_status, '')) = 'paid' THEN 'USD' ELSE 'GHS' END
WHERE currency_code IS NULL;
UPDATE rides SET settlement_status = 'not_applicable' WHERE settlement_status IS NULL;
UPDATE rides SET requested_at = created_at AT TIME ZONE 'UTC' WHERE requested_at IS NULL;

ALTER TABLE rides
  ALTER COLUMN status SET DEFAULT 'requested',
  ALTER COLUMN status SET NOT NULL,
  ALTER COLUMN currency_code SET NOT NULL,
  ALTER COLUMN settlement_status SET DEFAULT 'pending',
  ALTER COLUMN settlement_status SET NOT NULL,
  ALTER COLUMN requested_at SET DEFAULT NOW(),
  ALTER COLUMN requested_at SET NOT NULL,
  ALTER COLUMN payment_status DROP NOT NULL;

DO $$ BEGIN
  ALTER TABLE rides ADD CONSTRAINT rides_status_check
    CHECK (status IN ('requested', 'searching', 'accepted', 'driver_arriving', 'in_progress', 'completed', 'cancelled', 'expired'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE rides ADD CONSTRAINT rides_settlement_method_check
    CHECK (settlement_method IS NULL OR settlement_method IN ('cash', 'mobile_money'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE rides ADD CONSTRAINT rides_settlement_status_check
    CHECK (settlement_status IN ('pending', 'rider_reported', 'driver_confirmed', 'disputed', 'not_applicable'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE rides ADD CONSTRAINT rides_route_distance_check
    CHECK (route_distance_m IS NULL OR route_distance_m >= 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS rides_dispatch_queue_idx
  ON rides(status, requested_at)
  WHERE status IN ('requested', 'searching');
CREATE INDEX IF NOT EXISTS rides_driver_history_idx
  ON rides(driver_id, created_at DESC) WHERE driver_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS ride_driver_declines (
  ride_id INTEGER NOT NULL REFERENCES rides(ride_id) ON DELETE CASCADE,
  driver_id INTEGER NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (ride_id, driver_id)
);

CREATE TABLE IF NOT EXISTS ride_events (
  id BIGSERIAL PRIMARY KEY,
  ride_id INTEGER NOT NULL REFERENCES rides(ride_id) ON DELETE CASCADE,
  actor_clerk_id VARCHAR(64) NOT NULL,
  event_type VARCHAR(32) NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ride_events_ride_created_idx
  ON ride_events(ride_id, created_at);

CREATE TABLE IF NOT EXISTS fare_rates (
  id BIGSERIAL PRIMARY KEY,
  country_code CHAR(2) NOT NULL,
  currency_code CHAR(3) NOT NULL,
  base_fare DECIMAL(12, 2) NOT NULL CHECK (base_fare >= 0),
  per_kilometer DECIMAL(12, 4) NOT NULL CHECK (per_kilometer >= 0),
  per_minute DECIMAL(12, 4) NOT NULL CHECK (per_minute >= 0),
  minimum_fare DECIMAL(12, 2) NOT NULL CHECK (minimum_fare >= 0),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(country_code, currency_code)
);

CREATE TABLE IF NOT EXISTS ride_quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(100) NOT NULL,
  origin_address TEXT NOT NULL,
  destination_address TEXT NOT NULL,
  origin_latitude DECIMAL(9, 6) NOT NULL,
  origin_longitude DECIMAL(9, 6) NOT NULL,
  destination_latitude DECIMAL(9, 6) NOT NULL,
  destination_longitude DECIMAL(9, 6) NOT NULL,
  distance_m INTEGER NOT NULL CHECK (distance_m > 0),
  duration_seconds INTEGER NOT NULL CHECK (duration_seconds > 0),
  country_code CHAR(2) NOT NULL,
  currency_code CHAR(3) NOT NULL,
  fare_amount DECIMAL(12, 2) NOT NULL CHECK (fare_amount >= 0),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE ride_quotes ADD COLUMN IF NOT EXISTS used_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS ride_quotes_user_expiry_idx
  ON ride_quotes(user_id, expires_at DESC);
CREATE INDEX IF NOT EXISTS ride_quotes_available_expiry_idx
  ON ride_quotes(id, expires_at) WHERE used_at IS NULL;

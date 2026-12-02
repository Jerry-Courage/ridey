-- Add supported driver vehicle classes and default existing drivers to cars.
ALTER TABLE driver_applications
  ADD COLUMN IF NOT EXISTS vehicle_type VARCHAR(12) NOT NULL DEFAULT 'car';

DO $$ BEGIN
  ALTER TABLE driver_applications ADD CONSTRAINT driver_applications_vehicle_type_check
    CHECK (vehicle_type IN ('car', 'bike', 'keke'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

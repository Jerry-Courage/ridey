-- A driver can be assigned only one active ride at a time, even under concurrent requests.
-- Abort without changing data if an older deployment already contains duplicates.
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM rides
    WHERE driver_id IS NOT NULL
      AND status IN ('accepted', 'driver_arriving', 'in_progress')
    GROUP BY driver_id HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot enforce one active ride per driver: duplicate active rides already exist.';
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS rides_one_active_per_driver_idx
  ON rides(driver_id)
  WHERE driver_id IS NOT NULL
    AND status IN ('accepted', 'driver_arriving', 'in_progress');

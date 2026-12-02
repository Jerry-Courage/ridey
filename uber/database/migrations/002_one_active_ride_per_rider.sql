-- Keep one active trip per rider. This avoids duplicate simultaneous dispatches.
-- The preflight aborts without changing data if an older deployment already has
-- multiple active rides for the same rider; resolve those rows before retrying.
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM rides
    WHERE status IN ('searching', 'accepted', 'driver_arriving', 'in_progress')
    GROUP BY user_id HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot enforce one active ride per rider: duplicate active rides already exist.';
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS rides_one_active_per_rider_idx
  ON rides(user_id)
  WHERE status IN ('searching', 'accepted', 'driver_arriving', 'in_progress');

export function normalizeDriverHeading(value: unknown): number | null {
  if (value == null) return null;
  const heading = Number(value);
  if (!Number.isFinite(heading) || heading < 0 || heading > 360) return null;
  const rounded = Math.round(heading);
  return rounded === 360 ? 0 : rounded;
}

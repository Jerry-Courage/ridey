type LatLng = { latitude: number; longitude: number };

const rad = (deg: number) => (deg * Math.PI) / 180;

export function metersBetween(a: LatLng, b: LatLng) {
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** Compass direction from a to b, 0–360 degrees (0 = north). */
export function bearingBetween(a: LatLng, b: LatLng) {
  const y = Math.sin(rad(b.longitude - a.longitude)) * Math.cos(rad(b.latitude));
  const x =
    Math.cos(rad(a.latitude)) * Math.sin(rad(b.latitude)) -
    Math.sin(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.cos(rad(b.longitude - a.longitude));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Turns from one heading to another the short way round (350° → 10° passes through 0°). */
export function lerpAngle(from: number, to: number, t: number) {
  const delta = ((((to - from) % 360) + 540) % 360) - 180;
  return (from + delta * t + 360) % 360;
}

export function lerpPoint(from: LatLng, to: LatLng, t: number): LatLng {
  return {
    latitude: from.latitude + (to.latitude - from.latitude) * t,
    longitude: from.longitude + (to.longitude - from.longitude) * t,
  };
}

/**
 * Which way the vehicle should face after moving from `from` to `to`: the
 * direction of travel when it really moved, else the phone's compass heading,
 * else whatever it faced before (GPS jitter must not spin a parked car).
 */
export function nextHeading(from: LatLng, to: LatLng, previous: number, reported?: number | null) {
  if (metersBetween(from, to) >= 5) return bearingBetween(from, to);
  if (typeof reported === "number" && Number.isFinite(reported) && reported >= 0)
    return reported % 360;
  return previous;
}

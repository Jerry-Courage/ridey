/** Ridey operates in Ghana only; place search never returns anything outside it. */
export const SERVICE_COUNTRY_CODE = "gh";

/** Ghana's bounding box with a small margin for border towns. */
export const SERVICE_BOUNDS = { south: 4.5, north: 11.2, west: -3.3, east: 1.3 };

export function inServiceArea(point: { latitude: number; longitude: number }) {
  return (
    point.latitude >= SERVICE_BOUNDS.south &&
    point.latitude <= SERVICE_BOUNDS.north &&
    point.longitude >= SERVICE_BOUNDS.west &&
    point.longitude <= SERVICE_BOUNDS.east
  );
}

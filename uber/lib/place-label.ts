import type { Place } from "@/lib/copilot";

type Coords = { latitude: number; longitude: number };

/** Open Location Codes ("MCHV+5GW") are what geocoders fall back to; riders can't read them. */
const PLUS_CODE = /^[23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]*$/i;

export function isPlusCode(value?: string | null) {
  const first = value?.trim().split(/[\s,]+/)[0] ?? "";
  return PLUS_CODE.test(first);
}

export const PINNED_TITLE = "Pinned location";

function readable(values: (string | null | undefined)[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const value = raw?.trim();
    if (!value || isPlusCode(value) || /^\d+$/.test(value)) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

/**
 * Builds a two-line label for a point on the map: the most specific readable
 * name as the title and the area it sits in as the subtitle.
 */
export function labelPlace(
  coords: Coords,
  titleCandidates: (string | null | undefined)[],
  areaCandidates: (string | null | undefined)[],
): Place {
  const titles = readable(titleCandidates);
  const areas = readable(areaCandidates);
  let title = titles[0];
  let area = areas.filter((value) => value.toLowerCase() !== title?.toLowerCase());
  if (!title && area.length) {
    [title, ...area] = area;
  }
  const subtitle = area.slice(0, 2).join(", ") || undefined;
  if (!title) {
    return {
      ...coords,
      title: PINNED_TITLE,
      address: `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`,
    };
  }
  return { ...coords, title, subtitle, address: [title, subtitle].filter(Boolean).join(", ") };
}

function metersBetween(a: Coords, b: Coords) {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Appends results from a second source, skipping any that are the same spot
 * (within `minMeters`) or the same name as one we already have.
 */
export function mergePlaces(primary: Place[], extra: Place[], limit: number, minMeters = 120) {
  const out = [...primary];
  for (const place of extra) {
    if (out.length >= limit) break;
    const duplicate = out.some(
      (existing) =>
        metersBetween(existing, place) < minMeters ||
        (existing.title ?? existing.address).toLowerCase() ===
          (place.title ?? place.address).toLowerCase(),
    );
    if (!duplicate) out.push(place);
  }
  return out.slice(0, limit);
}

/** "knust senior high" -> "Knust Senior High", for names we only know from the rider's query. */
export function titleCase(text: string) {
  return text
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\b\p{L}/gu, (letter) => letter.toUpperCase());
}

export type ExpoAddress = {
  name?: string | null;
  street?: string | null;
  streetNumber?: string | null;
  district?: string | null;
  city?: string | null;
  subregion?: string | null;
  region?: string | null;
};

export function placeFromExpoAddress(coords: Coords, address?: ExpoAddress | null): Place {
  if (!address) return labelPlace(coords, [], []);
  const street =
    address.street && address.streetNumber
      ? `${address.streetNumber} ${address.street}`
      : address.street;
  return labelPlace(
    coords,
    [address.name, street],
    [address.district, address.city ?? address.subregion, address.region],
  );
}

export type GeoapifyAddress = {
  name?: string;
  street?: string;
  housenumber?: string;
  suburb?: string;
  district?: string;
  city?: string;
  county?: string;
  state?: string;
  address_line1?: string;
};

export function placeFromGeoapify(coords: Coords, result: GeoapifyAddress): Place {
  const street =
    result.street && result.housenumber ? `${result.housenumber} ${result.street}` : result.street;
  return labelPlace(
    coords,
    [result.name, street, result.address_line1],
    [result.suburb ?? result.district, result.city ?? result.county, result.state],
  );
}

/** Shared rules for riders rating their driver after a trip (used by the app and the API). */

export const PRAISE_TAGS = [
  "Friendly",
  "Safe driving",
  "Clean ride",
  "On time",
  "Knew the way",
  "Smooth trip",
] as const;

export const ISSUE_TAGS = [
  "Late pickup",
  "Unsafe driving",
  "Rude",
  "Not clean",
  "Wrong route",
  "Asked for more money",
] as const;

export type RatingTag = (typeof PRAISE_TAGS)[number] | (typeof ISSUE_TAGS)[number];

const ALL_TAGS: readonly string[] = [...PRAISE_TAGS, ...ISSUE_TAGS];

/** Four or five stars offers praise; three or fewer asks what went wrong. */
export const tagsForStars = (stars: number): readonly RatingTag[] =>
  stars >= 4 ? PRAISE_TAGS : ISSUE_TAGS;

export const STAR_WORDS = ["", "Poor", "Not great", "Okay", "Good", "Excellent"] as const;

export const MAX_RATING_COMMENT = 300;

export type RatingInput = { stars: number; tags: RatingTag[]; comment: string };

/** Cleans a rating from the app; null when the stars are missing or invalid. */
export function cleanRating(body: unknown): RatingInput | null {
  if (!body || typeof body !== "object") return null;
  const raw = body as Record<string, unknown>;
  const stars = Number(raw.stars);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return null;
  const allowed = tagsForStars(stars) as readonly string[];
  const tags = Array.isArray(raw.tags)
    ? [...new Set(raw.tags.filter((tag): tag is string => typeof tag === "string"))]
        .filter((tag) => ALL_TAGS.includes(tag) && allowed.includes(tag))
        .slice(0, 6)
    : [];
  const comment =
    typeof raw.comment === "string"
      ? raw.comment
          .replace(/[\u0000-\u001f\u007f]+/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, MAX_RATING_COMMENT)
      : "";
  return { stars, tags: tags as RatingTag[], comment };
}

export type RatingSummary = {
  average: number | null;
  count: number;
  /** How many ratings had 1..5 stars, index 0 = one star. */
  breakdown: [number, number, number, number, number];
  /** Compliments riders picked most, most common first. */
  praise: { tag: string; count: number }[];
};

/** Average, star breakdown and top compliments from a driver's ratings. */
export function summarizeRatings(ratings: { stars: number; tags?: string[] }[]): RatingSummary {
  const breakdown: RatingSummary["breakdown"] = [0, 0, 0, 0, 0];
  const praise = new Map<string, number>();
  let total = 0;
  let count = 0;
  for (const rating of ratings) {
    const stars = Math.round(Number(rating.stars));
    if (!(stars >= 1 && stars <= 5)) continue;
    breakdown[stars - 1] += 1;
    total += stars;
    count += 1;
    for (const tag of rating.tags ?? [])
      if ((PRAISE_TAGS as readonly string[]).includes(tag))
        praise.set(tag, (praise.get(tag) ?? 0) + 1);
  }
  return {
    average: count ? Math.round((total / count) * 100) / 100 : null,
    count,
    breakdown,
    praise: [...praise.entries()]
      .map(([tag, tagCount]) => ({ tag, count: tagCount }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag)),
  };
}

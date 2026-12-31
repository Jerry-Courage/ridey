/** Booking a ride ahead of time and repeat rides (shared by the app and the API). */

/** A booked-ahead ride must be at least this far away, so there's time to plan it. */
export const MIN_LEAD_MINUTES = 20;
/** And no more than this many days ahead. */
export const MAX_DAYS_AHEAD = 7;
/** A rider can have this many upcoming booked rides at once. */
export const MAX_UPCOMING = 10;
/** A repeat trip is booked this long before it's due, so it shows as upcoming. */
export const BOOK_REPEAT_MINUTES_AHEAD = 60;
/** A booked ride starts looking for a driver this long before its time. */
export const START_SEARCH_MINUTES_EARLY = 2;

export type Repeat = "none" | "weekdays" | "daily";

export const REPEAT_DAYS: Record<Exclude<Repeat, "none">, number[]> = {
  weekdays: [1, 2, 3, 4, 5],
  daily: [0, 1, 2, 3, 4, 5, 6],
};

export const REPEAT_LABELS: Record<Repeat, string> = {
  none: "Just once",
  weekdays: "Every weekday",
  daily: "Every day",
};

export const cleanRepeat = (value: unknown): Repeat =>
  value === "weekdays" || value === "daily" ? value : "none";

/** Checks a booked-ahead time; returns the Date or an error for the rider. */
export function checkScheduledTime(
  value: unknown,
  now = Date.now(),
): { at: Date; error?: never } | { at?: never; error: string } {
  const at = typeof value === "string" ? new Date(value) : null;
  if (!at || !Number.isFinite(at.getTime())) return { error: "Pick a valid time for your ride." };
  if (at.getTime() < now + MIN_LEAD_MINUTES * 60_000)
    return { error: `Book at least ${MIN_LEAD_MINUTES} minutes ahead, or ride now.` };
  if (at.getTime() > now + MAX_DAYS_AHEAD * 86_400_000)
    return { error: `You can book up to ${MAX_DAYS_AHEAD} days ahead.` };
  return { at };
}

function validTimeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format();
    return true;
  } catch {
    return false;
  }
}

/** Year, month, day, weekday, hour and minute of a moment, as seen in a time zone. */
export function zonedParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: validTimeZone(timeZone) ? timeZone : "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday")),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
  };
}

/** The moment a wall-clock time happens in a time zone (e.g. 07:30 in Africa/Accra). */
export function zonedTimeToUtc(
  day: { year: number; month: number; day: number },
  hour: number,
  minute: number,
  timeZone: string,
) {
  const wanted = Date.UTC(day.year, day.month - 1, day.day, hour, minute);
  let guess = wanted;
  // Two passes settle daylight-saving edges; most zones need only one.
  for (let i = 0; i < 2; i++) {
    const seen = zonedParts(new Date(guess), timeZone);
    const seenUtc = Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute);
    guess += wanted - seenUtc;
  }
  return new Date(guess);
}

/** "07:30" -> [7, 30]; null when it isn't a valid time of day. */
export function parseLocalTime(value: unknown): [number, number] | null {
  const match = typeof value === "string" ? value.match(/^([01]\d|2[0-3]):([0-5]\d)$/) : null;
  return match ? [Number(match[1]), Number(match[2])] : null;
}

/**
 * Repeat trips due between `from` and `until`, as moments. A schedule for
 * 07:30 on weekdays gives each weekday's 07:30 in its time zone.
 */
export function occurrencesBetween(
  schedule: { local_time: string; days: number[]; time_zone: string },
  from: Date,
  until: Date,
): Date[] {
  const time = parseLocalTime(schedule.local_time);
  if (!time || until <= from) return [];
  const days = new Set(schedule.days.map(Number));
  const found: Date[] = [];
  // Look at each calendar day from the day before `from` to the day after `until`.
  for (let t = from.getTime() - 86_400_000; t <= until.getTime() + 86_400_000; t += 86_400_000) {
    const day = zonedParts(new Date(t), schedule.time_zone);
    if (!days.has(day.weekday)) continue;
    const at = zonedTimeToUtc(day, time[0], time[1], schedule.time_zone);
    if (at > from && at <= until && !found.some((item) => item.getTime() === at.getTime()))
      found.push(at);
  }
  return found.sort((a, b) => a.getTime() - b.getTime());
}

/** "07:30" in the given zone for a scheduled moment. */
export function localTimeOf(date: Date, timeZone: string) {
  const parts = zonedParts(date, timeZone);
  return `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`;
}

/** "Today, 7:30 am", "Tomorrow, 6:00 pm" or "Fri 12 Dec, 8:15 am", in the phone's time. */
export function describeWhen(date: Date, now = new Date()) {
  const time = date
    .toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true })
    .replace(/^0/, "");
  const dayStart = (value: Date) =>
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((dayStart(date) - dayStart(now)) / 86_400_000);
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Tomorrow, ${time}`;
  const day = date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  return `${day}, ${time}`;
}

/**
 * The message without its booking time, so "Adum tomorrow at 7am" searches
 * for "Adum". "Arrive by 7pm" stays, because it's an arrival time.
 */
export function withoutWhen(text: string) {
  const kept: string[] = [];
  return text
    .replace(
      /\b(?:arrive|arriving|there|reach)\s+by\s+[0-2]?\d(?:[:.][0-5]\d)?\s*(?:am|pm)?/gi,
      (match) => {
        kept.push(match);
        return ` §${kept.length - 1}§ `;
      },
    )
    .replace(/\b(?:tomorrow|tmrw?|tonight|this (?:morning|afternoon|evening))\b/gi, " ")
    .replace(/\b(?:for\s+)?later(?:\s+on|\s+today)?\b/gi, " ")
    .replace(/\bin\s+(?:\d{1,2}|an?|one|two|three)\s+(?:hours?|hrs?|minutes?|mins?)\b/gi, " ")
    .replace(/\b(?:at|around|for)\s+[0-2]?\d(?:[:.][0-5]\d)?\s*(?:am|pm)\b/gi, " ")
    .replace(/\b(?:at|around)\s+[0-2]?\d(?:[:.][0-5]\d)?\b(?!\s*(?:bags?|people|kg|km))/gi, " ")
    .replace(/\b[0-2]?\d(?:[:.][0-5]\d)?\s*(?:am|pm)\b/gi, " ")
    .replace(/§(\d+)§/g, (_, index) => kept[Number(index)])
    .replace(/\s+([,.!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Times a rider understands from Copilot: "tomorrow at 7am", "at 6:30pm",
 * "tonight at 8", "in 2 hours". Null when no time to book ahead is given.
 */
export function parseWhen(text: string, now = new Date()): Date | null {
  const value = text.toLowerCase();
  const inHours = value.match(
    /\bin\s+(\d{1,2}|an?|one|two|three)\s+(hours?|hrs?|minutes?|mins?)\b/,
  );
  if (inHours) {
    const words: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3 };
    const amount = words[inHours[1]] ?? Number(inHours[1]);
    const minutes = /^h/.test(inHours[2]) ? amount * 60 : amount;
    return minutes >= MIN_LEAD_MINUTES ? new Date(now.getTime() + minutes * 60_000) : null;
  }
  const tomorrow = /\btomorrow\b|\btmrw?\b/.test(value);
  const tonight = /\btonight\b|\bthis evening\b/.test(value);
  const morning = /\bmorning\b/.test(value);
  // "Arrive by 7" is when to get there, not when to leave, so it isn't a booking time.
  const cleaned = value.replace(
    /\b(?:arrive|arriving|there|reach)\s+by\s+[0-2]?\d(?:[:.][0-5]\d)?\s*(?:am|pm)?/g,
    " ",
  );
  // "7am", "6:30 pm", or "at 7" / "around 7:30".
  const clock =
    cleaned.match(/\b([0-2]?\d)(?:[:.]([0-5]\d))?\s*(am|pm)\b/) ??
    cleaned.match(/\b(?:at|around)\s+([0-2]?\d)(?:[:.]([0-5]\d))?\b(?!\s*(?:bags?|people|kg|km))/);
  if (!clock) return null;
  const hour = Number(clock[1]);
  const minute = Number(clock[2] ?? 0);
  const meridiem = clock[3] ?? (morning ? "am" : tonight ? "pm" : null);
  if (hour > 23 || (meridiem && (hour < 1 || hour > 12))) return null;
  // Without am/pm, "at 7" is whichever 7 o'clock comes next.
  const hours =
    meridiem === "pm"
      ? [hour === 12 ? 12 : hour + 12]
      : meridiem === "am"
        ? [hour === 12 ? 0 : hour]
        : hour >= 12
          ? [hour]
          : [hour, hour + 12];
  const earliest = now.getTime() + MIN_LEAD_MINUTES * 60_000;
  const candidates: Date[] = [];
  for (const offset of tomorrow ? [1] : [0, 1])
    for (const h of hours)
      candidates.push(
        new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, h, minute),
      );
  return (
    candidates
      .filter((at) => at.getTime() >= earliest)
      .sort((a, b) => a.getTime() - b.getTime())[0] ?? null
  );
}

/** The next 7 days to choose from, starting today. */
export function dayOptions(now = new Date()) {
  return Array.from({ length: MAX_DAYS_AHEAD }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + index);
    const label =
      index === 0
        ? "Today"
        : index === 1
          ? "Tomorrow"
          : date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric" });
    return { label, date };
  });
}

/** 15-minute pickup times on a day, from the earliest allowed booking time. */
export function timeOptions(day: Date, now = new Date()) {
  const earliest = now.getTime() + MIN_LEAD_MINUTES * 60_000;
  const latest = now.getTime() + MAX_DAYS_AHEAD * 86_400_000;
  const slots: Date[] = [];
  for (let minutes = 0; minutes < 1440; minutes += 15) {
    const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes);
    if (at.getTime() >= earliest && at.getTime() <= latest) slots.push(at);
  }
  return slots;
}

/** "7:30 am". */
export const clockLabel = (date: Date) =>
  date
    .toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true })
    .replace(/^0/, "");

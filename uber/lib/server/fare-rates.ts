export type FareRateInput = {
  countryCode: string;
  currencyCode: string;
  baseFare: number;
  perKilometer: number;
  perMinute: number;
  minimumFare: number;
  /** Flat platform fee added to every trip. */
  bookingFee?: number;
  /** Bike and keke prices as a share of the car price. */
  bikeMultiplier?: number;
  kekeMultiplier?: number;
  /** Applied on weekdays 06:30–09:30 and 16:30–19:30 local time. */
  rushHourMultiplier?: number;
  /** Highest busy-time multiplier. 1 turns busy pricing off. */
  surgeMax?: number;
  /** Prices are rounded to this step, e.g. 0.5 gives 23.50 not 23.37. 0 = currency precision. */
  roundingStep?: number;
  timeZone?: string;
};

export const VEHICLE_TYPES = ["car", "keke", "bike"] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

export type PricingRule = Required<Omit<FareRateInput, "countryCode">>;

export const PRICING_DEFAULTS = {
  bookingFee: 0,
  bikeMultiplier: 0.6,
  kekeMultiplier: 0.8,
  rushHourMultiplier: 1,
  surgeMax: 1.5,
  roundingStep: 0.5,
  timeZone: "Africa/Accra",
} as const;

function currencyDecimals(currencyCode: string) {
  try {
    return Math.min(
      4,
      new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions()
        .maximumFractionDigits ?? 2,
    );
  } catch {
    return 2;
  }
}

export function calculateFareAmount({
  distanceMeters,
  durationSeconds,
  rate,
}: {
  distanceMeters: number;
  durationSeconds: number;
  rate: Pick<
    FareRateInput,
    "currencyCode" | "baseFare" | "perKilometer" | "perMinute" | "minimumFare"
  >;
}) {
  const rawFare =
    rate.baseFare +
    (distanceMeters / 1000) * rate.perKilometer +
    (durationSeconds / 60) * rate.perMinute;
  const fare = Math.max(rate.minimumFare, rawFare);
  return Number(fare.toFixed(currencyDecimals(rate.currencyCode)));
}

function validTimeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Builds a pricing rule from a fare_rates row, filling in defaults for settings not saved yet. */
export function pricingRuleFromRow(row: Record<string, unknown>): PricingRule {
  const num = (value: unknown, fallback: number) => {
    const parsed = value == null || value === "" ? NaN : Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  const timeZone = typeof row.time_zone === "string" ? row.time_zone.trim() : "";
  return {
    currencyCode: String(row.currency_code ?? "").trim(),
    baseFare: num(row.base_fare, 0),
    perKilometer: num(row.per_kilometer, 0),
    perMinute: num(row.per_minute, 0),
    minimumFare: num(row.minimum_fare, 0),
    bookingFee: num(row.booking_fee, PRICING_DEFAULTS.bookingFee),
    bikeMultiplier: num(row.bike_multiplier, PRICING_DEFAULTS.bikeMultiplier),
    kekeMultiplier: num(row.keke_multiplier, PRICING_DEFAULTS.kekeMultiplier),
    rushHourMultiplier: num(row.rush_hour_multiplier, PRICING_DEFAULTS.rushHourMultiplier),
    surgeMax: num(row.surge_max, PRICING_DEFAULTS.surgeMax),
    roundingStep: num(row.rounding_step, PRICING_DEFAULTS.roundingStep),
    timeZone: timeZone && validTimeZone(timeZone) ? timeZone : PRICING_DEFAULTS.timeZone,
  };
}

/** Weekday morning (06:30–09:30) and evening (16:30–19:30) peaks in the rate's local time. */
export function isRushHour(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: validTimeZone(timeZone) ? timeZone : "UTC",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  if (part("weekday") === "Sat" || part("weekday") === "Sun") return false;
  const minutes = Number(part("hour")) * 60 + Number(part("minute"));
  return (minutes >= 390 && minutes < 570) || (minutes >= 990 && minutes < 1170);
}

/**
 * Busy-time multiplier from waiting riders (demand) and free drivers (supply)
 * nearby. A single waiting rider never triggers it; it rises in 0.1 steps
 * and never passes `max`.
 */
export function surgeMultiplier(demand: number, supply: number, max: number) {
  if (!(max > 1) || demand < 2) return 1;
  const ratio = (demand + 1) / (supply + 1);
  if (ratio <= 1.2) return 1;
  const multiplier = Math.round((1 + (ratio - 1.2) * 0.5) * 10) / 10;
  return Math.min(max, Math.max(1, multiplier));
}

export function roundToStep(amount: number, step: number, decimals = 2) {
  const stepped = step > 0 ? Math.round(amount / step) * step : amount;
  return Number(stepped.toFixed(decimals));
}

export type MarketLoad = Partial<Record<VehicleType, { demand: number; supply: number }>>;

export type TripPrice = {
  fares: Record<VehicleType, number>;
  surge: Record<VehicleType, number>;
  rush: boolean;
  bookingFee: number;
};

/**
 * Prices a route for every vehicle class:
 * (max(minimum, base + km + minutes) × vehicle share × rush × busy) + booking fee,
 * rounded to the rule's step.
 */
export function priceTrip({
  distanceMeters,
  durationSeconds,
  rule,
  at = new Date(),
  market = {},
}: {
  distanceMeters: number;
  durationSeconds: number;
  rule: PricingRule;
  at?: Date;
  market?: MarketLoad;
}): TripPrice {
  const decimals = currencyDecimals(rule.currencyCode);
  const carFare = Math.max(
    rule.minimumFare,
    rule.baseFare +
      (distanceMeters / 1000) * rule.perKilometer +
      (durationSeconds / 60) * rule.perMinute,
  );
  const rush = rule.rushHourMultiplier > 1 && isRushHour(at, rule.timeZone);
  const rushMultiplier = rush ? rule.rushHourMultiplier : 1;
  const share: Record<VehicleType, number> = {
    car: 1,
    keke: rule.kekeMultiplier,
    bike: rule.bikeMultiplier,
  };
  const fares = {} as Record<VehicleType, number>;
  const surge = {} as Record<VehicleType, number>;
  for (const type of VEHICLE_TYPES) {
    const load = market[type];
    surge[type] = load ? surgeMultiplier(load.demand, load.supply, rule.surgeMax) : 1;
    const subtotal = carFare * share[type] * rushMultiplier * surge[type];
    fares[type] = roundToStep(subtotal + rule.bookingFee, rule.roundingStep, decimals);
  }
  return { fares, surge, rush, bookingFee: rule.bookingFee };
}

type FareRateParseResult = { data: FareRateInput; error?: never } | { data?: never; error: string };

const OPTIONAL_LIMITS: Record<
  | "bookingFee"
  | "bikeMultiplier"
  | "kekeMultiplier"
  | "rushHourMultiplier"
  | "surgeMax"
  | "roundingStep",
  { min: number; max: number; message: string }
> = {
  bookingFee: { min: 0, max: 1_000_000, message: "Booking fee must be between 0 and 1,000,000." },
  bikeMultiplier: { min: 0.1, max: 3, message: "Bike share must be between 0.1 and 3." },
  kekeMultiplier: { min: 0.1, max: 3, message: "Keke share must be between 0.1 and 3." },
  rushHourMultiplier: { min: 1, max: 3, message: "Rush-hour multiplier must be between 1 and 3." },
  surgeMax: { min: 1, max: 3, message: "Busy-time cap must be between 1 and 3." },
  roundingStep: { min: 0, max: 1_000, message: "Rounding step must be between 0 and 1,000." },
};

export function parseFareRateInput(value: unknown): FareRateParseResult {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { error: "Enter a valid fare configuration." };
  }

  const body = value as Record<string, unknown>;
  const countryCode =
    typeof body.countryCode === "string" ? body.countryCode.trim().toUpperCase() : "";
  const currencyCode =
    typeof body.currencyCode === "string" ? body.currencyCode.trim().toUpperCase() : "";
  const rawAmounts = [body.baseFare, body.perKilometer, body.perMinute, body.minimumFare];

  if (
    !/^[A-Z]{2}$/.test(countryCode) ||
    !/^[A-Z]{3}$/.test(currencyCode) ||
    rawAmounts.some(
      (amount) =>
        amount == null ||
        (typeof amount === "string" && amount.trim() === "") ||
        (typeof amount !== "number" && typeof amount !== "string"),
    )
  ) {
    return {
      error: "Enter a two-letter country code, ISO currency code, and all four fare values.",
    };
  }

  const [baseFare, perKilometer, perMinute, minimumFare] = rawAmounts.map(Number);
  if (
    [baseFare, perKilometer, perMinute, minimumFare].some(
      (amount) => !Number.isFinite(amount) || amount < 0 || amount > 1_000_000,
    )
  ) {
    return { error: "Fare values must be finite, non-negative, and no greater than 1,000,000." };
  }
  if (minimumFare <= 0) {
    return { error: "Minimum fare must be greater than zero." };
  }

  if (!Intl.supportedValuesOf("currency").includes(currencyCode)) {
    return { error: "That currency code is not supported." };
  }

  // Newer settings are optional; leaving one blank keeps its default.
  const optional: Partial<Record<keyof typeof OPTIONAL_LIMITS, number>> = {};
  for (const [key, limit] of Object.entries(OPTIONAL_LIMITS) as [
    keyof typeof OPTIONAL_LIMITS,
    (typeof OPTIONAL_LIMITS)[keyof typeof OPTIONAL_LIMITS],
  ][]) {
    const raw = body[key];
    if (raw == null || (typeof raw === "string" && raw.trim() === "")) continue;
    const amount = Number(raw);
    if (!Number.isFinite(amount) || amount < limit.min || amount > limit.max) {
      return { error: limit.message };
    }
    optional[key] = amount;
  }
  let timeZone: string | undefined;
  if (typeof body.timeZone === "string" && body.timeZone.trim()) {
    timeZone = body.timeZone.trim();
    if (!validTimeZone(timeZone)) return { error: "Enter a valid time zone, e.g. Africa/Accra." };
  }

  return {
    data: {
      countryCode,
      currencyCode,
      baseFare,
      perKilometer,
      perMinute,
      minimumFare,
      ...optional,
      ...(timeZone ? { timeZone } : {}),
    },
  };
}

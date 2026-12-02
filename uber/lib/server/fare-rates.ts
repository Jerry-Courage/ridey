export type FareRateInput = {
  countryCode: string;
  currencyCode: string;
  baseFare: number;
  perKilometer: number;
  perMinute: number;
  minimumFare: number;
};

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
  const decimals =
    new Intl.NumberFormat("en", {
      style: "currency",
      currency: rate.currencyCode,
    }).resolvedOptions().maximumFractionDigits ?? 2;
  return Number(fare.toFixed(Math.min(4, decimals)));
}

type FareRateParseResult = { data: FareRateInput; error?: never } | { data?: never; error: string };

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

  return {
    data: { countryCode, currencyCode, baseFare, perKilometer, perMinute, minimumFare },
  };
}

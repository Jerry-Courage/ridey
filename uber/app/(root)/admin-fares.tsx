import { useAuth } from "@clerk/clerk-expo";
import { router } from "expo-router";
import { ArrowLeft, CheckCircle2, Info, Pencil } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  Badge,
  Button,
  Callout,
  Card,
  FONT,
  IconButton,
  SectionHeader,
  usePalette,
} from "@/components/ui/RideyUI";
import { formatMoney } from "@/lib/copilot";
import { authenticatedFetchAPI } from "@/lib/fetch";
import { PRICING_DEFAULTS, priceTrip, pricingRuleFromRow } from "@/lib/server/fare-rates";

type FareRate = {
  id: number;
  country_code: string;
  currency_code: string;
  base_fare: string | number;
  per_kilometer: string | number;
  per_minute: string | number;
  minimum_fare: string | number;
  booking_fee?: string | number;
  bike_multiplier?: string | number;
  keke_multiplier?: string | number;
  rush_hour_multiplier?: string | number;
  surge_max?: string | number;
  rounding_step?: string | number;
  time_zone?: string;
  enabled: boolean;
};

type Form = {
  countryCode: string;
  currencyCode: string;
  timeZone: string;
  baseFare: string;
  perKilometer: string;
  perMinute: string;
  minimumFare: string;
  kekeShare: string;
  bikeShare: string;
  bookingFee: string;
  rushHourMultiplier: string;
  surgeMax: string;
  roundingStep: string;
};

const EMPTY: Form = {
  countryCode: "GH",
  currencyCode: "GHS",
  timeZone: PRICING_DEFAULTS.timeZone,
  baseFare: "",
  perKilometer: "",
  perMinute: "",
  minimumFare: "",
  kekeShare: String(PRICING_DEFAULTS.kekeMultiplier * 100),
  bikeShare: String(PRICING_DEFAULTS.bikeMultiplier * 100),
  bookingFee: String(PRICING_DEFAULTS.bookingFee),
  rushHourMultiplier: String(PRICING_DEFAULTS.rushHourMultiplier),
  surgeMax: String(PRICING_DEFAULTS.surgeMax),
  roundingStep: String(PRICING_DEFAULTS.roundingStep),
};

/** Sample trips for the live preview: a short hop, a typical city trip, a long one. */
const SAMPLE_TRIPS = [
  { label: "3 km · 10 min", distanceMeters: 3_000, durationSeconds: 600 },
  { label: "8 km · 25 min", distanceMeters: 8_000, durationSeconds: 1_500 },
  { label: "20 km · 50 min", distanceMeters: 20_000, durationSeconds: 3_000 },
];

const clean = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number) ? String(Number(number.toFixed(3))) : "";
};

function formFromRate(rate: FareRate): Form {
  const rule = pricingRuleFromRow(rate);
  return {
    countryCode: rate.country_code.trim(),
    currencyCode: rule.currencyCode,
    timeZone: rule.timeZone,
    baseFare: clean(rule.baseFare),
    perKilometer: clean(rule.perKilometer),
    perMinute: clean(rule.perMinute),
    minimumFare: clean(rule.minimumFare),
    kekeShare: clean(rule.kekeMultiplier * 100),
    bikeShare: clean(rule.bikeMultiplier * 100),
    bookingFee: clean(rule.bookingFee),
    rushHourMultiplier: clean(rule.rushHourMultiplier),
    surgeMax: clean(rule.surgeMax),
    roundingStep: clean(rule.roundingStep),
  };
}

export default function AdminFares() {
  const { getToken } = useAuth();
  const palette = usePalette();
  const [rates, setRates] = useState<FareRate[]>([]);
  const [form, setForm] = useState<Form>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const set = (key: keyof Form) => (value: string) => {
    setSaved("");
    setForm((old) => ({ ...old, [key]: value }));
  };

  const load = useCallback(async () => {
    try {
      const result = await authenticatedFetchAPI("/(api)/admin/fare-rates", getToken, {
        method: "GET",
      });
      const list: FareRate[] = result.data ?? [];
      setRates(list);
      return list;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Admin access is unavailable.");
      return [];
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    void load().then((list) => {
      // Start from the active rate so small tweaks don't mean retyping everything.
      const active = list.find((rate) => rate.enabled);
      if (active) setForm(formFromRate(active));
    });
  }, [load]);

  const preview = useMemo(() => {
    const required = [form.baseFare, form.perKilometer, form.perMinute, form.minimumFare];
    if (required.some((value) => value.trim() === "" || !Number.isFinite(Number(value))))
      return null;
    if (!/^[A-Z]{3}$/i.test(form.currencyCode.trim())) return null;
    const rule = pricingRuleFromRow({
      currency_code: form.currencyCode.trim().toUpperCase(),
      base_fare: form.baseFare,
      per_kilometer: form.perKilometer,
      per_minute: form.perMinute,
      minimum_fare: form.minimumFare,
      booking_fee: form.bookingFee,
      bike_multiplier: Number(form.bikeShare) / 100,
      keke_multiplier: Number(form.kekeShare) / 100,
      rush_hour_multiplier: form.rushHourMultiplier,
      surge_max: form.surgeMax,
      rounding_step: form.roundingStep,
      time_zone: form.timeZone,
    });
    // A Saturday at noon is never peak time, so the base preview is the normal price.
    const offPeak = new Date("2026-01-03T12:00:00Z");
    return SAMPLE_TRIPS.map((trip) => ({
      ...trip,
      normal: priceTrip({ ...trip, rule, at: offPeak }).fares,
      peak:
        rule.rushHourMultiplier > 1
          ? priceTrip({
              ...trip,
              rule: { ...rule, timeZone: "UTC" },
              at: new Date("2026-01-05T08:00:00Z"),
            }).fares.car
          : null,
      currency: rule.currencyCode,
    }));
  }, [form]);

  const save = async () => {
    setBusy(true);
    setError("");
    setSaved("");
    try {
      const share = (value: string) => (value.trim() === "" ? "" : String(Number(value) / 100));
      await authenticatedFetchAPI("/(api)/admin/fare-rates", getToken, {
        method: "POST",
        body: JSON.stringify({
          countryCode: form.countryCode.trim().toUpperCase(),
          currencyCode: form.currencyCode.trim().toUpperCase(),
          timeZone: form.timeZone.trim(),
          baseFare: form.baseFare,
          perKilometer: form.perKilometer,
          perMinute: form.perMinute,
          minimumFare: form.minimumFare,
          kekeMultiplier: share(form.kekeShare),
          bikeMultiplier: share(form.bikeShare),
          bookingFee: form.bookingFee,
          rushHourMultiplier: form.rushHourMultiplier,
          surgeMax: form.surgeMax,
          roundingStep: form.roundingStep,
        }),
      });
      await load();
      setSaved(`${form.countryCode.toUpperCase()} prices are live for new quotes.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save fare rates.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.canvas }} edges={["top"]}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <IconButton icon={ArrowLeft} label="Back" onPress={() => router.back()} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: palette.text }]}>Fare settings</Text>
              <Text style={[styles.subtitle, { color: palette.muted }]}>
                How Ridey prices trips in each country
              </Text>
            </View>
          </View>

          {/* Configured countries */}
          {loading ? (
            <ActivityIndicator color={palette.brand} style={{ marginVertical: 20 }} />
          ) : rates.length ? (
            <View style={{ gap: 8, marginTop: 18 }}>
              {rates.map((rate) => {
                const rule = pricingRuleFromRow(rate);
                const editing =
                  rate.country_code.trim() === form.countryCode.trim().toUpperCase() &&
                  rule.currencyCode === form.currencyCode.trim().toUpperCase();
                return (
                  <Pressable
                    key={rate.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${rate.country_code} rates`}
                    onPress={() => {
                      setSaved("");
                      setForm(formFromRate(rate));
                    }}
                    style={({ pressed }) => [
                      styles.rateRow,
                      {
                        backgroundColor: palette.card,
                        borderColor: editing ? palette.brand : palette.border,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={styles.rateHead}>
                        <Text style={[styles.rateTitle, { color: palette.text }]}>
                          {rate.country_code.trim()} · {rule.currencyCode}
                        </Text>
                        {rate.enabled ? <Badge label="Live" tone="success" dot /> : null}
                      </View>
                      <Text style={[styles.rateMeta, { color: palette.muted }]} numberOfLines={2}>
                        {formatMoney(rule.baseFare, rule.currencyCode)} base ·{" "}
                        {formatMoney(rule.perKilometer, rule.currencyCode)}/km ·{" "}
                        {formatMoney(rule.perMinute, rule.currencyCode)}/min · min{" "}
                        {formatMoney(rule.minimumFare, rule.currencyCode)}
                        {rule.bookingFee
                          ? ` · fee ${formatMoney(rule.bookingFee, rule.currencyCode)}`
                          : ""}
                      </Text>
                    </View>
                    <Pencil size={16} color={palette.muted} strokeWidth={2.2} />
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <Callout tone="brand" icon={Info} title="Matching local prices" style={{ marginTop: 18 }}>
            <Text style={[styles.calloutText, { color: palette.text }]}>
              Price three trips you know in Yango or Bolt (a short hop, a normal city trip, a long
              one) at a quiet time, then adjust the per km and per minute rates until the preview
              below lands close. Recheck every month or when fuel prices change.
            </Text>
          </Callout>

          {/* Form */}
          <SectionHeader title="Country" subtitle="Where these prices apply" />
          <Card style={styles.card}>
            <View style={styles.row}>
              <Field
                label="Country"
                hint="ISO code"
                value={form.countryCode}
                onChange={set("countryCode")}
                caps
              />
              <Field
                label="Currency"
                hint="ISO code"
                value={form.currencyCode}
                onChange={set("currencyCode")}
                caps
              />
            </View>
            <Field
              label="Time zone"
              hint="Used for peak hours"
              value={form.timeZone}
              onChange={set("timeZone")}
              text
            />
          </Card>

          <SectionHeader title="Car fare" subtitle="Base price before any extras" />
          <Card style={styles.card}>
            <View style={styles.row}>
              <Field label="Base fare" value={form.baseFare} onChange={set("baseFare")} />
              <Field label="Minimum fare" value={form.minimumFare} onChange={set("minimumFare")} />
            </View>
            <View style={styles.row}>
              <Field label="Per km" value={form.perKilometer} onChange={set("perKilometer")} />
              <Field label="Per minute" value={form.perMinute} onChange={set("perMinute")} />
            </View>
          </Card>

          <SectionHeader title="Keke and bike" subtitle="As a percentage of the car price" />
          <Card style={styles.card}>
            <View style={styles.row}>
              <Field label="Keke %" value={form.kekeShare} onChange={set("kekeShare")} />
              <Field label="Bike %" value={form.bikeShare} onChange={set("bikeShare")} />
            </View>
          </Card>

          <SectionHeader title="Fees and demand" />
          <Card style={styles.card}>
            <View style={styles.row}>
              <Field
                label="Booking fee"
                hint="Added to every trip"
                value={form.bookingFee}
                onChange={set("bookingFee")}
              />
              <Field
                label="Round to"
                hint="e.g. 0.5 or 1"
                value={form.roundingStep}
                onChange={set("roundingStep")}
              />
            </View>
            <View style={styles.row}>
              <Field
                label="Peak multiplier"
                hint="Weekdays 6:30–9:30, 16:30–19:30"
                value={form.rushHourMultiplier}
                onChange={set("rushHourMultiplier")}
              />
              <Field
                label="Busy-time cap"
                hint="1 turns it off"
                value={form.surgeMax}
                onChange={set("surgeMax")}
              />
            </View>
          </Card>

          {/* Live preview */}
          <SectionHeader title="Preview" subtitle="What riders would pay at a quiet time" />
          <Card style={[styles.card, { gap: 0, paddingVertical: 6 }]}>
            {preview ? (
              preview.map((trip, index) => (
                <View
                  key={trip.label}
                  style={[
                    styles.previewRow,
                    index > 0 && { borderTopColor: palette.border, borderTopWidth: 1 },
                  ]}
                >
                  <Text style={[styles.previewLabel, { color: palette.muted }]}>{trip.label}</Text>
                  <View style={styles.previewPrices}>
                    {(["car", "keke", "bike"] as const).map((type) => (
                      <View key={type} style={{ alignItems: "flex-end", minWidth: 72 }}>
                        <Text style={[styles.previewType, { color: palette.faint }]}>
                          {type.toUpperCase()}
                        </Text>
                        <Text style={[styles.previewPrice, { color: palette.text }]}>
                          {formatMoney(trip.normal[type], trip.currency)}
                        </Text>
                      </View>
                    ))}
                  </View>
                  {trip.peak != null ? (
                    <Text style={[styles.previewPeak, { color: palette.tone.warning.fg }]}>
                      Car at peak: {formatMoney(trip.peak, trip.currency)}
                    </Text>
                  ) : null}
                </View>
              ))
            ) : (
              <Text style={[styles.previewEmpty, { color: palette.muted }]}>
                Fill in the car fare to see example prices.
              </Text>
            )}
          </Card>

          {error ? (
            <Callout tone="danger" icon={Info} style={{ marginTop: 16 }}>
              {error}
            </Callout>
          ) : null}
          {saved ? (
            <Callout tone="success" icon={CheckCircle2} style={{ marginTop: 16 }}>
              {saved}
            </Callout>
          ) : null}
          <Button
            label={busy ? "Saving…" : "Save and make live"}
            size="lg"
            loading={busy}
            onPress={() => void save()}
            style={{ marginTop: 18 }}
          />
          <Text style={[styles.footnote, { color: palette.faint }]}>
            Saving replaces any other active rate for this country. Quotes already shown to riders
            keep their price for 5 minutes.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({
  label,
  hint,
  value,
  onChange,
  caps,
  text,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  caps?: boolean;
  text?: boolean;
}) {
  const palette = usePalette();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ flex: 1 }}>
      <Text style={[styles.label, { color: palette.muted }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder="0"
        placeholderTextColor={palette.faint}
        autoCapitalize={caps ? "characters" : "none"}
        autoCorrect={false}
        keyboardType={caps || text ? "default" : "decimal-pad"}
        style={[
          styles.input,
          {
            backgroundColor: palette.raised,
            borderColor: focused ? palette.brand : "transparent",
            color: palette.text,
          },
        ]}
      />
      {hint ? <Text style={[styles.hint, { color: palette.faint }]}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 40 },
  header: { alignItems: "center", flexDirection: "row", gap: 14 },
  title: { fontFamily: FONT.extrabold, fontSize: 24, letterSpacing: -0.6 },
  subtitle: { fontFamily: FONT.medium, fontSize: 13, marginTop: 2 },
  rateRow: {
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1.5,
    flexDirection: "row",
    gap: 12,
    padding: 14,
  },
  rateHead: { alignItems: "center", flexDirection: "row", gap: 8 },
  rateTitle: { fontFamily: FONT.extrabold, fontSize: 15 },
  rateMeta: { fontFamily: FONT.medium, fontSize: 12, lineHeight: 17 },
  calloutText: { fontFamily: FONT.medium, fontSize: 12.5, lineHeight: 18 },
  card: { gap: 14, padding: 16 },
  row: { flexDirection: "row", gap: 12 },
  label: { fontFamily: FONT.semibold, fontSize: 12, marginBottom: 6 },
  input: {
    borderRadius: 12,
    borderWidth: 1.5,
    fontFamily: FONT.semibold,
    fontSize: 15,
    minHeight: 46,
    paddingHorizontal: 12,
  },
  hint: { fontFamily: FONT.medium, fontSize: 11, marginTop: 5 },
  previewRow: { gap: 8, paddingVertical: 12 },
  previewLabel: { fontFamily: FONT.semibold, fontSize: 12.5 },
  previewPrices: { flexDirection: "row", justifyContent: "space-between" },
  previewType: { fontFamily: FONT.bold, fontSize: 10, letterSpacing: 0.8 },
  previewPrice: { fontFamily: FONT.extrabold, fontSize: 15, marginTop: 2 },
  previewPeak: { fontFamily: FONT.semibold, fontSize: 11.5 },
  previewEmpty: { fontFamily: FONT.medium, fontSize: 13, paddingVertical: 14 },
  footnote: { fontFamily: FONT.medium, fontSize: 11.5, lineHeight: 17, marginTop: 12 },
});

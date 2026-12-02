import { useAuth } from "@clerk/clerk-expo";
import { RideyIcon as Ionicons } from "@/components/RideyIcon";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import CustomButton from "@/components/CustomButton";
import GlassSurface from "@/components/GlassSurface";
import { RIDEY_COLORS } from "@/constants/theme";
import { authenticatedFetchAPI } from "@/lib/fetch";

type FareRate = {
  id: number;
  country_code: string;
  currency_code: string;
  base_fare: number;
  per_kilometer: number;
  per_minute: number;
  minimum_fare: number;
  enabled: boolean;
};
const empty = {
  countryCode: "GH",
  currencyCode: "GHS",
  baseFare: "",
  perKilometer: "",
  perMinute: "",
  minimumFare: "",
};

export default function AdminFares() {
  const { getToken } = useAuth();
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const text = dark ? "#F5F7F5" : "#151914";
  const muted = dark ? "#A7ADA8" : "#555E57";
  const [rates, setRates] = useState<FareRate[]>([]);
  const [form, setForm] = useState(empty);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const result = await authenticatedFetchAPI("/(api)/admin/fare-rates", getToken, {
        method: "GET",
      });
      setRates(result.data ?? []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Admin access is unavailable.");
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await authenticatedFetchAPI("/(api)/admin/fare-rates", getToken, {
        method: "POST",
        body: JSON.stringify({
          ...form,
          countryCode: form.countryCode.toUpperCase(),
          currencyCode: form.currencyCode.toUpperCase(),
        }),
      });
      setForm(empty);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save fare rates.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: dark ? "#080B0A" : RIDEY_COLORS.light.background }}
      edges={["top"]}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable onPress={() => router.back()} style={styles.back}>
          <Ionicons name="arrow-back" size={19} color={text} />
          <Text style={[styles.backText, { color: text }]}>Back</Text>
        </Pressable>
        <Text style={[styles.eyebrow, { color: dark ? RIDEY_COLORS.accent : "#1D7653" }]}>
          RIDEY OPERATIONS
        </Text>
        <Text style={[styles.title, { color: text }]}>Local fares</Text>
        <Text style={[styles.subtitle, { color: muted }]}>
          Each country’s active rate determines the quote currency and fare formula at pickup.
        </Text>
        <GlassSurface dark={dark} style={styles.card}>
          <Text style={[styles.cardTitle, { color: text }]}>Configure a country</Text>
          <View style={styles.row}>
            <FareField
              label="Country ISO"
              placeholder="GH"
              value={form.countryCode}
              onChange={(countryCode) => setForm((old) => ({ ...old, countryCode }))}
              dark={dark}
            />
            <FareField
              label="Currency ISO"
              placeholder="GHS"
              value={form.currencyCode}
              onChange={(currencyCode) => setForm((old) => ({ ...old, currencyCode }))}
              dark={dark}
            />
          </View>
          <FareField
            label="Base fare"
            placeholder="0.00"
            value={form.baseFare}
            onChange={(baseFare) => setForm((old) => ({ ...old, baseFare }))}
            dark={dark}
          />
          <View style={styles.row}>
            <FareField
              label="Per kilometre"
              placeholder="0.00"
              value={form.perKilometer}
              onChange={(perKilometer) => setForm((old) => ({ ...old, perKilometer }))}
              dark={dark}
            />
            <FareField
              label="Per minute"
              placeholder="0.00"
              value={form.perMinute}
              onChange={(perMinute) => setForm((old) => ({ ...old, perMinute }))}
              dark={dark}
            />
          </View>
          <FareField
            label="Minimum fare"
            placeholder="0.00"
            value={form.minimumFare}
            onChange={(minimumFare) => setForm((old) => ({ ...old, minimumFare }))}
            dark={dark}
          />
          <Text style={[styles.note, { color: muted }]}>
            Fare = max(minimum fare, base + distance × per kilometre + duration × per minute). Use
            values in the currency shown. Pick realistic local rates before enabling ride requests.
          </Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <CustomButton
            title={busy ? "Saving…" : "Save and activate"}
            onPress={() => void save()}
            disabled={busy}
            className="mt-4"
          />
        </GlassSurface>
        <Text style={[styles.section, { color: text }]}>Configured countries</Text>
        {loading ? (
          <ActivityIndicator color={RIDEY_COLORS.accent} style={{ margin: 20 }} />
        ) : (
          rates.map((rate) => (
            <GlassSurface key={rate.id} dark={dark} style={styles.rateRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: text }]}>
                  {rate.country_code} · {rate.currency_code}
                  {rate.enabled ? " · Active" : ""}
                </Text>
                <Text style={[styles.note, { color: muted }]}>
                  Base {Number(rate.base_fare).toFixed(2)} · km{" "}
                  {Number(rate.per_kilometer).toFixed(2)} · min {Number(rate.per_minute).toFixed(2)}{" "}
                  · floor {Number(rate.minimum_fare).toFixed(2)}
                </Text>
              </View>
              <Ionicons
                name={rate.enabled ? "checkmark-circle" : "ellipse-outline"}
                size={20}
                color={rate.enabled ? RIDEY_COLORS.success : muted}
              />
            </GlassSurface>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function FareField({
  label,
  value,
  placeholder,
  onChange,
  dark,
}: {
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  dark: boolean;
}) {
  return (
    <View style={{ flex: 1, marginTop: 14 }}>
      <Text style={[styles.label, { color: dark ? "#C2C8C3" : "#565B57" }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={dark ? "#777E79" : "#626B64"}
        autoCapitalize="characters"
        keyboardType="decimal-pad"
        style={[
          styles.input,
          {
            backgroundColor: dark ? "rgba(255,255,255,0.055)" : "rgba(246,246,243,0.92)",
            borderColor: dark ? "rgba(255,255,255,0.10)" : "rgba(25,27,23,0.08)",
            color: dark ? "#F5F7F5" : "#171819",
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 35 },
  back: { alignItems: "center", flexDirection: "row", gap: 7, marginBottom: 19 },
  backText: { fontSize: 13, fontWeight: "700" },
  eyebrow: { fontSize: 9, fontWeight: "900", letterSpacing: 1.8 },
  title: { fontSize: 27, fontWeight: "900", letterSpacing: -0.8, marginTop: 7 },
  subtitle: { fontSize: 12, lineHeight: 18, marginTop: 7 },
  card: { borderRadius: 24, marginTop: 22, padding: 17 },
  cardTitle: { fontSize: 14, fontWeight: "900" },
  row: { flexDirection: "row", gap: 10 },
  label: { fontSize: 10, fontWeight: "700", marginBottom: 7 },
  input: { borderRadius: 13, borderWidth: 1, fontSize: 13, minHeight: 45, paddingHorizontal: 11 },
  note: { fontSize: 10, lineHeight: 15, marginTop: 12 },
  error: { color: "#C93C35", fontSize: 11, lineHeight: 16, marginTop: 10 },
  section: { fontSize: 15, fontWeight: "900", marginTop: 26, marginBottom: 10 },
  rateRow: {
    alignItems: "center",
    borderRadius: 18,
    flexDirection: "row",
    gap: 10,
    marginBottom: 9,
    padding: 14,
  },
});

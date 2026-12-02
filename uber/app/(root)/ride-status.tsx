import { useAuth } from "@clerk/clerk-expo";
import { RideyIcon as Ionicons } from "@/components/RideyIcon";
import * as Location from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Alert,
  Easing,
  Linking,
  Pressable,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import CustomButton from "@/components/CustomButton";
import GlassSurface from "@/components/GlassSurface";
import RideRouteMap from "@/components/RideRouteMap";
import { RIDEY_COLORS } from "@/constants/theme";
import { authenticatedFetchAPI } from "@/lib/fetch";

type RideData = {
  ride_id: number;
  origin_address: string;
  destination_address: string;
  origin_latitude: number;
  origin_longitude: number;
  destination_latitude: number;
  destination_longitude: number;
  ride_time: number;
  fare_price: string | number;
  requested_at?: string;
  currency_code: string;
  status: string;
  settlement_method: string | null;
  settlement_status: string;
  user_id: string;
  ride_preferences?: { vehicleType?: "car" | "bike" | "keke" } | null;
  driver?: {
    first_name: string;
    last_name: string;
    vehicle_make?: string;
    vehicle_model?: string;
    vehicle_color?: string;
    license_plate?: string;
    latitude?: number;
    longitude?: number;
  } | null;
};
const titles: Record<string, string> = {
  searching: "Finding your driver",
  accepted: "Driver accepted",
  driver_arriving: "Driver has arrived",
  in_progress: "Enjoy your ride",
  completed: "Ride complete",
  cancelled: "Ride cancelled",
  expired: "No driver accepted in time",
};

function money(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export default function RideStatus() {
  const { getToken } = useAuth();
  const params = useLocalSearchParams<{ rideId?: string; mode?: string }>();
  const rideId = String(params.rideId ?? "");
  const mode = params.mode === "driver" ? "driver" : "rider";
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const text = dark ? "#F5F7F5" : "#151914";
  const muted = dark ? "#A7ADA8" : "#555E57";
  const [ride, setRide] = useState<RideData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [searchSecondsLeft, setSearchSecondsLeft] = useState(300);

  const refresh = useCallback(async () => {
    if (!rideId) return;
    try {
      const result = await authenticatedFetchAPI(`/(api)/ride/${rideId}`, getToken, {
        method: "GET",
      });
      setRide(result.data);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load ride status.");
    } finally {
      setLoading(false);
    }
  }, [getToken, rideId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);
  useEffect(() => {
    if (!ride || ["completed", "cancelled"].includes(ride.status)) return;
    const timer = setInterval(() => {
      void refresh();
    }, 4000);
    return () => clearInterval(timer);
  }, [ride, refresh]);

  useEffect(() => {
    if (ride?.status !== "searching") return;
    const updateCountdown = () => {
      const requestedAt = ride.requested_at ? Date.parse(ride.requested_at) : NaN;
      if (!Number.isFinite(requestedAt)) return;
      setSearchSecondsLeft(Math.max(0, 300 - Math.floor((Date.now() - requestedAt) / 1000)));
    };
    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [ride?.requested_at, ride?.status]);

  const liveRideId = ride?.ride_id;
  const liveRideStatus = ride?.status;
  useEffect(() => {
    if (
      mode !== "driver" ||
      !liveRideId ||
      !liveRideStatus ||
      !["accepted", "driver_arriving", "in_progress"].includes(liveRideStatus)
    )
      return;
    let active = true;
    let subscription: Location.LocationSubscription | null = null;
    const publishLocation = (position: Location.LocationObject) =>
      authenticatedFetchAPI("/(api)/driver/location", getToken, {
        method: "PATCH",
        body: JSON.stringify({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          heading: position.coords.heading,
        }),
      }).catch(() => undefined);
    const startTracking = async () => {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!active || permission.status !== "granted") return;
      try {
        const current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (!active) return;
        await publishLocation(current);
        subscription = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, timeInterval: 8000, distanceInterval: 20 },
          (position) => void publishLocation(position),
        );
      } catch {
        // A temporary location failure should not block the driver from updating trip status.
      }
    };
    void startTracking();
    return () => {
      active = false;
      subscription?.remove();
    };
  }, [getToken, liveRideId, liveRideStatus, mode]);

  const changeStatus = async (status: string) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await authenticatedFetchAPI(`/(api)/ride/${rideId}/status`, getToken, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Ride update failed.");
    } finally {
      setBusy(false);
    }
  };

  const settlement = async (action: string, method?: "cash" | "mobile_money") => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await authenticatedFetchAPI(`/(api)/ride/${rideId}/settlement`, getToken, {
        method: "POST",
        body: JSON.stringify({ action, method }),
      });
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update payment confirmation.");
    } finally {
      setBusy(false);
    }
  };

  const openNavigation = async () => {
    if (!ride) return;
    const isHeadingToPickup = mode === "driver" && ride.status === "accepted";
    const latitude = isHeadingToPickup ? ride.origin_latitude : ride.destination_latitude;
    const longitude = isHeadingToPickup ? ride.origin_longitude : ride.destination_longitude;
    const label = encodeURIComponent(
      isHeadingToPickup ? ride.origin_address : ride.destination_address,
    );
    const url =
      Platform.OS === "ios"
        ? `https://maps.apple.com/?daddr=${latitude},${longitude}&q=${label}`
        : `geo:${latitude},${longitude}?q=${latitude},${longitude}(${label})`;
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(
        "Navigation unavailable",
        `Open your navigation app and enter ${isHeadingToPickup ? ride.origin_address : ride.destination_address}.`,
      );
    }
  };

  const cardBg = dark ? "#141916" : "#FFFFFF";
  const driverAction = useMemo(
    () =>
      (
        ({
          accepted: ["Mark arrived", "driver_arriving"],
          driver_arriving: ["Start trip", "in_progress"],
          in_progress: ["Complete ride", "completed"],
        }) as Record<string, [string, string]>
      )[ride?.status ?? ""],
    [ride?.status],
  );

  if (loading && !ride)
    return (
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: dark ? "#080B0A" : RIDEY_COLORS.light.background,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color={RIDEY_COLORS.accent} />
        <Text style={{ color: muted, marginTop: 10 }}>Loading ride…</Text>
      </SafeAreaView>
    );

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: dark ? "#080B0A" : RIDEY_COLORS.light.background }}
      edges={["top"]}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable
          onPress={() =>
            router.replace(mode === "driver" ? "/(root)/driver-dashboard" : "/(root)/(tabs)/rides")
          }
          style={styles.back}
        >
          <Ionicons name="arrow-back" size={19} color={text} />
          <Text style={[styles.backText, { color: text }]}>
            {mode === "driver" ? "Driver dashboard" : "Your rides"}
          </Text>
        </Pressable>
        {ride ? (
          <>
            <Text style={[styles.eyebrow, { color: RIDEY_COLORS.accent }]}>
              {mode === "driver" ? "DRIVER TRIP" : "RIDE TRACKING"}
            </Text>
            <Text style={[styles.title, { color: text }]}>
              {titles[ride.status] ?? ride.status}
            </Text>
            <Text style={[styles.subtitle, { color: muted }]}>
              {ride.status === "searching"
                ? "Nearby approved drivers can see and accept your request."
                : ride.status === "expired"
                  ? "This request timed out before a driver accepted it. No ride was booked and no payment was collected."
                  : ride.status === "completed"
                    ? `Pay ${money(Number(ride.fare_price), ride.currency_code)} to your driver, then confirm it here.`
                    : "Ride details update automatically while the trip is active."}
            </Text>
            <GlassSurface dark={dark} style={[styles.card, { backgroundColor: cardBg }]}>
              <View style={styles.statusLine}>
                <View
                  style={[
                    styles.statusDot,
                    {
                      backgroundColor:
                        ride.status === "completed" ? RIDEY_COLORS.success : RIDEY_COLORS.accent,
                    },
                  ]}
                />
                <Text style={[styles.statusText, { color: text }]}>
                  {titles[ride.status] ?? ride.status}
                </Text>
                <Text style={[styles.rideCode, { color: muted }]}>RIDE #{ride.ride_id}</Text>
              </View>
              {mode === "rider" ? (
                <View
                  style={[
                    styles.vehicleChip,
                    { backgroundColor: dark ? "rgba(50,168,117,0.12)" : "#E6F2EA" },
                  ]}
                >
                  <Ionicons
                    name={
                      ride.ride_preferences?.vehicleType === "bike"
                        ? "bicycle-outline"
                        : ride.ride_preferences?.vehicleType === "keke"
                          ? "bus-outline"
                          : "car-sport-outline"
                    }
                    size={15}
                    color={dark ? RIDEY_COLORS.accent : "#145A3E"}
                  />
                  <Text style={[styles.vehicleChipText, { color: text }]}>
                    {(ride.ride_preferences?.vehicleType ?? "car").toUpperCase()}
                  </Text>
                </View>
              ) : null}
              <RoutePoint
                icon="radio-button-on-outline"
                label="PICKUP"
                value={ride.origin_address}
                text={text}
                muted={muted}
              />
              <RoutePoint
                icon="location-outline"
                label="DESTINATION"
                value={ride.destination_address}
                text={text}
                muted={muted}
              />
              <View
                style={[
                  styles.fareBox,
                  { backgroundColor: dark ? "rgba(255,255,255,0.045)" : "#F5F5F1" },
                ]}
              >
                <View>
                  <Text style={[styles.eyebrow, { color: muted }]}>
                    {ride.status === "searching" ? "FARE QUOTE" : "AGREED FARE"}
                  </Text>
                  <Text style={[styles.fare, { color: text }]}>
                    {money(Number(ride.fare_price), ride.currency_code)}
                  </Text>
                </View>
                <Text style={[styles.duration, { color: muted }]}>~{ride.ride_time} min</Text>
              </View>
            </GlassSurface>

            {ride.status === "searching" && mode === "rider" ? (
              <SearchRadar dark={dark} secondsLeft={searchSecondsLeft} />
            ) : null}

            {ride.status !== "cancelled" ? (
              <RideRouteMap
                pickup={{
                  latitude: Number(ride.origin_latitude),
                  longitude: Number(ride.origin_longitude),
                }}
                destination={{
                  latitude: Number(ride.destination_latitude),
                  longitude: Number(ride.destination_longitude),
                }}
                driver={
                  ride.driver?.latitude != null && ride.driver.longitude != null
                    ? {
                        latitude: Number(ride.driver.latitude),
                        longitude: Number(ride.driver.longitude),
                      }
                    : null
                }
                focus={mode === "driver" && ride.status === "accepted" ? "pickup" : "destination"}
              />
            ) : null}

            {ride.driver ? (
              <GlassSurface dark={dark} style={[styles.driverCard, { backgroundColor: cardBg }]}>
                <View style={styles.driverIcon}>
                  <Ionicons name="car-sport-outline" size={23} color="#171819" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.driverName, { color: text }]}>
                    {ride.driver.first_name} {ride.driver.last_name}
                  </Text>
                  <Text style={[styles.driverMeta, { color: muted }]}>
                    {[
                      ride.driver.vehicle_color,
                      ride.driver.vehicle_make,
                      ride.driver.vehicle_model,
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    {ride.driver.license_plate ? ` · ${ride.driver.license_plate}` : ""}
                  </Text>
                </View>
                <Pressable onPress={() => void openNavigation()} style={styles.navButton}>
                  <Ionicons name="navigate" size={17} color="#171819" />
                </Pressable>
              </GlassSurface>
            ) : null}

            {ride.status === "searching" && mode === "rider" ? (
              <CustomButton
                title="Cancel request"
                bgVariant="outline"
                onPress={() => void changeStatus("cancelled")}
                disabled={busy}
                className="mt-4"
              />
            ) : null}
            {ride.status === "expired" && mode === "rider" ? (
              <CustomButton
                title="Request another ride"
                onPress={() => router.replace("/(root)/find-ride")}
                className="mt-4"
              />
            ) : null}
            {mode === "driver" && driverAction ? (
              <>
                <Pressable
                  onPress={() => void openNavigation()}
                  style={[styles.navigationLink, { backgroundColor: dark ? "#20251F" : "#FFFFFF" }]}
                >
                  <Ionicons name="map-outline" size={17} color={text} />
                  <Text style={[styles.navigationText, { color: text }]}>
                    {Platform.OS === "ios" ? "Open route in Apple Maps" : "Open route in Maps"}
                  </Text>
                  <Ionicons name="open-outline" size={14} color={muted} />
                </Pressable>
                <CustomButton
                  title={busy ? "Updating…" : driverAction[0]}
                  onPress={() => void changeStatus(driverAction[1])}
                  disabled={busy}
                  className="mt-4"
                />
              </>
            ) : null}

            {ride.status === "completed" ? (
              <GlassSurface dark={dark} style={[styles.card, { backgroundColor: cardBg }]}>
                <Text style={[styles.cardTitle, { color: text }]}>
                  Settle directly with your driver
                </Text>
                <Text style={[styles.driverMeta, { color: muted, marginTop: 5 }]}>
                  Pay {money(Number(ride.fare_price), ride.currency_code)} in cash or mobile money
                  after the trip. Ridey does not collect this payment.
                </Text>
                {mode === "rider" && ["pending", "disputed"].includes(ride.settlement_status) ? (
                  <View style={styles.payMethods}>
                    <Pressable
                      disabled={busy}
                      onPress={() => void settlement("report_paid", "cash")}
                      style={styles.payMethod}
                    >
                      <Ionicons name="cash-outline" size={19} color="#171819" />
                      <Text style={styles.payText}>Paid cash</Text>
                    </Pressable>
                    <Pressable
                      disabled={busy}
                      onPress={() => void settlement("report_paid", "mobile_money")}
                      style={styles.payMethod}
                    >
                      <Ionicons name="phone-portrait-outline" size={19} color="#171819" />
                      <Text style={styles.payText}>Paid MoMo</Text>
                    </Pressable>
                  </View>
                ) : null}
                {mode === "driver" && ride.settlement_status === "rider_reported" ? (
                  <CustomButton
                    title={busy ? "Saving…" : "Confirm I received payment"}
                    onPress={() => void settlement("confirm_paid")}
                    disabled={busy}
                    className="mt-4"
                  />
                ) : null}
                {mode === "rider" && ride.settlement_status === "rider_reported" ? (
                  <Text style={[styles.driverMeta, { color: muted, marginTop: 12 }]}>
                    Waiting for the driver to confirm receipt of{" "}
                    {ride.settlement_method === "mobile_money" ? "mobile money" : "cash"}.
                  </Text>
                ) : null}
                {ride.settlement_status === "driver_confirmed" ? (
                  <View style={styles.confirmed}>
                    <Ionicons name="checkmark-circle" size={19} color={RIDEY_COLORS.success} />
                    <Text style={[styles.confirmedText, { color: text }]}>
                      Payment confirmed by both sides.
                    </Text>
                  </View>
                ) : null}
                {ride.settlement_status === "disputed" ? (
                  <Text style={styles.error}>
                    Payment is disputed. Contact the other party to resolve it.
                  </Text>
                ) : null}
                {ride.settlement_status !== "pending" &&
                ride.settlement_status !== "not_applicable" &&
                ride.settlement_status !== "disputed" ? (
                  <Pressable disabled={busy} onPress={() => void settlement("dispute")}>
                    <Text style={styles.dispute}>Report a payment issue</Text>
                  </Pressable>
                ) : null}
              </GlassSurface>
            ) : null}
          </>
        ) : (
          <Text style={[styles.error, { color: text }]}>{error || "Ride not found."}</Text>
        )}
        {error && ride ? <Text style={styles.error}>{error}</Text> : null}
        <Pressable onPress={() => void refresh()} style={styles.refresh}>
          <Ionicons name="refresh" size={15} color={muted} />
          <Text style={[styles.refreshText, { color: muted }]}>Refresh ride</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function RoutePoint({
  icon,
  label,
  value,
  text,
  muted,
}: {
  icon: string;
  label: string;
  value: string;
  text: string;
  muted: string;
}) {
  return (
    <View style={styles.routePoint}>
      <Ionicons name={icon} size={18} color={RIDEY_COLORS.accent} />
      <View style={{ marginLeft: 11, flex: 1 }}>
        <Text style={[styles.label, { color: muted }]}>{label}</Text>
        <Text style={[styles.address, { color: text }]}>{value}</Text>
      </View>
    </View>
  );
}

function SearchRadar({ dark, secondsLeft }: { dark: boolean; secondsLeft: number }) {
  const waveOne = useRef(new Animated.Value(0)).current;
  const waveTwo = useRef(new Animated.Value(0)).current;
  const waveThree = useRef(new Animated.Value(0)).current;
  const waves = [waveOne, waveTwo, waveThree];
  const foreground = dark ? "#F5F7F5" : "#151914";
  const secondary = dark ? "#A7ADA8" : "#59635C";
  const radarBg = dark ? "#101512" : "#EAF3ED";
  const minutes = Math.floor(secondsLeft / 60)
    .toString()
    .padStart(2, "0");
  const seconds = (secondsLeft % 60).toString().padStart(2, "0");

  useEffect(() => {
    const loops = waves.map((wave, index) => {
      const animation = Animated.loop(
        Animated.timing(wave, {
          toValue: 1,
          duration: 2400,
          delay: index * 760,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      );
      animation.start();
      return animation;
    });
    return () => loops.forEach((animation) => animation.stop());
  }, [waveOne, waveTwo, waveThree]);

  return (
    <GlassSurface
      dark={dark}
      style={[
        styles.radarCard,
        {
          backgroundColor: dark ? "#141916" : "#FFFFFF",
          borderColor: dark ? "#2C342F" : "#DCE7DF",
        },
      ]}
    >
      <View style={styles.radarHeader}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.eyebrow, { color: RIDEY_COLORS.accent }]}>RIDE REQUEST</Text>
          <Text style={[styles.radarTitle, { color: foreground }]}>Finding nearby drivers</Text>
        </View>
        <View style={[styles.countdown, { backgroundColor: dark ? "#20251F" : "#EAF3ED" }]}>
          <Ionicons name="time-outline" size={14} color={dark ? RIDEY_COLORS.accent : "#167653"} />
          <Text style={[styles.countdownText, { color: foreground }]}>
            {minutes}:{seconds}
          </Text>
        </View>
      </View>
      <Text style={[styles.radarCaption, { color: secondary }]}>
        Your request is visible to approved drivers nearby.
      </Text>

      <View style={[styles.radarStage, { backgroundColor: radarBg }]}>
        {waves.map((wave, index) => (
          <Animated.View
            key={index}
            pointerEvents="none"
            style={[
              styles.radarWave,
              {
                borderColor: dark ? "rgba(53,213,154,0.62)" : "rgba(22,118,83,0.48)",
                opacity: wave.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0.1, 0.7, 0] }),
                transform: [
                  { scale: wave.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1.75] }) },
                ],
              },
            ]}
          />
        ))}
        <View style={[styles.radarCenter, { backgroundColor: RIDEY_COLORS.accent }]}>
          <Ionicons name="car-sport" size={28} color="#101512" />
        </View>
        <View
          style={[
            styles.radarDriver,
            styles.radarDriverTop,
            { backgroundColor: dark ? "#28312B" : "#FFFFFF" },
          ]}
        >
          <Ionicons name="person" size={14} color={dark ? "#B8C5BC" : "#718078"} />
        </View>
        <View
          style={[
            styles.radarDriver,
            styles.radarDriverLeft,
            { backgroundColor: dark ? "#28312B" : "#FFFFFF" },
          ]}
        >
          <Ionicons name="person" size={14} color={dark ? "#B8C5BC" : "#718078"} />
        </View>
        <View
          style={[
            styles.radarDriver,
            styles.radarDriverRight,
            { backgroundColor: dark ? "#28312B" : "#FFFFFF" },
          ]}
        >
          <Ionicons name="person" size={14} color={dark ? "#B8C5BC" : "#718078"} />
        </View>
        <View
          style={[styles.radarPing, styles.radarPingTop, { backgroundColor: RIDEY_COLORS.accent }]}
        />
        <View
          style={[styles.radarPing, styles.radarPingSide, { backgroundColor: RIDEY_COLORS.accent }]}
        />
      </View>
      <View style={styles.radarFooter}>
        <View
          style={[styles.liveDot, { backgroundColor: dark ? RIDEY_COLORS.success : "#16845B" }]}
        />
        <Text style={[styles.radarFooterText, { color: secondary }]}>
          Searching · request active for up to 5 min
        </Text>
      </View>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 38 },
  back: { alignItems: "center", flexDirection: "row", gap: 8, marginBottom: 25 },
  backText: { fontSize: 13, fontWeight: "800" },
  eyebrow: { fontSize: 9, fontWeight: "900", letterSpacing: 1.7 },
  title: { fontSize: 27, fontWeight: "900", letterSpacing: -0.7, marginTop: 7 },
  subtitle: { fontSize: 12, lineHeight: 18, marginTop: 7 },
  card: { borderRadius: 23, marginTop: 19, padding: 17 },
  statusLine: { alignItems: "center", flexDirection: "row", marginBottom: 10 },
  vehicleChip: {
    alignSelf: "flex-start",
    alignItems: "center",
    borderRadius: 99,
    flexDirection: "row",
    gap: 6,
    marginBottom: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  vehicleChipText: { fontSize: 9, fontWeight: "900", letterSpacing: 0.6 },
  statusDot: { borderRadius: 5, height: 10, width: 10 },
  statusText: { fontSize: 14, fontWeight: "900", marginLeft: 9 },
  rideCode: { fontSize: 9, fontWeight: "800", marginLeft: "auto" },
  routePoint: { alignItems: "flex-start", flexDirection: "row", marginTop: 11 },
  label: { fontSize: 9, fontWeight: "900", letterSpacing: 1.1 },
  address: { fontSize: 12, fontWeight: "700", lineHeight: 18, marginTop: 3 },
  fareBox: {
    alignItems: "center",
    borderRadius: 17,
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 18,
    padding: 13,
  },
  fare: { fontSize: 23, fontWeight: "900", marginTop: 4 },
  duration: { fontSize: 11, fontWeight: "700" },
  radarCard: { borderWidth: 1, borderRadius: 24, marginTop: 14, overflow: "hidden", padding: 17 },
  radarHeader: { alignItems: "center", flexDirection: "row", gap: 12 },
  radarTitle: { fontSize: 17, fontWeight: "900", letterSpacing: -0.3, marginTop: 5 },
  radarCaption: { fontSize: 11, lineHeight: 16, marginTop: 6 },
  countdown: {
    alignItems: "center",
    borderRadius: 13,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  countdownText: { fontSize: 12, fontVariant: ["tabular-nums"], fontWeight: "900" },
  radarStage: {
    alignItems: "center",
    borderRadius: 21,
    height: 212,
    justifyContent: "center",
    marginTop: 15,
    overflow: "hidden",
  },
  radarWave: { borderRadius: 90, borderWidth: 1.5, height: 112, position: "absolute", width: 112 },
  radarCenter: {
    alignItems: "center",
    borderColor: "rgba(255,255,255,0.72)",
    borderRadius: 31,
    borderWidth: 4,
    elevation: 4,
    height: 64,
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { height: 3, width: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    width: 64,
  },
  radarDriver: {
    alignItems: "center",
    borderRadius: 15,
    elevation: 2,
    height: 30,
    justifyContent: "center",
    position: "absolute",
    width: 30,
  },
  radarDriverTop: { left: "48%", top: 22 },
  radarDriverLeft: { left: 37, top: 111 },
  radarDriverRight: { right: 37, top: 111 },
  radarPing: { borderRadius: 5, height: 9, position: "absolute", width: 9 },
  radarPingTop: { right: 75, top: 46 },
  radarPingSide: { left: 79, top: 49 },
  radarFooter: { alignItems: "center", flexDirection: "row", gap: 8, marginTop: 13 },
  liveDot: { borderRadius: 4, height: 8, width: 8 },
  radarFooterText: { fontSize: 10, fontWeight: "700" },
  driverCard: {
    alignItems: "center",
    borderRadius: 21,
    flexDirection: "row",
    gap: 12,
    marginTop: 12,
    padding: 14,
  },
  driverIcon: {
    alignItems: "center",
    backgroundColor: RIDEY_COLORS.accent,
    borderRadius: 15,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  driverName: { fontSize: 13, fontWeight: "900" },
  driverMeta: { fontSize: 10, lineHeight: 15 },
  navButton: {
    alignItems: "center",
    backgroundColor: RIDEY_COLORS.accent,
    borderRadius: 14,
    height: 39,
    justifyContent: "center",
    width: 39,
  },
  navigationLink: {
    alignItems: "center",
    borderRadius: 16,
    flexDirection: "row",
    gap: 9,
    marginTop: 14,
    padding: 14,
  },
  navigationText: { flex: 1, fontSize: 12, fontWeight: "800" },
  payMethods: { flexDirection: "row", gap: 10, marginTop: 17 },
  payMethod: {
    alignItems: "center",
    backgroundColor: RIDEY_COLORS.accent,
    borderRadius: 14,
    flex: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    paddingVertical: 14,
  },
  payText: { color: "#171819", fontSize: 11, fontWeight: "900" },
  cardTitle: { fontSize: 15, fontWeight: "900" },
  confirmed: { alignItems: "center", flexDirection: "row", gap: 8, marginTop: 14 },
  confirmedText: { fontSize: 12, fontWeight: "800" },
  dispute: { color: "#D84F4F", fontSize: 11, fontWeight: "800", marginTop: 16 },
  error: { color: "#C93C35", fontSize: 12, lineHeight: 18, marginTop: 14 },
  refresh: {
    alignItems: "center",
    flexDirection: "row",
    gap: 7,
    justifyContent: "center",
    marginTop: 21,
    padding: 9,
  },
  refreshText: { fontSize: 11, fontWeight: "700" },
});

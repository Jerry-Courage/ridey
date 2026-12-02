import { useAuth } from "@clerk/clerk-expo";
import { RideyIcon as Ionicons } from "@/components/RideyIcon";
import * as Location from "expo-location";
import { router, useFocusEffect } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useState } from "react";
import { LogOut } from "lucide-react-native";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import CustomButton from "@/components/CustomButton";
import GlassSurface from "@/components/GlassSurface";
import { RIDEY_COLORS } from "@/constants/theme";
import { authenticatedFetchAPI } from "@/lib/fetch";

type DriverApplication = { status: string; review_reason?: string | null };
type DriverRequest = {
  ride_id: number;
  origin_address: string;
  destination_address: string;
  fare_price: string | number;
  currency_code: string;
  pickup_distance_km: number;
  ride_time: number;
  ride_preferences?: { vehicleType?: "car" | "bike" | "keke" } | null;
};
type ActiveRide = {
  ride_id: number;
  status: string;
  origin_address: string;
  destination_address: string;
  fare_price: number | string;
  currency_code: string;
};

export default function DriverDashboard() {
  const { getToken, signOut } = useAuth();
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const text = dark ? "#F5F7F5" : "#171819";
  const muted = dark ? "#A7ADA8" : "#555E57";
  const [application, setApplication] = useState<DriverApplication | null>(null);
  const [activeRide, setActiveRide] = useState<ActiveRide | null>(null);
  const [online, setOnline] = useState(false);
  const [requests, setRequests] = useState<DriverRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  const loadApplication = useCallback(async () => {
    const result = await authenticatedFetchAPI("/(api)/driver/application", getToken, {
      method: "GET",
    });
    setApplication(result.data);
    setOnline(result.driver?.is_online === true);
    setActiveRide(result.activeRide ?? null);
    return result.driver?.is_online === true;
  }, [getToken]);

  const loadRequests = useCallback(async () => {
    const result = await authenticatedFetchAPI("/(api)/driver/requests", getToken, {
      method: "GET",
    });
    setRequests(result.data ?? []);
  }, [getToken]);

  const refresh = useCallback(async () => {
    setError("");
    try {
      const serverOnline = await loadApplication();
      await (serverOnline ? loadRequests() : Promise.resolve());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to refresh driver status.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [loadApplication, loadRequests]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  useEffect(() => {
    if (!online) return;
    const timer = setInterval(() => {
      void loadRequests().catch(() => undefined);
    }, 5000);
    return () => clearInterval(timer);
  }, [online, loadRequests]);

  useEffect(() => {
    if (!online) return;
    let subscription: Location.LocationSubscription | null = null;
    let active = true;
    const startTracking = async () => {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!active || permission.status !== "granted") {
        setOnline(false);
        await authenticatedFetchAPI("/(api)/driver/availability", getToken, {
          method: "PATCH",
          body: JSON.stringify({ online: false }),
        }).catch(() => undefined);
        setError("Allow location access to receive nearby ride requests.");
        return;
      }
      subscription = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 8000, distanceInterval: 20 },
        (position) => {
          void authenticatedFetchAPI("/(api)/driver/location", getToken, {
            method: "PATCH",
            body: JSON.stringify({
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              heading: position.coords.heading,
            }),
          }).catch(() => undefined);
        },
      );
    };
    void startTracking();
    return () => {
      active = false;
      subscription?.remove();
    };
  }, [online, getToken]);

  const toggleOnline = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const next = !online;
      let location: Location.LocationObject | null = null;
      if (next) {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status !== "granted")
          throw new Error("Allow location access before going online.");
        location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      }
      const result = await authenticatedFetchAPI("/(api)/driver/availability", getToken, {
        method: "PATCH",
        body: JSON.stringify({
          online: next,
          latitude: location?.coords.latitude,
          longitude: location?.coords.longitude,
          heading: location?.coords.heading,
        }),
      });
      setOnline(result.data.online === true);
      if (!result.data.online) setRequests([]);
      else void loadRequests().catch(() => undefined);
    } catch (caught) {
      const message =
        caught instanceof Error ? caught.message : "Could not change your availability.";
      setError(message);
      if (
        message.includes("DRIVER_NOT_APPROVED") ||
        message.toLowerCase().includes("application")
      ) {
        Alert.alert(
          "Approval needed",
          "Complete your driver application and wait for document review before going online.",
          [
            { text: "Continue", onPress: () => router.push("/(root)/driver-application") },
            { text: "Later", style: "cancel" },
          ],
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setError("");
    try {
      if (online) {
        await authenticatedFetchAPI("/(api)/driver/availability", getToken, {
          method: "PATCH",
          body: JSON.stringify({ online: false }),
        });
      }
      await signOut();
      router.replace("/(auth)/sign-in");
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not sign out right now. Try again.",
      );
      setSigningOut(false);
    }
  };

  const acceptRide = async (ride: DriverRequest) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await authenticatedFetchAPI(`/(api)/ride/${ride.ride_id}/accept`, getToken, {
        method: "POST",
        body: "{}",
      });
      router.push({
        pathname: "/(root)/ride-status",
        params: { rideId: String(ride.ride_id), mode: "driver" },
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "This request is no longer available.");
      void loadRequests().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  };

  const applicationStatus = application?.status;
  const approved = applicationStatus === "approved";

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: dark ? "#080B0A" : RIDEY_COLORS.light.background }}
      edges={["top"]}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void refresh();
            }}
            tintColor={RIDEY_COLORS.accent}
          />
        }
      >
        <View style={styles.top}>
          <View>
            <Text style={[styles.eyebrow, { color: dark ? RIDEY_COLORS.accent : "#1D7653" }]}>
              RIDEY DRIVER
            </Text>
            <Text style={[styles.title, { color: text }]}>Your driving day.</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            onPress={() => void handleSignOut()}
            disabled={signingOut}
            style={[
              styles.signOutButton,
              {
                backgroundColor: dark ? "rgba(255,255,255,0.07)" : "#FFFFFF",
                borderColor: dark ? "rgba(255,255,255,0.11)" : "rgba(23,25,20,0.08)",
              },
            ]}
          >
            {signingOut ? (
              <ActivityIndicator size="small" color={muted} />
            ) : (
              <LogOut size={16} color={text} />
            )}
            <Text style={[styles.signOutText, { color: text }]}>
              {signingOut ? "Signing out" : "Sign out"}
            </Text>
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator color={RIDEY_COLORS.accent} style={{ marginTop: 30 }} />
        ) : null}
        {!loading && !approved ? (
          <GlassSurface dark={dark} style={styles.card}>
            <View style={styles.statusIcon}>
              <Ionicons name="shield-checkmark-outline" size={24} color="#171819" />
            </View>
            <Text style={[styles.cardTitle, { color: text }]}>Verification before driving</Text>
            <Text style={[styles.cardText, { color: muted }]}>
              Your current application status is{" "}
              {applicationStatus?.replaceAll("_", " ") ?? "not started"}. You can’t go online until
              Ridey reviews and approves your documents.
            </Text>
            <CustomButton
              title={applicationStatus ? "View application" : "Start driver application"}
              onPress={() => router.push("/(root)/driver-application")}
              className="mt-5"
            />
          </GlassSurface>
        ) : null}

        {!loading && approved ? (
          <>
            {activeRide ? (
              <GlassSurface dark={dark} style={[styles.requestCard, { marginBottom: 14 }]}>
                <Text style={[styles.eyebrow, { color: dark ? RIDEY_COLORS.accent : "#1D7653" }]}>
                  ACTIVE TRIP · {activeRide.status.replaceAll("_", " ")}
                </Text>
                <Text style={[styles.cardTitle, { color: text, marginTop: 7 }]} numberOfLines={1}>
                  {activeRide.origin_address}
                </Text>
                <Text style={[styles.cardText, { color: muted }]} numberOfLines={1}>
                  To {activeRide.destination_address}
                </Text>
                <CustomButton
                  title="Resume this ride"
                  onPress={() =>
                    router.push({
                      pathname: "/(root)/ride-status",
                      params: { rideId: String(activeRide.ride_id), mode: "driver" },
                    })
                  }
                  className="mt-4"
                />
              </GlassSurface>
            ) : null}
            <GlassSurface dark={dark} style={styles.onlineCard}>
              <View style={styles.onlineHeader}>
                <View
                  style={[
                    styles.onlineDot,
                    { backgroundColor: online ? RIDEY_COLORS.success : "#9AA19B" },
                  ]}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: text }]}>
                    {online ? "You’re online" : "You’re offline"}
                  </Text>
                  <Text style={[styles.cardText, { color: muted }]}>
                    {online
                      ? "Ride requests near you will appear below."
                      : "Go online when you’re ready to accept rides."}
                  </Text>
                </View>
              </View>
              <CustomButton
                title={busy ? "Updating…" : online ? "Go offline" : "Go online"}
                bgVariant={online ? "secondary" : "primary"}
                onPress={() => void toggleOnline()}
                disabled={busy}
                className="mt-5"
              />
              <Text style={[styles.locationHint, { color: muted }]}>
                Ridey shares your live pickup area while you are online. Keep this screen open
                during the local preview.
              </Text>
            </GlassSurface>

            <View style={styles.requestsHeader}>
              <Text style={[styles.sectionTitle, { color: text }]}>Ride requests</Text>
              {online ? (
                <Text style={[styles.count, { color: muted }]}>{requests.length} nearby</Text>
              ) : null}
            </View>
            {!online ? (
              <GlassSurface dark={dark} style={styles.emptyCard}>
                <Ionicons name="moon-outline" size={22} color={muted} />
                <Text style={[styles.emptyTitle, { color: text }]}>Requests appear here</Text>
                <Text style={[styles.cardText, { color: muted, textAlign: "center" }]}>
                  Go online to see rider requests that match your pickup radius.
                </Text>
              </GlassSurface>
            ) : requests.length === 0 ? (
              <GlassSurface dark={dark} style={styles.emptyCard}>
                <Ionicons name="radio-outline" size={22} color={muted} />
                <Text style={[styles.emptyTitle, { color: text }]}>Looking nearby</Text>
                <Text style={[styles.cardText, { color: muted, textAlign: "center" }]}>
                  We’ll refresh requests automatically while you’re online.
                </Text>
              </GlassSurface>
            ) : (
              requests.map((ride) => (
                <GlassSurface key={ride.ride_id} dark={dark} style={styles.requestCard}>
                  <View style={styles.fareRow}>
                    <View>
                      <Text
                        style={[styles.eyebrow, { color: dark ? RIDEY_COLORS.accent : "#1D7653" }]}
                      >
                        RIDER’S FARE OFFER
                      </Text>
                      <Text style={[styles.fare, { color: text }]}>
                        {formatMoney(Number(ride.fare_price), ride.currency_code)}
                      </Text>
                      <Text style={[styles.distanceText, { color: muted, marginTop: 3 }]}>
                        {(ride.ride_preferences?.vehicleType ?? "car").toUpperCase()} request
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.distance,
                        { backgroundColor: dark ? "rgba(255,255,255,0.06)" : "#F0EFEA" },
                      ]}
                    >
                      <Ionicons name="navigate-outline" size={13} color={muted} />
                      <Text style={[styles.distanceText, { color: muted }]}>
                        {ride.pickup_distance_km} km away
                      </Text>
                    </View>
                  </View>
                  <RouteLine
                    icon="radio-button-on-outline"
                    title="Pickup"
                    body={ride.origin_address}
                    text={text}
                    muted={muted}
                  />
                  <RouteLine
                    icon="location-outline"
                    title="Destination"
                    body={ride.destination_address}
                    text={text}
                    muted={muted}
                  />
                  <Text style={[styles.eta, { color: muted }]}>
                    About {Math.round(ride.ride_time)} min · rider has reviewed this local-currency
                    fare
                  </Text>
                  <CustomButton
                    title={busy ? "Accepting…" : "Accept ride"}
                    onPress={() => void acceptRide(ride)}
                    disabled={busy}
                    className="mt-4"
                  />
                </GlassSurface>
              ))
            )}
          </>
        ) : null}

        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function RouteLine({
  icon,
  title,
  body,
  text,
  muted,
}: {
  icon: string;
  title: string;
  body: string;
  text: string;
  muted: string;
}) {
  return (
    <View style={styles.routeRow}>
      <Ionicons name={icon} size={17} color={title === "Pickup" ? "#1D7653" : muted} />
      <View style={{ flex: 1, marginLeft: 10 }}>
        <Text style={[styles.routeLabel, { color: muted }]}>{title}</Text>
        <Text style={[styles.routeAddress, { color: text }]} numberOfLines={2}>
          {body}
        </Text>
      </View>
    </View>
  );
}

function formatMoney(amount: number, currency: string) {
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

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 15, paddingBottom: 32 },
  top: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 21,
  },
  signOutButton: {
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 7,
    minHeight: 38,
    paddingHorizontal: 11,
  },
  signOutText: { fontSize: 11, fontWeight: "700" },
  eyebrow: { fontSize: 9, fontWeight: "900", letterSpacing: 1.8 },
  title: { fontSize: 25, fontWeight: "900", letterSpacing: -0.7, marginTop: 6 },
  card: { borderRadius: 24, padding: 18, marginTop: 7 },
  statusIcon: {
    alignItems: "center",
    backgroundColor: RIDEY_COLORS.accent,
    borderRadius: 16,
    height: 48,
    justifyContent: "center",
    marginBottom: 14,
    width: 48,
  },
  cardTitle: { fontSize: 16, fontWeight: "900" },
  cardText: { fontSize: 12, lineHeight: 18, marginTop: 6 },
  onlineCard: { borderRadius: 24, padding: 18 },
  onlineHeader: { alignItems: "center", flexDirection: "row", gap: 12 },
  onlineDot: { borderRadius: 7, height: 13, width: 13 },
  locationHint: { fontSize: 10, lineHeight: 15, marginTop: 12 },
  requestsHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 27,
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 18, fontWeight: "900", letterSpacing: -0.3 },
  count: { fontSize: 11, fontWeight: "700" },
  emptyCard: { alignItems: "center", borderRadius: 22, padding: 24 },
  emptyTitle: { fontSize: 14, fontWeight: "800", marginTop: 10 },
  requestCard: { borderRadius: 22, marginBottom: 12, padding: 16 },
  fareRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 13,
  },
  fare: { fontSize: 21, fontWeight: "900", marginTop: 4 },
  distance: {
    alignItems: "center",
    borderRadius: 13,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  distanceText: { fontSize: 10, fontWeight: "700" },
  routeRow: { alignItems: "flex-start", flexDirection: "row", marginTop: 12 },
  routeLabel: { fontSize: 9, fontWeight: "700", letterSpacing: 0.3 },
  routeAddress: { fontSize: 12, fontWeight: "700", lineHeight: 17, marginTop: 3 },
  eta: { fontSize: 10, marginTop: 12 },
  error: { color: "#C93C35", fontSize: 12, lineHeight: 18, marginTop: 14 },
});

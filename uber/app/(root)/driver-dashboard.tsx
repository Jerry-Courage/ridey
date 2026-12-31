import { useAuth, useUser } from "@clerk/clerk-expo";
import * as Location from "expo-location";
import { router, useFocusEffect } from "expo-router";
import {
  Bike,
  CarFront,
  ChevronRight,
  Clock3,
  FileText,
  Star,
  Navigation,
  Navigation2,
  Power,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  type LucideIcon,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  AppState,
  Easing,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { DriverAccountSheet } from "@/components/driver/DriverAccountSheet";
import DriverMap, { type MapHotspot, type MapRequest } from "@/components/DriverMap";
import { GradientFill } from "@/components/ui/GradientFill";
import { Button, FONT, usePalette, type Palette } from "@/components/ui/RideyUI";
import VoiceButton, { say, type VoiceAction, type VoiceResult } from "@/components/VoiceButton";
import { RIDEY_BRAND } from "@/constants/theme";
import { formatMoney, shortPlace, type VehicleType } from "@/lib/copilot";
import { authenticatedFetchAPI } from "@/lib/fetch";
import {
  formatCountdown,
  preferenceLabels,
  searchSecondsLeft,
  settlementLabel,
  type RidePreferencesData,
} from "@/lib/ride-flow";

type Application = { status: string; review_reason?: string | null; vehicle_type?: VehicleType };
type DriverRequest = {
  ride_id: number;
  origin_address: string;
  destination_address: string;
  origin_latitude: number | string;
  origin_longitude: number | string;
  destination_latitude: number | string;
  destination_longitude: number | string;
  fare_price: string | number;
  currency_code: string;
  pickup_distance_km: number;
  ride_time: number;
  route_distance_m?: number | null;
  requested_at?: string;
  rider_first_name?: string | null;
  ride_preferences?: RidePreferencesData;
  stops?: { address: string }[] | null;
  scheduled_for?: string | null;
};
type LostItem = {
  id: number;
  ride_id: number;
  item: string;
  message: string;
  rider_first_name?: string | null;
  destination_address: string;
};
type ActiveRide = {
  ride_id: number;
  status: string;
  origin_address: string;
  destination_address: string;
  fare_price: number | string;
  currency_code: string;
};
type Stats = { trips: number; earnings: number; currency_code: string | null; unsettled: number };
type RecentTrip = {
  ride_id: number;
  destination_address: string;
  fare_price: number | string;
  currency_code: string;
  settlement_status: string;
  settlement_method: string | null;
};

type Coach = { headline: string; tips: string[] };

/** Typical town speed, for a rough "minutes to pickup". */
const PICKUP_KMH = 22;
const HOTSPOT_REFRESH_MS = 3 * 60_000;

const ACTIVE_LABEL: Record<string, string> = {
  accepted: "Heading to pickup",
  driver_arriving: "Waiting for rider",
  in_progress: "Trip in progress",
};
const VEHICLE_ICON: Record<VehicleType, LucideIcon> = {
  car: CarFront,
  bike: Bike,
  keke: Navigation,
};
const VEHICLE_NAME: Record<VehicleType, string> = {
  car: "Car driver",
  bike: "Bike rider",
  keke: "Keke driver",
};

const greetingFor = (hour: number) =>
  hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

/** Resend the last position this often so a parked driver stays matchable (server cut-off is 90 s). */
const HEARTBEAT_MS = 30_000;

export default function DriverDashboard() {
  const { getToken, signOut } = useAuth();
  const { user } = useUser();
  const palette = usePalette();
  const [application, setApplication] = useState<Application | null>(null);
  const [activeRide, setActiveRide] = useState<ActiveRide | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [recent, setRecent] = useState<RecentTrip[]>([]);
  const [online, setOnline] = useState(false);
  const [requests, setRequests] = useState<DriverRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [acting, setActing] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [, setTick] = useState(0);
  const [me, setMe] = useState<{ latitude: number; longitude: number } | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [coach, setCoach] = useState<Coach | null>(null);
  const [hotspots, setHotspots] = useState<MapHotspot[]>([]);
  const [hotspotTip, setHotspotTip] = useState("");
  const [readAloud, setReadAloud] = useState(true);
  const announced = useRef(new Set<number>());
  const lastPosition = useRef<Location.LocationObject | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const listY = useRef(0);
  const cardY = useRef(new Map<number, number>());
  const { height: windowHeight } = useWindowDimensions();

  const showPosition = useCallback((fix: Location.LocationObject) => {
    setMe({ latitude: fix.coords.latitude, longitude: fix.coords.longitude });
  }, []);

  const publishLocation = useCallback(
    async (position?: Location.LocationObject | null) => {
      const fix =
        position ??
        lastPosition.current ??
        (await Location.getLastKnownPositionAsync().catch(() => null));
      if (!fix) return;
      lastPosition.current = fix;
      showPosition(fix);
      await authenticatedFetchAPI("/(api)/driver/location", getToken, {
        method: "PATCH",
        body: JSON.stringify({
          latitude: fix.coords.latitude,
          longitude: fix.coords.longitude,
          heading: fix.coords.heading,
        }),
      }).catch(() => undefined);
    },
    [getToken, showPosition],
  );

  // Show where the driver is on the map even while offline, without asking for permission here.
  useEffect(() => {
    void (async () => {
      const permission = await Location.getForegroundPermissionsAsync().catch(() => null);
      if (permission?.status !== "granted") return;
      const fix = await Location.getLastKnownPositionAsync().catch(() => null);
      if (fix) showPosition(fix);
    })();
  }, [showPosition]);

  // Keep a request selected so the map always shows a route; drop it when it's gone.
  useEffect(() => {
    if (!requests.length) setSelectedId(null);
    else if (!requests.some((ride) => ride.ride_id === selectedId))
      setSelectedId(requests[0].ride_id);
  }, [requests, selectedId]);

  const mapRequests = useMemo<MapRequest[]>(
    () =>
      requests.flatMap((ride) => {
        const pickup = {
          latitude: Number(ride.origin_latitude),
          longitude: Number(ride.origin_longitude),
        };
        const destination = {
          latitude: Number(ride.destination_latitude),
          longitude: Number(ride.destination_longitude),
        };
        const valid = [pickup, destination].every(
          (point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude),
        );
        return valid
          ? [
              {
                id: ride.ride_id,
                pickup,
                destination,
                label: formatMoney(Number(ride.fare_price), ride.currency_code),
              },
            ]
          : [];
      }),
    [requests],
  );

  /** Pin tapped on the map: highlight that request and bring its card into view. */
  const selectFromMap = (id: number) => {
    setSelectedId(id);
    const y = cardY.current.get(id);
    if (y != null) scrollRef.current?.scrollTo({ y: listY.current + y - 12, animated: true });
  };

  /** Card tapped: highlight it and scroll up to the map. */
  const selectFromCard = (id: number) => {
    setSelectedId(id);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const loadOverview = useCallback(async () => {
    const result = await authenticatedFetchAPI("/(api)/driver/application", getToken, {
      method: "GET",
    });
    setApplication(result.data);
    setActiveRide(result.activeRide ?? null);
    setStats(result.stats ?? null);
    setRecent(Array.isArray(result.recentTrips) ? result.recentTrips : []);
    const serverOnline = result.driver?.is_online === true;
    setOnline(serverOnline);
    return serverOnline;
  }, [getToken]);

  const loadRequests = useCallback(async () => {
    const result = await authenticatedFetchAPI("/(api)/driver/requests", getToken, {
      method: "GET",
    });
    setRequests(Array.isArray(result.data) ? result.data : []);
    if (result.online === false) {
      // The server took us offline (e.g. a document expired). Say why instead of going quiet.
      setOnline(false);
      if (result.error) setError(result.error);
    } else if (result.reason === "LOCATION_STALE") {
      void publishLocation();
    }
  }, [getToken, publishLocation]);

  // Riders' lost-item notes waiting for this driver's answer.
  const [lostItems, setLostItems] = useState<LostItem[]>([]);
  const loadLostItems = useCallback(async () => {
    const result = await authenticatedFetchAPI("/(api)/driver/lost-items", getToken, {
      method: "GET",
    }).catch(() => null);
    if (Array.isArray(result?.data)) setLostItems(result.data);
  }, [getToken]);
  const answerLostItem = (id: number, found: boolean) => {
    setLostItems((items) => items.filter((item) => item.id !== id));
    authenticatedFetchAPI("/(api)/driver/lost-items", getToken, {
      method: "POST",
      body: JSON.stringify({ id, found }),
    }).catch(() => void loadLostItems());
  };

  const loadCoach = useCallback(async () => {
    const result = await authenticatedFetchAPI("/(api)/driver/insights", getToken, {
      method: "GET",
    }).catch(() => null);
    if (result?.data?.coach) setCoach(result.data.coach);
  }, [getToken]);

  const refresh = useCallback(async () => {
    try {
      const serverOnline = await loadOverview();
      void loadCoach();
      void loadLostItems();
      if (serverOnline) await loadRequests();
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't refresh. Pull down to retry.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [loadCoach, loadLostItems, loadOverview, loadRequests]);

  // Star average for the header; refreshed whenever the dashboard comes back into view.
  const [rating, setRating] = useState<{ average: number | null; count: number } | null>(null);
  useFocusEffect(
    useCallback(() => {
      void refresh();
      authenticatedFetchAPI("/(api)/driver/profile", getToken, { method: "GET" })
        .then((result) => setRating(result.data?.ratings ?? null))
        .catch(() => {
          /* The header simply hides the rating. */
        });
    }, [getToken, refresh]),
  );

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  // While online: poll the queue, stream position, and heartbeat when parked.
  useEffect(() => {
    if (!online) return;
    let active = true;
    let subscription: Location.LocationSubscription | null = null;
    const poll = setInterval(() => void loadRequests().catch(() => undefined), 5000);
    const heartbeat = setInterval(() => void publishLocation(), HEARTBEAT_MS);
    const ticker = setInterval(() => setTick((value) => value + 1), 1000);
    (async () => {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!active) return;
      if (permission.status !== "granted") {
        setError("Location is off, so riders can't find you. Allow location to stay online.");
        return;
      }
      try {
        subscription = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, timeInterval: 10_000, distanceInterval: 25 },
          (position) => void publishLocation(position),
        );
      } catch {
        /* The heartbeat still sends the last known fix. */
      }
    })();
    return () => {
      active = false;
      clearInterval(poll);
      clearInterval(heartbeat);
      clearInterval(ticker);
      subscription?.remove();
    };
  }, [loadRequests, online, publishLocation]);

  // While online and waiting, show where riders usually ask for rides around now.
  const meCell = me ? `${me.latitude.toFixed(2)},${me.longitude.toFixed(2)}` : "";
  const meRef = useRef(me);
  meRef.current = me;
  useEffect(() => {
    if (!online || !meCell) return;
    let active = true;
    const load = async () => {
      const here = meRef.current;
      if (!here) return;
      const result = await authenticatedFetchAPI(
        `/(api)/driver/hotspots?lat=${here.latitude}&lng=${here.longitude}`,
        getToken,
        { method: "GET" },
      ).catch(() => null);
      if (!active || !result?.data) return;
      setHotspots(Array.isArray(result.data.hotspots) ? result.data.hotspots : []);
      setHotspotTip(typeof result.data.tip === "string" ? result.data.tip : "");
    };
    void load();
    const timer = setInterval(() => void load(), HOTSPOT_REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [getToken, meCell, online]);

  // Read new requests aloud so the driver doesn't have to look at the phone.
  useEffect(() => {
    if (!online) {
      announced.current.clear();
      return;
    }
    const fresh = requests.filter((ride) => !announced.current.has(ride.ride_id));
    fresh.forEach((ride) => announced.current.add(ride.ride_id));
    if (!readAloud || !fresh.length) return;
    const ride = fresh[0];
    const position = requests.indexOf(ride) + 1;
    const fare = Number(ride.fare_price);
    const spokenFare =
      ride.currency_code === "GHS"
        ? `${Math.round(fare)} cedis`
        : formatMoney(fare, ride.currency_code);
    say(
      `New request${requests.length > 1 ? `, number ${position}` : ""}: ${spokenFare}, pickup at ${shortPlace(
        ride.origin_address,
      )}, ${ride.pickup_distance_km} kilometres away.`,
    );
  }, [online, readAloud, requests]);

  const toggleOnline = async () => {
    if (toggling) return;
    setToggling(true);
    setError("");
    try {
      const next = !online;
      let position: Location.LocationObject | null = null;
      if (next) {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status !== "granted")
          throw new Error("Allow location access so nearby riders can find you.");
        position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        lastPosition.current = position;
        showPosition(position);
      }
      const result = await authenticatedFetchAPI("/(api)/driver/availability", getToken, {
        method: "PATCH",
        body: JSON.stringify({
          online: next,
          latitude: position?.coords.latitude,
          longitude: position?.coords.longitude,
          heading: position?.coords.heading,
        }),
      });
      const nowOnline = result.data.online === true;
      setOnline(nowOnline);
      if (nowOnline) void loadRequests().catch(() => undefined);
      else setRequests([]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't change your status.");
    } finally {
      setToggling(false);
    }
  };

  const accept = async (ride: DriverRequest) => {
    if (acting) return;
    setActing(ride.ride_id);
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
      setActing(null);
    }
  };

  const decline = async (ride: DriverRequest) => {
    if (acting) return;
    setActing(ride.ride_id);
    // Hide it straight away; the server makes sure it doesn't come back.
    setRequests((list) => list.filter((item) => item.ride_id !== ride.ride_id));
    try {
      await authenticatedFetchAPI(`/(api)/ride/${ride.ride_id}/decline`, getToken, {
        method: "POST",
        body: "{}",
      });
    } catch {
      /* Already gone or taken: nothing to undo. */
    } finally {
      setActing(null);
    }
  };

  const voiceAllowed: VoiceAction[] = !online
    ? ["go_online"]
    : requests.length
      ? ["accept", "decline", "go_offline"]
      : ["go_offline"];

  const onVoice = (result: VoiceResult) => {
    const ride = result.index ? requests[result.index - 1] : undefined;
    if (result.action === "accept" && ride) void accept(ride);
    else if (result.action === "decline" && ride) void decline(ride);
    else if (result.action === "go_online" && !online) void toggleOnline();
    else if (result.action === "go_offline" && online) void toggleOnline();
  };

  const [menuOpen, setMenuOpen] = useState(false);
  const signOutDriver = async () => {
    if (online)
      await authenticatedFetchAPI("/(api)/driver/availability", getToken, {
        method: "PATCH",
        body: JSON.stringify({ online: false }),
      }).catch(() => undefined);
    await signOut();
    router.replace("/(auth)/sign-in");
  };

  const approved = application?.status === "approved";
  const firstName = user?.firstName?.trim() || "Driver";
  const vehicle = application?.vehicle_type ?? "car";
  const VehicleIcon = VEHICLE_ICON[vehicle] ?? CarFront;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.canvas }} edges={["top"]}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void refresh();
            }}
            tintColor={palette.brand}
            colors={[palette.brand]}
          />
        }
      >
        {/* Header */}
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open your account menu"
            onPress={() => setMenuOpen(true)}
            style={({ pressed }) => [
              styles.avatar,
              { backgroundColor: palette.tone.brand.bg, opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <Text style={[styles.avatarText, { color: palette.brandText }]}>
              {firstName[0].toUpperCase()}
            </Text>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[styles.hello, { color: palette.muted }]}>
              {greetingFor(new Date().getHours())}
            </Text>
            <Text style={[styles.headerTitle, { color: palette.text }]} numberOfLines={1}>
              {firstName}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="See your ratings"
            onPress={() => router.push("/(root)/driver-profile")}
            style={({ pressed }) => [
              styles.ratingPill,
              {
                backgroundColor: palette.card,
                borderColor: palette.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Star size={14} color={RIDEY_BRAND.sun} fill={RIDEY_BRAND.sun} />
            <Text style={[styles.ratingPillText, { color: palette.text }]}>
              {rating?.average != null ? rating.average.toFixed(2) : "New"}
            </Text>
          </Pressable>
        </View>

        {loading ? <ActivityIndicator color={palette.brand} style={{ marginTop: 40 }} /> : null}

        {!loading && !approved ? (
          <Verification
            status={application?.status}
            reason={application?.review_reason}
            palette={palette}
          />
        ) : null}

        {!loading && approved ? (
          <>
            {!activeRide ? (
              <View style={{ marginBottom: 14 }}>
                <DriverMap
                  me={me}
                  requests={online ? mapRequests : []}
                  selectedId={selectedId}
                  onSelect={selectFromMap}
                  online={online}
                  hotspots={hotspots}
                  height={Math.round(Math.min(340, Math.max(230, windowHeight * 0.34)))}
                />
                {online && !requests.length && hotspotTip ? (
                  <Text style={[styles.hotspotTip, { color: palette.muted }]}>{hotspotTip}</Text>
                ) : null}
              </View>
            ) : null}
            {activeRide ? (
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.push({
                    pathname: "/(root)/ride-status",
                    params: { rideId: String(activeRide.ride_id), mode: "driver" },
                  })
                }
                style={({ pressed }) => [
                  styles.activeTrip,
                  { backgroundColor: palette.brand, opacity: pressed ? 0.9 : 1 },
                ]}
              >
                <View style={[styles.activeIcon, { backgroundColor: "rgba(0,0,0,0.12)" }]}>
                  <Navigation2 size={20} color={palette.onBrand} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.activeLabel, { color: palette.onBrand }]}>
                    {ACTIVE_LABEL[activeRide.status] ?? "Active trip"}
                  </Text>
                  <Text style={[styles.activeTitle, { color: palette.onBrand }]} numberOfLines={1}>
                    {activeRide.status === "in_progress"
                      ? `To ${shortPlace(activeRide.destination_address)}`
                      : `Pick up at ${shortPlace(activeRide.origin_address)}`}
                  </Text>
                </View>
                <ChevronRight size={20} color={palette.onBrand} />
              </Pressable>
            ) : (
              <OnlineCard
                online={online}
                busy={toggling}
                requests={requests.length}
                palette={palette}
                vehicleIcon={VehicleIcon}
                onToggle={() => void toggleOnline()}
              />
            )}

            {!activeRide ? (
              <View style={{ marginTop: 12 }}>
                <VoiceButton
                  getToken={getToken}
                  allowed={voiceAllowed}
                  context={{
                    screen: "dashboard",
                    requests: requests.slice(0, 5).map((ride) => ({
                      pickup: shortPlace(ride.origin_address),
                      dropoff: shortPlace(ride.destination_address),
                      fare: formatMoney(Number(ride.fare_price), ride.currency_code),
                    })),
                  }}
                  onResult={onVoice}
                  hint={
                    !online
                      ? "Say “go online”"
                      : requests.length
                        ? "Say “accept the first one” or “decline”"
                        : "Say “go offline” when you're done"
                  }
                />
              </View>
            ) : null}

            <EarningsCard stats={stats} palette={palette} />

            {lostItems.map((lost) => (
              <View
                key={lost.id}
                style={[styles.lostCard, { backgroundColor: palette.tone.warning.bg }]}
              >
                <Text style={[styles.lostTitle, { color: palette.text }]}>
                  {lost.rider_first_name || "A rider"} may have left something: {lost.item}
                </Text>
                <Text style={[styles.lostBody, { color: palette.text }]}>“{lost.message}”</Text>
                <Text style={[styles.lostBody, { color: palette.muted }]}>
                  Trip to {shortPlace(lost.destination_address)}. Check your vehicle, then answer.
                </Text>
                <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                  <Button
                    label="Found it"
                    size="sm"
                    onPress={() => answerLostItem(lost.id, true)}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label="Not in my car"
                    size="sm"
                    variant="secondary"
                    onPress={() => answerLostItem(lost.id, false)}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            ))}

            {coach && !activeRide ? <CoachCard coach={coach} palette={palette} /> : null}

            {error ? (
              <View style={[styles.banner, { backgroundColor: palette.tone.danger.bg }]}>
                <Text style={[styles.bannerText, { color: palette.tone.danger.fg }]}>{error}</Text>
              </View>
            ) : null}

            {!activeRide && online ? (
              <>
                <View style={styles.sectionRow}>
                  <Text style={[styles.section, { color: palette.text }]}>Requests near you</Text>
                  <View style={styles.sectionRight}>
                    <Text style={[styles.sectionMeta, { color: palette.muted }]}>
                      {requests.length ? `${requests.length} open` : "Live"}
                    </Text>
                    <Pressable
                      accessibilityRole="switch"
                      accessibilityLabel="Read new requests aloud"
                      accessibilityState={{ checked: readAloud }}
                      hitSlop={10}
                      onPress={() => setReadAloud((value) => !value)}
                    >
                      {readAloud ? (
                        <Volume2 size={18} color={palette.text} />
                      ) : (
                        <VolumeX size={18} color={palette.faint} />
                      )}
                    </Pressable>
                  </View>
                </View>
                {requests.length === 0 ? (
                  <View style={[styles.empty, { borderColor: palette.border }]}>
                    <Text style={[styles.emptyTitle, { color: palette.text }]}>
                      No requests right now
                    </Text>
                    <Text style={[styles.emptyBody, { color: palette.muted }]}>
                      New {vehicle} requests nearby show up here automatically. Keep the app open.
                    </Text>
                  </View>
                ) : (
                  <View
                    style={{ gap: 12 }}
                    onLayout={(event) => {
                      listY.current = event.nativeEvent.layout.y;
                    }}
                  >
                    {requests.map((ride) => (
                      <View
                        key={ride.ride_id}
                        onLayout={(event) => {
                          cardY.current.set(ride.ride_id, event.nativeEvent.layout.y);
                        }}
                      >
                        <RequestCard
                          ride={ride}
                          palette={palette}
                          selected={ride.ride_id === selectedId}
                          busy={acting === ride.ride_id}
                          disabled={acting != null}
                          onSelect={() => selectFromCard(ride.ride_id)}
                          onAccept={() => void accept(ride)}
                          onDecline={() => void decline(ride)}
                        />
                      </View>
                    ))}
                  </View>
                )}
              </>
            ) : null}

            {recent.length ? (
              <>
                <View style={styles.sectionRow}>
                  <Text style={[styles.section, { color: palette.text }]}>Recent trips</Text>
                </View>
                <View
                  style={[
                    styles.list,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  {recent.map((trip, index) => {
                    const owed = !["driver_confirmed", "not_applicable"].includes(
                      trip.settlement_status,
                    );
                    return (
                      <Pressable
                        key={trip.ride_id}
                        accessibilityRole="button"
                        onPress={() =>
                          router.push({
                            pathname: "/(root)/ride-status",
                            params: { rideId: String(trip.ride_id), mode: "driver" },
                          })
                        }
                        style={({ pressed }) => [
                          styles.tripRow,
                          index > 0 && {
                            borderTopColor: palette.border,
                            borderTopWidth: StyleSheet.hairlineWidth,
                          },
                          pressed && { backgroundColor: palette.raised },
                        ]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[styles.tripTitle, { color: palette.text }]}
                            numberOfLines={1}
                          >
                            {shortPlace(trip.destination_address)}
                          </Text>
                          <Text
                            style={[
                              styles.tripSub,
                              { color: owed ? palette.tone.warning.fg : palette.muted },
                            ]}
                          >
                            {settlementLabel(trip.settlement_status, trip.settlement_method)}
                          </Text>
                        </View>
                        <Text style={[styles.tripFare, { color: palette.text }]}>
                          {formatMoney(Number(trip.fare_price), trip.currency_code)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}
          </>
        ) : null}

        {!loading && !approved && error ? (
          <View style={[styles.banner, { backgroundColor: palette.tone.danger.bg }]}>
            <Text style={[styles.bannerText, { color: palette.tone.danger.fg }]}>{error}</Text>
          </View>
        ) : null}
      </ScrollView>
      <DriverAccountSheet
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        name={[user?.firstName, user?.lastName].filter(Boolean).join(" ") || firstName}
        vehicleLabel={`${VEHICLE_NAME[vehicle] ?? "Driver"}`}
        rating={rating}
        onSignOut={() => void signOutDriver()}
      />
    </SafeAreaView>
  );
}

// ---------- Pieces ----------

function OnlineCard({
  online,
  busy,
  requests,
  palette,
  vehicleIcon: VehicleIcon,
  onToggle,
}: {
  online: boolean;
  busy: boolean;
  requests: number;
  palette: Palette;
  vehicleIcon: LucideIcon;
  onToggle: () => void;
}) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!online) return;
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 1600,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [online, pulse]);

  if (!online)
    return (
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel="Go online"
        accessibilityState={{ checked: false, busy }}
        disabled={busy}
        onPress={onToggle}
        style={({ pressed }) => [
          styles.goOnline,
          { opacity: busy ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
        ]}
      >
        <GradientFill
          id="driver-go-online"
          from={RIDEY_BRAND.blueLight}
          to={RIDEY_BRAND.blueDeep}
        />
        <View style={styles.goOnlineIcon}>
          {busy ? (
            <ActivityIndicator color={RIDEY_BRAND.blueDeep} />
          ) : (
            <Power size={22} color={RIDEY_BRAND.blueDeep} strokeWidth={2.6} />
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.goOnlineTitle}>{busy ? "Going online…" : "Go online"}</Text>
          <Text style={styles.goOnlineBody}>Start getting ride requests nearby</Text>
        </View>
        <VehicleIcon size={22} color="rgba(255,255,255,0.75)" strokeWidth={2.2} />
      </Pressable>
    );

  return (
    <View
      style={[
        styles.onlineCard,
        { backgroundColor: palette.tone.success.bg, borderColor: palette.tone.success.fg },
      ]}
    >
      <View style={styles.dotWrap}>
        <Animated.View
          style={[
            styles.dotRing,
            {
              borderColor: palette.tone.success.fg,
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
              transform: [
                { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 2] }) },
              ],
            },
          ]}
        />
        <View style={[styles.dot, { backgroundColor: palette.tone.success.fg }]} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.onlineTitle, { color: palette.text }]}>You're online</Text>
        <Text style={[styles.onlineBody, { color: palette.muted }]} numberOfLines={1}>
          {requests
            ? `${requests} ${requests === 1 ? "request" : "requests"} waiting`
            : "Looking for riders near you"}
        </Text>
      </View>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel="Go offline"
        accessibilityState={{ checked: true, busy }}
        disabled={busy}
        onPress={onToggle}
        style={({ pressed }) => [
          styles.offButton,
          {
            backgroundColor: palette.card,
            borderColor: palette.strongBorder,
            opacity: pressed || busy ? 0.75 : 1,
          },
        ]}
      >
        {busy ? (
          <ActivityIndicator size="small" color={palette.text} />
        ) : (
          <Power size={15} color={palette.text} strokeWidth={2.5} />
        )}
        <Text style={[styles.offText, { color: palette.text }]}>Go offline</Text>
      </Pressable>
    </View>
  );
}

function EarningsCard({ stats, palette }: { stats: Stats | null; palette: Palette }) {
  const owed = stats?.unsettled ?? 0;
  return (
    <View style={[styles.earnings, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <View style={{ flex: 1.5 }}>
        <Text style={[styles.statLabel, { color: palette.muted }]}>Today</Text>
        <Text
          style={[styles.earningsValue, { color: palette.text }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {formatMoney(stats?.earnings ?? 0, stats?.currency_code ?? "GHS")}
        </Text>
      </View>
      <View style={[styles.statDivider, { backgroundColor: palette.border }]} />
      <View style={styles.statSmall}>
        <Text style={[styles.statLabel, { color: palette.muted }]}>Trips</Text>
        <Text style={[styles.statValue, { color: palette.text }]}>{stats?.trips ?? 0}</Text>
      </View>
      <View style={[styles.statDivider, { backgroundColor: palette.border }]} />
      <View style={styles.statSmall}>
        <Text style={[styles.statLabel, { color: palette.muted }]}>To collect</Text>
        <Text style={[styles.statValue, { color: owed ? palette.tone.warning.fg : palette.text }]}>
          {owed}
        </Text>
      </View>
    </View>
  );
}

function RequestCard({
  ride,
  palette,
  selected,
  busy,
  disabled,
  onSelect,
  onAccept,
  onDecline,
}: {
  ride: DriverRequest;
  palette: Palette;
  selected: boolean;
  busy: boolean;
  disabled: boolean;
  onSelect: () => void;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const notes = preferenceLabels(ride.ride_preferences ?? null);
  const left = searchSecondsLeft(ride.requested_at);
  const tripKm = Number(ride.route_distance_m) / 1000;
  const fare = Number(ride.fare_price);
  const pickupMinutes = Math.max(
    1,
    Math.round((Number(ride.pickup_distance_km) / PICKUP_KMH) * 60),
  );
  const pay = [
    `You collect ${formatMoney(fare, ride.currency_code)}`,
    Number.isFinite(tripKm) && tripKm > 0 && fare > 0
      ? `${formatMoney(fare / tripKm, ride.currency_code)}/km`
      : null,
    Number.isFinite(pickupMinutes) ? `about ${pickupMinutes} min to pickup` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <View
      style={[
        styles.request,
        {
          backgroundColor: palette.card,
          borderColor: selected ? palette.brand : palette.border,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Show this request on the map"
        accessibilityState={{ selected }}
        onPress={onSelect}
      >
        <View style={styles.requestTop}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.requestFare, { color: palette.text }]}>
              {formatMoney(Number(ride.fare_price), ride.currency_code)}
            </Text>
            <Text style={[styles.requestMeta, { color: palette.muted }]}>
              {[
                `${Math.round(ride.ride_time)} min trip`,
                Number.isFinite(tripKm) && tripKm > 0 ? `${tripKm.toFixed(1)} km` : null,
                ride.rider_first_name || null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </View>
          <View style={{ alignItems: "flex-end", gap: 6 }}>
            <View style={[styles.away, { backgroundColor: palette.tone.brand.bg }]}>
              <Navigation2 size={12} color={palette.brandText} strokeWidth={2.5} />
              <Text style={[styles.awayText, { color: palette.brandText }]}>
                {ride.pickup_distance_km} km away
              </Text>
            </View>
            <View style={styles.expires}>
              <Clock3 size={11} color={palette.faint} strokeWidth={2.4} />
              <Text style={[styles.expiresText, { color: palette.faint }]}>
                {formatCountdown(left)}
              </Text>
            </View>
          </View>
        </View>

        <Text style={[styles.pay, { color: palette.brandText }]}>{pay}</Text>

        <View style={styles.route}>
          <View style={styles.rail}>
            <View style={[styles.railDot, { borderColor: palette.brand }]} />
            <View style={[styles.railLine, { backgroundColor: palette.strongBorder }]} />
            <View style={[styles.railSquare, { backgroundColor: palette.text }]} />
          </View>
          <View style={{ flex: 1, gap: 12 }}>
            <Text style={[styles.routeValue, { color: palette.text }]} numberOfLines={1}>
              {shortPlace(ride.origin_address)}
            </Text>
            {ride.stops?.length ? (
              <Text style={[styles.mapHint, { color: palette.muted, marginTop: 0 }]}>
                + {ride.stops.length} {ride.stops.length === 1 ? "stop" : "stops"} on the way
              </Text>
            ) : null}
            <Text style={[styles.routeValue, { color: palette.text }]} numberOfLines={1}>
              {shortPlace(ride.destination_address)}
            </Text>
          </View>
        </View>

        {ride.ride_preferences?.pickupNote ? (
          <Text style={[styles.pickupNote, { color: palette.text }]} numberOfLines={2}>
            “{ride.ride_preferences.pickupNote}”
          </Text>
        ) : null}
        {notes.length ? (
          <View style={styles.chips}>
            {notes.map((note) => (
              <View key={note} style={[styles.chip, { backgroundColor: palette.tone.warning.bg }]}>
                <Text style={[styles.chipText, { color: palette.tone.warning.fg }]}>{note}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {!selected ? (
          <Text style={[styles.mapHint, { color: palette.faint }]}>Tap to see on the map</Text>
        ) : null}
      </Pressable>

      <View style={styles.requestActions}>
        <Button
          label="Decline"
          variant="secondary"
          disabled={disabled}
          onPress={onDecline}
          style={{ flex: 1 }}
        />
        <Button
          label="Accept"
          loading={busy}
          disabled={disabled && !busy}
          onPress={onAccept}
          style={{ flex: 2 }}
        />
      </View>
    </View>
  );
}

function CoachCard({ coach, palette }: { coach: Coach; palette: Palette }) {
  return (
    <View style={[styles.coach, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <View style={styles.coachTop}>
        <View style={[styles.coachIcon, { backgroundColor: palette.tone.brand.bg }]}>
          <Sparkles size={16} color={palette.brandText} strokeWidth={2.4} />
        </View>
        <Text style={[styles.coachLabel, { color: palette.muted }]}>Your week</Text>
      </View>
      <Text style={[styles.coachHeadline, { color: palette.text }]}>{coach.headline}</Text>
      {coach.tips.map((tip) => (
        <View key={tip} style={styles.coachTip}>
          <View style={[styles.coachDot, { backgroundColor: palette.brand }]} />
          <Text style={[styles.coachTipText, { color: palette.text }]}>{tip}</Text>
        </View>
      ))}
    </View>
  );
}

function Verification({
  status,
  reason,
  palette,
}: {
  status?: string;
  reason?: string | null;
  palette: Palette;
}) {
  const copy: Record<string, { title: string; body: string; cta: string }> = {
    draft: {
      title: "Finish your application",
      body: "Add your details and documents, then submit them for review.",
      cta: "Continue application",
    },
    submitted: {
      title: "Application submitted",
      body: "We're reviewing your documents. You can drive once you're approved.",
      cta: "View application",
    },
    in_review: {
      title: "Review in progress",
      body: "A reviewer is checking your documents right now.",
      cta: "View application",
    },
    needs_changes: {
      title: "Changes needed",
      body: reason || "Some documents need another look. Update them and resubmit.",
      cta: "Fix application",
    },
    rejected: {
      title: "Application not approved",
      body: reason || "Your application wasn't approved.",
      cta: "View details",
    },
    suspended: {
      title: "Account suspended",
      body: reason || "Driving is paused on your account.",
      cta: "View details",
    },
  };
  const content = copy[status ?? ""] ?? {
    title: "Become a Ridey driver",
    body: "Apply with your licence and vehicle details. We'll review them before your first trip.",
    cta: "Start application",
  };
  const attention = status === "needs_changes" || status === "rejected" || status === "suspended";
  return (
    <View style={[styles.verify, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <View
        style={[
          styles.verifyIcon,
          { backgroundColor: attention ? palette.tone.warning.bg : palette.tone.brand.bg },
        ]}
      >
        {attention ? (
          <FileText size={22} color={palette.tone.warning.fg} />
        ) : (
          <ShieldCheck size={22} color={palette.brandText} />
        )}
      </View>
      <Text style={[styles.verifyTitle, { color: palette.text }]}>{content.title}</Text>
      <Text style={[styles.verifyBody, { color: palette.muted }]}>{content.body}</Text>
      <Button
        label={content.cta}
        size="lg"
        onPress={() => router.push("/(root)/driver-application")}
        style={{ marginTop: 18 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { alignItems: "center", flexDirection: "row", gap: 12, marginBottom: 16 },
  avatar: {
    alignItems: "center",
    borderRadius: 23,
    height: 46,
    justifyContent: "center",
    width: 46,
  },
  avatarText: { fontFamily: FONT.extrabold, fontSize: 19 },
  hello: { fontFamily: FONT.semibold, fontSize: 13 },
  headerTitle: { fontFamily: FONT.extrabold, fontSize: 23, letterSpacing: -0.6, marginTop: 1 },
  ratingPill: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  ratingPillText: { fontFamily: FONT.extrabold, fontSize: 14 },
  goOnline: {
    alignItems: "center",
    borderRadius: 24,
    elevation: 4,
    flexDirection: "row",
    gap: 14,
    minHeight: 78,
    overflow: "hidden",
    paddingHorizontal: 16,
    shadowColor: RIDEY_BRAND.blueDeep,
    shadowOffset: { height: 8, width: 0 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
  },
  goOnlineIcon: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  goOnlineTitle: {
    color: "#FFFFFF",
    fontFamily: FONT.extrabold,
    fontSize: 19,
    letterSpacing: -0.3,
  },
  goOnlineBody: {
    color: "rgba(255,255,255,0.82)",
    fontFamily: FONT.medium,
    fontSize: 13,
    marginTop: 1,
  },
  onlineCard: {
    alignItems: "center",
    borderRadius: 24,
    borderWidth: 1,
    flexDirection: "row",
    gap: 14,
    minHeight: 78,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  offButton: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
  },
  offText: { fontFamily: FONT.bold, fontSize: 13.5 },
  earnings: {
    alignItems: "center",
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: "row",
    gap: 14,
    marginTop: 14,
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  earningsValue: { fontFamily: FONT.extrabold, fontSize: 26, letterSpacing: -0.6, marginTop: 2 },
  statDivider: { alignSelf: "stretch", width: StyleSheet.hairlineWidth * 2 },
  statSmall: { alignItems: "flex-start", flex: 1 },
  statLabel: { fontFamily: FONT.semibold, fontSize: 12 },
  statValue: { fontFamily: FONT.extrabold, fontSize: 19, marginTop: 4 },

  lostCard: { borderRadius: 20, marginTop: 14, padding: 14 },
  lostTitle: { fontFamily: FONT.extrabold, fontSize: 15 },
  lostBody: { fontFamily: FONT.medium, fontSize: 13.5, lineHeight: 19, marginTop: 6 },
  pay: { fontFamily: FONT.bold, fontSize: 13, marginTop: 10 },
  hotspotTip: { fontFamily: FONT.medium, fontSize: 13, lineHeight: 18, marginTop: 8 },
  sectionRight: { alignItems: "center", flexDirection: "row", gap: 12 },
  coach: { borderRadius: 22, borderWidth: 1, marginTop: 14, padding: 16 },
  coachTop: { alignItems: "center", flexDirection: "row", gap: 8 },
  coachIcon: {
    alignItems: "center",
    borderRadius: 10,
    height: 28,
    justifyContent: "center",
    width: 28,
  },
  coachLabel: { fontFamily: FONT.bold, fontSize: 12.5 },
  coachHeadline: { fontFamily: FONT.bold, fontSize: 15.5, lineHeight: 21, marginTop: 10 },
  coachTip: { flexDirection: "row", gap: 10, marginTop: 8 },
  coachDot: { borderRadius: 3, height: 6, marginTop: 7, width: 6 },
  coachTipText: { flex: 1, fontFamily: FONT.medium, fontSize: 13.5, lineHeight: 19 },
  pickupNote: {
    fontFamily: FONT.medium,
    fontSize: 13.5,
    fontStyle: "italic",
    lineHeight: 19,
    marginTop: 10,
  },
  content: { paddingBottom: 40, paddingHorizontal: 20, paddingTop: 10 },
  dotWrap: { alignItems: "center", height: 24, justifyContent: "center", width: 24 },
  dotRing: { borderRadius: 12, borderWidth: 2, height: 24, position: "absolute", width: 24 },
  dot: { borderRadius: 7, height: 14, width: 14 },
  onlineTitle: { fontFamily: FONT.extrabold, fontSize: 18, letterSpacing: -0.3 },
  onlineBody: { fontFamily: FONT.medium, fontSize: 14, marginTop: 2 },
  activeTrip: {
    alignItems: "center",
    borderRadius: 22,
    flexDirection: "row",
    gap: 14,
    padding: 16,
  },
  activeIcon: {
    alignItems: "center",
    borderRadius: 16,
    height: 46,
    justifyContent: "center",
    width: 46,
  },
  activeLabel: { fontFamily: FONT.bold, fontSize: 12.5, opacity: 0.8 },
  activeTitle: { fontFamily: FONT.extrabold, fontSize: 16.5, marginTop: 2 },
  banner: { borderRadius: 14, marginTop: 14, padding: 12 },
  bannerText: { fontFamily: FONT.medium, fontSize: 13.5, lineHeight: 19 },
  sectionRow: {
    alignItems: "baseline",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
    marginTop: 26,
  },
  section: { fontFamily: FONT.extrabold, fontSize: 18, letterSpacing: -0.3 },
  sectionMeta: { fontFamily: FONT.semibold, fontSize: 13 },
  empty: {
    alignItems: "center",
    borderRadius: 22,
    borderStyle: "dashed",
    borderWidth: 1.5,
    paddingHorizontal: 24,
    paddingVertical: 28,
  },
  emptyTitle: { fontFamily: FONT.bold, fontSize: 15 },
  emptyBody: {
    fontFamily: FONT.medium,
    fontSize: 13.5,
    lineHeight: 19,
    marginTop: 6,
    textAlign: "center",
  },
  request: { borderRadius: 22, borderWidth: 1.5, padding: 16 },
  mapHint: { fontFamily: FONT.semibold, fontSize: 12, marginTop: 12 },
  requestTop: { alignItems: "flex-start", flexDirection: "row", gap: 12 },
  requestFare: { fontFamily: FONT.extrabold, fontSize: 26, letterSpacing: -0.7 },
  requestMeta: { fontFamily: FONT.medium, fontSize: 13, marginTop: 2 },
  away: {
    alignItems: "center",
    borderRadius: 999,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  awayText: { fontFamily: FONT.bold, fontSize: 12.5 },
  expires: { alignItems: "center", flexDirection: "row", gap: 4 },
  expiresText: { fontFamily: FONT.semibold, fontSize: 11.5, fontVariant: ["tabular-nums"] },
  route: { flexDirection: "row", gap: 12, marginTop: 16 },
  rail: { alignItems: "center", paddingVertical: 5, width: 12 },
  railDot: { borderRadius: 6, borderWidth: 3, height: 12, width: 12 },
  railLine: { flex: 1, marginVertical: 3, width: 2 },
  railSquare: { borderRadius: 2, height: 10, width: 10 },
  routeValue: { fontFamily: FONT.bold, fontSize: 15 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 14 },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { fontFamily: FONT.semibold, fontSize: 12.5 },
  requestActions: { flexDirection: "row", gap: 10, marginTop: 16 },
  list: { borderRadius: 20, borderWidth: 1, overflow: "hidden" },
  tripRow: { alignItems: "center", flexDirection: "row", gap: 12, padding: 14 },
  tripTitle: { fontFamily: FONT.bold, fontSize: 14.5 },
  tripSub: { fontFamily: FONT.medium, fontSize: 12.5, marginTop: 2 },
  tripFare: { fontFamily: FONT.extrabold, fontSize: 15 },
  verify: { alignItems: "flex-start", borderRadius: 26, borderWidth: 1, padding: 20 },
  verifyIcon: {
    alignItems: "center",
    borderRadius: 16,
    height: 50,
    justifyContent: "center",
    width: 50,
  },
  verifyTitle: { fontFamily: FONT.extrabold, fontSize: 21, letterSpacing: -0.4, marginTop: 16 },
  verifyBody: { fontFamily: FONT.medium, fontSize: 14.5, lineHeight: 21, marginTop: 6 },
});

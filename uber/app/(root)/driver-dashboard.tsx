import { useAuth, useUser } from "@clerk/clerk-expo";
import * as Location from "expo-location";
import { router, useFocusEffect } from "expo-router";
import {
  Bike,
  CarFront,
  ChevronRight,
  Clock3,
  FileText,
  MoreHorizontal,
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
  Alert,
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

import DriverMap, { type MapHotspot, type MapRequest } from "@/components/DriverMap";
import { Button, FONT, usePalette, type Palette } from "@/components/ui/RideyUI";
import VoiceButton, { say, type VoiceAction, type VoiceResult } from "@/components/VoiceButton";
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
      if (serverOnline) await loadRequests();
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't refresh. Pull down to retry.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [loadCoach, loadOverview, loadRequests]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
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

  const openMenu = () =>
    Alert.alert("Driver account", undefined, [
      { text: "Application & documents", onPress: () => router.push("/(root)/driver-application") },
      {
        text: "Sign out",
        style: "destructive",
        onPress: () =>
          void (async () => {
            if (online)
              await authenticatedFetchAPI("/(api)/driver/availability", getToken, {
                method: "PATCH",
                body: JSON.stringify({ online: false }),
              }).catch(() => undefined);
            await signOut();
            router.replace("/(auth)/sign-in");
          })(),
      },
      { text: "Close", style: "cancel" },
    ]);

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
        <View style={styles.header}>
          <View style={[styles.avatar, { backgroundColor: palette.tone.brand.bg }]}>
            <Text style={[styles.avatarText, { color: palette.brandText }]}>
              {firstName[0].toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.hello, { color: palette.muted }]}>Hi {firstName}</Text>
            <View style={styles.vehicleRow}>
              <VehicleIcon size={14} color={palette.text} strokeWidth={2.3} />
              <Text style={[styles.headerTitle, { color: palette.text }]}>
                Ridey {vehicle === "car" ? "Driver" : vehicle === "bike" ? "Rider" : "Keke"}
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Account options"
            onPress={openMenu}
            style={({ pressed }) => [
              styles.iconButton,
              {
                backgroundColor: palette.card,
                borderColor: palette.border,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <MoreHorizontal size={20} color={palette.text} />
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

            <View style={styles.stats}>
              <StatTile
                label="Today"
                value={formatMoney(stats?.earnings ?? 0, stats?.currency_code ?? "GHS")}
                palette={palette}
              />
              <StatTile label="Trips" value={String(stats?.trips ?? 0)} palette={palette} />
              <StatTile
                label="To collect"
                value={String(stats?.unsettled ?? 0)}
                palette={palette}
                warn={(stats?.unsettled ?? 0) > 0}
              />
            </View>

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
    </SafeAreaView>
  );
}

// ---------- Pieces ----------

function OnlineCard({
  online,
  busy,
  requests,
  palette,
  onToggle,
}: {
  online: boolean;
  busy: boolean;
  requests: number;
  palette: Palette;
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
  return (
    <View
      style={[
        styles.onlineCard,
        {
          backgroundColor: online ? palette.tone.brand.bg : palette.card,
          borderColor: online ? palette.brand : palette.border,
        },
      ]}
    >
      <View style={styles.onlineTop}>
        <View style={styles.dotWrap}>
          {online ? (
            <Animated.View
              style={[
                styles.dotRing,
                {
                  borderColor: palette.brand,
                  opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
                  transform: [
                    { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 2] }) },
                  ],
                },
              ]}
            />
          ) : null}
          <View style={[styles.dot, { backgroundColor: online ? palette.brand : palette.faint }]} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.onlineTitle, { color: palette.text }]}>
            {online ? "You're online" : "You're offline"}
          </Text>
          <Text style={[styles.onlineBody, { color: palette.muted }]}>
            {online
              ? requests
                ? `${requests} ${requests === 1 ? "request" : "requests"} waiting`
                : "Looking for riders near you"
              : "Go online to start getting ride requests"}
          </Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: online, busy }}
        disabled={busy}
        onPress={onToggle}
        style={({ pressed }) => [
          styles.powerButton,
          {
            backgroundColor: online ? palette.card : palette.brand,
            borderColor: online ? palette.strongBorder : palette.brand,
            opacity: pressed || busy ? 0.8 : 1,
          },
        ]}
      >
        {busy ? (
          <ActivityIndicator color={online ? palette.text : palette.onBrand} />
        ) : (
          <Power size={18} color={online ? palette.text : palette.onBrand} strokeWidth={2.5} />
        )}
        <Text style={[styles.powerText, { color: online ? palette.text : palette.onBrand }]}>
          {online ? "Go offline" : "Go online"}
        </Text>
      </Pressable>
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

function StatTile({
  label,
  value,
  palette,
  warn,
}: {
  label: string;
  value: string;
  palette: Palette;
  warn?: boolean;
}) {
  return (
    <View style={[styles.stat, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <Text style={[styles.statLabel, { color: palette.muted }]}>{label}</Text>
      <Text
        style={[styles.statValue, { color: warn ? palette.tone.warning.fg : palette.text }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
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
  header: { alignItems: "center", flexDirection: "row", gap: 12, marginBottom: 22 },
  avatar: {
    alignItems: "center",
    borderRadius: 23,
    height: 46,
    justifyContent: "center",
    width: 46,
  },
  avatarText: { fontFamily: FONT.extrabold, fontSize: 18 },
  hello: { fontFamily: FONT.medium, fontSize: 13.5 },
  vehicleRow: { alignItems: "center", flexDirection: "row", gap: 6, marginTop: 1 },
  headerTitle: { fontFamily: FONT.extrabold, fontSize: 18, letterSpacing: -0.3 },
  iconButton: {
    alignItems: "center",
    borderRadius: 21,
    borderWidth: 1,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  onlineCard: { borderRadius: 26, borderWidth: 1.5, padding: 18 },
  onlineTop: { alignItems: "center", flexDirection: "row", gap: 14 },
  dotWrap: { alignItems: "center", height: 24, justifyContent: "center", width: 24 },
  dotRing: { borderRadius: 12, borderWidth: 2, height: 24, position: "absolute", width: 24 },
  dot: { borderRadius: 7, height: 14, width: 14 },
  onlineTitle: { fontFamily: FONT.extrabold, fontSize: 22, letterSpacing: -0.5 },
  onlineBody: { fontFamily: FONT.medium, fontSize: 14, marginTop: 2 },
  powerButton: {
    alignItems: "center",
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    justifyContent: "center",
    marginTop: 18,
    minHeight: 56,
  },
  powerText: { fontFamily: FONT.extrabold, fontSize: 16 },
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
  stats: { flexDirection: "row", gap: 10, marginTop: 14 },
  stat: { borderRadius: 18, borderWidth: 1, flex: 1, paddingHorizontal: 12, paddingVertical: 12 },
  statLabel: { fontFamily: FONT.semibold, fontSize: 12 },
  statValue: { fontFamily: FONT.extrabold, fontSize: 17, marginTop: 4 },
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

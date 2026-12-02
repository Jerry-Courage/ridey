import { useAuth, useUser } from "@clerk/clerk-expo";
import { router, useFocusEffect } from "expo-router";
import {
  ArrowUp,
  ChevronRight,
  History,
  LocateFixed,
  Search,
  Sparkles,
  type LucideIcon,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  AppState,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { FONT, usePalette } from "@/components/ui/RideyUI";
import {
  STARTER_PROMPTS,
  confirmRideParams,
  greeting,
  recentPlaces,
  shortPlace,
  type Place,
} from "@/lib/copilot";
import { useFetch } from "@/lib/fetch";
import { currentPlace, requestQuote } from "@/lib/places";
import { useLocationStore } from "@/store";
import { Ride } from "@/types/type";

const ACTIVE_STATUSES = ["searching", "accepted", "driver_arriving", "in_progress"];

const ACTIVE_LABEL: Record<string, string> = {
  searching: "Finding your driver",
  accepted: "Driver on the way",
  driver_arriving: "Driver is arriving",
  in_progress: "On your way",
};

export default function Home() {
  const { getToken } = useAuth();
  const { user } = useUser();
  const palette = usePalette();
  const { setUserLocation, setDestinationLocation, userAddress } = useLocationStore();
  const {
    data: rides,
    loading,
    refetch,
  } = useFetch<Ride[]>(user?.id ? "/(api)/ride" : "", undefined, getToken);
  const hasFocused = useRef(false);
  const [locating, setLocating] = useState(false);
  const [quoting, setQuoting] = useState<string | null>(null);
  const [error, setError] = useState("");

  const activeRide = rides?.find((ride) => ACTIVE_STATUSES.includes(String(ride.status)));
  const recents = useMemo(() => recentPlaces(rides, 3), [rides]);
  const firstName = user?.firstName?.trim() || null;

  useFocusEffect(
    useCallback(() => {
      if (hasFocused.current) void refetch();
      hasFocused.current = true;
    }, [refetch]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refetch();
    });
    return () => subscription.remove();
  }, [refetch]);

  const locate = useCallback(async () => {
    setLocating(true);
    try {
      const place = await currentPlace();
      if (place) setUserLocation(place);
    } catch {
      /* Home stays usable without location; Copilot asks again when it needs it. */
    } finally {
      setLocating(false);
    }
  }, [setUserLocation]);

  useEffect(() => {
    void locate();
  }, [locate]);

  const openCopilot = (prompt?: string) =>
    router.push({
      pathname: "/(root)/(tabs)/chat",
      params: prompt ? { prompt, t: String(Date.now()) } : { focus: "1", t: String(Date.now()) },
    });

  /** One tap to price a trip to a place the rider has been before. */
  const goAgain = async (place: Place) => {
    if (quoting) return;
    setError("");
    const state = useLocationStore.getState();
    if (state.userLatitude == null || state.userLongitude == null) {
      setError("Set your pickup first. Tap the pickup bar at the top.");
      return;
    }
    setQuoting(place.address);
    try {
      const pickup = {
        latitude: state.userLatitude,
        longitude: state.userLongitude,
        address: state.userAddress ?? "Current location",
      };
      const quote = await requestQuote(getToken, pickup, place);
      setDestinationLocation(place);
      router.push({ pathname: "/(root)/confirm-ride", params: confirmRideParams(quote, "car") });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't price that trip. Try again.");
    } finally {
      setQuoting(null);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.canvas }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void refetch()}
            tintColor={palette.brand}
            colors={[palette.brand]}
          />
        }
      >
        {/* Pickup + avatar */}
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Update pickup to my current location"
            onPress={() => void locate()}
            style={({ pressed }) => [
              styles.pickup,
              {
                backgroundColor: palette.card,
                borderColor: palette.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <View style={[styles.pickupIcon, { backgroundColor: palette.tone.brand.bg }]}>
              {locating ? (
                <ActivityIndicator size="small" color={palette.brandText} />
              ) : (
                <LocateFixed size={15} color={palette.brandText} strokeWidth={2.4} />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.pickupLabel, { color: palette.faint }]}>PICKUP</Text>
              <Text style={[styles.pickupValue, { color: palette.text }]} numberOfLines={1}>
                {userAddress || (locating ? "Finding you…" : "Tap to use your location")}
              </Text>
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open your profile"
            onPress={() => router.push("/(root)/(tabs)/profile")}
            style={[
              styles.avatar,
              { backgroundColor: palette.tone.brand.bg, borderColor: palette.border },
            ]}
          >
            {user?.hasImage && user.imageUrl ? (
              <Image source={{ uri: user.imageUrl }} style={StyleSheet.absoluteFill} />
            ) : (
              <Text style={[styles.avatarText, { color: palette.brandText }]}>
                {(firstName?.[0] ?? "R").toUpperCase()}
              </Text>
            )}
          </Pressable>
        </View>

        <Text style={[styles.greeting, { color: palette.text }]}>{greeting(firstName)}</Text>
        <Text style={[styles.subGreeting, { color: palette.muted }]}>
          Where are we going today?
        </Text>

        {activeRide?.ride_id ? <ActiveRideCard ride={activeRide} /> : null}

        {/* Copilot */}
        <View
          style={[
            styles.copilot,
            {
              backgroundColor: palette.dark ? "#122019" : "#E6F3EC",
              borderColor: palette.dark ? "rgba(50,168,117,0.24)" : "#CBE3D5",
            },
          ]}
        >
          <View style={styles.copilotHead}>
            <View style={[styles.orb, { backgroundColor: palette.brand }]}>
              <Sparkles size={20} color={palette.onBrand} strokeWidth={2.2} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.copilotTitle, { color: palette.text }]}>Ride Copilot</Text>
              <Text style={[styles.copilotSub, { color: palette.muted }]}>
                Say where you're going. I'll handle the rest.
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ask Ride Copilot for a ride"
            onPress={() => openCopilot()}
            style={({ pressed }) => [
              styles.fakeInput,
              {
                backgroundColor: palette.card,
                borderColor: palette.border,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Text style={[styles.fakeInputText, { color: palette.faint }]} numberOfLines={1}>
              "Airport by 6pm, I have 2 bags"
            </Text>
            <View style={[styles.fakeSend, { backgroundColor: palette.brand }]}>
              <ArrowUp size={18} color={palette.onBrand} strokeWidth={2.6} />
            </View>
          </Pressable>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -16, marginTop: 12 }}
            contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
          >
            {STARTER_PROMPTS.map((item) => (
              <Pressable
                key={item.label}
                accessibilityRole="button"
                accessibilityHint={`Asks Copilot: ${item.prompt}`}
                onPress={() => openCopilot(item.prompt)}
                style={({ pressed }) => [
                  styles.starter,
                  {
                    backgroundColor: palette.dark
                      ? "rgba(255,255,255,0.06)"
                      : "rgba(255,255,255,0.7)",
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Text style={[styles.starterText, { color: palette.text }]}>{item.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* Manual options */}
        <View style={styles.tiles}>
          <Tile
            icon={Search}
            title="Search a place"
            body="Pick it on the map"
            onPress={() => router.push("/(root)/find-ride")}
          />
          <Tile
            icon={History}
            title="Your trips"
            body="History and receipts"
            onPress={() => router.push("/(root)/(tabs)/rides")}
          />
        </View>

        {/* Go again */}
        {recents.length ? (
          <>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>Go again</Text>
            <View
              style={[styles.list, { backgroundColor: palette.card, borderColor: palette.border }]}
            >
              {recents.map((place, index) => (
                <Pressable
                  key={place.address}
                  accessibilityRole="button"
                  accessibilityHint="Gets a fare for this trip"
                  disabled={!!quoting}
                  onPress={() => void goAgain(place)}
                  style={({ pressed }) => [
                    styles.listRow,
                    index > 0 && {
                      borderTopColor: palette.border,
                      borderTopWidth: StyleSheet.hairlineWidth,
                    },
                    { opacity: pressed ? 0.7 : 1 },
                  ]}
                >
                  <View style={[styles.listIcon, { backgroundColor: palette.raised }]}>
                    <History size={16} color={palette.muted} strokeWidth={2.2} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.listTitle, { color: palette.text }]} numberOfLines={1}>
                      {place.title ?? shortPlace(place.address)}
                    </Text>
                    {place.subtitle ? (
                      <Text style={[styles.listSub, { color: palette.muted }]} numberOfLines={1}>
                        {place.subtitle}
                      </Text>
                    ) : null}
                  </View>
                  {quoting === place.address ? (
                    <ActivityIndicator size="small" color={palette.brandText} />
                  ) : (
                    <ChevronRight size={18} color={palette.faint} />
                  )}
                </Pressable>
              ))}
            </View>
            {error ? (
              <Text
                style={[styles.error, { color: palette.tone.danger.fg }]}
                accessibilityRole="alert"
              >
                {error}
              </Text>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function ActiveRideCard({ ride }: { ride: Ride }) {
  const palette = usePalette();
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(pulse, { toValue: 1, duration: 1400, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${ACTIVE_LABEL[String(ride.status)] ?? "Ride active"}. Open trip`}
      onPress={() =>
        router.push({
          pathname: "/(root)/ride-status",
          params: { rideId: String(ride.ride_id), mode: "rider" },
        })
      }
      style={({ pressed }) => [
        styles.active,
        { backgroundColor: palette.text, opacity: pressed ? 0.9 : 1 },
      ]}
    >
      <View style={styles.pulseWrap}>
        <Animated.View
          style={[
            styles.pulse,
            {
              backgroundColor: palette.brand,
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
              transform: [
                { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] }) },
              ],
            },
          ]}
        />
        <View style={[styles.pulseDot, { backgroundColor: palette.brand }]} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.activeLabel, { color: palette.brand }]}>
          {ACTIVE_LABEL[String(ride.status)] ?? "Ride active"}
        </Text>
        <Text style={[styles.activeTitle, { color: palette.canvas }]} numberOfLines={1}>
          To {shortPlace(ride.destination_address)}
        </Text>
      </View>
      <View style={[styles.activeCta, { backgroundColor: palette.brand }]}>
        <Text style={[styles.activeCtaText, { color: palette.onBrand }]}>Track</Text>
      </View>
    </Pressable>
  );
}

function Tile({
  icon: Icon,
  title,
  body,
  onPress,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  onPress: () => void;
}) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        {
          backgroundColor: palette.card,
          borderColor: palette.border,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
      ]}
    >
      <View style={[styles.tileIcon, { backgroundColor: palette.raised }]}>
        <Icon size={18} color={palette.text} strokeWidth={2.2} />
      </View>
      <Text style={[styles.tileTitle, { color: palette.text }]}>{title}</Text>
      <Text style={[styles.tileBody, { color: palette.muted }]}>{body}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 32, paddingHorizontal: 20, paddingTop: 8 },
  topBar: { alignItems: "center", flexDirection: "row", gap: 10 },
  pickup: {
    alignItems: "center",
    borderRadius: 18,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  pickupIcon: {
    alignItems: "center",
    borderRadius: 11,
    height: 32,
    justifyContent: "center",
    width: 32,
  },
  pickupLabel: { fontFamily: FONT.extrabold, fontSize: 10, letterSpacing: 1.2 },
  pickupValue: { fontFamily: FONT.bold, fontSize: 14, marginTop: 1 },
  avatar: {
    alignItems: "center",
    borderRadius: 24,
    borderWidth: 1,
    height: 48,
    justifyContent: "center",
    overflow: "hidden",
    width: 48,
  },
  avatarText: { fontFamily: FONT.extrabold, fontSize: 18 },
  greeting: { fontFamily: FONT.extrabold, fontSize: 30, letterSpacing: -0.9, marginTop: 26 },
  subGreeting: { fontFamily: FONT.medium, fontSize: 16, marginTop: 4 },
  active: {
    alignItems: "center",
    borderRadius: 22,
    flexDirection: "row",
    gap: 14,
    marginTop: 20,
    padding: 16,
  },
  pulseWrap: { alignItems: "center", height: 14, justifyContent: "center", width: 14 },
  pulse: { borderRadius: 7, height: 14, position: "absolute", width: 14 },
  pulseDot: { borderRadius: 5, height: 10, width: 10 },
  activeLabel: { fontFamily: FONT.extrabold, fontSize: 12, letterSpacing: 0.3 },
  activeTitle: { fontFamily: FONT.bold, fontSize: 16, marginTop: 2 },
  activeCta: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9 },
  activeCtaText: { fontFamily: FONT.extrabold, fontSize: 13 },
  copilot: { borderRadius: 26, borderWidth: 1, marginTop: 22, overflow: "hidden", padding: 16 },
  copilotHead: { alignItems: "center", flexDirection: "row", gap: 12 },
  orb: { alignItems: "center", borderRadius: 15, height: 42, justifyContent: "center", width: 42 },
  copilotTitle: { fontFamily: FONT.extrabold, fontSize: 17 },
  copilotSub: { fontFamily: FONT.medium, fontSize: 13.5, marginTop: 1 },
  fakeInput: {
    alignItems: "center",
    borderRadius: 24,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    marginTop: 16,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
  },
  fakeInputText: { flex: 1, fontFamily: FONT.medium, fontSize: 15 },
  fakeSend: {
    alignItems: "center",
    borderRadius: 18,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  starter: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  starterText: { fontFamily: FONT.semibold, fontSize: 13 },
  tiles: { flexDirection: "row", gap: 10, marginTop: 12 },
  tile: { borderRadius: 22, borderWidth: 1, flex: 1, padding: 14 },
  tileIcon: {
    alignItems: "center",
    borderRadius: 12,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  tileTitle: { fontFamily: FONT.bold, fontSize: 15, marginTop: 12 },
  tileBody: { fontFamily: FONT.medium, fontSize: 12.5, marginTop: 2 },
  sectionTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 17,
    letterSpacing: -0.2,
    marginBottom: 10,
    marginTop: 28,
  },
  list: { borderRadius: 22, borderWidth: 1, overflow: "hidden" },
  listRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  listIcon: {
    alignItems: "center",
    borderRadius: 12,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  listTitle: { fontFamily: FONT.bold, fontSize: 15 },
  listSub: { fontFamily: FONT.medium, fontSize: 12.5, marginTop: 1 },
  error: { fontFamily: FONT.semibold, fontSize: 13, marginTop: 10 },
});

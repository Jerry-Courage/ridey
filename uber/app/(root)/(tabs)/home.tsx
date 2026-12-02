import { useAuth, useUser } from "@clerk/clerk-expo";
import { router, useFocusEffect } from "expo-router";
import {
  ArrowUpRight,
  Bike,
  CarFront,
  ChevronDown,
  ChevronRight,
  Navigation,
  Sparkles,
  type LucideIcon,
} from "lucide-react-native";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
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
import { shortPlace } from "@/lib/copilot";
import { useFetch } from "@/lib/fetch";
import { currentPlace } from "@/lib/places";
import { useLocationStore } from "@/store";
import { Ride } from "@/types/type";

const ACTIVE_STATUSES = ["searching", "accepted", "driver_arriving", "in_progress"];
const ACTIVE_LABEL: Record<string, string> = {
  searching: "Finding your driver",
  accepted: "Driver on the way",
  driver_arriving: "Driver is arriving",
  in_progress: "Ride in progress",
};

export default function Home() {
  const { getToken } = useAuth();
  const { user } = useUser();
  const palette = usePalette();
  const { setUserLocation, userAddress } = useLocationStore();
  const {
    data: rides,
    loading,
    refetch,
  } = useFetch<Ride[]>(user?.id ? "/(api)/ride" : "", undefined, getToken);
  const hasFocused = useRef(false);
  const [locating, setLocating] = useState(false);
  // Header, greeting and cards ease in one after another.
  const entrance = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;

  const activeRide = rides?.find((ride) => ACTIVE_STATUSES.includes(String(ride.status)));
  const firstName = user?.firstName?.trim() || "there";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";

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

  useEffect(() => {
    Animated.stagger(
      90,
      entrance.map((value) =>
        Animated.spring(value, { toValue: 1, damping: 20, stiffness: 160, useNativeDriver: true }),
      ),
    ).start();
  }, [entrance]);

  const locate = useCallback(async () => {
    setLocating(true);
    try {
      const place = await currentPlace();
      if (place) setUserLocation(place);
    } catch {
      /* Keep the home screen usable if location is unavailable. */
    } finally {
      setLocating(false);
    }
  }, [setUserLocation]);

  useEffect(() => {
    void locate();
  }, [locate]);

  const rise = (index: number) => ({
    opacity: entrance[index],
    transform: [
      { translateY: entrance[index].interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
    ],
  });

  return (
    <View style={{ flex: 1, backgroundColor: palette.canvas }}>
      <View
        pointerEvents="none"
        style={[
          styles.glow,
          { backgroundColor: palette.dark ? "rgba(50,168,117,0.07)" : "rgba(50,168,117,0.11)" },
        ]}
      />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={loading && !!rides}
              onRefresh={() => void refetch()}
              tintColor={palette.brand}
              colors={[palette.brand]}
            />
          }
        >
          {/* Pickup + profile */}
          <Animated.View style={[styles.header, rise(0)]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change pickup location"
              onPress={() =>
                router.push({ pathname: "/(root)/find-ride", params: { pickupOnly: "1" } })
              }
              style={({ pressed }) => [styles.pickup, { opacity: pressed ? 0.7 : 1 }]}
            >
              <View style={[styles.pickupIcon, { backgroundColor: palette.tone.brand.bg }]}>
                {locating ? (
                  <ActivityIndicator size="small" color={palette.brandText} />
                ) : (
                  <CarFront size={22} color={palette.brandText} strokeWidth={2.1} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.pickupLabel, { color: palette.muted }]}>PICKUP LOCATION</Text>
                <View style={styles.pickupValueRow}>
                  <Text style={[styles.pickupValue, { color: palette.text }]} numberOfLines={1}>
                    {userAddress || (locating ? "Finding you…" : "Set your pickup point")}
                  </Text>
                  <ChevronDown size={16} color={palette.muted} strokeWidth={2.2} />
                </View>
              </View>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open your profile"
              onPress={() => router.push("/(root)/(tabs)/profile")}
              style={({ pressed }) => [
                styles.avatar,
                {
                  backgroundColor: palette.card,
                  borderColor: palette.brand,
                  transform: [{ scale: pressed ? 0.94 : 1 }],
                },
              ]}
            >
              {user?.hasImage && user.imageUrl ? (
                <Image source={{ uri: user.imageUrl }} style={StyleSheet.absoluteFill} />
              ) : (
                <Text style={[styles.avatarText, { color: palette.text }]}>
                  {firstName[0].toUpperCase()}
                </Text>
              )}
            </Pressable>
          </Animated.View>

          {/* Greeting */}
          <Animated.View style={[styles.greetingBlock, rise(1)]}>
            <View style={styles.eyebrowRow}>
              <View style={[styles.eyebrowDot, { backgroundColor: palette.brandText }]} />
              <Text style={[styles.eyebrow, { color: palette.brandText }]}>RIDEY · YOUR WAY</Text>
            </View>
            <Text style={[styles.greeting, { color: palette.text }]}>
              Good {greeting},{"\n"}
              {firstName} 👋
            </Text>
            <Text style={[styles.subGreeting, { color: palette.muted }]}>
              How would you like to ride?
            </Text>
          </Animated.View>

          <Animated.View style={rise(2)}>
            {activeRide?.ride_id ? <ActiveRideCard ride={activeRide} /> : null}

            <View style={{ gap: 14 }}>
              <ActionCard
                icon={CarFront}
                title="Order a ride"
                body="Choose where you're going and your ride."
                accessibilityLabel="Order a ride"
                onPress={() => router.push("/(root)/find-ride")}
                footer={
                  <View style={styles.vehicleRow}>
                    <VehiclePill icon={CarFront} label="Car" />
                    <VehiclePill icon={Bike} label="Bike" />
                    <VehiclePill icon={Navigation} label="Keke" />
                  </View>
                }
              />
              <ActionCard
                featured
                icon={Sparkles}
                title="Ride Copilot"
                body="Tell us what you need. We'll shape the trip."
                accessibilityLabel="Open Ride Copilot"
                onPress={() =>
                  router.push({
                    pathname: "/(root)/(tabs)/chat",
                    params: { focus: "1", t: String(Date.now()) },
                  })
                }
                footer={
                  <View
                    style={[
                      styles.promptBubble,
                      {
                        backgroundColor: palette.dark
                          ? "rgba(255,255,255,0.07)"
                          : "rgba(255,255,255,0.8)",
                      },
                    ]}
                  >
                    <Text style={[styles.promptText, { color: palette.muted }]} numberOfLines={1}>
                      "Airport by 6pm, I have 2 bags"
                    </Text>
                  </View>
                }
              />
            </View>
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function ActionCard({
  icon: Icon,
  title,
  body,
  footer,
  featured,
  onPress,
  accessibilityLabel,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  footer?: ReactNode;
  featured?: boolean;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  const palette = usePalette();
  const surface = featured
    ? {
        backgroundColor: palette.dark ? "#13201A" : "#E4F2EA",
        borderColor: palette.dark ? "rgba(50,168,117,0.26)" : "#C6E0D0",
      }
    : { backgroundColor: palette.card, borderColor: palette.border };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        surface,
        {
          shadowColor: palette.dark ? "#000" : "#1E3A2B",
          shadowOpacity: palette.dark ? 0.25 : 0.07,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
      ]}
    >
      {/* Oversized faded icon gives each card some depth without extra imagery. */}
      <View pointerEvents="none" style={styles.watermark}>
        <Icon
          size={150}
          color={featured ? palette.brand : palette.text}
          strokeWidth={1.2}
          style={{ opacity: palette.dark ? 0.06 : featured ? 0.1 : 0.045 }}
        />
      </View>

      <View style={styles.cardTop}>
        <View
          style={[
            styles.cardIcon,
            { backgroundColor: featured ? palette.brand : palette.tone.brand.bg },
          ]}
        >
          <Icon
            size={26}
            color={featured ? palette.onBrand : palette.brandText}
            strokeWidth={2.1}
          />
        </View>
        <View
          style={[
            styles.cardArrow,
            {
              backgroundColor: featured
                ? palette.dark
                  ? "rgba(50,168,117,0.16)"
                  : "rgba(50,168,117,0.16)"
                : palette.raised,
            },
          ]}
        >
          <ArrowUpRight
            size={20}
            color={featured ? palette.brandText : palette.text}
            strokeWidth={2.2}
          />
        </View>
      </View>

      <View style={{ marginTop: 26 }}>
        <View style={styles.titleRow}>
          <Text style={[styles.cardTitle, { color: palette.text }]}>{title}</Text>
          {featured ? (
            <View style={[styles.aiBadge, { backgroundColor: palette.brand }]}>
              <Text style={[styles.aiBadgeText, { color: palette.onBrand }]}>AI</Text>
            </View>
          ) : null}
        </View>
        <Text style={[styles.cardBody, { color: palette.muted }]}>{body}</Text>
        {footer ? <View style={{ marginTop: 16 }}>{footer}</View> : null}
      </View>
    </Pressable>
  );
}

function VehiclePill({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  const palette = usePalette();
  return (
    <View style={[styles.vehiclePill, { backgroundColor: palette.raised }]}>
      <Icon size={14} color={palette.muted} strokeWidth={2.2} />
      <Text style={[styles.vehicleText, { color: palette.text }]}>{label}</Text>
    </View>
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
  const label = ACTIVE_LABEL[String(ride.status)] ?? "Your ride is active";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. Open trip`}
      onPress={() =>
        router.push({
          pathname: "/(root)/ride-status",
          params: { rideId: String(ride.ride_id), mode: "rider" },
        })
      }
      style={({ pressed }) => [
        styles.active,
        {
          backgroundColor: palette.card,
          borderColor: palette.dark ? "rgba(50,168,117,0.32)" : "rgba(28,118,81,0.28)",
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
      ]}
    >
      <View style={[styles.activeIcon, { backgroundColor: palette.tone.brand.bg }]}>
        <CarFront size={21} color={palette.brandText} strokeWidth={2.1} />
        <View style={styles.pulseAnchor}>
          <Animated.View
            style={[
              styles.pulse,
              {
                backgroundColor: palette.brand,
                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
                transform: [
                  { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) },
                ],
              },
            ]}
          />
          <View
            style={[styles.pulseDot, { backgroundColor: palette.brand, borderColor: palette.card }]}
          />
        </View>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.activeLabel, { color: palette.brandText }]}>{label}</Text>
        <Text style={[styles.activeTitle, { color: palette.text }]} numberOfLines={1}>
          To {shortPlace(ride.destination_address)}
        </Text>
      </View>
      <ChevronRight size={18} color={palette.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  glow: {
    borderRadius: 999,
    height: 340,
    position: "absolute",
    right: -120,
    top: -140,
    width: 340,
  },
  content: { flexGrow: 1, paddingBottom: 32, paddingHorizontal: 22, paddingTop: 12 },
  header: { alignItems: "center", flexDirection: "row", gap: 14, marginBottom: 40 },
  pickup: { alignItems: "center", flex: 1, flexDirection: "row", gap: 12 },
  pickupIcon: {
    alignItems: "center",
    borderRadius: 17,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  pickupLabel: { fontFamily: FONT.extrabold, fontSize: 10, letterSpacing: 1.6 },
  pickupValueRow: { alignItems: "center", flexDirection: "row", gap: 4, marginTop: 3 },
  pickupValue: { flexShrink: 1, fontFamily: FONT.bold, fontSize: 14.5 },
  avatar: {
    alignItems: "center",
    borderRadius: 24,
    borderWidth: 2,
    height: 46,
    justifyContent: "center",
    overflow: "hidden",
    width: 46,
  },
  avatarText: { fontFamily: FONT.extrabold, fontSize: 17 },
  greetingBlock: { marginBottom: 28 },
  eyebrowRow: { alignItems: "center", flexDirection: "row", gap: 8, marginBottom: 12 },
  eyebrowDot: { borderRadius: 3, height: 6, width: 6 },
  eyebrow: { fontFamily: FONT.extrabold, fontSize: 11, letterSpacing: 2.2 },
  greeting: { fontFamily: FONT.extrabold, fontSize: 33, letterSpacing: -1, lineHeight: 40 },
  subGreeting: { fontFamily: FONT.medium, fontSize: 16, marginTop: 8 },
  card: {
    borderRadius: 30,
    borderWidth: 1,
    elevation: 3,
    minHeight: 200,
    overflow: "hidden",
    padding: 20,
    shadowOffset: { height: 10, width: 0 },
    shadowRadius: 24,
  },
  watermark: { bottom: -34, position: "absolute", right: -26 },
  cardTop: { alignItems: "flex-start", flexDirection: "row", justifyContent: "space-between" },
  cardIcon: {
    alignItems: "center",
    borderRadius: 19,
    height: 56,
    justifyContent: "center",
    width: 56,
  },
  cardArrow: {
    alignItems: "center",
    borderRadius: 21,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  titleRow: { alignItems: "center", flexDirection: "row", gap: 8 },
  cardTitle: { fontFamily: FONT.extrabold, fontSize: 22, letterSpacing: -0.5 },
  aiBadge: { borderRadius: 7, paddingHorizontal: 7, paddingVertical: 2 },
  aiBadgeText: { fontFamily: FONT.extrabold, fontSize: 11, letterSpacing: 0.6 },
  cardBody: { fontFamily: FONT.medium, fontSize: 14.5, lineHeight: 20, marginTop: 5 },
  vehicleRow: { flexDirection: "row", gap: 8 },
  vehiclePill: {
    alignItems: "center",
    borderRadius: 999,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  vehicleText: { fontFamily: FONT.semibold, fontSize: 12.5 },
  promptBubble: {
    alignSelf: "flex-start",
    borderBottomLeftRadius: 6,
    borderRadius: 16,
    maxWidth: "88%",
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  promptText: { fontFamily: FONT.medium, fontSize: 13.5 },
  active: {
    alignItems: "center",
    borderRadius: 24,
    borderWidth: 1,
    flexDirection: "row",
    gap: 14,
    marginBottom: 14,
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  activeIcon: {
    alignItems: "center",
    borderRadius: 16,
    height: 46,
    justifyContent: "center",
    width: 46,
  },
  pulseAnchor: {
    alignItems: "center",
    height: 12,
    justifyContent: "center",
    position: "absolute",
    right: -2,
    top: -2,
    width: 12,
  },
  pulse: { borderRadius: 6, height: 12, position: "absolute", width: 12 },
  pulseDot: { borderRadius: 6, borderWidth: 2, height: 12, width: 12 },
  activeLabel: { fontFamily: FONT.extrabold, fontSize: 12, letterSpacing: 0.4 },
  activeTitle: { fontFamily: FONT.bold, fontSize: 15.5, marginTop: 3 },
});

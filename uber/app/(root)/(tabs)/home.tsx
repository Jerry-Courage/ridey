import { useAuth, useUser } from "@clerk/clerk-expo";
import { router, useFocusEffect } from "expo-router";
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  CalendarClock,
  CarFront,
  ChevronDown,
  ChevronRight,
  History,
  MapPin,
  Plus,
  Repeat,
  Search,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  AppState,
  Easing,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { RideyBuddy } from "@/components/brand/RideyBuddy";
import { GradientFill } from "@/components/ui/GradientFill";
import { FONT, usePalette, type Palette } from "@/components/ui/RideyUI";
import { RIDEY_BRAND } from "@/constants/theme";
import { VEHICLE_LOOK, VEHICLE_ORDER, vehicleColors } from "@/constants/vehicles";
import { recentPlaces, shortPlace, type Place } from "@/lib/copilot";
import { useFetch } from "@/lib/fetch";
import { currentPlace } from "@/lib/places";
import { savedToPlace, suggestTrip } from "@/lib/rider-memory";
import { describeWhen } from "@/lib/schedule";
import { useLocationStore } from "@/store";
import { useSavedPlaces } from "@/store/saved-places";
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
  // Header, hero and the sections below ease in one after another.
  const entrance = useRef([0, 1, 2, 3].map(() => new Animated.Value(0))).current;

  const activeRide = rides?.find((ride) => ACTIVE_STATUSES.includes(String(ride.status)));
  const recents = useMemo(() => recentPlaces(rides, 3), [rides]);
  const savedPlaces = useSavedPlaces((state) => state.places);
  const loadSaved = useSavedPlaces((state) => state.load);
  const suggestion = useMemo(() => suggestTrip(rides, savedPlaces), [rides, savedPlaces]);
  const booked = useMemo(
    () =>
      (rides ?? [])
        .filter((ride) => ride.status === "scheduled" && ride.scheduled_for)
        .sort((a, b) => Date.parse(a.scheduled_for!) - Date.parse(b.scheduled_for!))
        .slice(0, 3),
    [rides],
  );
  const firstName = user?.firstName?.trim() || "there";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  useFocusEffect(
    useCallback(() => {
      if (hasFocused.current) void refetch();
      hasFocused.current = true;
      if (user?.id) void loadSaved(getToken, true);
    }, [getToken, loadSaved, refetch, user?.id]),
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

  const openCopilot = () =>
    router.push({
      pathname: "/(root)/(tabs)/chat",
      params: { focus: "1", t: String(Date.now()) },
    });

  const goAgain = (place: Place) =>
    router.push({
      pathname: "/(root)/find-ride",
      params: {
        toLat: String(place.latitude),
        toLng: String(place.longitude),
        toAddress: place.address,
      },
    });

  return (
    <View style={{ flex: 1, backgroundColor: palette.canvas }}>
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
                  <MapPin size={21} color={palette.brandText} strokeWidth={2.2} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.pickupLabel, { color: palette.muted }]}>PICKUP</Text>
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
                  backgroundColor: palette.tone.brand.bg,
                  borderColor: palette.card,
                  transform: [{ scale: pressed ? 0.94 : 1 }],
                },
              ]}
            >
              {user?.hasImage && user.imageUrl ? (
                <Image source={{ uri: user.imageUrl }} style={StyleSheet.absoluteFill} />
              ) : (
                <Text style={[styles.avatarText, { color: palette.brandText }]}>
                  {firstName[0].toUpperCase()}
                </Text>
              )}
            </Pressable>
          </Animated.View>

          {/* Hero: greeting, mascot and the main search */}
          <Animated.View style={rise(1)}>
            <Hero
              greeting={greeting}
              firstName={firstName}
              onSearch={() => router.push("/(root)/find-ride")}
            />
          </Animated.View>

          <Animated.View style={rise(2)}>
            {activeRide?.ride_id ? <ActiveRideCard ride={activeRide} /> : null}

            <Text style={[styles.sectionTitle, { color: palette.text }]}>Choose your ride</Text>
            <View style={styles.services}>
              {VEHICLE_ORDER.map((id) => (
                <ServiceTile
                  key={id}
                  label={VEHICLE_LOOK[id].label}
                  note={VEHICLE_LOOK[id].note}
                  icon={VEHICLE_LOOK[id].icon}
                  colors={vehicleColors(id, palette.dark)}
                  onPress={() =>
                    router.push({ pathname: "/(root)/find-ride", params: { vehicle: id } })
                  }
                />
              ))}
              <ServiceTile
                label="Copilot"
                note="Ask AI"
                icon={Sparkles}
                colors={[palette.brand, "#FFFFFF"]}
                onPress={openCopilot}
              />
            </View>
          </Animated.View>

          <Animated.View style={rise(3)}>
            {booked.length ? (
              <>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>Booked rides</Text>
                <View
                  style={[
                    styles.recentCard,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  {booked.map((ride, index) => (
                    <Pressable
                      key={ride.ride_id}
                      accessibilityRole="button"
                      accessibilityLabel={`Booked ride to ${shortPlace(ride.destination_address)}`}
                      onPress={() =>
                        router.push({
                          pathname: "/(root)/ride-status",
                          params: { rideId: String(ride.ride_id) },
                        })
                      }
                      style={({ pressed }) => [
                        styles.recentRow,
                        index < booked.length - 1 && {
                          borderBottomColor: palette.border,
                          borderBottomWidth: StyleSheet.hairlineWidth,
                        },
                        { opacity: pressed ? 0.6 : 1 },
                      ]}
                    >
                      <View style={[styles.recentIcon, { backgroundColor: palette.tone.brand.bg }]}>
                        {ride.schedule_id ? (
                          <Repeat size={18} color={palette.brandText} strokeWidth={2.2} />
                        ) : (
                          <CalendarClock size={18} color={palette.brandText} strokeWidth={2.2} />
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[styles.recentTitle, { color: palette.text }]}
                          numberOfLines={1}
                        >
                          {describeWhen(new Date(ride.scheduled_for!))}
                        </Text>
                        <Text
                          style={[styles.recentSub, { color: palette.muted }]}
                          numberOfLines={1}
                        >
                          To {shortPlace(ride.destination_address)}
                          {ride.schedule_id ? " · repeats" : ""}
                        </Text>
                      </View>
                      <ChevronRight size={18} color={palette.faint} />
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}

            {suggestion ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Ride to ${suggestion.label}`}
                onPress={() => goAgain(suggestion.place)}
                style={({ pressed }) => [
                  styles.suggestion,
                  { backgroundColor: palette.tone.brand.bg, opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <View style={[styles.recentIcon, { backgroundColor: palette.brand }]}>
                  <Sparkles size={18} color="#FFFFFF" strokeWidth={2.2} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.suggestionReason, { color: palette.brandText }]}>
                    {suggestion.reason}
                  </Text>
                  <Text style={[styles.recentTitle, { color: palette.text }]} numberOfLines={1}>
                    Ride to {suggestion.label}
                  </Text>
                </View>
                <ArrowRight size={18} color={palette.brandText} strokeWidth={2.4} />
              </Pressable>
            ) : null}

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingHorizontal: 22 }}
              style={{ marginHorizontal: -22, marginTop: 16 }}
            >
              {savedPlaces.map((place) => (
                <Pressable
                  key={place.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Ride to ${place.label}`}
                  onPress={() => goAgain(savedToPlace(place))}
                  style={({ pressed }) => [
                    styles.savedChip,
                    {
                      backgroundColor: palette.card,
                      borderColor: palette.border,
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <Bookmark size={14} color={palette.brandText} strokeWidth={2.4} />
                  <Text style={[styles.savedChipText, { color: palette.text }]}>{place.label}</Text>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push("/(root)/saved-places")}
                style={({ pressed }) => [
                  styles.savedChip,
                  {
                    backgroundColor: palette.card,
                    borderColor: palette.border,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Plus size={14} color={palette.muted} strokeWidth={2.4} />
                <Text style={[styles.savedChipText, { color: palette.muted }]}>
                  {savedPlaces.length ? "Edit places" : "Save Home, Work…"}
                </Text>
              </Pressable>
            </ScrollView>

            {recents.length ? (
              <>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>Go again</Text>
                <View
                  style={[
                    styles.recentCard,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  {recents.map((place, index) => (
                    <RecentRow
                      key={place.address}
                      place={place}
                      last={index === recents.length - 1}
                      onPress={() => goAgain(place)}
                    />
                  ))}
                </View>
              </>
            ) : null}

            <Text style={[styles.sectionTitle, { color: palette.text }]}>For you</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              decelerationRate="fast"
              snapToInterval={PROMO_WIDTH + 12}
              contentContainerStyle={{ gap: 12, paddingRight: 22 }}
              style={{ marginHorizontal: -22 }}
            >
              <View style={{ width: 22 }} />
              <PromoCard
                featured
                icon={Sparkles}
                title="Ride Copilot"
                badge="AI"
                body={'"Airport by 6pm, I have 2 bags." Say it, and Copilot plans the trip.'}
                cta="Try Copilot"
                onPress={openCopilot}
              />
              <PromoCard
                icon={ShieldCheck}
                title="Ride with peace of mind"
                body="Share your live trip with someone you trust, right from the trip screen."
                tone="sun"
              />
            </ScrollView>
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const PROMO_WIDTH = 276;

function Hero({
  greeting,
  firstName,
  onSearch,
}: {
  greeting: string;
  firstName: string;
  onSearch: () => void;
}) {
  const float = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // The mascot bobs gently, as if idling at the kerb.
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, {
          toValue: 1,
          duration: 1300,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(float, {
          toValue: 0,
          duration: 1300,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    let started = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!reduced) {
        started = true;
        loop.start();
      }
    });
    return () => {
      if (started) loop.stop();
    };
  }, [float]);

  return (
    <View style={styles.hero}>
      <GradientFill id="home-hero" from={RIDEY_BRAND.blueLight} to={RIDEY_BRAND.blueDeep} />
      <View pointerEvents="none" style={[styles.heroRing, { right: -70, top: -80 }]} />
      <View
        pointerEvents="none"
        style={[styles.heroRing, { height: 150, right: -10, top: -20, width: 150 }]}
      />

      <Animated.View
        pointerEvents="none"
        style={[
          styles.heroBuddy,
          {
            transform: [
              { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) },
              { rotate: "-6deg" },
            ],
          },
        ]}
      >
        <RideyBuddy width={118} />
      </Animated.View>

      <Text style={styles.heroEyebrow}>{greeting.toUpperCase()}</Text>
      <Text style={styles.heroTitle}>
        Where to,{"\n"}
        {firstName}?
      </Text>

      <Pressable
        accessibilityRole="search"
        accessibilityLabel="Where to? Search for a destination"
        onPress={onSearch}
        style={({ pressed }) => [styles.search, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}
      >
        <Search size={20} color={RIDEY_BRAND.blueDeep} strokeWidth={2.5} />
        <Text style={styles.searchText} numberOfLines={1}>
          Search destination
        </Text>
        <View style={styles.searchGo}>
          <ArrowRight size={18} color="#FFFFFF" strokeWidth={2.6} />
        </View>
      </Pressable>
    </View>
  );
}

function ServiceTile({
  label,
  note,
  icon: Icon,
  colors: [background, foreground],
  onPress,
}: {
  label: string;
  note: string;
  icon: LucideIcon;
  colors: [string, string];
  onPress: () => void;
}) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${note}`}
      onPress={onPress}
      style={({ pressed }) => [styles.service, { transform: [{ scale: pressed ? 0.94 : 1 }] }]}
    >
      <View style={[styles.serviceIcon, { backgroundColor: background }]}>
        <Icon size={26} color={foreground} strokeWidth={2.1} />
      </View>
      <Text style={[styles.serviceLabel, { color: palette.text }]}>{label}</Text>
      <Text style={[styles.serviceNote, { color: palette.muted }]}>{note}</Text>
    </Pressable>
  );
}

function RecentRow({ place, last, onPress }: { place: Place; last: boolean; onPress: () => void }) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Ride again to ${place.title ?? place.address}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.recentRow,
        !last && { borderBottomColor: palette.border, borderBottomWidth: StyleSheet.hairlineWidth },
        { opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <View style={[styles.recentIcon, { backgroundColor: palette.raised }]}>
        <History size={18} color={palette.muted} strokeWidth={2.2} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.recentTitle, { color: palette.text }]} numberOfLines={1}>
          {place.title ?? shortPlace(place.address)}
        </Text>
        {place.subtitle ? (
          <Text style={[styles.recentSub, { color: palette.muted }]} numberOfLines={1}>
            {place.subtitle}
          </Text>
        ) : null}
      </View>
      <ChevronRight size={18} color={palette.faint} />
    </Pressable>
  );
}

function PromoCard({
  icon: Icon,
  title,
  body,
  badge,
  cta,
  featured,
  tone,
  onPress,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  badge?: string;
  cta?: string;
  featured?: boolean;
  tone?: "sun";
  onPress?: () => void;
}) {
  const palette = usePalette();
  const colors = promoColors(palette, featured, tone);
  const content = (
    <>
      <View pointerEvents="none" style={styles.promoWatermark}>
        <Icon size={120} color={colors.icon} strokeWidth={1.2} style={{ opacity: 0.12 }} />
      </View>
      <View style={styles.promoTop}>
        <View style={[styles.promoIcon, { backgroundColor: colors.iconBg }]}>
          <Icon size={21} color={colors.iconFg} strokeWidth={2.2} />
        </View>
        {badge ? (
          <View style={[styles.badge, { backgroundColor: colors.iconBg }]}>
            <Text style={[styles.badgeText, { color: colors.iconFg }]}>{badge}</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.promoTitle, { color: palette.text }]}>{title}</Text>
      <Text style={[styles.promoBody, { color: palette.muted }]}>{body}</Text>
      {cta ? (
        <View style={styles.promoCta}>
          <Text style={[styles.promoCtaText, { color: colors.icon }]}>{cta}</Text>
          <ArrowUpRight size={16} color={colors.icon} strokeWidth={2.4} />
        </View>
      ) : null}
    </>
  );
  const surface = [styles.promo, { backgroundColor: colors.bg, borderColor: colors.border }];
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={cta ?? title}
      onPress={onPress}
      style={({ pressed }) => [...surface, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      {content}
    </Pressable>
  ) : (
    <View style={surface}>{content}</View>
  );
}

function promoColors(palette: Palette, featured?: boolean, tone?: "sun") {
  if (tone === "sun") {
    return palette.dark
      ? {
          bg: "#1E1A10",
          border: "rgba(255,200,61,0.22)",
          icon: "#FFC83D",
          iconBg: "rgba(255,200,61,0.18)",
          iconFg: "#FFC83D",
        }
      : { bg: "#FFF6DD", border: "#F8E2A6", icon: "#A86500", iconBg: "#FFC83D", iconFg: "#3A2500" };
  }
  if (featured) {
    return palette.dark
      ? {
          bg: "#101B33",
          border: "rgba(43,108,240,0.3)",
          icon: "#7FA6FF",
          iconBg: palette.brand,
          iconFg: "#FFFFFF",
        }
      : {
          bg: "#E3ECFF",
          border: "#C5D7FB",
          icon: "#1D56D6",
          iconBg: palette.brand,
          iconFg: "#FFFFFF",
        };
  }
  return {
    bg: palette.card,
    border: palette.border,
    icon: palette.text,
    iconBg: palette.raised,
    iconFg: palette.text,
  };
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
          borderColor: palette.dark ? "rgba(43,108,240,0.32)" : "rgba(29,86,214,0.28)",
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
  content: { flexGrow: 1, paddingBottom: 36, paddingHorizontal: 22, paddingTop: 12 },
  header: { alignItems: "center", flexDirection: "row", gap: 14, marginBottom: 18 },
  pickup: { alignItems: "center", flex: 1, flexDirection: "row", gap: 12 },
  pickupIcon: {
    alignItems: "center",
    borderRadius: 16,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  pickupLabel: { fontFamily: FONT.extrabold, fontSize: 10, letterSpacing: 1.6 },
  pickupValueRow: { alignItems: "center", flexDirection: "row", gap: 4, marginTop: 2 },
  pickupValue: { flexShrink: 1, fontFamily: FONT.bold, fontSize: 14.5 },
  avatar: {
    alignItems: "center",
    borderRadius: 23,
    borderWidth: 2,
    height: 46,
    justifyContent: "center",
    overflow: "hidden",
    width: 46,
  },
  avatarText: { fontFamily: FONT.extrabold, fontSize: 17 },

  hero: {
    borderRadius: 30,
    elevation: 6,
    overflow: "hidden",
    padding: 22,
    paddingBottom: 20,
    shadowColor: RIDEY_BRAND.blueDeep,
    shadowOffset: { height: 14, width: 0 },
    shadowOpacity: 0.28,
    shadowRadius: 24,
  },
  heroRing: {
    borderColor: "rgba(255,255,255,0.12)",
    borderRadius: 999,
    borderWidth: 1.5,
    height: 240,
    position: "absolute",
    width: 240,
  },
  heroBuddy: { position: "absolute", right: 4, top: 20 },
  heroEyebrow: {
    color: "rgba(255,255,255,0.78)",
    fontFamily: FONT.extrabold,
    fontSize: 11,
    letterSpacing: 2,
  },
  heroTitle: {
    color: "#FFFFFF",
    fontFamily: FONT.extrabold,
    fontSize: 30,
    letterSpacing: -0.9,
    lineHeight: 36,
    marginTop: 8,
    maxWidth: "62%",
  },
  search: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    flexDirection: "row",
    gap: 10,
    marginTop: 22,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
  },
  searchText: { color: "#4B576C", flex: 1, fontFamily: FONT.semibold, fontSize: 15.5 },
  searchGo: {
    alignItems: "center",
    backgroundColor: RIDEY_BRAND.blue,
    borderRadius: 15,
    height: 42,
    justifyContent: "center",
    width: 42,
  },

  sectionTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 18,
    letterSpacing: -0.3,
    marginBottom: 12,
    marginTop: 26,
  },
  services: { flexDirection: "row", justifyContent: "space-between" },
  service: { alignItems: "center", width: "23%" },
  serviceIcon: {
    alignItems: "center",
    aspectRatio: 1,
    borderRadius: 22,
    justifyContent: "center",
    width: "100%",
  },
  serviceLabel: { fontFamily: FONT.bold, fontSize: 13.5, marginTop: 8 },
  serviceNote: { fontFamily: FONT.medium, fontSize: 11.5, marginTop: 1 },

  recentCard: { borderRadius: 22, borderWidth: 1, paddingHorizontal: 14 },
  suggestion: {
    alignItems: "center",
    borderRadius: 22,
    flexDirection: "row",
    gap: 12,
    marginTop: 22,
    padding: 14,
  },
  suggestionReason: { fontFamily: FONT.bold, fontSize: 12, marginBottom: 2 },
  savedChip: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  savedChipText: { fontFamily: FONT.semibold, fontSize: 13.5 },
  recentRow: { alignItems: "center", flexDirection: "row", gap: 12, paddingVertical: 13 },
  recentIcon: {
    alignItems: "center",
    borderRadius: 13,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  recentTitle: { fontFamily: FONT.bold, fontSize: 14.5 },
  recentSub: { fontFamily: FONT.medium, fontSize: 12.5, marginTop: 2 },

  promo: {
    borderRadius: 26,
    borderWidth: 1,
    minHeight: 190,
    overflow: "hidden",
    padding: 18,
    width: PROMO_WIDTH,
  },
  promoWatermark: { bottom: -26, position: "absolute", right: -18 },
  promoTop: { alignItems: "center", flexDirection: "row", gap: 8, marginBottom: 16 },
  promoIcon: {
    alignItems: "center",
    borderRadius: 14,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  badge: { borderRadius: 7, paddingHorizontal: 7, paddingVertical: 2 },
  badgeText: { fontFamily: FONT.extrabold, fontSize: 11, letterSpacing: 0.6 },
  promoTitle: { fontFamily: FONT.extrabold, fontSize: 17.5, letterSpacing: -0.3 },
  promoBody: { fontFamily: FONT.medium, fontSize: 13.5, lineHeight: 19, marginTop: 5 },
  promoCta: { alignItems: "center", flexDirection: "row", gap: 4, marginTop: 14 },
  promoCtaText: { fontFamily: FONT.extrabold, fontSize: 13.5 },

  active: {
    alignItems: "center",
    borderRadius: 24,
    borderWidth: 1,
    flexDirection: "row",
    gap: 14,
    marginTop: 16,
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

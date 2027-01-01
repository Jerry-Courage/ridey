import { useAuth } from "@clerk/clerk-expo";
import { router } from "expo-router";
import {
  ArrowLeft,
  ChevronRight,
  CircleAlert,
  FileText,
  MessageSquareQuote,
  Star,
} from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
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
import { StarRow } from "@/components/RateDriver";
import { ThemeChooser } from "@/components/ThemeChooser";
import { GradientFill } from "@/components/ui/GradientFill";
import { Callout, FONT, IconButton, usePalette, type Palette } from "@/components/ui/RideyUI";
import { RIDEY_BRAND } from "@/constants/theme";
import { VEHICLE_LOOK } from "@/constants/vehicles";
import { authenticatedFetchAPI } from "@/lib/fetch";

import type { VehicleType } from "@/lib/copilot";
import type { RatingSummary } from "@/lib/ratings";

type Profile = {
  firstName: string;
  lastName: string;
  photo: string | null;
  vehicle: {
    type: VehicleType;
    make?: string | null;
    model?: string | null;
    year?: number | null;
    color?: string | null;
    plate?: string | null;
  };
  trips: number;
  drivingSince: string | null;
  ratings: RatingSummary;
  recent: { stars: number; tags: string[]; comment: string; at: string }[];
};

const monthYear = (iso: string | null) => {
  if (!iso) return "—";
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString(undefined, { month: "short", year: "numeric" });
};

const dayMonth = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

/** A driver's own page: who they are, their car, and what riders think of them. */
export default function DriverProfile() {
  const { getToken } = useAuth();
  const palette = usePalette();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const enter = useRef(new Animated.Value(0)).current;

  const load = useCallback(async () => {
    try {
      const result = await authenticatedFetchAPI("/(api)/driver/profile", getToken, {
        method: "GET",
      });
      setProfile(result.data);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't load your profile.");
    } finally {
      setRefreshing(false);
    }
  }, [getToken]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!profile) return;
    Animated.spring(enter, {
      toValue: 1,
      damping: 18,
      stiffness: 160,
      useNativeDriver: true,
    }).start();
  }, [enter, profile]);

  const rise = {
    opacity: enter,
    transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
  };

  const ratings = profile?.ratings;
  const look = VEHICLE_LOOK[profile?.vehicle.type ?? "car"] ?? VEHICLE_LOOK.car;

  const vehicleName = profile
    ? [profile.vehicle.color, profile.vehicle.make, profile.vehicle.model].filter(Boolean).join(" ")
    : "";

  return (
    <View style={{ flex: 1, backgroundColor: palette.canvas }}>
      <SafeAreaView edges={["top"]} style={{ backgroundColor: palette.canvas }}>
        <View style={styles.topBar}>
          <IconButton icon={ArrowLeft} label="Go back" onPress={() => router.back()} />
          <Text style={[styles.topTitle, { color: palette.text }]}>Your profile</Text>
          <View style={{ width: 42 }} />
        </View>
      </SafeAreaView>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
            tintColor={palette.brand}
            colors={[palette.brand]}
          />
        }
      >
        <View style={styles.body}>
          <View
            style={[
              styles.identity,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <View style={styles.band}>
              <GradientFill
                id="driver-band"
                from={RIDEY_BRAND.blueLight}
                to={RIDEY_BRAND.blueDeep}
              />
              <View pointerEvents="none" style={[styles.ring, { right: -50, top: -70 }]} />
              <View pointerEvents="none" style={[styles.ring, { left: -80, top: 10 }]} />
            </View>
            {profile ? (
              <>
                <View
                  style={[
                    styles.avatar,
                    { backgroundColor: palette.tone.brand.bg, borderColor: palette.card },
                  ]}
                >
                  {profile.photo ? (
                    <Image source={{ uri: profile.photo }} style={StyleSheet.absoluteFill} />
                  ) : (
                    <Text style={[styles.avatarText, { color: palette.brandText }]}>
                      {profile.firstName?.[0]?.toUpperCase() ?? "D"}
                    </Text>
                  )}
                </View>
                <Text style={[styles.name, { color: palette.text }]}>
                  {[profile.firstName, profile.lastName].filter(Boolean).join(" ")}
                </Text>
                <View style={styles.vehicleLine}>
                  <look.icon size={15} color={palette.muted} strokeWidth={2.3} />
                  <Text style={[styles.vehicleText, { color: palette.muted }]} numberOfLines={1}>
                    {vehicleName || `Ridey ${look.label}`}
                  </Text>
                </View>
                {profile.vehicle.plate ? (
                  <View style={styles.plate}>
                    <Text style={styles.plateText}>{profile.vehicle.plate}</Text>
                  </View>
                ) : null}

                <View style={[styles.statRow, { backgroundColor: palette.raised }]}>
                  <ProfileStat
                    palette={palette}
                    value={ratings?.average != null ? ratings.average.toFixed(2) : "New"}
                    label={
                      ratings?.count
                        ? `${ratings.count} rating${ratings.count === 1 ? "" : "s"}`
                        : "No ratings yet"
                    }
                    star={ratings?.average != null}
                  />
                  <View style={[styles.statDivider, { backgroundColor: palette.border }]} />
                  <ProfileStat
                    palette={palette}
                    value={String(profile.trips)}
                    label={profile.trips === 1 ? "Trip" : "Trips"}
                  />
                  <View style={[styles.statDivider, { backgroundColor: palette.border }]} />
                  <ProfileStat
                    palette={palette}
                    value={monthYear(profile.drivingSince)}
                    label="Driving since"
                  />
                </View>
              </>
            ) : (
              <View style={styles.identityLoading}>
                {error ? null : <ActivityIndicator color={palette.brand} />}
              </View>
            )}
          </View>
          {error ? (
            <Callout tone="danger" icon={CircleAlert} style={{ marginTop: 16 }}>
              {error}
            </Callout>
          ) : null}

          {profile && ratings ? (
            <Animated.View style={rise}>
              {ratings.count ? (
                <>
                  <Text style={[styles.section, { color: palette.text }]}>Your rating</Text>
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: palette.card, borderColor: palette.border },
                    ]}
                  >
                    <View style={styles.ratingTop}>
                      <Text style={[styles.bigRating, { color: palette.text }]}>
                        {ratings.average?.toFixed(1)}
                      </Text>
                      <View>
                        <StarRow value={ratings.average ?? 0} size={18} />
                        <Text style={[styles.muted, { color: palette.muted }]}>
                          from {ratings.count} rider{ratings.count === 1 ? "" : "s"}
                        </Text>
                      </View>
                    </View>
                    {[5, 4, 3, 2, 1].map((stars) => {
                      const count = ratings.breakdown[stars - 1];
                      const share = ratings.count ? count / ratings.count : 0;
                      return (
                        <View key={stars} style={styles.barRow}>
                          <Text style={[styles.barLabel, { color: palette.muted }]}>{stars}</Text>
                          <Star size={12} color={RIDEY_BRAND.sun} fill={RIDEY_BRAND.sun} />
                          <View style={[styles.barTrack, { backgroundColor: palette.raised }]}>
                            <View
                              style={[
                                styles.barFill,
                                {
                                  backgroundColor:
                                    stars >= 4
                                      ? palette.brand
                                      : stars === 3
                                        ? RIDEY_BRAND.sun
                                        : palette.tone.danger.fg,
                                  width: `${Math.max(share * 100, count ? 4 : 0)}%`,
                                },
                              ]}
                            />
                          </View>
                          <Text style={[styles.barCount, { color: palette.muted }]}>{count}</Text>
                        </View>
                      );
                    })}
                  </View>

                  {ratings.praise.length ? (
                    <>
                      <Text style={[styles.section, { color: palette.text }]}>
                        What riders love
                      </Text>
                      <View style={styles.chips}>
                        {ratings.praise.map(({ tag, count }) => (
                          <View
                            key={tag}
                            style={[styles.chip, { backgroundColor: palette.tone.brand.bg }]}
                          >
                            <Text style={[styles.chipText, { color: palette.brandText }]}>
                              {tag}
                            </Text>
                            <View style={[styles.chipCount, { backgroundColor: palette.brand }]}>
                              <Text style={styles.chipCountText}>{count}</Text>
                            </View>
                          </View>
                        ))}
                      </View>
                    </>
                  ) : null}

                  {profile.recent.length ? (
                    <>
                      <Text style={[styles.section, { color: palette.text }]}>Recent feedback</Text>
                      <View style={{ gap: 10 }}>
                        {profile.recent.map((item, index) => (
                          <View
                            key={`${item.at}-${index}`}
                            style={[
                              styles.card,
                              { backgroundColor: palette.card, borderColor: palette.border },
                            ]}
                          >
                            <View style={styles.feedbackTop}>
                              <StarRow value={item.stars} size={14} />
                              <Text style={[styles.muted, { color: palette.faint }]}>
                                {dayMonth(item.at)}
                              </Text>
                            </View>
                            {item.comment ? (
                              <View style={styles.quoteRow}>
                                <MessageSquareQuote
                                  size={16}
                                  color={palette.faint}
                                  strokeWidth={2.2}
                                />
                                <Text style={[styles.quote, { color: palette.text }]}>
                                  {item.comment}
                                </Text>
                              </View>
                            ) : null}
                            {item.tags.length ? (
                              <Text style={[styles.muted, { color: palette.muted, marginTop: 8 }]}>
                                {item.tags.join(" · ")}
                              </Text>
                            ) : null}
                          </View>
                        ))}
                      </View>
                    </>
                  ) : null}
                </>
              ) : (
                <View
                  style={[
                    styles.empty,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <RideyBuddy width={84} />
                  <Text style={[styles.emptyTitle, { color: palette.text }]}>No ratings yet</Text>
                  <Text style={[styles.emptyBody, { color: palette.muted }]}>
                    After each trip, riders can rate you. Their stars and kind words will show up
                    here.
                  </Text>
                </View>
              )}

              <Text style={[styles.section, { color: palette.text }]}>Account</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push("/(root)/driver-application")}
                style={({ pressed }) => [
                  styles.card,
                  styles.linkRow,
                  {
                    backgroundColor: palette.card,
                    borderColor: palette.border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <View style={[styles.linkIcon, { backgroundColor: palette.tone.brand.bg }]}>
                  <FileText size={18} color={palette.brandText} strokeWidth={2.2} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.linkTitle, { color: palette.text }]}>
                    Application and documents
                  </Text>
                  <Text style={[styles.muted, { color: palette.muted }]}>
                    Licence, vehicle papers and renewals
                  </Text>
                </View>
                <ChevronRight size={18} color={palette.faint} />
              </Pressable>

              <Text style={[styles.section, { color: palette.text }]}>Appearance</Text>
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.card, borderColor: palette.border, padding: 8 },
                ]}
              >
                <ThemeChooser />
              </View>
            </Animated.View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

function ProfileStat({
  value,
  label,
  star,
  palette,
}: {
  value: string;
  label: string;
  star?: boolean;
  palette: Palette;
}) {
  return (
    <View style={styles.stat}>
      <View style={{ alignItems: "center", flexDirection: "row", gap: 4 }}>
        <Text style={[styles.statValue, { color: palette.text }]} numberOfLines={1}>
          {value}
        </Text>
        {star ? <Star size={15} color={RIDEY_BRAND.sun} fill={RIDEY_BRAND.sun} /> : null}
      </View>
      <Text style={[styles.statLabel, { color: palette.muted }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: 8,
    paddingHorizontal: 20,
    paddingTop: 6,
  },
  topTitle: { fontFamily: FONT.extrabold, fontSize: 17, letterSpacing: -0.2 },
  identity: {
    alignItems: "center",
    borderRadius: 28,
    borderWidth: 1,
    marginTop: 8,
    overflow: "hidden",
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  band: { height: 86, left: 0, overflow: "hidden", position: "absolute", right: 0, top: 0 },
  ring: {
    borderColor: "rgba(255,255,255,0.16)",
    borderRadius: 999,
    borderWidth: 1.5,
    height: 170,
    position: "absolute",
    width: 170,
  },
  identityLoading: { alignItems: "center", height: 200, justifyContent: "center" },
  avatar: {
    alignItems: "center",
    borderRadius: 48,
    borderWidth: 4,
    height: 96,
    justifyContent: "center",
    marginTop: 38,
    overflow: "hidden",
    width: 96,
  },
  avatarText: { fontFamily: FONT.extrabold, fontSize: 38 },
  name: {
    fontFamily: FONT.extrabold,
    fontSize: 24,
    letterSpacing: -0.6,
    marginTop: 10,
    textAlign: "center",
  },
  vehicleLine: { alignItems: "center", flexDirection: "row", gap: 6, marginTop: 4 },
  vehicleText: { flexShrink: 1, fontFamily: FONT.semibold, fontSize: 14 },
  plate: {
    backgroundColor: RIDEY_BRAND.sunLight,
    borderColor: RIDEY_BRAND.sun,
    borderRadius: 8,
    borderWidth: 1.5,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  plateText: {
    color: RIDEY_BRAND.navy,
    fontFamily: FONT.extrabold,
    fontSize: 13.5,
    letterSpacing: 1.2,
  },
  statRow: {
    alignItems: "center",
    alignSelf: "stretch",
    borderRadius: 20,
    flexDirection: "row",
    marginTop: 18,
    paddingVertical: 14,
  },
  statDivider: { height: 30, width: 1 },
  stat: { alignItems: "center", flex: 1, paddingHorizontal: 6 },
  statValue: { fontFamily: FONT.extrabold, fontSize: 18 },
  statLabel: { fontFamily: FONT.semibold, fontSize: 11.5, marginTop: 2 },
  body: { paddingHorizontal: 20 },
  section: {
    fontFamily: FONT.extrabold,
    fontSize: 18,
    letterSpacing: -0.3,
    marginBottom: 12,
    marginTop: 26,
  },
  card: { borderRadius: 22, borderWidth: 1, padding: 16 },
  ratingTop: { alignItems: "center", flexDirection: "row", gap: 14, marginBottom: 12 },
  bigRating: { fontFamily: FONT.extrabold, fontSize: 44, letterSpacing: -1.5 },
  muted: { fontFamily: FONT.medium, fontSize: 12.5, marginTop: 2 },
  barRow: { alignItems: "center", flexDirection: "row", gap: 6, marginTop: 7 },
  barLabel: { fontFamily: FONT.bold, fontSize: 12.5, textAlign: "right", width: 10 },
  barTrack: { borderRadius: 4, flex: 1, height: 8, overflow: "hidden" },
  barFill: { borderRadius: 4, height: 8 },
  barCount: { fontFamily: FONT.semibold, fontSize: 12, textAlign: "right", width: 26 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    alignItems: "center",
    borderRadius: 999,
    flexDirection: "row",
    gap: 8,
    paddingLeft: 13,
    paddingRight: 5,
    paddingVertical: 5,
  },
  chipText: { fontFamily: FONT.bold, fontSize: 13 },
  chipCount: {
    alignItems: "center",
    borderRadius: 10,
    height: 22,
    justifyContent: "center",
    minWidth: 22,
    paddingHorizontal: 6,
  },
  chipCountText: { color: "#FFFFFF", fontFamily: FONT.extrabold, fontSize: 11.5 },
  feedbackTop: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  quoteRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  quote: { flex: 1, fontFamily: FONT.medium, fontSize: 14.5, lineHeight: 21 },
  empty: { alignItems: "center", borderRadius: 24, borderWidth: 1, marginTop: 22, padding: 22 },
  emptyTitle: { fontFamily: FONT.extrabold, fontSize: 18, marginTop: 10 },
  emptyBody: {
    fontFamily: FONT.medium,
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 4,
    textAlign: "center",
  },
  linkRow: { alignItems: "center", flexDirection: "row", gap: 12 },
  linkIcon: {
    alignItems: "center",
    borderRadius: 14,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  linkTitle: { fontFamily: FONT.bold, fontSize: 15 },
});

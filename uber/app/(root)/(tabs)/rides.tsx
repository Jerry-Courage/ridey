import { useAuth, useUser } from "@clerk/clerk-expo";
import { router, useFocusEffect } from "expo-router";
import {
  CarFront,
  ChevronRight,
  CloudOff,
  RefreshCw,
  Sparkles,
  SteeringWheel,
} from "lucide-react-native";
import { type ReactNode, useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Badge, Button, FONT, usePalette } from "@/components/ui/RideyUI";
import { formatMoney, shortPlace } from "@/lib/copilot";
import { useFetch } from "@/lib/fetch";
import {
  TRIP_FILTERS,
  groupTripsByDay,
  isActiveTrip,
  matchesTripFilter,
  timeOfDay,
  tripStatus,
  tripSummary,
  type TripFilter,
} from "@/lib/trips";
import { Ride } from "@/types/type";

export default function Rides() {
  const { getToken, userId } = useAuth();
  const { user } = useUser();
  const palette = usePalette();
  const [filter, setFilter] = useState<TripFilter>("all");
  const {
    data: rides,
    loading,
    error,
    refetch,
  } = useFetch<Ride[]>(user?.id ? "/(api)/ride" : "", undefined, getToken);
  const hasFocused = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (hasFocused.current) void refetch();
      hasFocused.current = true;
    }, [refetch]),
  );

  const all = useMemo(() => (Array.isArray(rides) ? rides : []), [rides]);
  const active = all.filter(isActiveTrip);
  const history = all.filter((ride) => !isActiveTrip(ride));
  const sections = useMemo(
    () => groupTripsByDay(history.filter((ride) => matchesTripFilter(ride, filter))),
    [history, filter],
  );
  const summary = useMemo(() => tripSummary(all, userId), [all, userId]);
  const counts = useMemo(() => {
    const result = {} as Record<TripFilter, number>;
    for (const item of TRIP_FILTERS)
      result[item.id] = history.filter((ride) => matchesTripFilter(ride, item.id)).length;
    return result;
  }, [history]);

  const openRide = (ride: Ride) => {
    if (!ride.ride_id) return;
    const mode = ride.user_id && ride.user_id !== userId ? "driver" : "rider";
    router.push({
      pathname: "/(root)/ride-status",
      params: { rideId: String(ride.ride_id), mode },
    });
  };

  const header = (
    <View>
      <Text style={[styles.title, { color: palette.text }]}>Your trips</Text>
      <Text style={[styles.subtitle, { color: palette.muted }]}>
        {all.length
          ? `${all.length} ${all.length === 1 ? "trip" : "trips"} so far`
          : "Every ride, in one place"}
      </Text>

      {all.length ? (
        <View style={styles.stats}>
          <Stat label="Completed" value={String(summary.trips)} />
          <Stat
            label="Spent"
            value={summary.spent ? formatMoney(summary.spent.amount, summary.spent.currency) : "—"}
          />
          <Stat
            label="To settle"
            value={String(summary.toSettle)}
            highlight={summary.toSettle > 0}
            onPress={summary.toSettle ? () => setFilter("to_settle") : undefined}
          />
        </View>
      ) : null}

      {active.map((ride) => (
        <Pressable
          key={ride.ride_id ?? ride.created_at}
          accessibilityRole="button"
          onPress={() => openRide(ride)}
          style={({ pressed }) => [
            styles.active,
            { backgroundColor: palette.text, opacity: pressed ? 0.9 : 1 },
          ]}
        >
          <View style={[styles.activeDot, { backgroundColor: palette.brand }]} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.activeLabel, { color: palette.brand }]}>
              {tripStatus(ride).label}
            </Text>
            <Text style={[styles.activeTitle, { color: palette.canvas }]} numberOfLines={1}>
              To {shortPlace(ride.destination_address)}
            </Text>
          </View>
          <View style={[styles.activeCta, { backgroundColor: palette.brand }]}>
            <Text style={[styles.activeCtaText, { color: palette.onBrand }]}>Track</Text>
          </View>
        </Pressable>
      ))}

      {history.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -20, marginTop: 20 }}
          contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}
        >
          {TRIP_FILTERS.map((item) => {
            const selected = item.id === filter;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setFilter(item.id)}
                style={[
                  styles.filter,
                  {
                    backgroundColor: selected ? palette.text : palette.card,
                    borderColor: selected ? palette.text : palette.border,
                  },
                ]}
              >
                <Text
                  style={[styles.filterText, { color: selected ? palette.canvas : palette.text }]}
                >
                  {item.label}
                </Text>
                {item.id !== "all" && counts[item.id] ? (
                  <Text
                    style={[
                      styles.filterCount,
                      { color: selected ? palette.canvas : palette.faint },
                    ]}
                  >
                    {counts[item.id]}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.canvas }} edges={["top"]}>
      <SectionList
        sections={sections}
        keyExtractor={(item, index) => `${item.ride_id ?? item.created_at}-${index}`}
        ListHeaderComponent={header}
        contentContainerStyle={styles.content}
        stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={loading && !!rides}
            onRefresh={() => void refetch()}
            tintColor={palette.brand}
            colors={[palette.brand]}
          />
        }
        renderSectionHeader={({ section }) => (
          <Text style={[styles.sectionHeader, { color: palette.faint }]}>
            {section.title.toUpperCase()}
          </Text>
        )}
        renderItem={({ item, index, section }) => (
          <TripRow
            ride={item}
            asDriver={!!item.user_id && item.user_id !== userId}
            first={index === 0}
            last={index === section.data.length - 1}
            onPress={() => openRide(item)}
          />
        )}
        ListEmptyComponent={
          loading && !rides ? (
            <ActivityIndicator color={palette.brand} style={{ marginTop: 48 }} />
          ) : error ? (
            <Empty
              icon={CloudOff}
              title="Trips aren't loading"
              body="Check your connection and try again."
              action={
                <Button
                  label="Try again"
                  icon={RefreshCw}
                  variant="secondary"
                  onPress={() => void refetch()}
                />
              }
            />
          ) : history.length ? (
            <Empty
              icon={CarFront}
              title={`No ${TRIP_FILTERS.find((item) => item.id === filter)?.label.toLowerCase()} trips`}
              body="Try another filter to see the rest of your trips."
            />
          ) : (
            <Empty
              icon={Sparkles}
              title="Your first ride is a message away"
              body="Tell Copilot where you're going and it'll set the trip up for you."
              action={
                <Button
                  label="Plan a ride with Copilot"
                  icon={Sparkles}
                  onPress={() =>
                    router.push({
                      pathname: "/(root)/(tabs)/chat",
                      params: { focus: "1", t: String(Date.now()) },
                    })
                  }
                />
              }
            />
          )
        }
      />
    </SafeAreaView>
  );
}

function Stat({
  label,
  value,
  highlight,
  onPress,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  onPress?: () => void;
}) {
  const palette = usePalette();
  return (
    <Pressable
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      onPress={onPress}
      style={[
        styles.stat,
        {
          backgroundColor: highlight ? palette.tone.warning.bg : palette.card,
          borderColor: highlight ? "transparent" : palette.border,
        },
      ]}
    >
      <Text
        style={[styles.statLabel, { color: highlight ? palette.tone.warning.fg : palette.muted }]}
      >
        {label}
      </Text>
      <Text
        style={[styles.statValue, { color: highlight ? palette.tone.warning.fg : palette.text }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
    </Pressable>
  );
}

function TripRow({
  ride,
  asDriver,
  first,
  last,
  onPress,
}: {
  ride: Ride;
  asDriver: boolean;
  first: boolean;
  last: boolean;
  onPress: () => void;
}) {
  const palette = usePalette();
  const status = tripStatus(ride);
  const fare = Number(ride.fare_price);
  const Icon = asDriver ? SteeringWheel : CarFront;
  const muted = ride.status === "cancelled" || ride.status === "expired";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Trip to ${shortPlace(ride.destination_address)}, ${status.label}`}
      disabled={!ride.ride_id}
      onPress={onPress}
      style={({ pressed }) => [
        styles.trip,
        {
          backgroundColor: palette.card,
          borderColor: palette.border,
          borderTopLeftRadius: first ? 20 : 0,
          borderTopRightRadius: first ? 20 : 0,
          borderBottomLeftRadius: last ? 20 : 0,
          borderBottomRightRadius: last ? 20 : 0,
          borderTopWidth: first ? 1 : 0,
          opacity: pressed ? 0.75 : 1,
        },
      ]}
    >
      <View style={[styles.tripIcon, { backgroundColor: palette.raised }]}>
        <Icon size={18} color={muted ? palette.faint : palette.text} strokeWidth={2.1} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          style={[styles.tripTitle, { color: muted ? palette.muted : palette.text }]}
          numberOfLines={1}
        >
          {shortPlace(ride.destination_address)}
        </Text>
        <Text style={[styles.tripMeta, { color: palette.muted }]} numberOfLines={1}>
          {[
            timeOfDay(ride.created_at),
            `from ${shortPlace(ride.origin_address)}`,
            asDriver ? "as driver" : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
        {status.tone !== "success" ? (
          <View style={{ marginTop: 7 }}>
            <Badge label={status.label} tone={status.tone} dot />
          </View>
        ) : null}
      </View>
      <View style={{ alignItems: "flex-end", gap: 4 }}>
        <Text
          style={[
            styles.tripFare,
            {
              color: muted ? palette.faint : palette.text,
              textDecorationLine: muted ? "line-through" : "none",
            },
          ]}
        >
          {Number.isFinite(fare) ? formatMoney(fare, ride.currency_code) : "—"}
        </Text>
        <ChevronRight size={16} color={palette.faint} />
      </View>
    </Pressable>
  );
}

function Empty({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: typeof CarFront;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  const palette = usePalette();
  return (
    <View style={[styles.empty, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <View style={[styles.emptyIcon, { backgroundColor: palette.tone.brand.bg }]}>
        <Icon size={24} color={palette.brandText} strokeWidth={2.1} />
      </View>
      <Text style={[styles.emptyTitle, { color: palette.text }]}>{title}</Text>
      <Text style={[styles.emptyBody, { color: palette.muted }]}>{body}</Text>
      {action ? <View style={{ alignSelf: "stretch", marginTop: 18 }}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: 32, paddingHorizontal: 20, paddingTop: 12 },
  title: { fontFamily: FONT.extrabold, fontSize: 30, letterSpacing: -0.9 },
  subtitle: { fontFamily: FONT.medium, fontSize: 15, marginTop: 4 },
  stats: { flexDirection: "row", gap: 8, marginTop: 20 },
  stat: { borderRadius: 18, borderWidth: 1, flex: 1, paddingHorizontal: 12, paddingVertical: 12 },
  statLabel: { fontFamily: FONT.semibold, fontSize: 12 },
  statValue: { fontFamily: FONT.extrabold, fontSize: 18, letterSpacing: -0.3, marginTop: 4 },
  active: {
    alignItems: "center",
    borderRadius: 20,
    flexDirection: "row",
    gap: 14,
    marginTop: 14,
    padding: 16,
  },
  activeDot: { borderRadius: 5, height: 10, width: 10 },
  activeLabel: { fontFamily: FONT.extrabold, fontSize: 12 },
  activeTitle: { fontFamily: FONT.bold, fontSize: 16, marginTop: 2 },
  activeCta: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9 },
  activeCtaText: { fontFamily: FONT.extrabold, fontSize: 13 },
  filter: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    height: 38,
    paddingHorizontal: 15,
  },
  filterText: { fontFamily: FONT.bold, fontSize: 13.5 },
  filterCount: { fontFamily: FONT.bold, fontSize: 12.5 },
  sectionHeader: {
    fontFamily: FONT.extrabold,
    fontSize: 11,
    letterSpacing: 1.3,
    marginBottom: 8,
    marginTop: 24,
  },
  trip: {
    alignItems: "center",
    borderBottomWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  tripIcon: {
    alignItems: "center",
    borderRadius: 13,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  tripTitle: { fontFamily: FONT.bold, fontSize: 15.5 },
  tripMeta: { fontFamily: FONT.medium, fontSize: 12.5, marginTop: 2 },
  tripFare: { fontFamily: FONT.extrabold, fontSize: 15 },
  empty: { alignItems: "center", borderRadius: 24, borderWidth: 1, marginTop: 24, padding: 28 },
  emptyIcon: {
    alignItems: "center",
    borderRadius: 20,
    height: 56,
    justifyContent: "center",
    width: 56,
  },
  emptyTitle: { fontFamily: FONT.extrabold, fontSize: 17, marginTop: 16, textAlign: "center" },
  emptyBody: {
    fontFamily: FONT.medium,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
    textAlign: "center",
  },
});

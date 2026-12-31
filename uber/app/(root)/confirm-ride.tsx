import { useAuth } from "@clerk/clerk-expo";
import { router, useLocalSearchParams } from "expo-router";
import {
  ArrowLeft,
  Banknote,
  CalendarClock,
  Check,
  CircleHelp,
  Clock3,
  Dog,
  Landmark,
  Lightbulb,
  Luggage,
  Repeat,
  Route,
  VolumeX,
  Zap,
  type LucideIcon,
} from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import RideRouteMap from "@/components/RideRouteMap";
import { Button, FONT, usePalette } from "@/components/ui/RideyUI";
import { VEHICLE_LOOK, VEHICLE_ORDER, vehicleColors } from "@/constants/vehicles";
import {
  explainFare,
  fareFor,
  formatDistance,
  formatDuration,
  formatMoney,
  quoteFromParams,
  shortPlace,
  type Quote,
  type VehicleType,
} from "@/lib/copilot";
import { ApiError, authenticatedFetchAPI } from "@/lib/fetch";
import { requestQuote } from "@/lib/places";
import { priceTips } from "@/lib/price-tips";
import { isLive } from "@/lib/ride-flow";
import {
  REPEAT_LABELS,
  clockLabel,
  dayOptions,
  describeWhen,
  timeOptions,
  type Repeat as RepeatOption,
} from "@/lib/schedule";
import { useLocationStore, useRideAiStore } from "@/store";

const VEHICLES = VEHICLE_ORDER.map((id) => ({
  id,
  title: VEHICLE_LOOK[id].label,
  detail: VEHICLE_LOOK[id].detail,
  Icon: VEHICLE_LOOK[id].icon,
}));

type NearbyDriver = { vehicle_type?: string | null };

/** Clears the ordering screens so Back from the trip goes Home, not to old forms. */
function openTrip(rideId: number) {
  router.dismissTo("/(root)/(tabs)/home");
  router.push({
    pathname: "/(root)/ride-status",
    params: { rideId: String(rideId), mode: "rider" },
  });
}

export default function ConfirmRide() {
  const { getToken } = useAuth();
  const palette = usePalette();
  const params = useLocalSearchParams<{
    quoteId?: string;
    fare?: string;
    currency?: string;
    distance?: string;
    duration?: string;
    /** JSON with per-vehicle fares, busy pricing and booking fee. */
    pricing?: string;
    /** Optional pre-selection, e.g. from Ride Copilot. */
    vehicle?: string;
    /** Note for the driver that Ride Copilot picked up from the chat. */
    pickupNote?: string;
    /** A time to book ahead for (ISO), e.g. "tomorrow at 7am" from Copilot. */
    when?: string;
  }>();
  const {
    userAddress,
    userLatitude,
    userLongitude,
    destinationAddress,
    destinationLatitude,
    destinationLongitude,
  } = useLocationStore();
  const preferences = useRideAiStore((state) => state.preferences);
  const updatePreferences = useRideAiStore((state) => state.updatePreferences);
  const { height } = useWindowDimensions();
  const rise = useRef(new Animated.Value(40)).current;
  // Ride options slide in one after another once the sheet is up.
  const cards = useRef(VEHICLES.map(() => new Animated.Value(0))).current;

  const [quote, setQuote] = useState<Quote | null>(() => quoteFromParams(params));
  const [selected, setSelected] = useState<VehicleType>(
    VEHICLES.some((vehicle) => vehicle.id === params.vehicle)
      ? (params.vehicle as VehicleType)
      : "car",
  );
  const [nearby, setNearby] = useState<Record<VehicleType, number> | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [activeRideId, setActiveRideId] = useState<number | null>(null);
  const [pickupNote, setPickupNote] = useState(() =>
    typeof params.pickupNote === "string" ? params.pickupNote.slice(0, 160) : "",
  );
  // Ride now, or book ahead (optionally repeating).
  const [later, setLater] = useState<Date | null>(() => {
    const at = params.when ? new Date(String(params.when)) : null;
    return at && at.getTime() > Date.now() ? at : null;
  });
  const [repeat, setRepeat] = useState<RepeatOption>("none");
  const [spot, setSpot] = useState<{ name: string; meters: number } | null>(null);

  const validRoute =
    userLatitude != null &&
    userLongitude != null &&
    destinationLatitude != null &&
    destinationLongitude != null;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(rise, {
        toValue: 0,
        damping: 22,
        stiffness: 170,
        useNativeDriver: true,
      }),
      Animated.stagger(
        80,
        cards.map((value) =>
          Animated.spring(value, {
            toValue: 1,
            delay: 120,
            damping: 16,
            stiffness: 180,
            useNativeDriver: true,
          }),
        ),
      ),
    ]).start();
  }, [cards, rise]);

  // How many drivers of each type are nearby, so riders don't wait on a type nobody drives.
  useEffect(() => {
    if (userLatitude == null || userLongitude == null) return;
    let cancelled = false;
    authenticatedFetchAPI(
      `/(api)/driver?latitude=${encodeURIComponent(userLatitude)}&longitude=${encodeURIComponent(userLongitude)}`,
      getToken,
      { method: "GET" },
    )
      .then((result: { data?: NearbyDriver[] }) => {
        if (cancelled || !Array.isArray(result.data)) return;
        const counts: Record<VehicleType, number> = { car: 0, bike: 0, keke: 0 };
        for (const driver of result.data) {
          const type = (driver.vehicle_type ?? "car") as VehicleType;
          if (type in counts) counts[type] += 1;
        }
        setNearby(counts);
      })
      .catch(() => {
        /* Availability is a hint; booking still works without it. */
      });
    return () => {
      cancelled = true;
    };
  }, [getToken, userLatitude, userLongitude]);

  // Pickup spot helper: an easy-to-find landmark near the pickup.
  useEffect(() => {
    if (userLatitude == null || userLongitude == null) return;
    let cancelled = false;
    authenticatedFetchAPI("/(api)/places/pickup-spot", getToken, {
      method: "POST",
      body: JSON.stringify({ latitude: userLatitude, longitude: userLongitude }),
    })
      .then((result: { data?: { name?: string; meters?: number } | null }) => {
        if (!cancelled && result.data?.name)
          setSpot({ name: result.data.name, meters: Number(result.data.meters) || 0 });
      })
      .catch(() => {
        /* Only a suggestion. */
      });
    return () => {
      cancelled = true;
    };
  }, [getToken, userLatitude, userLongitude]);

  const pickup = useMemo(
    () =>
      userLatitude != null && userLongitude != null
        ? { latitude: userLatitude, longitude: userLongitude, address: userAddress ?? "Pickup" }
        : null,
    [userAddress, userLatitude, userLongitude],
  );
  const destination = useMemo(
    () =>
      destinationLatitude != null && destinationLongitude != null
        ? {
            latitude: destinationLatitude,
            longitude: destinationLongitude,
            address: destinationAddress ?? "Destination",
          }
        : null,
    [destinationAddress, destinationLatitude, destinationLongitude],
  );

  const createRide = async (quoteId: string) =>
    authenticatedFetchAPI("/(api)/ride/create", getToken, {
      method: "POST",
      body: JSON.stringify({
        quoteId,
        vehicleType: selected,
        preferences,
        pickupNote: pickupNote.trim() || undefined,
        ...(later ? { scheduledFor: later.toISOString(), repeat } : {}),
      }),
    });

  const requestRide = async () => {
    if (busy || !pickup || !destination) return;
    setBusy(true);
    setError("");
    setNotice("");
    setActiveRideId(null);
    try {
      let current = quote;
      if (!current) {
        current = await requestQuote(getToken, pickup, destination, quote?.stops ?? []);
        setQuote(current);
      }
      let result;
      try {
        result = await createRide(current.id);
      } catch (caught) {
        // Fares are held for 5 minutes. Re-price once; if the fare moved, let the rider see it first.
        if (!(caught instanceof ApiError) || caught.status !== 409 || caught.code) throw caught;
        const fresh = await requestQuote(getToken, pickup, destination, current.stops ?? []);
        setQuote(fresh);
        if (!later && Math.abs(fareFor(fresh, selected) - fareFor(current, selected)) >= 0.01) {
          setNotice(
            `The fare was updated to ${formatMoney(fareFor(fresh, selected), fresh.currency)}. Tap request to book at the new price.`,
          );
          return;
        }
        result = await createRide(fresh.id);
      }
      openTrip(result.data.ride_id);
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === "ACTIVE_RIDE_EXISTS") {
        setError("You already have a ride in progress.");
        const rides = await authenticatedFetchAPI("/(api)/ride", getToken, { method: "GET" }).catch(
          () => null,
        );
        const live = (rides?.data as { ride_id: number; status: string }[] | undefined)?.find(
          (ride) => isLive(ride.status),
        );
        if (live) setActiveRideId(live.ride_id);
        return;
      }
      setError(
        caught instanceof Error ? caught.message : "Could not request this ride. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  if (!validRoute || !pickup || !destination) {
    return (
      <SafeAreaView style={[styles.missing, { backgroundColor: palette.canvas }]}>
        <Text style={[styles.missingText, { color: palette.text }]}>
          Your route details are missing.
        </Text>
        <Button
          label="Choose a destination"
          onPress={() => router.replace("/(root)/find-ride")}
          style={{ marginTop: 18 }}
        />
      </SafeAreaView>
    );
  }

  const vehicle = VEHICLES.find((item) => item.id === selected)!;
  const cheapest = quote
    ? VEHICLES.reduce((best, item) =>
        fareFor(quote, item.id) < fareFor(quote, best.id) ? item : best,
      ).id
    : null;
  const fareLabel = quote ? formatMoney(fareFor(quote, selected), quote.currency) : "—";
  const surge = quote?.surge?.[selected] ?? 1;
  const pricingNote = quote
    ? [
        surge > 1
          ? `High demand right now: ${vehicle.title.toLowerCase()} prices are ×${surge.toFixed(1)}`
          : "",
        quote.rush ? "Peak-hour pricing applies" : "",
        quote.bookingFee
          ? `Includes a ${formatMoney(quote.bookingFee, quote.currency)} booking fee`
          : "",
      ].filter(Boolean)
    : [];
  // Busy-time tips don't apply to booked rides, which are priced for their own time.
  const tip = quote
    ? priceTips(quote, selected, {
        bags: preferences.bags,
        pet: preferences.petFriendly,
      }).find((item) => !later || item.kind === "cheaper")
    : undefined;
  const stops = quote?.stops ?? [];
  const days = dayOptions();
  const laterDay = later
    ? (days.find((day) => day.date.toDateString() === later.toDateString()) ?? days[0])
    : days[0];
  const slots = timeOptions(laterDay.date);
  const pickLater = (day: Date) => {
    const options = timeOptions(day);
    // Keep the same time of day when switching days, if it's available.
    const same = later
      ? options.find(
          (slot) =>
            slot.getHours() === later.getHours() && slot.getMinutes() === later.getMinutes(),
        )
      : undefined;
    setLater(same ?? options[0] ?? null);
  };
  const toggles: {
    key: "quiet" | "petFriendly" | "luggageAssist";
    label: string;
    Icon: LucideIcon;
  }[] = [
    { key: "quiet", label: "Quiet ride", Icon: VolumeX },
    { key: "luggageAssist", label: "Luggage", Icon: Luggage },
    { key: "petFriendly", label: "Pet", Icon: Dog },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: palette.canvas }}>
      <View style={{ height: height * 0.42 }}>
        <RideRouteMap fullscreen focus="destination" pickup={pickup} destination={destination} />
        <SafeAreaView edges={["top"]} pointerEvents="box-none" style={styles.mapTop}>
          <View style={styles.mapTopRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              onPress={() => router.back()}
              style={({ pressed }) => [
                styles.round,
                { backgroundColor: palette.card, opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <ArrowLeft size={20} color={palette.text} />
            </Pressable>
          </View>
        </SafeAreaView>
      </View>

      <Animated.View
        style={[
          styles.sheet,
          {
            backgroundColor: palette.card,
            borderColor: palette.border,
            transform: [{ translateY: rise }],
          },
        ]}
      >
        <View style={[styles.handle, { backgroundColor: palette.strongBorder }]} />
        <ScrollView
          contentContainerStyle={styles.sheetContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Route */}
          <Text style={[styles.heading, { color: palette.text }]}>Your trip</Text>
          <View style={styles.route}>
            <View style={styles.rail}>
              <View style={[styles.railDot, { borderColor: palette.brand }]} />
              <View style={[styles.railLine, { backgroundColor: palette.strongBorder }]} />
              <View style={[styles.railSquare, { backgroundColor: "#FFC83D" }]} />
            </View>
            <View style={{ flex: 1, gap: 12 }}>
              <Text style={[styles.routeText, { color: palette.muted }]} numberOfLines={1}>
                {shortPlace(pickup.address)}
              </Text>
              {stops.map((stop, index) => (
                <Text
                  key={`${stop.address}-${index}`}
                  style={[styles.routeText, { color: palette.text }]}
                  numberOfLines={1}
                >
                  Stop {index + 1}: {shortPlace(stop.address)}
                </Text>
              ))}
              <Text style={[styles.routeTextStrong, { color: palette.text }]} numberOfLines={1}>
                {shortPlace(destination.address)}
              </Text>
            </View>
          </View>
          <View style={styles.stats}>
            <Stat icon={Clock3} label={quote ? formatDuration(quote.duration) : "—"} />
            <Stat icon={Route} label={quote ? formatDistance(quote.distance) : "—"} />
          </View>

          {/* When */}
          <Text style={[styles.heading, { color: palette.text, marginTop: 24 }]}>When</Text>
          <View style={styles.toggles}>
            {[
              { id: "now", label: "Now", Icon: Zap },
              { id: "later", label: "Later", Icon: CalendarClock },
            ].map(({ id, label, Icon }) => {
              const on = (id === "later") === !!later;
              return (
                <Pressable
                  key={id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() =>
                    id === "now" ? setLater(null) : !later && pickLater(days[0].date)
                  }
                  style={[
                    styles.toggle,
                    {
                      backgroundColor: on ? palette.tone.brand.bg : "transparent",
                      borderColor: on ? palette.brand : palette.border,
                    },
                  ]}
                >
                  <Icon
                    size={14}
                    color={on ? palette.brandText : palette.muted}
                    strokeWidth={2.2}
                  />
                  <Text style={[styles.toggleText, { color: on ? palette.text : palette.muted }]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {later ? (
            <View style={{ gap: 10, marginTop: 12 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.slotRow}>
                  {days.map((day) => {
                    const on = day.date.toDateString() === laterDay.date.toDateString();
                    const empty = !timeOptions(day.date).length;
                    return (
                      <Pressable
                        key={day.label}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on, disabled: empty }}
                        disabled={empty}
                        onPress={() => pickLater(day.date)}
                        style={[
                          styles.slot,
                          {
                            backgroundColor: on ? palette.brand : palette.raised,
                            opacity: empty ? 0.4 : 1,
                          },
                        ]}
                      >
                        <Text style={[styles.slotText, { color: on ? "#FFFFFF" : palette.text }]}>
                          {day.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.slotRow}>
                  {slots.map((slot) => {
                    const on = slot.getTime() === later.getTime();
                    return (
                      <Pressable
                        key={slot.getTime()}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        onPress={() => setLater(slot)}
                        style={[
                          styles.slot,
                          { backgroundColor: on ? palette.brand : palette.raised },
                        ]}
                      >
                        <Text style={[styles.slotText, { color: on ? "#FFFFFF" : palette.text }]}>
                          {clockLabel(slot)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
              <View style={styles.toggles}>
                {(Object.keys(REPEAT_LABELS) as RepeatOption[]).map((option) => {
                  const on = repeat === option;
                  return (
                    <Pressable
                      key={option}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      onPress={() => setRepeat(option)}
                      style={[
                        styles.toggle,
                        {
                          backgroundColor: on ? palette.tone.brand.bg : "transparent",
                          borderColor: on ? palette.brand : palette.border,
                        },
                      ]}
                    >
                      {option !== "none" ? (
                        <Repeat
                          size={13}
                          color={on ? palette.brandText : palette.muted}
                          strokeWidth={2.2}
                        />
                      ) : null}
                      <Text
                        style={[styles.toggleText, { color: on ? palette.text : palette.muted }]}
                      >
                        {REPEAT_LABELS[option]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={[styles.hint, { color: palette.muted, marginTop: 0 }]}>
                Pickup {describeWhen(later)}. The price is set for that time when you book, and
                we'll start finding your driver a couple of minutes before.
                {repeat !== "none" ? " Each repeat trip is booked an hour ahead." : ""}
              </Text>
            </View>
          ) : null}

          {/* Vehicle */}
          <Text style={[styles.heading, { color: palette.text, marginTop: 24 }]}>
            Choose your ride
          </Text>
          <View style={{ gap: 10 }}>
            {VEHICLES.map(({ id, title, detail, Icon }, index) => {
              const active = selected === id;
              const count = nearby?.[id];
              const [tileBg, tileFg] = vehicleColors(id, palette.dark);
              return (
                <Animated.View
                  key={id}
                  style={{
                    opacity: cards[index],
                    transform: [
                      {
                        translateX: cards[index].interpolate({
                          inputRange: [0, 1],
                          outputRange: [24, 0],
                        }),
                      },
                    ],
                  }}
                >
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ checked: active }}
                    onPress={() => setSelected(id)}
                    style={({ pressed }) => [
                      styles.vehicle,
                      {
                        backgroundColor: active ? palette.tone.brand.bg : palette.card,
                        borderColor: active ? palette.brand : palette.border,
                        transform: [{ scale: pressed ? 0.98 : 1 }],
                      },
                    ]}
                  >
                    <View style={[styles.vehicleIcon, { backgroundColor: tileBg }]}>
                      <Icon size={26} color={tileFg} strokeWidth={2.1} />
                      {active ? (
                        <View
                          style={[
                            styles.vehicleCheck,
                            { backgroundColor: palette.brand, borderColor: palette.card },
                          ]}
                        >
                          <Check size={11} color="#FFFFFF" strokeWidth={3.4} />
                        </View>
                      ) : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.vehicleTitleRow}>
                        <Text style={[styles.vehicleTitle, { color: palette.text }]}>{title}</Text>
                        {cheapest === id ? (
                          <View
                            style={[
                              styles.vehicleTag,
                              { backgroundColor: palette.tone.success.bg },
                            ]}
                          >
                            <Text
                              style={[styles.vehicleTagText, { color: palette.tone.success.fg }]}
                            >
                              Cheapest
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text
                        style={[styles.vehicleDetail, { color: palette.muted }]}
                        numberOfLines={1}
                      >
                        {detail}
                      </Text>
                      {count != null ? (
                        <View style={styles.availability}>
                          <View
                            style={[
                              styles.availabilityDot,
                              { backgroundColor: count ? palette.tone.success.fg : palette.faint },
                            ]}
                          />
                          <Text
                            style={[
                              styles.availabilityText,
                              { color: count ? palette.text : palette.faint },
                            ]}
                          >
                            {count ? `${count} nearby` : "None nearby"}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    {quote ? (
                      <View style={{ alignItems: "flex-end" }}>
                        <Text style={[styles.vehiclePrice, { color: palette.text }]}>
                          {formatMoney(fareFor(quote, id), quote.currency)}
                        </Text>
                        {(quote.surge?.[id] ?? 1) > 1 ? (
                          <Text style={[styles.surgeTag, { color: palette.tone.warning.fg }]}>
                            Busy ×{(quote.surge?.[id] ?? 1).toFixed(1)}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                  </Pressable>
                </Animated.View>
              );
            })}
          </View>
          {pricingNote.length ? (
            <Text
              style={[styles.hint, { color: surge > 1 ? palette.tone.warning.fg : palette.muted }]}
            >
              {pricingNote.join(" · ")}
            </Text>
          ) : null}
          {quote ? (
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => Alert.alert("Why this price?", explainFare(quote, selected))}
              style={({ pressed }) => [styles.explain, { opacity: pressed ? 0.6 : 1 }]}
            >
              <CircleHelp size={14} color={palette.brandText} strokeWidth={2.3} />
              <Text style={[styles.explainText, { color: palette.brandText }]}>
                Why this price?
              </Text>
            </Pressable>
          ) : null}
          {tip ? (
            <View style={[styles.tipBox, { backgroundColor: palette.tone.warning.bg }]}>
              <Lightbulb size={15} color={palette.tone.warning.fg} strokeWidth={2.4} />
              <Text style={[styles.tipText, { color: palette.text }]}>{tip.text}</Text>
            </View>
          ) : null}
          {nearby && nearby[selected] === 0 && !later ? (
            <Text style={[styles.hint, { color: palette.tone.warning.fg }]}>
              No {vehicle.title.toLowerCase()} drivers are online near you right now. You can still
              request; it stays open for 5 minutes.
            </Text>
          ) : null}

          {/* Ride notes */}
          <Text style={[styles.heading, { color: palette.text, marginTop: 24 }]}>
            Notes for your driver
          </Text>
          <View style={styles.toggles}>
            {toggles.map(({ key, label, Icon }) => {
              const on = !!preferences[key];
              return (
                <Pressable
                  key={key}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: on }}
                  onPress={() => updatePreferences({ [key]: !on })}
                  style={[
                    styles.toggle,
                    {
                      backgroundColor: on ? palette.tone.brand.bg : "transparent",
                      borderColor: on ? palette.brand : palette.border,
                    },
                  ]}
                >
                  <Icon
                    size={14}
                    color={on ? palette.brandText : palette.muted}
                    strokeWidth={2.2}
                  />
                  <Text style={[styles.toggleText, { color: on ? palette.text : palette.muted }]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {spot && !pickupNote.includes(spot.name) ? (
            <View
              style={[styles.tipBox, { backgroundColor: palette.tone.brand.bg, marginTop: 12 }]}
            >
              <Landmark size={15} color={palette.brandText} strokeWidth={2.4} />
              <View style={{ flex: 1, gap: 8 }}>
                <Text style={[styles.tipText, { color: palette.text }]}>
                  Easier pickup: wait at {spot.name}
                  {spot.meters >= 10 ? `, about ${spot.meters} m away` : ""}. Drivers find landmarks
                  faster.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    setPickupNote((note) =>
                      `I'll wait at ${spot.name}.${note.trim() ? ` ${note.trim()}` : ""}`.slice(
                        0,
                        160,
                      ),
                    )
                  }
                  hitSlop={6}
                >
                  <Text style={[styles.explainText, { color: palette.brandText }]}>
                    Add to my note
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}
          <TextInput
            value={pickupNote}
            onChangeText={setPickupNote}
            maxLength={160}
            multiline
            placeholder="Help your driver find you, e.g. blue gate opposite Melcom, red shirt"
            placeholderTextColor={palette.faint}
            accessibilityLabel="Note to help your driver find you"
            style={[
              styles.noteInput,
              { borderColor: palette.border, color: palette.text, backgroundColor: palette.raised },
            ]}
          />

          {/* Payment */}
          <View style={[styles.payment, { borderColor: palette.border }]}>
            <View style={[styles.paymentIcon, { backgroundColor: palette.tone.success.bg }]}>
              <Banknote size={18} color={palette.tone.success.fg} strokeWidth={2.2} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.paymentTitle, { color: palette.text }]}>
                Cash or mobile money
              </Text>
              <Text style={[styles.paymentSub, { color: palette.muted }]}>
                Pay your driver directly when the trip ends
              </Text>
            </View>
          </View>

          {notice ? (
            <View style={[styles.banner, { backgroundColor: palette.tone.warning.bg }]}>
              <Text style={[styles.bannerText, { color: palette.tone.warning.fg }]}>{notice}</Text>
            </View>
          ) : null}
          {error ? (
            <View
              accessibilityRole="alert"
              style={[styles.banner, { backgroundColor: palette.tone.danger.bg }]}
            >
              <Text style={[styles.bannerText, { color: palette.tone.danger.fg }]}>{error}</Text>
              {activeRideId ? (
                <Button
                  label="Open your current ride"
                  size="sm"
                  variant="secondary"
                  onPress={() => openTrip(activeRideId)}
                  style={{ marginTop: 10, alignSelf: "flex-start" }}
                />
              ) : null}
            </View>
          ) : null}
        </ScrollView>

        <SafeAreaView
          edges={["bottom"]}
          style={[styles.footer, { borderTopColor: palette.border }]}
        >
          <View style={styles.footerRow}>
            <View>
              <Text style={[styles.fareLabel, { color: palette.muted }]}>
                {later ? "Fare now" : "Fare"}
              </Text>
              <Text style={[styles.fare, { color: palette.text }]}>{fareLabel}</Text>
            </View>
            <Button
              label={
                busy
                  ? later
                    ? "Booking…"
                    : "Requesting…"
                  : later
                    ? `Book for ${clockLabel(later)}`
                    : `Request ${vehicle.title}`
              }
              size="lg"
              loading={busy}
              onPress={() => void requestRide()}
              style={{ flex: 1, marginLeft: 16 }}
            />
          </View>
        </SafeAreaView>
      </Animated.View>
    </View>
  );
}

function Stat({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  const palette = usePalette();
  return (
    <View style={[styles.stat, { backgroundColor: palette.tone.brand.bg }]}>
      <Icon size={13} color={palette.brandText} strokeWidth={2.4} />
      <Text style={[styles.statText, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  explain: {
    alignItems: "center",
    alignSelf: "flex-start",
    flexDirection: "row",
    gap: 6,
    marginTop: 8,
  },
  explainText: { fontFamily: FONT.bold, fontSize: 13.5 },
  noteInput: {
    borderRadius: 12,
    borderWidth: 1,
    fontFamily: FONT.medium,
    fontSize: 14,
    marginTop: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    textAlignVertical: "top",
  },
  missing: { alignItems: "center", flex: 1, justifyContent: "center", padding: 32 },
  missingText: { fontFamily: FONT.bold, fontSize: 16, textAlign: "center" },
  mapTop: { left: 0, position: "absolute", right: 0, top: 0 },
  mapTopRow: { flexDirection: "row", paddingHorizontal: 16, paddingTop: 8 },
  round: {
    alignItems: "center",
    borderRadius: 23,
    elevation: 4,
    height: 46,
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { height: 3, width: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    width: 46,
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    elevation: 14,
    flex: 1,
    marginTop: -24,
    shadowColor: "#000",
    shadowOffset: { height: -6, width: 0 },
    shadowOpacity: 0.12,
    shadowRadius: 18,
  },
  handle: { alignSelf: "center", borderRadius: 2, height: 4, marginTop: 10, width: 38 },
  sheetContent: { paddingBottom: 16, paddingHorizontal: 20, paddingTop: 14 },
  route: { flexDirection: "row", gap: 12 },
  rail: { alignItems: "center", paddingVertical: 5, width: 12 },
  railDot: { borderRadius: 6, borderWidth: 3, height: 12, width: 12 },
  railLine: { flex: 1, marginVertical: 3, width: 2 },
  railSquare: { borderRadius: 2, height: 10, width: 10 },
  routeText: { fontFamily: FONT.semibold, fontSize: 14 },
  routeTextStrong: { fontFamily: FONT.extrabold, fontSize: 17, letterSpacing: -0.3 },
  stats: { flexDirection: "row", gap: 8, marginTop: 14 },
  stat: {
    alignItems: "center",
    borderRadius: 999,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  statText: { fontFamily: FONT.bold, fontSize: 12.5 },
  heading: {
    fontFamily: FONT.extrabold,
    fontSize: 18,
    letterSpacing: -0.3,
    marginBottom: 12,
  },
  vehicle: {
    alignItems: "center",
    borderRadius: 22,
    borderWidth: 1.5,
    flexDirection: "row",
    gap: 14,
    padding: 12,
  },
  vehicleIcon: {
    alignItems: "center",
    borderRadius: 18,
    height: 56,
    justifyContent: "center",
    width: 56,
  },
  vehicleCheck: {
    alignItems: "center",
    borderRadius: 10,
    borderWidth: 2,
    height: 20,
    justifyContent: "center",
    position: "absolute",
    right: -4,
    top: -4,
    width: 20,
  },
  vehicleTitleRow: { alignItems: "center", flexDirection: "row", gap: 8 },
  vehicleTag: { borderRadius: 7, paddingHorizontal: 7, paddingVertical: 2 },
  vehicleTagText: { fontFamily: FONT.extrabold, fontSize: 10.5, letterSpacing: 0.3 },
  vehicleTitle: { fontFamily: FONT.extrabold, fontSize: 16.5 },
  vehicleDetail: { fontFamily: FONT.medium, fontSize: 12.5, marginTop: 2 },
  vehiclePrice: { fontFamily: FONT.extrabold, fontSize: 17, letterSpacing: -0.3 },
  surgeTag: { fontFamily: FONT.bold, fontSize: 11, marginTop: 2 },
  availability: { alignItems: "center", flexDirection: "row", gap: 5, marginTop: 5 },
  availabilityDot: { borderRadius: 3.5, height: 7, width: 7 },
  availabilityText: { fontFamily: FONT.semibold, fontSize: 12 },
  hint: { fontFamily: FONT.medium, fontSize: 12.5, lineHeight: 18, marginTop: 10 },
  toggles: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  toggle: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  toggleText: { fontFamily: FONT.semibold, fontSize: 13 },
  slotRow: { flexDirection: "row", gap: 8 },
  slot: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  slotText: { fontFamily: FONT.semibold, fontSize: 13.5 },
  tipBox: {
    alignItems: "flex-start",
    borderRadius: 14,
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
    padding: 12,
  },
  tipText: { flex: 1, fontFamily: FONT.medium, fontSize: 13, lineHeight: 18 },
  payment: {
    alignItems: "center",
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    marginTop: 22,
    padding: 12,
  },
  paymentIcon: {
    alignItems: "center",
    borderRadius: 12,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  paymentTitle: { fontFamily: FONT.bold, fontSize: 14 },
  paymentSub: { fontFamily: FONT.medium, fontSize: 12.5, marginTop: 2 },
  banner: { borderRadius: 14, marginTop: 14, padding: 12 },
  bannerText: { fontFamily: FONT.medium, fontSize: 13, lineHeight: 19 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 20, paddingTop: 12 },
  footerRow: { alignItems: "center", flexDirection: "row", paddingBottom: 8 },
  fareLabel: { fontFamily: FONT.medium, fontSize: 12 },
  fare: { fontFamily: FONT.extrabold, fontSize: 22, letterSpacing: -0.5, marginTop: 1 },
});

import { useAuth, useUser } from "@clerk/clerk-expo";
import { router, useLocalSearchParams } from "expo-router";
import {
  ArrowLeft,
  ArrowUpDown,
  ChevronRight,
  History,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Plus,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { RideyBuddy } from "@/components/brand/RideyBuddy";
import LocationPicker from "@/components/LocationPicker";
import { Button, FONT, usePalette } from "@/components/ui/RideyUI";
import { RIDEY_BRAND } from "@/constants/theme";
import { VEHICLE_LOOK, vehicleColors } from "@/constants/vehicles";
import { quoteParams, recentPlaces, shortPlace, type Place, type VehicleType } from "@/lib/copilot";
import { useFetch } from "@/lib/fetch";
import {
  currentPlace,
  needsResolving,
  requestQuote,
  resolvePlace,
  searchPlaces,
} from "@/lib/places";
import { MAX_STOPS } from "@/lib/stops";
import { useLocationStore } from "@/store";

import type { Ride } from "@/types/type";

type StopField = "stop1" | "stop2" | "stop3";
type Field = "pickup" | "destination" | StopField;
const STOP_FIELDS: StopField[] = ["stop1", "stop2", "stop3"];
const isStop = (field: Field): field is StopField => field.startsWith("stop");

const labelOf = (place: Place | null) => (place ? (place.title ?? shortPlace(place.address)) : "");

function presetDestination(params: { toLat?: string; toLng?: string; toAddress?: string }) {
  const latitude = Number(params.toLat);
  const longitude = Number(params.toLng);
  const address = params.toAddress?.trim();
  if (!address || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return { latitude, longitude, address, title: shortPlace(address) } satisfies Place;
}

export default function FindRide() {
  const { getToken } = useAuth();
  const { user } = useUser();
  const palette = usePalette();
  const params = useLocalSearchParams<{
    pickupOnly?: string;
    /** Vehicle chosen on Home; confirm-ride preselects it. */
    vehicle?: string;
    /** A past destination tapped on Home. */
    toLat?: string;
    toLng?: string;
    toAddress?: string;
  }>();
  // Opened just to change the pickup (from Home or Copilot): no destination step.
  const pickupOnly = params.pickupOnly === "1";
  const vehicle =
    params.vehicle && params.vehicle in VEHICLE_LOOK ? (params.vehicle as VehicleType) : null;
  // The route card drops in, then the list fades up underneath it.
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(enter, {
      toValue: 1,
      damping: 18,
      stiffness: 170,
      useNativeDriver: true,
    }).start();
  }, [enter]);
  const slide = (distance: number) => ({
    opacity: enter,
    transform: [
      { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) },
    ],
  });
  const store = useLocationStore();
  const { setUserLocation, setDestinationLocation } = store;
  const { data: rides } = useFetch<Ride[]>(user?.id ? "/(api)/ride" : "", undefined, getToken);
  const recents = useMemo(() => recentPlaces(rides, 4), [rides]);

  const [places, setPlaces] = useState<Record<Field, Place | null>>(() => ({
    stop1: null,
    stop2: null,
    stop3: null,
    pickup:
      store.userLatitude != null && store.userLongitude != null
        ? {
            latitude: store.userLatitude,
            longitude: store.userLongitude,
            address: store.userAddress ?? "Current location",
            title: store.userAddress ? shortPlace(store.userAddress) : "Current location",
          }
        : null,
    destination: presetDestination(params),
  }));
  const [texts, setTexts] = useState<Record<Field, string>>(() => ({
    stop1: "",
    stop2: "",
    stop3: "",
    pickup: labelOf(places.pickup),
    destination: labelOf(presetDestination(params)),
  }));
  const [active, setActive] = useState<Field>(pickupOnly ? "pickup" : "destination");
  const [mapFor, setMapFor] = useState<Field | null>(pickupOnly ? "pickup" : null);
  const [results, setResults] = useState<Place[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [locating, setLocating] = useState(false);
  const [pricing, setPricing] = useState(false);
  const [error, setError] = useState("");
  // Google id of the search result whose coordinates are being looked up.
  const [opening, setOpening] = useState<string | null>(null);
  // Extra stops between pickup and destination (0–3).
  const [stopCount, setStopCount] = useState(0);
  const inputs: Record<Field, React.RefObject<TextInput | null>> = {
    pickup: useRef<TextInput>(null),
    destination: useRef<TextInput>(null),
    stop1: useRef<TextInput>(null),
    stop2: useRef<TextInput>(null),
    stop3: useRef<TextInput>(null),
  };

  const focusField = useCallback((field: Field) => {
    setActive(field);
    setTimeout(() => inputs[field].current?.focus(), 60);
    // Refs are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fill the pickup from GPS when we don't have one yet.
  useEffect(() => {
    if (places.pickup) return;
    let cancelled = false;
    setLocating(true);
    currentPlace()
      .then((place) => {
        if (cancelled || !place) return;
        setUserLocation(place);
        setPlaces((prev) => (prev.pickup ? prev : { ...prev, pickup: place }));
        setTexts((prev) => (prev.pickup ? prev : { ...prev, pickup: labelOf(place) }));
      })
      .catch(() => {})
      .finally(() => !cancelled && setLocating(false));
    return () => {
      cancelled = true;
    };
    // Once, on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Android back closes the map picker before leaving the screen.
  useEffect(() => {
    if (!mapFor || pickupOnly) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setMapFor(null);
      return true;
    });
    return () => sub.remove();
  }, [mapFor, pickupOnly]);

  // Search as the rider types in the focused field.
  const query = texts[active].trim();
  const showingSelection = !!places[active] && query === labelOf(places[active]);
  // Recent places that match show instantly while the network search runs.
  const recentMatches = useMemo(() => {
    const needle = query.toLowerCase();
    if (needle.length < 2 || showingSelection) return [];
    return recents.filter((place) => place.address.toLowerCase().includes(needle)).slice(0, 2);
  }, [query, recents, showingSelection]);

  useEffect(() => {
    setSearchError("");
    if (showingSelection || query.length < 2) {
      setResults(null);
      setSearching(false);
      return;
    }
    // Switch to the results view straight away (keeping earlier results) instead of
    // leaving the shortcuts on screen until the first response arrives.
    setResults((previous) => previous ?? []);
    setSearching(true);
    const controller = new AbortController();
    const near = places.pickup ?? null;
    const timer = setTimeout(() => {
      searchPlaces(getToken, query, near, 7, controller.signal)
        .then((found) => !controller.signal.aborted && setResults(found))
        .catch((caught: unknown) => {
          if (controller.signal.aborted) return;
          setResults([]);
          setSearchError(
            caught instanceof Error ? caught.message : "Search is unavailable right now.",
          );
        })
        .finally(() => !controller.signal.aborted && setSearching(false));
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // places.pickup only biases results; don't re-search when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, showingSelection]);

  const priceTrip = async (pickup: Place, destination: Place) => {
    if (pricing) return;
    Keyboard.dismiss();
    setPricing(true);
    setError("");
    try {
      setUserLocation(pickup);
      setDestinationLocation(destination);
      const stops = STOP_FIELDS.slice(0, stopCount)
        .map((field) => places[field])
        .filter((place): place is Place => !!place);
      const quote = await requestQuote(getToken, pickup, destination, stops);
      router.push({
        pathname: "/(root)/confirm-ride",
        params: params.vehicle
          ? { ...quoteParams(quote), vehicle: params.vehicle }
          : quoteParams(quote),
      });
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "We couldn't price this trip. Try again.",
      );
    } finally {
      setPricing(false);
    }
  };

  const choose = (field: Field, place: Place) => {
    if (!needsResolving(place)) {
      apply(field, place);
      return;
    }
    if (opening) return;
    setOpening(place.placeId!);
    setError("");
    resolvePlace(getToken, place)
      .then((resolved) => apply(field, resolved))
      .catch((caught: unknown) =>
        setError(
          caught instanceof Error ? caught.message : "We couldn't open that place. Try again.",
        ),
      )
      .finally(() => setOpening(null));
  };

  const apply = (field: Field, place: Place) => {
    const next = { ...places, [field]: place };
    setPlaces(next);
    setTexts((prev) => ({ ...prev, [field]: labelOf(place) }));
    setResults(null);
    setError("");
    if (isStop(field)) {
      if (!next.destination) focusField("destination");
      else Keyboard.dismiss();
      return;
    }
    if (field === "pickup") {
      setUserLocation(place);
      if (pickupOnly) {
        router.back();
        return;
      }
      if (!next.destination) {
        focusField("destination");
        return;
      }
    } else {
      setDestinationLocation(place);
      if (!next.pickup) {
        setError("Add your pickup point to see prices.");
        focusField("pickup");
        return;
      }
    }
    // Both ends are set. Pricing waits for the rider to tap "See prices", so a
    // mistaken tap only fills the field and can simply be changed.
    Keyboard.dismiss();
  };

  const pickMyLocation = async () => {
    if (locating) return;
    setLocating(true);
    setError("");
    try {
      const place = await currentPlace();
      if (place) choose("pickup", place);
      else setError("Location is off. Search for your pickup or set it on the map.");
    } catch {
      setError("We couldn't find your location. Search for your pickup or set it on the map.");
    } finally {
      setLocating(false);
    }
  };

  const swap = () => {
    if (!places.pickup || !places.destination) return;
    // Stops stay in order; only the two ends swap.
    const next = { pickup: places.destination, destination: places.pickup };
    setPlaces((prev) => ({ ...prev, ...next }));
    setTexts((prev) => ({
      ...prev,
      pickup: labelOf(next.pickup),
      destination: labelOf(next.destination),
    }));
    setUserLocation(next.pickup);
    setDestinationLocation(next.destination);
  };

  const openMap = (field: Field) => {
    Keyboard.dismiss();
    setActive(field);
    setMapFor(field);
  };

  const addStop = () => {
    if (stopCount >= MAX_STOPS) return;
    const field = STOP_FIELDS[stopCount];
    setStopCount(stopCount + 1);
    focusField(field);
  };

  /** Removes a stop; the ones after it move up. */
  const removeStop = (field: StopField) => {
    const index = STOP_FIELDS.indexOf(field);
    const kept = STOP_FIELDS.slice(0, stopCount).filter((_, i) => i !== index);
    setPlaces((prev) => {
      const next: Record<Field, Place | null> = { ...prev, stop1: null, stop2: null, stop3: null };
      kept.forEach((from, i) => (next[STOP_FIELDS[i]] = prev[from]));
      return next;
    });
    setTexts((prev) => {
      const next = { ...prev, stop1: "", stop2: "", stop3: "" };
      kept.forEach((from, i) => (next[STOP_FIELDS[i]] = prev[from]));
      return next;
    });
    setStopCount(stopCount - 1);
    if (isStop(active)) setActive("destination");
  };

  const fields: Field[] = pickupOnly
    ? ["pickup"]
    : ["pickup", ...STOP_FIELDS.slice(0, stopCount), "destination"];
  const ready = !!places.pickup && !!places.destination && !pickupOnly;

  return (
    <View style={{ flex: 1, backgroundColor: palette.canvas }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          // Android draws edge-to-edge (SDK 54), so the window no longer resizes for the keyboard.
          behavior="padding"
        >
          {/* Header */}
          <View style={styles.header}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => router.back()}
              style={({ pressed }) => [
                styles.back,
                { backgroundColor: palette.card, borderColor: palette.border },
                pressed && { opacity: 0.75 },
              ]}
            >
              <ArrowLeft size={20} color={palette.text} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={[styles.eyebrow, { color: palette.brandText }]}>
                {pickupOnly ? "PICKUP" : "PLAN YOUR RIDE"}
              </Text>
              <Text style={[styles.title, { color: palette.text }]}>
                {pickupOnly ? "Where should we meet you?" : "Where to?"}
              </Text>
            </View>
            {vehicle ? <VehiclePill type={vehicle} /> : null}
          </View>

          {/* From / to */}
          <Animated.View
            style={[
              styles.routeCard,
              {
                backgroundColor: palette.card,
                borderColor: palette.border,
                shadowColor: palette.dark ? "#000" : RIDEY_BRAND.blueDeep,
                shadowOpacity: palette.dark ? 0.3 : 0.1,
              },
              slide(-10),
            ]}
          >
            {!pickupOnly ? (
              <View style={styles.rail}>
                <View style={[styles.railDot, { borderColor: palette.brand }]} />
                <View style={[styles.railLine, { backgroundColor: palette.strongBorder }]} />
                <View style={[styles.railSquare, { backgroundColor: RIDEY_BRAND.sun }]} />
              </View>
            ) : (
              <View style={[styles.rail, { justifyContent: "center" }]}>
                <View style={[styles.railDot, { borderColor: palette.brand }]} />
              </View>
            )}
            <View style={{ flex: 1, gap: 6 }}>
              {fields.map((field) => {
                const focused = active === field;
                return (
                  <View
                    key={field}
                    style={[
                      styles.field,
                      {
                        backgroundColor: focused ? palette.raised : "transparent",
                        borderColor: focused ? palette.strongBorder : "transparent",
                      },
                    ]}
                  >
                    <TextInput
                      ref={inputs[field]}
                      value={texts[field]}
                      onChangeText={(text) => setTexts((prev) => ({ ...prev, [field]: text }))}
                      onFocus={() => setActive(field)}
                      onBlur={() => {
                        // Leaving a field empty keeps the place it already had.
                        if (!texts[field].trim() && places[field])
                          setTexts((prev) => ({ ...prev, [field]: labelOf(places[field]) }));
                      }}
                      autoFocus={field === "destination" && !pickupOnly && !places.destination}
                      selectTextOnFocus
                      placeholder={
                        field === "pickup"
                          ? locating
                            ? "Finding your location…"
                            : "Pickup location"
                          : isStop(field)
                            ? `Stop ${STOP_FIELDS.indexOf(field) + 1}`
                            : "Where to?"
                      }
                      placeholderTextColor={palette.faint}
                      accessibilityLabel={
                        field === "pickup"
                          ? "Pickup location"
                          : isStop(field)
                            ? `Stop ${STOP_FIELDS.indexOf(field) + 1}`
                            : "Destination"
                      }
                      autoCorrect={false}
                      returnKeyType="search"
                      onSubmitEditing={() => results?.[0] && choose(field, results[0])}
                      style={[
                        styles.input,
                        {
                          color: palette.text,
                          fontFamily: field === "destination" ? FONT.bold : FONT.semibold,
                        },
                      ]}
                    />
                    {field === "pickup" && locating ? (
                      <ActivityIndicator size="small" color={palette.brandText} />
                    ) : isStop(field) && !focused ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Remove stop ${STOP_FIELDS.indexOf(field) + 1}`}
                        hitSlop={10}
                        onPress={() => removeStop(field)}
                        style={[styles.clear, { backgroundColor: palette.strongBorder }]}
                      >
                        <X size={12} color={palette.card} strokeWidth={3} />
                      </Pressable>
                    ) : focused && texts[field] ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Clear"
                        hitSlop={10}
                        onPress={() => {
                          setTexts((prev) => ({ ...prev, [field]: "" }));
                          inputs[field].current?.focus();
                        }}
                        style={[styles.clear, { backgroundColor: palette.strongBorder }]}
                      >
                        <X size={12} color={palette.card} strokeWidth={3} />
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </View>
            {!pickupOnly ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Swap pickup and destination"
                disabled={!ready}
                onPress={swap}
                style={({ pressed }) => [
                  styles.swap,
                  {
                    backgroundColor: palette.raised,
                    borderColor: palette.border,
                    opacity: ready ? (pressed ? 0.7 : 1) : 0.35,
                  },
                ]}
              >
                <ArrowUpDown size={17} color={palette.text} strokeWidth={2.3} />
              </Pressable>
            ) : null}
          </Animated.View>

          {!pickupOnly && places.destination && stopCount < MAX_STOPS ? (
            <Pressable
              accessibilityRole="button"
              onPress={addStop}
              hitSlop={6}
              style={({ pressed }) => [styles.addStop, { opacity: pressed ? 0.6 : 1 }]}
            >
              <Plus size={15} color={palette.brandText} strokeWidth={2.6} />
              <Text style={[styles.addStopText, { color: palette.brandText }]}>
                {stopCount ? "Add another stop" : "Add a stop"}
              </Text>
            </Pressable>
          ) : null}

          {error ? (
            <View style={[styles.error, { backgroundColor: palette.tone.danger.bg }]}>
              <Text style={[styles.errorText, { color: palette.tone.danger.fg }]}>{error}</Text>
            </View>
          ) : null}

          {/* Results or shortcuts */}
          <Animated.ScrollView
            style={[{ flex: 1 }, slide(14)]}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
          >
            {results ? (
              <>
                {searching && results.length ? (
                  <View style={styles.searchingInline}>
                    <ActivityIndicator size="small" color={palette.brandText} />
                    <Text style={[styles.searchingText, { color: palette.faint }]}>
                      Updating results…
                    </Text>
                  </View>
                ) : null}
                {recentMatches.map((place) => (
                  <Row
                    key={`recent-${place.address}`}
                    icon={History}
                    title={place.title ?? shortPlace(place.address)}
                    subtitle={place.subtitle ?? "Recent"}
                    onPress={() => choose(active, place)}
                  />
                ))}
                {results
                  .filter(
                    (place) => !recentMatches.some((recent) => recent.address === place.address),
                  )
                  .map((place) => (
                    <Row
                      key={place.placeId ?? `${place.latitude},${place.longitude},${place.address}`}
                      icon={MapPin}
                      title={place.title ?? shortPlace(place.address)}
                      subtitle={
                        opening && opening === place.placeId
                          ? "Opening…"
                          : (place.subtitle ?? place.address)
                      }
                      onPress={() => choose(active, place)}
                    />
                  ))}
                {searching && !results.length ? (
                  <View style={styles.searchingRow}>
                    <ActivityIndicator color={palette.brandText} />
                  </View>
                ) : null}
                {!searching && !results.length && !recentMatches.length ? (
                  <Text style={[styles.empty, { color: palette.muted }]}>
                    {searchError || `No places match "${query}".`}
                  </Text>
                ) : null}
                <Row
                  icon={MapIcon}
                  title="Set it on the map"
                  subtitle="Can't find it? Drop a pin instead"
                  onPress={() => openMap(active)}
                />
              </>
            ) : (
              <>
                {active === "pickup" ? (
                  <Row
                    icon={LocateFixed}
                    tone="brand"
                    title="Use my current location"
                    subtitle={locating ? "Finding you…" : "Pick me up where I am"}
                    onPress={() => void pickMyLocation()}
                  />
                ) : null}
                <Row
                  icon={MapIcon}
                  tone={active === "destination" ? "brand" : undefined}
                  title={active === "pickup" ? "Set pickup on the map" : "Choose on the map"}
                  subtitle="Drag the map to the exact spot"
                  onPress={() => openMap(active)}
                />
                {active === "destination" ? (
                  <Row
                    icon={Sparkles}
                    tone="copilot"
                    title="Plan it with Copilot"
                    subtitle="Describe the trip in your own words"
                    onPress={() =>
                      router.dismissTo({
                        pathname: "/(root)/(tabs)/chat",
                        params: { focus: "1", t: String(Date.now()) },
                      })
                    }
                  />
                ) : null}
                {recents.length ? (
                  <>
                    <Text style={[styles.section, { color: palette.faint }]}>RECENT</Text>
                    {recents.map((place) => (
                      <Row
                        key={place.address}
                        icon={History}
                        title={place.title ?? shortPlace(place.address)}
                        subtitle={place.subtitle}
                        onPress={() => choose(active, place)}
                      />
                    ))}
                  </>
                ) : null}
                {active === "destination" && !recents.length ? (
                  <View style={[styles.hintCard, { backgroundColor: palette.tone.brand.bg }]}>
                    <RideyBuddy width={74} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.hintTitle, { color: palette.text }]}>
                        Let's find your spot
                      </Text>
                      <Text style={[styles.hintBody, { color: palette.muted }]}>
                        Type a place, a landmark or an area. Can't find it? Drop a pin on the map.
                      </Text>
                    </View>
                  </View>
                ) : null}
              </>
            )}
          </Animated.ScrollView>

          {/* Footer */}
          {pricing ? (
            <View
              style={[styles.footer, { borderTopColor: palette.border }]}
              accessibilityLiveRegion="polite"
            >
              <View style={[styles.pricing, { backgroundColor: palette.tone.brand.bg }]}>
                <HoppingBuddy />
                <Text style={[styles.pricingText, { color: palette.text }]}>
                  Finding you the best fares…
                </Text>
              </View>
            </View>
          ) : ready && !results ? (
            <View style={[styles.footer, { borderTopColor: palette.border }]}>
              <Button
                label="See prices"
                icon={ChevronRight}
                size="lg"
                onPress={() => void priceTrip(places.pickup!, places.destination!)}
              />
            </View>
          ) : null}
        </KeyboardAvoidingView>
      </SafeAreaView>

      {mapFor ? (
        <LocationPicker
          purpose={mapFor === "pickup" ? "pickup" : "destination"}
          initial={places[mapFor] ?? places.pickup}
          onConfirm={(place) => {
            const field = mapFor;
            setMapFor(null);
            choose(field, place);
          }}
          onClose={() => (pickupOnly ? router.back() : setMapFor(null))}
          onSearch={() => {
            const field = mapFor;
            setMapFor(null);
            focusField(field);
          }}
        />
      ) : null}
    </View>
  );
}

function Row({
  icon: Icon,
  title,
  subtitle,
  onPress,
  tone,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  onPress: () => void;
  tone?: "brand" | "copilot";
}) {
  const palette = usePalette();
  const iconBg =
    tone === "copilot" ? palette.brand : tone === "brand" ? palette.tone.brand.bg : palette.raised;
  const iconFg =
    tone === "copilot" ? "#FFFFFF" : tone === "brand" ? palette.brandText : palette.muted;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: palette.raised }]}
    >
      <View style={[styles.rowIcon, { backgroundColor: iconBg }]}>
        <Icon size={18} color={iconFg} strokeWidth={2.2} />
      </View>
      <View style={[styles.rowBody, { borderBottomColor: palette.border }]}>
        <Text style={[styles.rowTitle, { color: palette.text }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.rowSub, { color: palette.muted }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** Shows which ride type the rider picked on Home. */
function VehiclePill({ type }: { type: VehicleType }) {
  const palette = usePalette();
  const { icon: Icon, label } = VEHICLE_LOOK[type];
  const [background, foreground] = vehicleColors(type, palette.dark);
  return (
    <View style={[styles.vehiclePill, { backgroundColor: background }]}>
      <Icon size={15} color={foreground} strokeWidth={2.3} />
      <Text style={[styles.vehiclePillText, { color: foreground }]}>{label}</Text>
    </View>
  );
}

/** The mascot hops while fares load. */
function HoppingBuddy() {
  const hop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(hop, { toValue: 1, duration: 260, useNativeDriver: true }),
        Animated.spring(hop, { toValue: 0, damping: 6, stiffness: 260, useNativeDriver: true }),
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
  }, [hop]);
  return (
    <Animated.View
      style={{
        transform: [{ translateY: hop.interpolate({ inputRange: [0, 1], outputRange: [0, -7] }) }],
      }}
    >
      <RideyBuddy width={44} still />
    </Animated.View>
  );
}

const FIELD_HEIGHT = 48;

const styles = StyleSheet.create({
  addStop: {
    alignItems: "center",
    alignSelf: "flex-start",
    flexDirection: "row",
    gap: 6,
    marginHorizontal: 22,
    marginTop: 10,
  },
  addStopText: { fontFamily: FONT.bold, fontSize: 13.5 },
  header: {
    alignItems: "center",
    flexDirection: "row",
    gap: 14,
    paddingBottom: 14,
    paddingHorizontal: 18,
    paddingTop: 6,
  },
  back: {
    alignItems: "center",
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  eyebrow: { fontFamily: FONT.extrabold, fontSize: 10.5, letterSpacing: 1.8 },
  title: { fontFamily: FONT.extrabold, fontSize: 24, letterSpacing: -0.6, marginTop: 2 },
  vehiclePill: {
    alignItems: "center",
    borderRadius: 999,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  vehiclePillText: { fontFamily: FONT.bold, fontSize: 13 },
  hintCard: {
    alignItems: "center",
    borderRadius: 22,
    flexDirection: "row",
    gap: 14,
    marginHorizontal: 18,
    marginTop: 22,
    padding: 16,
  },
  hintTitle: { fontFamily: FONT.extrabold, fontSize: 15.5 },
  hintBody: { fontFamily: FONT.medium, fontSize: 13, lineHeight: 18, marginTop: 3 },
  routeCard: {
    alignItems: "center",
    borderRadius: 24,
    borderWidth: 1,
    elevation: 4,
    shadowOffset: { height: 10, width: 0 },
    shadowRadius: 20,
    flexDirection: "row",
    gap: 10,
    marginHorizontal: 18,
    padding: 8,
    paddingLeft: 14,
  },
  rail: {
    alignItems: "center",
    alignSelf: "stretch",
    paddingVertical: FIELD_HEIGHT / 2 - 5,
    width: 12,
  },
  railDot: { borderRadius: 6, borderWidth: 3, height: 12, width: 12 },
  railLine: { flex: 1, marginVertical: 4, width: 2 },
  railSquare: { borderRadius: 2, height: 10, width: 10 },
  field: {
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    height: FIELD_HEIGHT,
    paddingHorizontal: 12,
  },
  input: { flex: 1, fontSize: 15.5, height: FIELD_HEIGHT, paddingVertical: 0 },
  clear: {
    alignItems: "center",
    borderRadius: 10,
    height: 20,
    justifyContent: "center",
    marginLeft: 8,
    width: 20,
  },
  swap: {
    alignItems: "center",
    borderRadius: 20,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  error: { borderRadius: 14, marginHorizontal: 18, marginTop: 12, padding: 12 },
  errorText: { fontFamily: FONT.medium, fontSize: 13, lineHeight: 18 },
  list: { paddingBottom: 24, paddingTop: 10 },
  section: {
    fontFamily: FONT.extrabold,
    fontSize: 11,
    letterSpacing: 1.4,
    marginBottom: 2,
    marginTop: 18,
    paddingHorizontal: 22,
  },
  row: { alignItems: "center", flexDirection: "row", gap: 14, paddingLeft: 22, paddingRight: 18 },
  rowIcon: {
    alignItems: "center",
    borderRadius: 14,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  rowBody: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    flex: 1,
    justifyContent: "center",
    minHeight: 64,
    paddingVertical: 10,
  },
  rowTitle: { fontFamily: FONT.bold, fontSize: 15 },
  rowSub: { fontFamily: FONT.medium, fontSize: 13, marginTop: 2 },
  searchingRow: { alignItems: "center", paddingVertical: 18 },
  searchingInline: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    paddingBottom: 4,
    paddingHorizontal: 22,
  },
  searchingText: { fontFamily: FONT.medium, fontSize: 12.5 },
  empty: { fontFamily: FONT.medium, fontSize: 14, paddingHorizontal: 22, paddingVertical: 16 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 18, paddingTop: 12 },
  pricing: {
    alignItems: "center",
    borderRadius: 16,
    flexDirection: "row",
    gap: 12,
    justifyContent: "center",
    minHeight: 54,
  },
  pricingText: { fontFamily: FONT.bold, fontSize: 15 },
});

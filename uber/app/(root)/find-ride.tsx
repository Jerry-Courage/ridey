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
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import LocationPicker from "@/components/LocationPicker";
import { Button, FONT, usePalette } from "@/components/ui/RideyUI";
import { quoteParams, recentPlaces, shortPlace, type Place } from "@/lib/copilot";
import { useFetch } from "@/lib/fetch";
import {
  currentPlace,
  needsResolving,
  requestQuote,
  resolvePlace,
  searchPlaces,
} from "@/lib/places";
import { useLocationStore } from "@/store";

import type { Ride } from "@/types/type";

type Field = "pickup" | "destination";

const labelOf = (place: Place | null) => (place ? (place.title ?? shortPlace(place.address)) : "");

export default function FindRide() {
  const { getToken } = useAuth();
  const { user } = useUser();
  const palette = usePalette();
  const params = useLocalSearchParams<{ pickupOnly?: string }>();
  // Opened just to change the pickup (from Home or Copilot): no destination step.
  const pickupOnly = params.pickupOnly === "1";
  const store = useLocationStore();
  const { setUserLocation, setDestinationLocation } = store;
  const { data: rides } = useFetch<Ride[]>(user?.id ? "/(api)/ride" : "", undefined, getToken);
  const recents = useMemo(() => recentPlaces(rides, 4), [rides]);

  const [places, setPlaces] = useState<Record<Field, Place | null>>(() => ({
    pickup:
      store.userLatitude != null && store.userLongitude != null
        ? {
            latitude: store.userLatitude,
            longitude: store.userLongitude,
            address: store.userAddress ?? "Current location",
            title: store.userAddress ? shortPlace(store.userAddress) : "Current location",
          }
        : null,
    destination: null,
  }));
  const [texts, setTexts] = useState<Record<Field, string>>(() => ({
    pickup: labelOf(places.pickup),
    destination: "",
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
  const inputs = { pickup: useRef<TextInput>(null), destination: useRef<TextInput>(null) };

  const focusField = useCallback((field: Field) => {
    setActive(field);
    setTimeout(
      () => (field === "pickup" ? inputs.pickup : inputs.destination).current?.focus(),
      60,
    );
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
      const quote = await requestQuote(getToken, pickup, destination);
      router.push({
        pathname: "/(root)/confirm-ride",
        params: quoteParams(quote),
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
    const next = { pickup: places.destination, destination: places.pickup };
    setPlaces(next);
    setTexts({ pickup: labelOf(next.pickup), destination: labelOf(next.destination) });
    setUserLocation(next.pickup);
    setDestinationLocation(next.destination);
  };

  const openMap = (field: Field) => {
    Keyboard.dismiss();
    setActive(field);
    setMapFor(field);
  };

  const fields: Field[] = pickupOnly ? ["pickup"] : ["pickup", "destination"];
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
            <Text style={[styles.title, { color: palette.text }]}>
              {pickupOnly ? "Pickup point" : "Plan your ride"}
            </Text>
          </View>

          {/* From / to */}
          <View
            style={[
              styles.routeCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            {!pickupOnly ? (
              <View style={styles.rail}>
                <View style={[styles.railDot, { borderColor: palette.brand }]} />
                <View style={[styles.railLine, { backgroundColor: palette.strongBorder }]} />
                <View style={[styles.railSquare, { backgroundColor: palette.text }]} />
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
                      autoFocus={field === "destination" && !pickupOnly}
                      selectTextOnFocus
                      placeholder={
                        field === "pickup"
                          ? locating
                            ? "Finding your location…"
                            : "Pickup location"
                          : "Where to?"
                      }
                      placeholderTextColor={palette.faint}
                      accessibilityLabel={field === "pickup" ? "Pickup location" : "Destination"}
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
          </View>

          {error ? (
            <View style={[styles.error, { backgroundColor: palette.tone.danger.bg }]}>
              <Text style={[styles.errorText, { color: palette.tone.danger.fg }]}>{error}</Text>
            </View>
          ) : null}

          {/* Results or shortcuts */}
          <ScrollView
            style={{ flex: 1 }}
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
                    title="Plan it with Copilot"
                    subtitle="Describe the trip in your own words"
                    onPress={() =>
                      router.push({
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
              </>
            )}
          </ScrollView>

          {/* Footer */}
          {pricing ? (
            <View
              style={[styles.footer, { borderTopColor: palette.border }]}
              accessibilityLiveRegion="polite"
            >
              <View style={[styles.pricing, { backgroundColor: palette.tone.brand.bg }]}>
                <ActivityIndicator color={palette.brandText} />
                <Text style={[styles.pricingText, { color: palette.text }]}>
                  Getting your fare…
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
          purpose={mapFor}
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
  tone?: "brand";
}) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: palette.raised }]}
    >
      <View
        style={[
          styles.rowIcon,
          { backgroundColor: tone === "brand" ? palette.tone.brand.bg : palette.raised },
        ]}
      >
        <Icon
          size={18}
          color={tone === "brand" ? palette.brandText : palette.muted}
          strokeWidth={2.2}
        />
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

const FIELD_HEIGHT = 48;

const styles = StyleSheet.create({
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
  title: { fontFamily: FONT.extrabold, fontSize: 22, letterSpacing: -0.5 },
  routeCard: {
    alignItems: "center",
    borderRadius: 22,
    borderWidth: 1,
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

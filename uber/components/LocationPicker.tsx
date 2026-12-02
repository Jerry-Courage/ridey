import { ArrowLeft, LocateFixed, MapPin, Search } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import MapView, { type Region } from "react-native-maps";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, FONT, usePalette } from "@/components/ui/RideyUI";
import { currentCoords, reverseGeocode } from "@/lib/places";

import type { Place } from "@/lib/copilot";

type Coords = { latitude: number; longitude: number };

/** Used only when we know nothing about where the rider is. */
const FALLBACK_CENTER: Coords = { latitude: 5.6037, longitude: -0.187 };
const ZOOM = { latitudeDelta: 0.006, longitudeDelta: 0.006 };

const DARK_MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#1b211e" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#8c958f" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#111613" }] },
  { featureType: "poi", elementType: "geometry", stylers: [{ color: "#202823" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#1a2a20" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#2b332e" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#37413b" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0e1512" }] },
];

/**
 * Full-screen "move the map under the pin" picker. The pin stays in the
 * middle of the screen; whatever sits under its tip when the map stops is the
 * chosen point.
 */
export default function LocationPicker({
  purpose,
  initial,
  onConfirm,
  onClose,
  onSearch,
}: {
  purpose: "pickup" | "destination";
  initial?: Coords | null;
  onConfirm: (place: Place) => void;
  onClose: () => void;
  onSearch?: () => void;
}) {
  const palette = usePalette();
  const mapRef = useRef<MapView>(null);
  const lift = useRef(new Animated.Value(0)).current;
  const lookup = useRef<AbortController | null>(null);
  const [dragging, setDragging] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);
  const [resolving, setResolving] = useState(true);
  const [locating, setLocating] = useState(false);
  const isPickup = purpose === "pickup";
  const start = initial ?? FALLBACK_CENTER;

  const resolve = useCallback(async (center: Coords) => {
    lookup.current?.abort();
    const controller = new AbortController();
    lookup.current = controller;
    setResolving(true);
    try {
      const next = await reverseGeocode(center.latitude, center.longitude, controller.signal);
      if (!controller.signal.aborted) setPlace(next);
    } catch {
      /* A newer lookup replaced this one. */
    } finally {
      if (!controller.signal.aborted) setResolving(false);
    }
  }, []);

  useEffect(() => {
    void resolve(start);
    return () => lookup.current?.abort();
    // Only the first position; later ones come from the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const animatePin = (up: boolean) =>
    Animated.spring(lift, {
      toValue: up ? 1 : 0,
      damping: 14,
      stiffness: 260,
      useNativeDriver: true,
    }).start();

  // onRegionChange fires every frame while the map moves; only react to the first.
  const moving = useRef(false);
  const onRegionChange = () => {
    if (moving.current) return;
    moving.current = true;
    setDragging(true);
    animatePin(true);
  };

  const onRegionChangeComplete = (region: Region) => {
    moving.current = false;
    setDragging(false);
    animatePin(false);
    void resolve({ latitude: region.latitude, longitude: region.longitude });
  };

  const goToMe = async () => {
    setLocating(true);
    try {
      const coords = await currentCoords();
      if (coords) mapRef.current?.animateToRegion({ ...coords, ...ZOOM }, 450);
    } catch {
      /* Location unavailable; the rider can still drag the map. */
    } finally {
      setLocating(false);
    }
  };

  const busy = dragging || resolving;
  const pinColor = isPickup ? palette.brand : palette.text;
  const pinIconColor = isPickup ? palette.onBrand : palette.canvas;

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.canvas }]}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={{ ...start, ...ZOOM }}
        onRegionChange={onRegionChange}
        onRegionChangeComplete={onRegionChangeComplete}
        showsUserLocation
        showsMyLocationButton={false}
        showsPointsOfInterest
        showsCompass={false}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        userInterfaceStyle={palette.dark ? "dark" : "light"}
        customMapStyle={Platform.OS === "android" && palette.dark ? DARK_MAP_STYLE : undefined}
      />

      {/* Center pin: its tip marks the chosen point. */}
      <View pointerEvents="none" style={styles.pinAnchor}>
        <Animated.View
          style={{
            alignItems: "center",
            transform: [
              { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) },
            ],
          }}
        >
          <View style={[styles.pinHead, { backgroundColor: pinColor }]}>
            {isPickup ? (
              <View style={[styles.pinDot, { backgroundColor: pinIconColor }]} />
            ) : (
              <View style={[styles.pinSquare, { backgroundColor: pinIconColor }]} />
            )}
          </View>
          <View style={[styles.pinStem, { backgroundColor: pinColor }]} />
        </Animated.View>
        <Animated.View
          style={[
            styles.pinShadow,
            {
              opacity: lift.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.18] }),
              transform: [
                { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) },
              ],
            },
          ]}
        />
      </View>

      {/* Top bar */}
      <SafeAreaView edges={["top"]} pointerEvents="box-none" style={styles.top}>
        <View style={styles.topRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={onClose}
            style={({ pressed }) => [
              styles.roundButton,
              { backgroundColor: palette.card, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <ArrowLeft size={20} color={palette.text} />
          </Pressable>
          {onSearch ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isPickup ? "Search for a pickup" : "Search for a destination"}
              onPress={onSearch}
              style={({ pressed }) => [
                styles.searchPill,
                { backgroundColor: palette.card, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Search size={17} color={palette.muted} strokeWidth={2.3} />
              <Text style={[styles.searchText, { color: palette.muted }]}>
                {isPickup ? "Search pickup instead" : "Search destination instead"}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </SafeAreaView>

      {/* Bottom sheet */}
      <View style={styles.bottom} pointerEvents="box-none">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Center the map on my location"
          onPress={() => void goToMe()}
          style={({ pressed }) => [
            styles.locate,
            { backgroundColor: palette.card, opacity: pressed || locating ? 0.75 : 1 },
          ]}
        >
          <LocateFixed size={21} color={palette.brandText} strokeWidth={2.3} />
        </Pressable>
        <SafeAreaView
          edges={["bottom"]}
          style={[styles.sheet, { backgroundColor: palette.card, borderColor: palette.border }]}
        >
          <View style={[styles.handle, { backgroundColor: palette.strongBorder }]} />
          <Text style={[styles.sheetEyebrow, { color: palette.muted }]}>
            {isPickup ? "SET PICKUP POINT" : "SET DESTINATION"}
          </Text>
          <View style={styles.placeRow}>
            <View
              style={[
                styles.placeIcon,
                { backgroundColor: isPickup ? palette.tone.brand.bg : palette.raised },
              ]}
            >
              <MapPin size={19} color={isPickup ? palette.brandText : palette.text} />
            </View>
            <View style={{ flex: 1 }}>
              {busy && !place ? (
                <>
                  <View
                    style={[styles.skeleton, { width: "70%", backgroundColor: palette.raised }]}
                  />
                  <View
                    style={[
                      styles.skeleton,
                      { width: "45%", height: 11, marginTop: 8, backgroundColor: palette.raised },
                    ]}
                  />
                </>
              ) : (
                <View style={{ opacity: busy ? 0.45 : 1 }}>
                  <Text style={[styles.placeTitle, { color: palette.text }]} numberOfLines={1}>
                    {dragging ? "Release to set the pin" : (place?.title ?? "Pinned location")}
                  </Text>
                  <Text style={[styles.placeSub, { color: palette.muted }]} numberOfLines={1}>
                    {dragging
                      ? "Move the map to adjust"
                      : (place?.subtitle ?? place?.address ?? "")}
                  </Text>
                </View>
              )}
            </View>
          </View>
          <Button
            label={isPickup ? "Confirm pickup" : "Confirm destination"}
            size="lg"
            disabled={busy || !place}
            onPress={() => place && onConfirm(place)}
            style={{ marginTop: 18 }}
          />
          <Text style={[styles.hint, { color: palette.faint }]}>
            Drag the map to put the pin exactly where you{isPickup ? "'ll wait" : "'re going"}.
          </Text>
        </SafeAreaView>
      </View>
    </View>
  );
}

const PIN_HEAD = 34;
const PIN_STEM = 14;

const styles = StyleSheet.create({
  pinAnchor: {
    alignItems: "center",
    left: "50%",
    marginLeft: -PIN_HEAD / 2,
    // The stem's tip sits exactly on the map's centre point.
    marginTop: -(PIN_HEAD + PIN_STEM),
    position: "absolute",
    top: "50%",
    width: PIN_HEAD,
  },
  pinHead: {
    alignItems: "center",
    borderRadius: PIN_HEAD / 2,
    elevation: 6,
    height: PIN_HEAD,
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { height: 4, width: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    width: PIN_HEAD,
  },
  pinDot: { borderRadius: 6, height: 12, width: 12 },
  pinSquare: { borderRadius: 2, height: 11, width: 11 },
  pinStem: { borderRadius: 2, height: PIN_STEM, width: 4 },
  pinShadow: {
    backgroundColor: "#000",
    borderRadius: 4,
    height: 6,
    marginTop: -3,
    width: 12,
  },
  top: { left: 0, position: "absolute", right: 0, top: 0 },
  topRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  roundButton: {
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
  searchPill: {
    alignItems: "center",
    borderRadius: 23,
    elevation: 4,
    flex: 1,
    flexDirection: "row",
    gap: 10,
    height: 46,
    paddingHorizontal: 16,
    shadowColor: "#000",
    shadowOffset: { height: 3, width: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
  },
  searchText: { fontFamily: FONT.semibold, fontSize: 14 },
  bottom: { bottom: 0, left: 0, position: "absolute", right: 0 },
  locate: {
    alignItems: "center",
    alignSelf: "flex-end",
    borderRadius: 24,
    elevation: 4,
    height: 48,
    justifyContent: "center",
    marginBottom: 12,
    marginRight: 16,
    shadowColor: "#000",
    shadowOffset: { height: 3, width: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    width: 48,
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    elevation: 12,
    paddingHorizontal: 20,
    paddingBottom: 10,
    shadowColor: "#000",
    shadowOffset: { height: -6, width: 0 },
    shadowOpacity: 0.12,
    shadowRadius: 18,
  },
  handle: {
    alignSelf: "center",
    borderRadius: 2,
    height: 4,
    marginBottom: 16,
    marginTop: 10,
    width: 38,
  },
  sheetEyebrow: { fontFamily: FONT.extrabold, fontSize: 11, letterSpacing: 1.4, marginBottom: 12 },
  placeRow: { alignItems: "center", flexDirection: "row", gap: 14 },
  placeIcon: {
    alignItems: "center",
    borderRadius: 15,
    height: 46,
    justifyContent: "center",
    width: 46,
  },
  placeTitle: { fontFamily: FONT.extrabold, fontSize: 18, letterSpacing: -0.3 },
  placeSub: { fontFamily: FONT.medium, fontSize: 13.5, marginTop: 3 },
  skeleton: { borderRadius: 6, height: 16 },
  hint: { fontFamily: FONT.medium, fontSize: 12, marginTop: 10, textAlign: "center" },
});

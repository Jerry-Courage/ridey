import { LocateFixed } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import MapView, { Marker, Polyline, type LatLng } from "react-native-maps";

import { DropoffSquare, GlidingVehicle, PickupDot, useMarkerRedraw } from "@/components/MapMarkers";
import { FONT, usePalette } from "@/components/ui/RideyUI";
import { DARK_MAP_STYLE } from "@/lib/map-style";
import { fetchRoute, type LegStats } from "@/lib/routes";

/** What the map is about right now. */
export type TripPhase = "toPickup" | "trip" | "overview";

/** Never zoom in further than this (degrees), so nearby points don't fill the screen. */
const MIN_SPAN = 0.006;

/** Rounds a position to roughly 450 m so the route is fetched again only after real movement. */
const cell = (point: LatLng | null) =>
  point ? `${Math.round(point.latitude * 250)},${Math.round(point.longitude * 250)}` : "";

/**
 * Full-screen trip map. Heading to pickup: dashed line from the vehicle to the
 * pickup, then a faint line for the trip. During the trip: a solid line from
 * the vehicle to the drop-off. Otherwise the whole route.
 */
export default function TripMap({
  pickup: pickupProp,
  dropoff: dropoffProp,
  driver,
  driverHeading,
  phase,
  vehicle,
  driverLabel,
  topInset,
  bottomInset,
  onLeg,
}: {
  pickup: LatLng;
  dropoff: LatLng;
  driver: LatLng | null;
  /** Compass heading the driver's phone reported, used when the car is standing still. */
  driverHeading?: number | null;
  phase: TripPhase;
  vehicle?: string;
  driverLabel: string;
  /** Space taken by controls at the top of the screen. */
  topInset: number;
  /** Height of the sheet covering the bottom of the map. */
  bottomInset: number;
  /** Time and distance of the leg that matters now (to pickup, or to drop-off). */
  onLeg?: (stats: LegStats | null) => void;
}) {
  const palette = usePalette();
  const { height } = useWindowDimensions();
  // Screens rebuild these objects on every poll; only real coordinate changes matter.
  const pickup = useMemo(
    () => ({ latitude: pickupProp.latitude, longitude: pickupProp.longitude }),
    [pickupProp.latitude, pickupProp.longitude],
  );
  const dropoff = useMemo(
    () => ({ latitude: dropoffProp.latitude, longitude: dropoffProp.longitude }),
    [dropoffProp.latitude, dropoffProp.longitude],
  );
  const mapRef = useRef<MapView>(null);
  const [ready, setReady] = useState(false);
  const [legs, setLegs] = useState<LatLng[][]>([]);
  // Keep the car and its next stop in view until the user moves the map themselves.
  const [follow, setFollow] = useState(true);
  const redraw = useMarkerRedraw(`${phase}|${palette.dark}|${!!driver}`);

  const driverRef = useRef(driver);
  driverRef.current = driver;
  const onLegRef = useRef(onLeg);
  onLegRef.current = onLeg;

  const withDriver = !!driver && phase !== "overview";
  const driverCell = withDriver ? cell(driver) : "";

  useEffect(() => {
    const controller = new AbortController();
    const here = driverRef.current;
    const stops =
      phase === "toPickup" && here
        ? [here, pickup, dropoff]
        : phase === "trip" && here
          ? [here, dropoff]
          : [pickup, dropoff];
    fetchRoute(stops, controller.signal)
      .then((route) => {
        setLegs(route.legs);
        onLegRef.current?.(phase === "overview" ? null : (route.stats[0] ?? null));
      })
      .catch(() => {
        if (!controller.signal.aborted) setLegs([]);
      });
    return () => controller.abort();
    // The driver's position is read from a ref; driverCell re-runs this after real movement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, driverCell, pickup, dropoff]);

  const fit = useCallback(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    // Points the camera should show for this phase, with the driver where they are now.
    const here = withDriver ? driverRef.current : null;
    const focus =
      phase === "toPickup"
        ? here
          ? [here, pickup]
          : [pickup]
        : phase === "trip"
          ? [here ?? pickup, dropoff]
          : [pickup, dropoff];
    const lats = focus.map((point) => point.latitude);
    const lngs = focus.map((point) => point.longitude);
    const latSpan = Math.max(...lats) - Math.min(...lats);
    const lngSpan = Math.max(...lngs) - Math.min(...lngs);
    if (latSpan < MIN_SPAN && lngSpan < MIN_SPAN) {
      // Close together: centre them in the visible part of the map at a street-level zoom.
      const visible = Math.max(120, height - topInset - bottomInset);
      const delta = MIN_SPAN * (height / visible);
      const shift = ((bottomInset - topInset) / 2 / height) * delta;
      map.animateToRegion(
        {
          latitude: (Math.max(...lats) + Math.min(...lats)) / 2 - shift,
          longitude: (Math.max(...lngs) + Math.min(...lngs)) / 2,
          latitudeDelta: delta,
          longitudeDelta: delta,
        },
        450,
      );
      return;
    }
    map.fitToCoordinates(focus, {
      edgePadding: { top: topInset + 40, right: 56, bottom: bottomInset + 40, left: 56 },
      animated: true,
    });
  }, [bottomInset, dropoff, height, phase, pickup, ready, topInset, withDriver]);

  useEffect(() => {
    if (follow) fit();
  }, [fit, follow]);

  // Each new driver position: move the camera along with the car.
  useEffect(() => {
    if (follow) fit();
    // Only on real position updates; `fit` changes are handled above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driver?.latitude, driver?.longitude]);

  const recenter = () => {
    setFollow(true);
    fit();
  };

  const initialRegion = useMemo(
    () => ({
      latitude: (pickup.latitude + dropoff.latitude) / 2,
      longitude: (pickup.longitude + dropoff.longitude) / 2,
      latitudeDelta: Math.max(0.02, Math.abs(pickup.latitude - dropoff.latitude) * 2),
      longitudeDelta: Math.max(0.02, Math.abs(pickup.longitude - dropoff.longitude) * 2),
    }),
    // Initial camera only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const routeColor = palette.brand;
  const quietColor = palette.dark ? "rgba(232,234,239,0.45)" : "rgba(30,32,37,0.35)";

  return (
    <View style={StyleSheet.absoluteFill}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion}
        onMapReady={() => setReady(true)}
        onPanDrag={() => follow && setFollow(false)}
        mapType={Platform.OS === "ios" ? "mutedStandard" : "standard"}
        userInterfaceStyle={palette.dark ? "dark" : "light"}
        customMapStyle={Platform.OS === "android" && palette.dark ? DARK_MAP_STYLE : undefined}
        showsPointsOfInterest={false}
        showsCompass={false}
        toolbarEnabled={false}
      >
        {phase === "toPickup" && legs.length > 1 ? (
          <>
            <Polyline
              coordinates={legs[1]}
              strokeColor={quietColor}
              strokeWidth={4}
              lineCap="round"
              lineJoin="round"
            />
            <Polyline
              coordinates={legs[0]}
              strokeColor={routeColor}
              strokeWidth={6}
              lineDashPattern={[1, 10]}
              lineCap="round"
              lineJoin="round"
            />
          </>
        ) : legs.length ? (
          legs.map((line, index) => (
            <Polyline
              key={index}
              coordinates={line}
              strokeColor={routeColor}
              strokeWidth={5}
              lineCap="round"
              lineJoin="round"
            />
          ))
        ) : null}

        <Marker
          coordinate={pickup}
          anchor={{ x: 0.5, y: 0.5 }}
          tracksViewChanges={redraw}
          title="Pickup"
          zIndex={2}
        >
          <PickupDot palette={palette} />
        </Marker>
        <Marker
          coordinate={dropoff}
          anchor={{ x: 0.5, y: 0.5 }}
          tracksViewChanges={redraw}
          title="Drop-off"
          zIndex={2}
        >
          <DropoffSquare palette={palette} />
        </Marker>
        {withDriver && driver ? (
          <GlidingVehicle
            target={driver}
            reportedHeading={driverHeading}
            vehicle={vehicle}
            palette={palette}
            title={driverLabel}
          />
        ) : null}
      </MapView>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Recentre map"
        onPress={recenter}
        hitSlop={6}
        style={({ pressed }) => [
          styles.recenter,
          follow ? styles.recenterRound : styles.recenterPill,
          { backgroundColor: palette.card, bottom: bottomInset + 14, opacity: pressed ? 0.8 : 1 },
        ]}
      >
        <LocateFixed
          size={18}
          color={follow ? palette.text : palette.brandText}
          strokeWidth={2.3}
        />
        {follow ? null : (
          <Text style={[styles.recenterText, { color: palette.text }]}>Recenter</Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  recenter: {
    alignItems: "center",
    borderRadius: 22,
    elevation: 4,
    flexDirection: "row",
    gap: 7,
    height: 44,
    justifyContent: "center",
    position: "absolute",
    right: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
  },
  recenterRound: { width: 44 },
  recenterPill: { paddingHorizontal: 16 },
  recenterText: { fontFamily: FONT.bold, fontSize: 13.5 },
});

import { useColorScheme } from "nativewind";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, Text, View } from "react-native";
import MapView, { Marker, Polyline, type LatLng, type Region } from "react-native-maps";

import { RIDEY_COLORS } from "@/constants/theme";

type Props = {
  pickup: LatLng;
  destination: LatLng;
  driver?: LatLng | null;
  focus: "pickup" | "destination";
  fullscreen?: boolean;
  /** Label on the driver marker; the driver sees "You". */
  driverLabel?: string;
};

type GeoapifyRoute = {
  features?: { geometry?: { type?: string; coordinates?: number[][][] | number[][] } }[];
};

const apiKey = process.env.EXPO_PUBLIC_GEOAPIFY_API_KEY?.trim();

function getRouteCoordinates(payload: GeoapifyRoute): LatLng[] {
  const geometry = payload.features?.[0]?.geometry;
  if (!geometry?.coordinates) return [];
  const lines =
    geometry.type === "LineString"
      ? [geometry.coordinates as number[][]]
      : (geometry.coordinates as number[][][]);
  return lines.flatMap((line) =>
    line.flatMap(([longitude, latitude]) =>
      Number.isFinite(latitude) && Number.isFinite(longitude) ? [{ latitude, longitude }] : [],
    ),
  );
}

export default function RideRouteMap({
  pickup,
  destination,
  driver,
  focus,
  fullscreen = false,
  driverLabel = "Your driver",
}: Props) {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const mapRef = useRef<MapView>(null);
  const [coordinates, setCoordinates] = useState<LatLng[]>([]);
  const [loading, setLoading] = useState(false);
  const routeStart = focus === "pickup" && driver ? driver : pickup;
  const routeEnd = focus === "pickup" ? pickup : destination;
  const initialRegion = useMemo<Region>(() => {
    const centerLatitude = (pickup.latitude + destination.latitude) / 2;
    const centerLongitude = (pickup.longitude + destination.longitude) / 2;
    return {
      latitude: centerLatitude,
      longitude: centerLongitude,
      latitudeDelta: Math.max(0.025, Math.abs(pickup.latitude - destination.latitude) * 1.7),
      longitudeDelta: Math.max(0.025, Math.abs(pickup.longitude - destination.longitude) * 1.7),
    };
  }, [pickup.latitude, pickup.longitude, destination.latitude, destination.longitude]);

  useEffect(() => {
    if (!apiKey) return;
    const controller = new AbortController();
    const waypoints = `${routeStart.latitude},${routeStart.longitude}|${routeEnd.latitude},${routeEnd.longitude}`;
    const params = new URLSearchParams({ waypoints, mode: "drive", format: "geojson", apiKey });
    setLoading(true);
    fetch(`https://api.geoapify.com/v1/routing?${params.toString()}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Route request failed");
        return response.json() as Promise<GeoapifyRoute>;
      })
      .then((payload) => setCoordinates(getRouteCoordinates(payload)))
      .catch((error: unknown) => {
        if (!(error instanceof Error) || error.name !== "AbortError") setCoordinates([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [
    focus,
    pickup.latitude,
    pickup.longitude,
    destination.latitude,
    destination.longitude,
    routeStart.latitude,
    routeStart.longitude,
    routeEnd.latitude,
    routeEnd.longitude,
  ]);

  useEffect(() => {
    if (coordinates.length > 1)
      mapRef.current?.fitToCoordinates(coordinates, {
        edgePadding: { top: 36, right: 36, bottom: 36, left: 36 },
        animated: true,
      });
  }, [coordinates]);

  return (
    <View
      style={[
        fullscreen ? styles.fullscreenFrame : styles.frame,
        { backgroundColor: dark ? "#17222C" : "#EEF0EB" },
      ]}
    >
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion}
        // mutedStandard is a MapKit-only style; Google Maps on Android rejects it.
        mapType={Platform.OS === "ios" ? "mutedStandard" : "standard"}
        showsPointsOfInterest={false}
        showsCompass
        userInterfaceStyle={dark ? "dark" : "light"}
      >
        {coordinates.length > 1 ? (
          <Polyline
            coordinates={coordinates}
            strokeColor={RIDEY_COLORS.accent}
            strokeWidth={5}
            lineCap="round"
            lineJoin="round"
          />
        ) : null}
        <Marker coordinate={pickup} title="Pickup" pinColor="#33A36B" />
        <Marker coordinate={destination} title="Destination" pinColor="#E35B52" />
        {driver ? <Marker coordinate={driver} title={driverLabel} pinColor="#32A875" /> : null}
      </MapView>
      <View
        style={[
          styles.badge,
          // Full-screen maps have a back button top-left and a sheet overlapping the bottom.
          fullscreen && { bottom: 36, left: undefined, right: 12, top: undefined },
          { backgroundColor: dark ? "rgba(16,21,24,0.92)" : "rgba(255,255,255,0.94)" },
        ]}
      >
        {loading ? <ActivityIndicator size="small" color={RIDEY_COLORS.accent} /> : null}
        <Text style={[styles.badgeText, { color: dark ? "#F5F7F5" : "#20221F" }]}>
          {loading ? "Loading route" : focus === "pickup" ? "Route to pickup" : "Trip route"}
        </Text>
      </View>
      {!apiKey ? (
        <View style={styles.missingKey}>
          <Text style={styles.missingKeyText}>Route preview needs Geoapify</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fullscreenFrame: { ...StyleSheet.absoluteFillObject, borderRadius: 0, overflow: "hidden" },
  frame: { borderRadius: 21, height: 218, marginTop: 14, overflow: "hidden" },
  badge: {
    alignItems: "center",
    borderRadius: 99,
    flexDirection: "row",
    gap: 7,
    left: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    position: "absolute",
    top: 12,
  },
  badgeText: { fontSize: 10, fontWeight: "800" },
  missingKey: {
    backgroundColor: "rgba(16,21,24,0.86)",
    borderRadius: 10,
    bottom: 10,
    left: 10,
    paddingHorizontal: 9,
    paddingVertical: 6,
    position: "absolute",
  },
  missingKeyText: { color: "#F5F7F5", fontSize: 9, fontWeight: "700" },
});

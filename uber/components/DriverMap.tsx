import { LocateFixed } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import MapView, { Circle, Marker, Polyline, type LatLng } from "react-native-maps";

import { DropoffSquare, useMarkerRedraw } from "@/components/MapMarkers";
import { FONT, usePalette } from "@/components/ui/RideyUI";
import { DARK_MAP_STYLE } from "@/lib/map-style";
import { fetchRouteLegs } from "@/lib/routes";

export type MapRequest = {
  id: number;
  pickup: LatLng;
  destination: LatLng;
  /** Short text on the pickup pin, e.g. the fare. */
  label: string;
};

/** A busy pickup area, drawn as a soft circle. */
export type MapHotspot = LatLng & { label: string; recent: number; usual: number };

/** Used only until the first location fix arrives. */
const FALLBACK_CENTER = { latitude: 5.6037, longitude: -0.187 };
const PADDING = { top: 60, right: 50, bottom: 60, left: 50 };

/**
 * Driver home map: the driver's position, a fare pin at each waiting rider,
 * and for the selected request the route to the pickup and on to the drop-off.
 */
export default function DriverMap({
  me,
  requests,
  selectedId,
  onSelect,
  online,
  height,
  hotspots = [],
}: {
  me: LatLng | null;
  requests: MapRequest[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  online: boolean;
  height: number;
  /** Where riders usually ask for rides at this time; shown while there are no requests. */
  hotspots?: MapHotspot[];
}) {
  const palette = usePalette();
  const mapRef = useRef<MapView>(null);
  const [ready, setReady] = useState(false);
  const [legs, setLegs] = useState<LatLng[][]>([]);
  const selected = requests.find((request) => request.id === selectedId) ?? null;
  const requestKey = requests.map((request) => request.id).join(",");
  const redraw = useMarkerRedraw(`${requestKey}|${selectedId}|${palette.dark}`);

  // Re-route when the selection changes or the driver has moved about a kilometre.
  const meCell = me ? `${me.latitude.toFixed(2)},${me.longitude.toFixed(2)}` : "";
  const meRef = useRef(me);
  meRef.current = me;
  useEffect(() => {
    setLegs([]);
    if (!selected) return;
    const controller = new AbortController();
    const stops = [
      ...(meRef.current ? [meRef.current] : []),
      selected.pickup,
      selected.destination,
    ];
    fetchRouteLegs(stops, controller.signal)
      .then(setLegs)
      .catch(() => undefined);
    return () => controller.abort();
    // `selected` is looked up from the id; its coordinates don't change for a request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, meCell]);

  const hasMe = !!me;
  const fit = useCallback(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const here = meRef.current;
    const points: LatLng[] = selected
      ? [...(here ? [here] : []), selected.pickup, selected.destination]
      : [...(here ? [here] : []), ...requests.map((request) => request.pickup)];
    if (points.length >= 2) {
      map.fitToCoordinates(points, { edgePadding: PADDING, animated: true });
    } else if (points.length === 1) {
      map.animateToRegion(
        { ...points[0], latitudeDelta: 0.03, longitudeDelta: 0.03 },
        Platform.OS === "android" ? 500 : 400,
      );
    }
    // Refit on new requests or a new selection, not on every position update,
    // so the map doesn't jump while the driver is looking around.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, requestKey, selectedId, hasMe]);

  useEffect(() => {
    fit();
  }, [fit]);

  const initialRegion = useMemo(
    () => ({ ...(me ?? FALLBACK_CENTER), latitudeDelta: 0.05, longitudeDelta: 0.05 }),
    // Only the first render's position matters for the initial region.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const status = !online
    ? "You're offline"
    : requests.length
      ? `${requests.length} ${requests.length === 1 ? "request" : "requests"} near you`
      : "Looking for riders near you";

  return (
    <View
      style={[
        styles.frame,
        { height, backgroundColor: palette.raised, borderColor: palette.border },
      ]}
    >
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion}
        onMapReady={() => setReady(true)}
        mapType={Platform.OS === "ios" ? "mutedStandard" : "standard"}
        userInterfaceStyle={palette.dark ? "dark" : "light"}
        customMapStyle={Platform.OS === "android" && palette.dark ? DARK_MAP_STYLE : undefined}
        showsPointsOfInterest={false}
        toolbarEnabled={false}
      >
        {online && !requests.length
          ? hotspots.map((spot) => (
              <Circle
                key={`${spot.latitude},${spot.longitude}`}
                center={spot}
                radius={spot.recent ? 650 : 500}
                fillColor={`${palette.brand}${spot.recent ? "40" : "26"}`}
                strokeColor={`${palette.brand}99`}
                strokeWidth={1}
              />
            ))
          : null}

        {legs.length > 1 ? (
          // With the driver's position: leg 1 is to the pickup, leg 2 is the trip.
          <>
            <Polyline
              coordinates={legs[0]}
              strokeColor={palette.brand}
              strokeWidth={5}
              lineDashPattern={[8, 8]}
              lineCap="round"
            />
            <Polyline
              coordinates={legs[1]}
              strokeColor={palette.dark ? "#E8EAEF" : "#1E2025"}
              strokeWidth={4}
              lineCap="round"
              lineJoin="round"
            />
          </>
        ) : legs.length === 1 ? (
          <Polyline
            coordinates={legs[0]}
            strokeColor={palette.dark ? "#E8EAEF" : "#1E2025"}
            strokeWidth={4}
            lineCap="round"
            lineJoin="round"
          />
        ) : null}

        {selected ? (
          <Marker
            coordinate={selected.destination}
            anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={redraw}
            title="Drop-off"
          >
            <DropoffSquare palette={palette} />
          </Marker>
        ) : null}

        {requests.map((request) => {
          const active = request.id === selectedId;
          return (
            <Marker
              key={request.id}
              coordinate={request.pickup}
              anchor={{ x: 0.5, y: 1 }}
              tracksViewChanges={redraw}
              zIndex={active ? 30 : 20}
              onPress={() => onSelect(request.id)}
            >
              <View style={styles.pinWrap}>
                <View
                  style={[
                    styles.pin,
                    {
                      backgroundColor: active ? palette.brand : palette.card,
                      borderColor: active ? palette.brand : palette.strongBorder,
                    },
                  ]}
                >
                  <Text
                    style={[styles.pinText, { color: active ? palette.onBrand : palette.text }]}
                  >
                    {request.label}
                  </Text>
                </View>
                <View
                  style={[
                    styles.pinTip,
                    { borderTopColor: active ? palette.brand : palette.strongBorder },
                  ]}
                />
              </View>
            </Marker>
          );
        })}

        {me ? (
          <Marker
            coordinate={me}
            anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={redraw}
            zIndex={5}
            title="You"
          >
            <View style={[styles.meHalo, { backgroundColor: `${palette.brand}33` }]}>
              <View
                style={[styles.meDot, { backgroundColor: online ? palette.brand : palette.faint }]}
              />
            </View>
          </Marker>
        ) : null}
      </MapView>

      <View style={[styles.status, { backgroundColor: palette.card }]}>
        <View
          style={[styles.statusDot, { backgroundColor: online ? palette.brand : palette.faint }]}
        />
        <Text style={[styles.statusText, { color: palette.text }]}>{status}</Text>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Recentre map"
        onPress={fit}
        hitSlop={6}
        style={({ pressed }) => [
          styles.recenter,
          { backgroundColor: palette.card, opacity: pressed ? 0.8 : 1 },
        ]}
      >
        <LocateFixed size={18} color={palette.text} strokeWidth={2.2} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: 24, borderWidth: 1, overflow: "hidden" },
  pinWrap: { alignItems: "center" },
  pin: { borderRadius: 999, borderWidth: 1.5, paddingHorizontal: 10, paddingVertical: 5 },
  pinText: { fontFamily: FONT.extrabold, fontSize: 12.5 },
  pinTip: {
    borderLeftColor: "transparent",
    borderLeftWidth: 6,
    borderRightColor: "transparent",
    borderRightWidth: 6,
    borderTopWidth: 7,
    height: 0,
    marginTop: -1,
    width: 0,
  },
  meHalo: {
    alignItems: "center",
    borderRadius: 16,
    height: 32,
    justifyContent: "center",
    width: 32,
  },
  meDot: { borderColor: "#FFFFFF", borderRadius: 9, borderWidth: 3, height: 18, width: 18 },
  status: {
    alignItems: "center",
    borderRadius: 999,
    elevation: 3,
    flexDirection: "row",
    gap: 7,
    left: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    position: "absolute",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    top: 12,
  },
  statusDot: { borderRadius: 4, height: 8, width: 8 },
  statusText: { fontFamily: FONT.bold, fontSize: 12.5 },
  recenter: {
    alignItems: "center",
    borderRadius: 20,
    bottom: 12,
    elevation: 3,
    height: 40,
    justifyContent: "center",
    position: "absolute",
    right: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    width: 40,
  },
});

import * as Location from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
import { CheckCircle2, MapPinOff, X } from "lucide-react-native";
import { useEffect, useState, type ComponentType } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, FONT, usePalette } from "@/components/ui/RideyUI";
import { inAppNavigationAvailable } from "@/lib/in-app-navigation";

type LatLng = { latitude: number; longitude: number };
type NavigationViewProps = {
  coordinates: LatLng[];
  style?: object;
  locale?: string;
  voiceUnits?: "imperial" | "metric";
  routeProfile?: string;
  disableAlternativeRoutes?: boolean;
  onCancelNavigation?: () => void;
  onFinalDestinationArrival?: () => void;
  onRouteFailedToLoad?: (event: { nativeEvent: { errorMessage: string } }) => void;
};

// Loaded only in builds that include the Mapbox native code; Expo Go would crash importing it.
const MapboxNavigationView: ComponentType<NavigationViewProps> | null = inAppNavigationAvailable
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("@badatgil/expo-mapbox-navigation").MapboxNavigationView
  : null;

/**
 * Full-screen turn-by-turn navigation for drivers, inside Ridey: spoken
 * directions, lane guidance and rerouting from the Mapbox Navigation SDK.
 * The trip screen stays open underneath, so location sharing keeps running.
 */
export default function Navigate() {
  const palette = usePalette();
  const params = useLocalSearchParams<{
    latitude?: string;
    longitude?: string;
    label?: string;
    stop?: string;
  }>();
  const target = { latitude: Number(params.latitude), longitude: Number(params.longitude) };
  const validTarget = Number.isFinite(target.latitude) && Number.isFinite(target.longitude);
  const stop = params.stop === "dropoff" ? "drop-off" : "pickup";
  const [origin, setOrigin] = useState<LatLng | null>(null);
  const [problem, setProblem] = useState("");
  const [arrived, setArrived] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        if (!cancelled) setProblem("Allow location access to start navigation.");
        return;
      }
      const fix =
        (await Location.getLastKnownPositionAsync({ maxAge: 30_000 }).catch(() => null)) ??
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(
          () => null,
        ));
      if (cancelled) return;
      if (fix) setOrigin({ latitude: fix.coords.latitude, longitude: fix.coords.longitude });
      else setProblem("We couldn't find your location. Check that GPS is on.");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const back = () => router.back();

  if (!MapboxNavigationView || !validTarget || problem) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: palette.canvas }]}>
        <MapPinOff size={30} color={palette.muted} />
        <Text style={[styles.title, { color: palette.text }]}>Navigation can't start</Text>
        <Text style={[styles.body, { color: palette.muted }]}>
          {problem ||
            (validTarget
              ? "In-app navigation isn't part of this version of the app."
              : "This trip has no location to navigate to.")}
        </Text>
        <Button
          label="Back to trip"
          onPress={back}
          style={{ marginTop: 20, alignSelf: "stretch" }}
        />
      </SafeAreaView>
    );
  }

  if (!origin) {
    return (
      <View style={[styles.center, { backgroundColor: palette.canvas }]}>
        <ActivityIndicator color={palette.brand} />
        <Text style={[styles.body, { color: palette.muted }]}>Finding your location…</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: palette.canvas }}>
      <MapboxNavigationView
        style={StyleSheet.absoluteFill}
        coordinates={[origin, target]}
        locale="en"
        voiceUnits="metric"
        // Android takes the profile without the "mapbox/" prefix.
        routeProfile={Platform.OS === "android" ? "driving-traffic" : "mapbox/driving-traffic"}
        disableAlternativeRoutes
        onCancelNavigation={back}
        onFinalDestinationArrival={() => setArrived(true)}
        onRouteFailedToLoad={(event) =>
          setProblem(event.nativeEvent.errorMessage || "We couldn't load a route.")
        }
      />

      <SafeAreaView edges={["top"]} pointerEvents="box-none" style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to trip"
          onPress={back}
          style={({ pressed }) => [
            styles.close,
            { backgroundColor: palette.card, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <X size={18} color={palette.text} />
          <Text style={[styles.closeText, { color: palette.text }]}>Trip</Text>
        </Pressable>
      </SafeAreaView>

      {arrived ? (
        <SafeAreaView
          edges={["bottom"]}
          style={[styles.arrived, { backgroundColor: palette.card }]}
        >
          <View style={styles.arrivedRow}>
            <CheckCircle2 size={26} color={palette.brandText} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.arrivedTitle, { color: palette.text }]}>
                You've reached the {stop}
              </Text>
              {params.label ? (
                <Text
                  style={[styles.body, { color: palette.muted, textAlign: "left" }]}
                  numberOfLines={1}
                >
                  {params.label}
                </Text>
              ) : null}
            </View>
          </View>
          <Button label="Back to trip" size="lg" onPress={back} style={{ marginTop: 14 }} />
        </SafeAreaView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", flex: 1, gap: 10, justifyContent: "center", padding: 32 },
  title: { fontFamily: FONT.extrabold, fontSize: 20, marginTop: 6 },
  body: { fontFamily: FONT.medium, fontSize: 14, lineHeight: 20, textAlign: "center" },
  top: { left: 14, position: "absolute", top: 8 },
  close: {
    alignItems: "center",
    borderRadius: 22,
    elevation: 4,
    flexDirection: "row",
    gap: 6,
    height: 44,
    paddingHorizontal: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
  closeText: { fontFamily: FONT.bold, fontSize: 14 },
  arrived: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    bottom: 0,
    elevation: 12,
    left: 0,
    padding: 20,
    position: "absolute",
    right: 0,
  },
  arrivedRow: { alignItems: "center", flexDirection: "row", gap: 12 },
  arrivedTitle: { fontFamily: FONT.extrabold, fontSize: 18 },
});

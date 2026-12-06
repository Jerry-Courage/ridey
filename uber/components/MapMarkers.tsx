import { Bike, CarFront, Navigation, Navigation2 } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { Marker, type LatLng } from "react-native-maps";

import { lerpAngle, lerpPoint, metersBetween, nextHeading } from "@/lib/motion";

import type { Palette } from "@/components/ui/RideyUI";

/**
 * Custom-view markers on Android are drawn once as a bitmap. Keep redrawing
 * briefly after their content changes, then stop so the map stays smooth.
 */
export function useMarkerRedraw(key: string) {
  const [redraw, setRedraw] = useState(true);
  useEffect(() => {
    setRedraw(true);
    const timer = setTimeout(() => setRedraw(false), 700);
    return () => clearTimeout(timer);
  }, [key]);
  return redraw;
}

/** Green ring for the pickup point. */
export function PickupDot({ palette }: { palette: Palette }) {
  return (
    <View style={[styles.pickup, { borderColor: palette.brand, backgroundColor: "#FFFFFF" }]}>
      <View style={[styles.pickupCore, { backgroundColor: palette.brand }]} />
    </View>
  );
}

/** Dark square for the drop-off point. */
export function DropoffSquare({ palette }: { palette: Palette }) {
  return (
    <View
      style={[
        styles.dropoff,
        { backgroundColor: palette.dark ? "#F2F5F2" : "#1F2420", borderColor: "#FFFFFF" },
      ]}
    >
      <View
        style={[styles.dropoffCore, { backgroundColor: palette.dark ? "#1F2420" : "#FFFFFF" }]}
      />
    </View>
  );
}

/** The driver's vehicle: a round badge with the vehicle icon. */
export function VehicleBadge({ palette, vehicle = "car" }: { palette: Palette; vehicle?: string }) {
  const Icon = vehicle === "bike" ? Bike : vehicle === "keke" ? Navigation : CarFront;
  return (
    <View style={[styles.vehicle, { backgroundColor: palette.brand }]}>
      <Icon size={18} color={palette.onBrand} strokeWidth={2.4} />
    </View>
  );
}

/** Seen from above, nose pointing north, so it can be turned to face the road. */
export function TopDownVehicle({
  palette,
  vehicle = "car",
}: {
  palette: Palette;
  vehicle?: string;
}) {
  if (vehicle === "bike")
    return (
      <View style={styles.vehicleBox}>
        <View style={[styles.arrow, { backgroundColor: palette.brand }]}>
          <Navigation2 size={17} color={palette.onBrand} fill={palette.onBrand} strokeWidth={2} />
        </View>
      </View>
    );
  const keke = vehicle === "keke";
  return (
    <View style={styles.vehicleBox}>
      <View style={[styles.carBody, { backgroundColor: palette.brand, height: keke ? 26 : 34 }]}>
        <View style={[styles.windshield, { top: keke ? 4 : 7 }]} />
        {keke ? null : <View style={styles.rearWindow} />}
      </View>
    </View>
  );
}

/** Time a glide takes; about the gap between position updates, so the car never stops. */
const GLIDE_MS = 3800;

/**
 * The driver's vehicle, gliding from its last position to each new one and
 * turning to face the way it's going, instead of jumping every few seconds.
 */
export function GlidingVehicle({
  target,
  reportedHeading,
  vehicle,
  palette,
  title,
}: {
  target: LatLng;
  reportedHeading?: number | null;
  vehicle?: string;
  palette: Palette;
  title: string;
}) {
  const [shown, setShown] = useState({ point: target, heading: reportedHeading ?? 0 });
  const current = useRef(shown);
  const headingRef = useRef(reportedHeading);
  headingRef.current = reportedHeading;
  const redraw = useMarkerRedraw(`${vehicle}|${palette.dark}`);

  useEffect(() => {
    const from = current.current;
    const to = { latitude: target.latitude, longitude: target.longitude };
    const heading = nextHeading(from.point, to, from.heading, headingRef.current);
    // A big jump (first fix, or a long gap) isn't a drive: just place it.
    if (metersBetween(from.point, to) > 1500) {
      current.current = { point: to, heading };
      setShown(current.current);
      return;
    }
    let frame = 0;
    let painted = 0;
    const started = Date.now();
    const step = () => {
      const now = Date.now();
      const t = Math.min(1, (now - started) / GLIDE_MS);
      if (now - painted >= 33 || t === 1) {
        painted = now;
        current.current = {
          point: lerpPoint(from.point, to, t),
          heading: lerpAngle(from.heading, heading, Math.min(1, t * 4)),
        };
        setShown(current.current);
      }
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target.latitude, target.longitude]);

  // Android turns the marker natively; iOS turns the view inside it.
  const android = Platform.OS === "android";
  return (
    <Marker
      coordinate={shown.point}
      anchor={{ x: 0.5, y: 0.5 }}
      flat={android}
      rotation={android ? shown.heading : 0}
      tracksViewChanges={android ? redraw : true}
      title={title}
      zIndex={5}
    >
      <View style={android ? undefined : { transform: [{ rotate: `${shown.heading}deg` }] }}>
        <TopDownVehicle palette={palette} vehicle={vehicle} />
      </View>
    </Marker>
  );
}

const shadow = {
  elevation: 4,
  shadowColor: "#000",
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.25,
  shadowRadius: 4,
};

const styles = StyleSheet.create({
  pickup: {
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 4,
    height: 24,
    justifyContent: "center",
    width: 24,
    ...shadow,
  },
  pickupCore: { borderRadius: 3, height: 6, width: 6 },
  dropoff: {
    alignItems: "center",
    borderRadius: 5,
    borderWidth: 2,
    height: 22,
    justifyContent: "center",
    width: 22,
    ...shadow,
  },
  dropoffCore: { borderRadius: 1.5, height: 7, width: 7 },
  vehicleBox: { alignItems: "center", height: 44, justifyContent: "center", width: 44 },
  carBody: {
    alignItems: "center",
    borderColor: "#FFFFFF",
    borderRadius: 8,
    borderWidth: 2,
    width: 20,
    ...shadow,
  },
  windshield: {
    backgroundColor: "rgba(7,18,12,0.55)",
    borderRadius: 2,
    height: 6,
    position: "absolute",
    width: 12,
  },
  rearWindow: {
    backgroundColor: "rgba(7,18,12,0.4)",
    borderRadius: 2,
    bottom: 5,
    height: 4,
    position: "absolute",
    width: 11,
  },
  arrow: {
    alignItems: "center",
    borderColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 2.5,
    height: 32,
    justifyContent: "center",
    width: 32,
    ...shadow,
  },
  vehicle: {
    alignItems: "center",
    borderColor: "#FFFFFF",
    borderRadius: 19,
    borderWidth: 3,
    height: 38,
    justifyContent: "center",
    width: 38,
    ...shadow,
  },
});

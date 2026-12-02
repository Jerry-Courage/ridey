import { useColorScheme } from "nativewind";
import { StyleSheet, Text, View } from "react-native";

type Props = {
  pickup: { latitude: number; longitude: number };
  destination: { latitude: number; longitude: number };
  driver?: { latitude: number; longitude: number } | null;
  focus: "pickup" | "destination";
};

export default function RideRouteMap({ focus, driver }: Props) {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const panel = dark ? "#18222B" : "#EEF0EB";
  const text = dark ? "#F5F7F5" : "#20221F";
  const muted = dark ? "#A7ADA8" : "#555E57";
  return (
    <View
      style={[styles.frame, { backgroundColor: panel }]}
      accessibilityLabel={focus === "pickup" ? "Route preview to pickup" : "Trip route preview"}
    >
      <View style={styles.grid} />
      <View style={[styles.route, { backgroundColor: "#1D7653" }]} />
      <View style={[styles.marker, styles.pickup, { backgroundColor: "#35A879" }]} />
      <View style={[styles.marker, styles.destination, { backgroundColor: "#E35B52" }]} />
      {driver ? (
        <View style={[styles.marker, styles.driver, { backgroundColor: "#32A875" }]} />
      ) : null}
      <View
        style={[
          styles.badge,
          { backgroundColor: dark ? "rgba(16,21,24,0.94)" : "rgba(255,255,255,0.95)" },
        ]}
      >
        <Text style={[styles.title, { color: text }]}>
          {focus === "pickup" ? "Route to pickup" : "Trip route"}
        </Text>
        <Text style={[styles.note, { color: muted }]}>
          Open Apple Maps from the ride screen for navigation
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: 21, height: 218, marginTop: 14, overflow: "hidden", position: "relative" },
  grid: {
    borderColor: "rgba(127,139,128,0.18)",
    borderLeftWidth: 1,
    borderRightWidth: 1,
    height: 290,
    left: "36%",
    position: "absolute",
    top: -38,
    transform: [{ rotate: "28deg" }],
    width: "28%",
  },
  route: {
    borderRadius: 5,
    height: 8,
    left: "22%",
    position: "absolute",
    top: "52%",
    transform: [{ rotate: "-26deg" }],
    width: "58%",
  },
  marker: {
    borderColor: "white",
    borderRadius: 10,
    borderWidth: 3,
    height: 18,
    position: "absolute",
    width: 18,
  },
  pickup: { left: "19%", top: "61%" },
  destination: { right: "17%", top: "38%" },
  driver: { left: "49%", top: "48%" },
  badge: {
    borderRadius: 15,
    bottom: 12,
    left: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    position: "absolute",
  },
  title: { fontSize: 10, fontWeight: "900" },
  note: { fontSize: 8, marginTop: 3 },
});

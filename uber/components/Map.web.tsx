import { useColorScheme } from "nativewind";
import { StyleSheet, Text, View } from "react-native";

import { RIDEY_COLORS } from "@/constants/theme";
import { useLocationStore } from "@/store";

/** Browser preview fallback; native builds continue using the interactive MapView. */
export default function Map() {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const { userAddress, destinationAddress } = useLocationStore();
  return (
    <View style={[styles.container, { backgroundColor: dark ? "#17212D" : "#ECEFE9" }]}>
      <View style={styles.grid} />
      <View style={[styles.pin, { backgroundColor: RIDEY_COLORS.accent }]}>
        <Text style={styles.pinText}>●</Text>
      </View>
      <View style={[styles.label, { backgroundColor: dark ? "#101512" : "#FFFFFF" }]}>
        <Text style={[styles.labelText, { color: dark ? "#F5F7F5" : "#171819" }]} numberOfLines={1}>
          {userAddress || "Choose a pickup"}
        </Text>
        {destinationAddress ? (
          <Text
            style={[styles.destination, { color: dark ? "#A7ADA8" : "#555E57" }]}
            numberOfLines={1}
          >
            → {destinationAddress}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    borderRadius: 18,
    minHeight: 210,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  grid: {
    position: "absolute",
    width: "140%",
    height: "140%",
    borderWidth: 1,
    borderColor: "rgba(145,155,147,0.35)",
    transform: [{ rotate: "-18deg" }],
  },
  pin: { alignItems: "center", borderRadius: 19, height: 38, justifyContent: "center", width: 38 },
  pinText: { color: "#171819", fontSize: 15 },
  label: {
    borderRadius: 13,
    bottom: 12,
    left: 12,
    maxWidth: "86%",
    paddingHorizontal: 12,
    paddingVertical: 9,
    position: "absolute",
  },
  labelText: { fontSize: 11, fontWeight: "800" },
  destination: { fontSize: 10, marginTop: 3 },
});

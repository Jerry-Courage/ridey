import { ArrowLeft } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Button, FONT, usePalette } from "@/components/ui/RideyUI";

import type { Place } from "@/lib/copilot";

/** The web build has no native map; send the rider to search instead. */
export default function LocationPicker({
  onClose,
  onSearch,
}: {
  purpose: "pickup" | "destination";
  initial?: { latitude: number; longitude: number } | null;
  onConfirm: (place: Place) => void;
  onClose: () => void;
  onSearch?: () => void;
}) {
  const palette = usePalette();
  return (
    <View style={[StyleSheet.absoluteFill, styles.wrap, { backgroundColor: palette.canvas }]}>
      <Pressable accessibilityRole="button" onPress={onClose} style={styles.back}>
        <ArrowLeft size={20} color={palette.text} />
      </Pressable>
      <Text style={[styles.text, { color: palette.text }]}>
        Picking on the map works in the mobile app.
      </Text>
      {onSearch ? (
        <Button label="Search instead" onPress={onSearch} style={{ marginTop: 16 }} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center", padding: 24 },
  back: { left: 16, position: "absolute", top: 16 },
  text: { fontFamily: FONT.bold, fontSize: 15, textAlign: "center" },
});

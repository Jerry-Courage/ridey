import { Moon, Smartphone, Sun, type LucideIcon } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { FONT, usePalette } from "@/components/ui/RideyUI";
import { useThemePreference, type ThemePreference } from "@/context/theme-context";

const CHOICES: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: "system", label: "Auto", icon: Smartphone },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

/** Auto / Light / Dark, saved on the phone. */
export function ThemeChooser() {
  const palette = usePalette();
  const { preference, setPreference } = useThemePreference();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Appearance"
      style={[styles.track, { backgroundColor: palette.raised }]}
    >
      {CHOICES.map(({ value, label, icon: Icon }) => {
        const active = value === preference;
        return (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={label}
            onPress={() => setPreference(value)}
            style={[
              styles.item,
              active && {
                backgroundColor: palette.card,
                borderColor: palette.border,
                shadowOpacity: palette.dark ? 0 : 0.08,
              },
            ]}
          >
            <Icon size={15} color={active ? palette.brandText : palette.muted} strokeWidth={2.3} />
            <Text style={[styles.label, { color: active ? palette.text : palette.muted }]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { borderRadius: 14, flexDirection: "row", gap: 4, padding: 4 },
  item: {
    alignItems: "center",
    borderColor: "transparent",
    borderRadius: 11,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    gap: 6,
    justifyContent: "center",
    paddingVertical: 9,
    shadowColor: "#0E1628",
    shadowOffset: { height: 2, width: 0 },
    shadowOpacity: 0,
    shadowRadius: 6,
  },
  label: { fontFamily: FONT.bold, fontSize: 13 },
});

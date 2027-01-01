import { StyleProp, StyleSheet, View, ViewStyle } from "react-native";

import type { LucideIcon } from "lucide-react-native";

type IconTone = "brand" | "neutral" | "success" | "warning";

interface RideyIconBadgeProps {
  icon: LucideIcon;
  dark: boolean;
  size?: number;
  iconSize?: number;
  tone?: IconTone;
  style?: StyleProp<ViewStyle>;
}

const tones: Record<
  IconTone,
  {
    light: string;
    dark: string;
    borderLight: string;
    borderDark: string;
    iconLight: string;
    iconDark: string;
  }
> = {
  brand: {
    light: "#D8E3FD",
    dark: "rgba(43,108,240,0.16)",
    borderLight: "#A8B9DF",
    borderDark: "rgba(43,108,240,0.30)",
    iconLight: "#1D56D6",
    iconDark: "#2B6CF0",
  },
  neutral: {
    light: "#F4F3EF",
    dark: "#1B2233",
    borderLight: "#DBDFE8",
    borderDark: "rgba(255,255,255,0.10)",
    iconLight: "#4D515A",
    iconDark: "#D0D3DA",
  },
  success: {
    light: "#DCE7FF",
    dark: "rgba(53,213,154,0.12)",
    borderLight: "#A6C1FF",
    borderDark: "rgba(53,213,154,0.24)",
    iconLight: "#1D56D6",
    iconDark: "#7FA6FF",
  },
  warning: {
    light: "#FFF0DA",
    dark: "rgba(255,181,71,0.12)",
    borderLight: "#F4D6A9",
    borderDark: "rgba(255,181,71,0.24)",
    iconLight: "#986016",
    iconDark: "#FFBE68",
  },
};

export default function RideyIconBadge({
  icon: Icon,
  dark,
  size = 46,
  iconSize = 20,
  tone = "brand",
  style,
}: RideyIconBadgeProps) {
  const colors = tones[tone];
  return (
    <View
      accessible={false}
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.36),
          backgroundColor: dark ? colors.dark : colors.light,
          borderColor: dark ? colors.borderDark : colors.borderLight,
          shadowColor: tone === "brand" ? "#1D56D6" : "#000000",
          shadowOpacity: dark ? 0.12 : tone === "brand" ? 0.1 : 0.035,
        },
        style,
      ]}
    >
      <View pointerEvents="none" style={styles.glint} />
      <Icon size={iconSize} color={dark ? colors.iconDark : colors.iconLight} strokeWidth={2.15} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
    overflow: "hidden",
  },
  glint: {
    position: "absolute",
    top: 1,
    left: 7,
    right: 7,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255,255,255,0.70)",
  },
});

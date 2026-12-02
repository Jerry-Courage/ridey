import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { ReactNode } from "react";
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from "react-native";

interface GlassSurfaceProps {
  children?: ReactNode;
  dark: boolean;
  style?: StyleProp<ViewStyle>;
}

function supportsNativeLiquidGlass() {
  if (Platform.OS !== "ios") return false;
  try {
    return isLiquidGlassAvailable();
  } catch {
    return false;
  }
}

export default function GlassSurface({ children, dark, style }: GlassSurfaceProps) {
  const nativeGlass = supportsNativeLiquidGlass();
  const baseStyle: ViewStyle = {
    borderColor: dark ? "rgba(255,255,255,0.14)" : "#DDE1DB",
    borderRadius: 27,
    borderWidth: 1,
    backgroundColor: nativeGlass
      ? "transparent"
      : dark
        ? "rgba(20,24,22,0.86)"
        : "rgba(255,255,255,0.93)",
    overflow: "hidden",
    shadowColor: dark ? "#000000" : "#30321F",
    shadowOpacity: dark ? 0.19 : 0.075,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 4,
  };
  const specular = (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 20,
          right: 20,
          height: StyleSheet.hairlineWidth,
          backgroundColor: dark ? "rgba(255,255,255,0.24)" : "rgba(255,255,255,0.90)",
        }}
      />
      <View
        style={{
          position: "absolute",
          bottom: -74,
          left: -52,
          width: 148,
          height: 112,
          borderRadius: 74,
          backgroundColor: dark ? "rgba(50,168,117,0.035)" : "rgba(50,168,117,0.065)",
        }}
      />
      <View
        style={{
          position: "absolute",
          top: -54,
          right: -36,
          width: 132,
          height: 92,
          borderRadius: 66,
          backgroundColor: dark ? "rgba(255,255,255,0.035)" : "rgba(255,255,255,0.26)",
          transform: [{ rotate: "-24deg" }],
        }}
      />
    </View>
  );

  if (nativeGlass) {
    return (
      <GlassView
        colorScheme={dark ? "dark" : "light"}
        glassEffectStyle="regular"
        tintColor={dark ? "rgba(20,24,22,0.70)" : "rgba(255,255,255,0.88)"}
        style={[baseStyle, style]}
      >
        {specular}
        {children}
      </GlassView>
    );
  }

  return (
    <View style={[baseStyle, style]}>
      {specular}
      {children}
    </View>
  );
}

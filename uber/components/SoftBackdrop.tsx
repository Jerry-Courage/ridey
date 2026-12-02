import { ReactNode, useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";

import { RIDEY_COLORS } from "@/constants/theme";

export default function SoftBackdrop({ dark, children }: { dark: boolean; children: ReactNode }) {
  const drift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: 1,
          duration: 9000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration: 9000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [drift]);

  const floatX = drift.interpolate({ inputRange: [0, 1], outputRange: [0, 20] });
  const floatY = drift.interpolate({ inputRange: [0, 1], outputRange: [0, -9] });
  const floatBack = drift.interpolate({ inputRange: [0, 1], outputRange: [0, -12] });

  return (
    <View
      className="flex-1"
      style={{ backgroundColor: dark ? RIDEY_COLORS.background : RIDEY_COLORS.light.background }}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Animated.View
          style={{
            position: "absolute",
            top: -110,
            right: -115,
            width: 380,
            height: 380,
            borderRadius: 190,
            backgroundColor: dark ? "rgba(50,168,117,0.045)" : "rgba(50,168,117,0.075)",
            transform: [{ translateX: floatX }, { translateY: floatY }],
          }}
        />
        <Animated.View
          style={{
            position: "absolute",
            top: 245,
            left: -180,
            width: 420,
            height: 420,
            borderRadius: 210,
            backgroundColor: dark ? "rgba(255,255,255,0.018)" : "rgba(224,222,212,0.16)",
          }}
        />
        <Animated.View
          style={{
            position: "absolute",
            bottom: 80,
            right: -160,
            width: 360,
            height: 360,
            borderRadius: 180,
            backgroundColor: dark ? "rgba(50,168,117,0.025)" : "rgba(50,168,117,0.035)",
            transform: [{ translateX: floatBack }, { translateY: floatX }],
          }}
        />
      </View>
      {children}
    </View>
  );
}

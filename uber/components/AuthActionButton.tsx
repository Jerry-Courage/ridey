import { useRef } from "react";
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text } from "react-native";

import { RIDEY_COLORS } from "@/constants/theme";

interface AuthActionButtonProps {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
}

export default function AuthActionButton({
  title,
  onPress,
  loading = false,
  disabled = false,
}: AuthActionButtonProps) {
  const inactive = loading || disabled;
  const scale = useRef(new Animated.Value(1)).current;
  const animatePress = (toValue: number) => {
    Animated.spring(scale, { toValue, speed: 32, bounciness: 5, useNativeDriver: true }).start();
  };
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: inactive, busy: loading }}
        disabled={inactive}
        onPress={onPress}
        onPressIn={() => animatePress(0.975)}
        onPressOut={() => animatePress(1)}
        style={[styles.button, inactive && styles.inactive]}
      >
        {loading ? (
          <ActivityIndicator color={RIDEY_COLORS.background} />
        ) : (
          <Text style={styles.label}>{title}</Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: "center",
    backgroundColor: RIDEY_COLORS.accent,
    borderRadius: 14,
    height: 52,
    justifyContent: "center",
    marginTop: 20,
  },
  inactive: { opacity: 0.56 },
  label: { color: RIDEY_COLORS.background, fontSize: 15, fontWeight: "800" },
});

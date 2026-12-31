import { Text, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { FONT } from "@/components/ui/RideyUI";
import { RIDEY_BRAND } from "@/constants/theme";

/**
 * Ridey's app mark: a blue tile with an "R" drawn as a route, ending at a sunny
 * destination dot. assets/brand/ridey-mark.svg is the same drawing for icons.
 */
export function RideyMark({ size = 56, flat }: { size?: number; flat?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      <Defs>
        <LinearGradient id="ridey-tile" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={RIDEY_BRAND.blueLight} />
          <Stop offset="1" stopColor={RIDEY_BRAND.blueDeep} />
        </LinearGradient>
      </Defs>
      {flat ? null : <Rect width="120" height="120" rx="34" fill="url(#ridey-tile)" />}
      <Path
        d="M40 88V34h22a18 18 0 0 1 0 36H40M58 70l15 13"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={14}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx="83" cy="91" r="9" fill={RIDEY_BRAND.sun} />
    </Svg>
  );
}

/** Mark plus the "Ridey" wordmark. */
export function RideyLogo({
  size = 40,
  color,
  style,
}: {
  size?: number;
  color: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ alignItems: "center", flexDirection: "row", gap: size * 0.28 }, style]}>
      <RideyMark size={size} />
      <Text
        style={{
          color,
          fontFamily: FONT.extrabold,
          fontSize: size * 0.72,
          letterSpacing: -size * 0.03,
        }}
      >
        Ridey
      </Text>
    </View>
  );
}

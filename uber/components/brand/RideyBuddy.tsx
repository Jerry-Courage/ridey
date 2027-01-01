import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { RIDEY_BRAND } from "@/constants/theme";

const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);

/** Width / height of the drawing, so callers can size it by width alone. */
export const BUDDY_RATIO = 200 / 170;

/**
 * Ridey's mascot: a friendly little blue car with a pin on its roof.
 * It blinks now and then unless `still` is set or the phone asks for reduced motion.
 * assets/brand/ridey-buddy.svg is the same drawing.
 */
export function RideyBuddy({ width = 160, still }: { width?: number; still?: boolean }) {
  const eye = useRef(new Animated.Value(9)).current;

  useEffect(() => {
    if (still) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const blink = () => {
      Animated.sequence([
        Animated.timing(eye, { toValue: 1, duration: 70, useNativeDriver: false }),
        Animated.timing(eye, { toValue: 9, duration: 110, useNativeDriver: false }),
      ]).start(() => {
        if (!cancelled) timer = setTimeout(blink, 2600 + Math.random() * 2400);
      });
    };
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!reduced && !cancelled) timer = setTimeout(blink, 900);
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [eye, still]);

  return (
    <Svg width={width} height={width / BUDDY_RATIO} viewBox="0 0 200 170">
      <Defs>
        <LinearGradient id="buddy-body" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={RIDEY_BRAND.blueLight} />
          <Stop offset="1" stopColor={RIDEY_BRAND.blue} />
        </LinearGradient>
      </Defs>

      <Ellipse cx="100" cy="160" rx="72" ry="7" fill="#000" opacity={0.12} />

      {/* Wheels */}
      <Rect x="36" y="116" width="30" height="38" rx="11" fill={RIDEY_BRAND.navy} />
      <Rect x="134" y="116" width="30" height="38" rx="11" fill={RIDEY_BRAND.navy} />

      {/* Roof and body */}
      <Path d="M50 80C54 42 72 30 100 30s46 12 50 50Z" fill={RIDEY_BRAND.blueLight} />
      <Rect x="20" y="70" width="160" height="72" rx="30" fill="url(#buddy-body)" />
      <Rect x="40" y="126" width="120" height="12" rx="6" fill={RIDEY_BRAND.blueDeep} />

      {/* Windscreen face */}
      <Path d="M62 76c3-22 15-30 38-30s35 8 38 30Z" fill={RIDEY_BRAND.glass} />
      <G>
        <AnimatedEllipse cx="86" cy="62" rx="6.5" ry={eye} fill={RIDEY_BRAND.navy} />
        <AnimatedEllipse cx="114" cy="62" rx="6.5" ry={eye} fill={RIDEY_BRAND.navy} />
        <Circle cx="88.5" cy="58.5" r="2.2" fill="#FFFFFF" />
        <Circle cx="116.5" cy="58.5" r="2.2" fill="#FFFFFF" />
      </G>

      {/* Headlights, cheeks and smile */}
      <Circle cx="46" cy="99" r="11" fill={RIDEY_BRAND.sun} />
      <Circle cx="46" cy="99" r="5" fill={RIDEY_BRAND.sunLight} />
      <Circle cx="154" cy="99" r="11" fill={RIDEY_BRAND.sun} />
      <Circle cx="154" cy="99" r="5" fill={RIDEY_BRAND.sunLight} />
      <Ellipse cx="72" cy="104" rx="7" ry="4" fill="#FF9BB0" opacity={0.55} />
      <Ellipse cx="128" cy="104" rx="7" ry="4" fill="#FF9BB0" opacity={0.55} />
      <Path
        d="M86 104q14 13 28 0"
        fill="none"
        stroke={RIDEY_BRAND.navy}
        strokeWidth={5}
        strokeLinecap="round"
      />

      {/* Map pin on the roof */}
      <Path
        d="M100 4a13 13 0 0 1 13 13c0 10-13 21-13 21S87 27 87 17A13 13 0 0 1 100 4Z"
        fill={RIDEY_BRAND.sun}
      />
      <Circle cx="100" cy="17" r="4.5" fill="#FFFFFF" />
    </Svg>
  );
}

import {
  Luggage,
  PawPrint,
  Snowflake,
  Sparkles,
  VolumeX,
  type LucideIcon,
} from "lucide-react-native";
import { useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, ClipPath, Defs, G, Path, Rect } from "react-native-svg";

import { RideyBuddy } from "@/components/brand/RideyBuddy";
import { FONT } from "@/components/ui/RideyUI";
import { RIDEY_BRAND } from "@/constants/theme";

type SceneProps = { size: number; dark: boolean; active: boolean; reduceMotion: boolean };

const sceneColors = (dark: boolean) => ({
  disc: dark ? "#101B33" : "#DCE7FF",
  building: dark ? "#1B2A4A" : "#C5D7FB",
  buildingFar: dark ? "#15213B" : "#D6E3FD",
  window: dark ? "#2B6CF0" : "#FFFFFF",
  road: dark ? "#1B2233" : "#2B3A5C",
  bubble: dark ? "#1B2233" : "#FFFFFF",
  bubbleText: dark ? "#F4F7FC" : RIDEY_BRAND.navy,
  muted: dark ? "#8892A6" : "#4B576C",
});

/** Pops children in one after another each time the slide becomes active. */
function usePops(count: number, active: boolean, reduceMotion: boolean) {
  const values = useRef(Array.from({ length: count }, () => new Animated.Value(0))).current;
  useEffect(() => {
    if (!active) {
      values.forEach((value) => value.setValue(0));
      return;
    }
    if (reduceMotion) {
      values.forEach((value) => value.setValue(1));
      return;
    }
    const run = Animated.stagger(
      140,
      values.map((value) =>
        Animated.spring(value, {
          toValue: 1,
          delay: 220,
          damping: 11,
          stiffness: 170,
          useNativeDriver: true,
        }),
      ),
    );
    run.start();
    return () => run.stop();
  }, [active, reduceMotion, values]);
  return values.map((value) => ({
    opacity: value,
    transform: [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
  }));
}

/** Slide 1: the mascot out in town, ready for a pickup. */
export function CityScene({ size, dark, active, reduceMotion }: SceneProps) {
  const c = sceneColors(dark);
  const [pin] = usePops(1, active, reduceMotion);

  const unit = size / 300;
  return (
    <View style={{ height: size, width: size }}>
      <Svg width={size} height={size} viewBox="0 0 300 300">
        <Defs>
          <ClipPath id="city-disc">
            <Circle cx="150" cy="150" r="142" />
          </ClipPath>
        </Defs>
        <Circle cx="150" cy="150" r="142" fill={c.disc} />
        <G clipPath="url(#city-disc)">
          <Circle cx="222" cy="86" r="24" fill={RIDEY_BRAND.sun} />
          {/* Back row of buildings */}
          <Rect x="20" y="120" width="44" height="110" rx="6" fill={c.buildingFar} />
          <Rect x="118" y="96" width="40" height="134" rx="6" fill={c.buildingFar} />
          <Rect x="236" y="132" width="50" height="98" rx="6" fill={c.buildingFar} />
          {/* Front row */}
          <Rect x="52" y="146" width="56" height="84" rx="7" fill={c.building} />
          <Rect x="160" y="128" width="62" height="102" rx="7" fill={c.building} />
          {[0, 1, 2].map((row) =>
            [0, 1].map((col) => (
              <Rect
                key={`a${row}${col}`}
                x={64 + col * 20}
                y={158 + row * 20}
                width="11"
                height="11"
                rx="2.5"
                fill={c.window}
                opacity={0.85}
              />
            )),
          )}
          {[0, 1, 2, 3].map((row) =>
            [0, 1, 2].map((col) => (
              <Rect
                key={`b${row}${col}`}
                x={172 + col * 15}
                y={140 + row * 19}
                width="9"
                height="10"
                rx="2"
                fill={c.window}
                opacity={0.85}
              />
            )),
          )}
          <Rect x="0" y="228" width="300" height="80" fill={c.road} />
          <Rect x="0" y="226" width="300" height="5" fill={RIDEY_BRAND.blue} opacity={0.5} />
        </G>
      </Svg>

      <View style={[styles.abs, { left: 78 * unit, top: 150 * unit }]}>
        <RideyBuddy width={144 * unit} />
      </View>

      <Animated.View style={[styles.abs, { left: 34 * unit, top: 64 * unit }, pin]}>
        <View style={[styles.tag, { backgroundColor: c.bubble }]}>
          <View style={[styles.tagDot, { backgroundColor: RIDEY_BRAND.sun }]} />
          <Text style={[styles.tagText, { color: c.bubbleText, fontSize: 12 * unit + 2 }]}>
            Pickup in 3 min
          </Text>
        </View>
      </Animated.View>
    </View>
  );
}

const COMFORT: { icon: LucideIcon; label: string; x: number; y: number; tint: string }[] = [
  { icon: Snowflake, label: "Cool", x: 22, y: 56, tint: "#2B6CF0" },
  { icon: VolumeX, label: "Quiet", x: 196, y: 40, tint: "#7C5CFF" },
  { icon: Luggage, label: "Bags", x: 0, y: 186, tint: "#E8890C" },
  { icon: PawPrint, label: "Pets", x: 206, y: 174, tint: "#12804F" },
];

/** Slide 2: the mascot surrounded by ride preferences. */
export function ComfortScene({ size, dark, active, reduceMotion }: SceneProps) {
  const c = sceneColors(dark);
  const pops = usePops(COMFORT.length, active, reduceMotion);
  const unit = size / 300;
  return (
    <View style={{ height: size, width: size }}>
      <Svg width={size} height={size} viewBox="0 0 300 300">
        <Circle cx="150" cy="150" r="142" fill={c.disc} />
        <Circle
          cx="150"
          cy="150"
          r="104"
          fill="none"
          stroke={RIDEY_BRAND.blue}
          strokeOpacity={0.22}
          strokeWidth={2}
          strokeDasharray="6 9"
        />
        <Circle cx="150" cy="150" r="70" fill={dark ? "#15213B" : "#FFFFFF"} />
      </Svg>
      <View style={[styles.abs, { left: 82 * unit, top: 98 * unit }]}>
        <RideyBuddy width={136 * unit} />
      </View>
      {COMFORT.map(({ icon: Icon, label, x, y, tint }, index) => (
        <Animated.View
          key={label}
          style={[styles.abs, { left: x * unit, top: y * unit }, pops[index]]}
        >
          <View style={[styles.chip, { backgroundColor: c.bubble }]}>
            <View style={[styles.chipIcon, { backgroundColor: `${tint}22` }]}>
              <Icon size={16 * unit + 4} color={tint} strokeWidth={2.3} />
            </View>
            <Text style={[styles.chipText, { color: c.bubbleText, fontSize: 12 * unit + 2 }]}>
              {label}
            </Text>
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

/** Slide 3: a quick chat with Ride Copilot. */
export function CopilotScene({ size, dark, active, reduceMotion }: SceneProps) {
  const c = sceneColors(dark);
  const [ask, reply] = usePops(2, active, reduceMotion);
  const unit = size / 300;
  const text = 12.5 * unit + 1.5;
  return (
    <View style={{ height: size, width: size }}>
      <Svg width={size} height={size} viewBox="0 0 300 300">
        <Circle cx="150" cy="150" r="142" fill={c.disc} />
        <Path
          d="M40 250 Q150 210 260 250"
          fill="none"
          stroke={RIDEY_BRAND.blue}
          strokeOpacity={0.25}
          strokeWidth={3}
          strokeDasharray="2 10"
          strokeLinecap="round"
        />
      </Svg>

      <Animated.View
        style={[styles.abs, { right: 18 * unit, top: 34 * unit, maxWidth: 200 * unit }, ask]}
      >
        <View style={[styles.bubble, styles.bubbleMine, { backgroundColor: c.bubble }]}>
          <Text style={[styles.bubbleText, { color: c.bubbleText, fontSize: text }]}>
            Airport by 6pm, I have 2 bags
          </Text>
        </View>
      </Animated.View>

      <Animated.View
        style={[styles.abs, { left: 16 * unit, top: 98 * unit, maxWidth: 214 * unit }, reply]}
      >
        <View style={[styles.bubble, styles.bubbleCopilot, { backgroundColor: RIDEY_BRAND.blue }]}>
          <View style={styles.bubbleHead}>
            <Sparkles size={text} color={RIDEY_BRAND.sun} strokeWidth={2.4} />
            <Text style={[styles.bubbleLabel, { fontSize: text - 2.5 }]}>COPILOT</Text>
          </View>
          <Text style={[styles.bubbleText, { color: "#FFFFFF", fontSize: text }]}>
            Leave at 4:45 in a car with room for your bags.
          </Text>
        </View>
      </Animated.View>

      <View style={[styles.abs, { left: 140 * unit, top: 178 * unit }]}>
        <RideyBuddy width={112 * unit} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: "absolute" },
  tag: {
    alignItems: "center",
    borderRadius: 999,
    elevation: 4,
    flexDirection: "row",
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    shadowColor: "#0E1628",
    shadowOffset: { height: 6, width: 0 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
  },
  tagDot: { borderRadius: 5, height: 9, width: 9 },
  tagText: { fontFamily: FONT.bold },
  chip: {
    alignItems: "center",
    borderRadius: 18,
    elevation: 4,
    flexDirection: "row",
    gap: 8,
    paddingLeft: 6,
    paddingRight: 13,
    paddingVertical: 6,
    shadowColor: "#0E1628",
    shadowOffset: { height: 6, width: 0 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
  },
  chipIcon: { alignItems: "center", borderRadius: 12, justifyContent: "center", padding: 7 },
  chipText: { fontFamily: FONT.bold },
  bubble: {
    borderRadius: 20,
    elevation: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    shadowColor: "#0E1628",
    shadowOffset: { height: 6, width: 0 },
    shadowOpacity: 0.14,
    shadowRadius: 14,
  },
  bubbleMine: { borderBottomRightRadius: 6 },
  bubbleCopilot: { borderBottomLeftRadius: 6 },
  bubbleHead: { alignItems: "center", flexDirection: "row", gap: 5, marginBottom: 3 },
  bubbleLabel: { color: "rgba(255,255,255,0.8)", fontFamily: FONT.extrabold, letterSpacing: 1 },
  bubbleText: { fontFamily: FONT.semibold },
});

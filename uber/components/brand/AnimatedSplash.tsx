import { StatusBar } from "expo-status-bar";
import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { RideyBuddy } from "@/components/brand/RideyBuddy";
import { FONT } from "@/components/ui/RideyUI";
import { RIDEY_BRAND } from "@/constants/theme";

// Matches the native splash (app.json): a 200pt image whose white disc holds the mascot.
const DISC = 196;
const BUDDY = 133;
const DASH = 22;
const GAP = 16;

/**
 * Plays once after the native splash: the mascot hops and drives, the name rises in,
 * then everything fades to reveal the app. About 1.8 seconds; shorter with reduced motion.
 */
export default function AnimatedSplash({ onDone }: { onDone: () => void }) {
  const pop = useRef(new Animated.Value(0)).current;
  const hop = useRef(new Animated.Value(0)).current;
  const words = useRef(new Animated.Value(0)).current;
  const road = useRef(new Animated.Value(0)).current;
  const leave = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      onDone();
    };
    const fadeOut = (delay: number) =>
      Animated.timing(leave, {
        toValue: 1,
        delay,
        duration: 380,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      });

    const drive = Animated.loop(
      Animated.timing(road, {
        toValue: 1,
        duration: 420,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

    let sequence: Animated.CompositeAnimation | undefined;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (finished) return;
      if (reduced) {
        pop.setValue(1);
        words.setValue(1);
        sequence = fadeOut(700);
        sequence.start(finish);
        return;
      }
      drive.start();
      sequence = Animated.sequence([
        Animated.parallel([
          Animated.spring(pop, { toValue: 1, damping: 9, stiffness: 180, useNativeDriver: true }),
          Animated.sequence([
            Animated.timing(hop, {
              toValue: 1,
              duration: 180,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.spring(hop, { toValue: 0, damping: 7, stiffness: 220, useNativeDriver: true }),
          ]),
        ]),
        Animated.timing(words, {
          toValue: 1,
          duration: 380,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        fadeOut(650),
      ]);
      sequence.start(finish);
    });

    // Never let the splash block the app, whatever happens to the animation.
    const safety = setTimeout(finish, 4000);
    return () => {
      clearTimeout(safety);
      drive.stop();
      sequence?.stop();
    };
  }, [hop, leave, onDone, pop, road, words]);

  const discScale = Animated.multiply(
    pop.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }),
    leave.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }),
  );

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        styles.root,
        { opacity: leave.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) },
      ]}
    >
      <StatusBar style="light" />
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="splash-bg" x1="0" y1="0" x2="0.6" y2="1">
            <Stop offset="0" stopColor={RIDEY_BRAND.blueLight} />
            <Stop offset="1" stopColor={RIDEY_BRAND.blueDeep} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#splash-bg)" />
      </Svg>
      <View style={[styles.ring, styles.ringLarge]} />
      <View style={[styles.ring, styles.ringSmall]} />

      <Animated.View style={[styles.disc, { transform: [{ scale: discScale }] }]}>
        {/* Road dashes slide left so the car looks like it's driving. */}
        <View style={styles.roadClip}>
          <Animated.View
            style={[
              styles.road,
              {
                transform: [
                  {
                    translateX: road.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, -(DASH + GAP)],
                    }),
                  },
                ],
              },
            ]}
          >
            {Array.from({ length: 9 }, (_, index) => (
              <View key={index} style={styles.dash} />
            ))}
          </Animated.View>
        </View>
        <Animated.View
          style={{
            transform: [
              { translateY: hop.interpolate({ inputRange: [0, 1], outputRange: [0, -16] }) },
              { rotate: hop.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-4deg"] }) },
            ],
          }}
        >
          <RideyBuddy width={BUDDY} />
        </Animated.View>
      </Animated.View>

      <Animated.View
        style={{
          alignItems: "center",
          marginTop: 26,
          opacity: words,
          transform: [
            { translateY: words.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
          ],
        }}
      >
        <Animated.Text style={styles.name}>Ridey</Animated.Text>
        <Animated.Text style={styles.tagline}>Get there your way</Animated.Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: "center", justifyContent: "center", zIndex: 100, elevation: 100 },
  ring: {
    borderColor: "rgba(255,255,255,0.09)",
    borderRadius: 999,
    borderWidth: 1.5,
    position: "absolute",
  },
  ringLarge: { height: 520, width: 520 },
  ringSmall: { height: 340, width: 340 },
  disc: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: DISC / 2,
    height: DISC,
    justifyContent: "center",
    overflow: "hidden",
    paddingTop: 6,
    width: DISC,
  },
  roadClip: { bottom: 34, height: 4, left: 0, overflow: "hidden", position: "absolute", right: 0 },
  road: { flexDirection: "row", gap: GAP, paddingLeft: 4 },
  dash: { backgroundColor: "#D6E2FB", borderRadius: 2, height: 4, width: DASH },
  name: {
    color: "#FFFFFF",
    fontFamily: FONT.extrabold,
    fontSize: 40,
    letterSpacing: -1.4,
  },
  tagline: {
    color: "rgba(255,255,255,0.78)",
    fontFamily: FONT.semibold,
    fontSize: 15,
    marginTop: 2,
  },
});

import { RideyIcon as Ionicons } from "@/components/RideyIcon";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  LayoutAnimation,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Swiper from "react-native-swiper";

import sceneChoices from "@/assets/images/ridey-onboarding1.png";
import sceneRiders from "@/assets/images/ridey-onboarding2.png";
import sceneRide from "@/assets/images/ridey-onboarding3.png";
import { useAuthColors } from "@/components/auth-theme";
import { onboarding } from "@/constants";
import { useThemePreference } from "@/context/theme-context";

const scenes = [sceneRide, sceneRiders, sceneChoices];

export default function Welcome() {
  const colors = useAuthColors();
  const { setPreference } = useThemePreference();
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const swiper = useRef<Swiper>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [accountIntent, setAccountIntent] = useState<AccountIntent>("rider");
  const [reduceMotion, setReduceMotion] = useState(false);
  const last = activeIndex === onboarding.length - 1;
  const artOpacity = useRef(new Animated.Value(0)).current;
  const artScale = useRef(new Animated.Value(0.93)).current;
  const artBob = useRef(new Animated.Value(0)).current;
  const copyOpacity = useRef(new Animated.Value(0)).current;
  const copyLift = useRef(new Animated.Value(9)).current;

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (mounted) setReduceMotion(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    artOpacity.setValue(0);
    artScale.setValue(0.93);
    copyOpacity.setValue(0);
    copyLift.setValue(9);
    if (reduceMotion) {
      artOpacity.setValue(1);
      artScale.setValue(1);
      copyOpacity.setValue(1);
      copyLift.setValue(0);
      return;
    }
    Animated.parallel([
      Animated.timing(artOpacity, { toValue: 1, duration: 430, useNativeDriver: true }),
      Animated.spring(artScale, {
        toValue: 1,
        damping: 15,
        stiffness: 105,
        mass: 0.8,
        useNativeDriver: true,
      }),
      Animated.timing(copyOpacity, {
        toValue: 1,
        duration: 320,
        delay: 90,
        useNativeDriver: true,
      }),
      Animated.spring(copyLift, { toValue: 0, damping: 16, stiffness: 115, useNativeDriver: true }),
    ]).start();
  }, [activeIndex, artOpacity, artScale, copyLift, copyOpacity, reduceMotion]);

  useEffect(() => {
    if (reduceMotion) {
      artBob.setValue(0);
      return;
    }
    const float = Animated.loop(
      Animated.sequence([
        Animated.timing(artBob, {
          toValue: -5,
          duration: 1800,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(artBob, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    float.start();
    return () => float.stop();
  }, [artBob, reduceMotion]);

  const changeSlide = (index: number) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setActiveIndex(index);
  };

  const compact = screenHeight < 760;
  const openSignUp = (intent: AccountIntent) => {
    router.replace({ pathname: "/(auth)/sign-up", params: { intent } });
  };

  return (
    <SafeAreaView edges={[]} style={[styles.safe, { backgroundColor: colors.background }]}>
      <StatusBar
        barStyle={colors.dark ? "light-content" : "dark-content"}
        backgroundColor="transparent"
        translucent
      />
      <Swiper
        ref={swiper}
        loop={false}
        onIndexChanged={changeSlide}
        showsPagination={false}
        showsButtons={false}
        scrollEnabled
      >
        {onboarding.map((slide, index) => (
          <View
            key={slide.id}
            style={[
              styles.page,
              {
                backgroundColor: colors.dark ? "#080B0A" : "#FCFBF7",
                paddingTop: insets.top + (compact ? 4 : 10),
                paddingBottom: Math.max(insets.bottom, 12) + (compact ? 3 : 10),
              },
            ]}
          >
            <View style={styles.topbar}>
              <View style={styles.brand}>
                <View style={styles.brandMark}>
                  <Ionicons name="car-sport" size={17} color="#111213" />
                </View>
                <Text style={[styles.brandText, { color: colors.text }]}>
                  ridey<Text style={styles.brandDot}>.</Text>
                </Text>
              </View>
              <View style={styles.topActions}>
                <View
                  style={[
                    styles.themePicker,
                    { backgroundColor: colors.dark ? "#20251F" : "#EDEBE4" },
                  ]}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Use light theme"
                    accessibilityState={{ selected: !colors.dark }}
                    onPress={() => setPreference("light")}
                    style={[styles.themeOption, !colors.dark && styles.themeOptionSelected]}
                  >
                    <Ionicons
                      name="sunny"
                      size={14}
                      color={!colors.dark ? "#171819" : colors.mutedText}
                    />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Use dark theme"
                    accessibilityState={{ selected: colors.dark }}
                    onPress={() => setPreference("dark")}
                    style={[styles.themeOption, colors.dark && styles.themeOptionSelected]}
                  >
                    <Ionicons
                      name="moon"
                      size={13}
                      color={colors.dark ? "#171819" : colors.mutedText}
                    />
                  </Pressable>
                </View>
                {index < onboarding.length - 1 ? (
                  <Pressable
                    onPress={() => openSignUp("rider")}
                    hitSlop={10}
                    style={({ pressed }) => pressed && styles.skipPressed}
                  >
                    <Text style={[styles.skip, { color: colors.secondaryText }]}>Skip</Text>
                  </Pressable>
                ) : (
                  <View style={styles.skipSpace} />
                )}
              </View>
            </View>

            <View style={styles.artStage}>
              <Animated.View
                style={[
                  styles.artMotion,
                  {
                    opacity: artOpacity,
                    transform: [{ scale: artScale }, { translateY: artBob }],
                  },
                ]}
              >
                <Image
                  source={scenes[index]}
                  resizeMode="contain"
                  style={styles.illustration}
                  accessibilityIgnoresInvertColors
                  accessibilityLabel={
                    index === 0
                          ? "A polished green ride car"
                      : index === 1
                        ? "A car surrounded by a diverse set of rider avatars"
                        : "A driver and ride offer with fare and car details"
                  }
                />
              </Animated.View>
            </View>

            <Animated.View
              style={[
                styles.bottom,
                { opacity: copyOpacity, transform: [{ translateY: copyLift }] },
              ]}
            >
              <View style={styles.kicker}>
                <View style={styles.kickerDot} />
                <Text style={[styles.kickerText, { color: colors.dark ? "#32A875" : "#1D7653" }]}>
                  {index === 0
                    ? "YOUR CITY, YOUR RIDE"
                    : index === 1
                      ? "MADE FOR YOUR COMFORT"
                      : "A LITTLE HELP, WHEN YOU NEED IT"}
                </Text>
              </View>
              <Text
                style={[
                  styles.title,
                  {
                    color: colors.text,
                    fontSize: compact ? 31 : 35,
                    lineHeight: compact ? 36 : 41,
                  },
                ]}
              >
                {slide.title}
              </Text>
              <Text style={[styles.description, { color: colors.secondaryText }]}>
                {slide.description}
              </Text>
              {last ? (
                <View style={styles.intentChoices}>
                  {[
                    {
                      value: "rider" as const,
                      icon: "car-outline" as const,
                      title: "I need a ride",
                      detail: "Book trips around town",
                    },
                    {
                      value: "driver" as const,
                      icon: "speedometer-outline" as const,
                      title: "I want to drive",
                      detail: "Apply to become a driver",
                    },
                  ].map((option) => {
                    const selected = accountIntent === option.value;
                    return (
                      <Pressable
                        key={option.value}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => setAccountIntent(option.value)}
                        style={[
                          styles.intentOption,
                          {
                            backgroundColor: selected
                              ? colors.dark
                                ? "rgba(50,168,117,0.12)"
                                : "rgba(50,168,117,0.16)"
                              : colors.dark
                                ? "rgba(255,255,255,0.035)"
                                : "rgba(255,255,255,0.68)",
                            borderColor: selected ? "#32A875" : colors.border,
                          },
                        ]}
                      >
                        <Ionicons
                          name={option.icon}
                          size={19}
                          color={selected ? "#32A875" : colors.secondaryText}
                        />
                        <View style={styles.intentCopy}>
                          <Text style={[styles.intentTitle, { color: colors.text }]}>
                            {option.title}
                          </Text>
                          <Text style={[styles.intentDetail, { color: colors.secondaryText }]}>
                            {option.detail}
                          </Text>
                        </View>
                        {selected ? (
                          <Ionicons name="checkmark-circle" size={17} color="#32A875" />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
              <View style={styles.footer}>
                <View
                  style={styles.pagination}
                  accessibilityLabel={`Page ${index + 1} of ${onboarding.length}`}
                >
                  {onboarding.map((item, dotIndex) => (
                    <View
                      key={item.id}
                      style={[styles.dot, dotIndex === activeIndex && styles.dotActive]}
                    />
                  ))}
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => (last ? openSignUp(accountIntent) : swiper.current?.scrollBy(1))}
                  style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
                >
                  <Text style={styles.ctaText}>{last ? "Get started" : "Continue"}</Text>
                  <Ionicons name="arrow-forward" size={19} color="#111213" />
                </Pressable>
              </View>
            </Animated.View>
          </View>
        ))}
      </Swiper>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  page: { flex: 1, paddingHorizontal: 25 },
  topbar: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  brand: { alignItems: "center", flexDirection: "row", gap: 9 },
  brandMark: {
    alignItems: "center",
    backgroundColor: "#32A875",
    borderRadius: 11,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  brandText: { fontSize: 21, fontWeight: "800", letterSpacing: -0.7 },
  brandDot: { color: "#32A875" },
  topActions: { alignItems: "center", flexDirection: "row", gap: 17 },
  themePicker: { alignItems: "center", borderRadius: 15, flexDirection: "row", gap: 2, padding: 3 },
  themeOption: {
    alignItems: "center",
    borderRadius: 12,
    height: 30,
    justifyContent: "center",
    width: 32,
  },
  themeOptionSelected: { backgroundColor: "#32A875" },
  skip: { fontSize: 12, fontWeight: "700", paddingVertical: 6, paddingHorizontal: 1 },
  skipPressed: { opacity: 0.58 },
  skipSpace: { width: 30 },
  artStage: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    marginVertical: 6,
    minHeight: 205,
  },
  artMotion: { alignItems: "center", justifyContent: "center", maxHeight: 430, width: "100%" },
  illustration: { aspectRatio: 1, maxHeight: 430, width: "100%" },
  bottom: { paddingBottom: 1 },
  kicker: { alignItems: "center", flexDirection: "row", gap: 8, marginBottom: 12 },
  kickerDot: { backgroundColor: "#32A875", borderRadius: 4, height: 8, width: 8 },
  kickerText: { fontSize: 9, fontWeight: "800", letterSpacing: 1.45 },
  title: { fontWeight: "800", letterSpacing: -1.1, maxWidth: 345 },
  description: { fontSize: 14, lineHeight: 21, marginTop: 9, maxWidth: 340 },
  intentChoices: { flexDirection: "row", gap: 9, marginTop: 15 },
  intentOption: {
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    gap: 9,
    minHeight: 56,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  intentCopy: { flex: 1 },
  intentTitle: { fontSize: 11, fontWeight: "800" },
  intentDetail: { fontSize: 9, lineHeight: 13, marginTop: 2 },
  footer: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 17,
  },
  pagination: { alignItems: "center", flexDirection: "row", gap: 8, minHeight: 44 },
  dot: { backgroundColor: "#777976", borderRadius: 5, height: 7, opacity: 0.62, width: 7 },
  dotActive: { backgroundColor: "#32A875", borderRadius: 5, height: 8, opacity: 1, width: 26 },
  cta: {
    alignItems: "center",
    backgroundColor: "#32A875",
    borderRadius: 17,
    flexDirection: "row",
    gap: 23,
    justifyContent: "space-between",
    minHeight: 58,
    minWidth: 163,
    paddingHorizontal: 19,
  },
  ctaText: { color: "#111213", fontSize: 14, fontWeight: "800" },
  ctaPressed: { opacity: 0.84, transform: [{ scale: 0.98 }] },
});

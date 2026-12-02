import { useAuth, useUser } from "@clerk/clerk-expo";
import { ArrowUpRight, CarFront, ChevronDown, ChevronRight, Sparkles } from "lucide-react-native";
import * as Location from "expo-location";
import { router, useFocusEffect } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useRef } from "react";
import {
  Animated,
  AppState,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import GlassSurface from "@/components/GlassSurface";
import { rideyTheme } from "@/constants/theme";
import { useFetch } from "@/lib/fetch";
import { useLocationStore } from "@/store";
import { Ride } from "@/types/type";

export default function Home() {
  const { getToken } = useAuth();
  const { user } = useUser();
  const { setUserLocation, userAddress } = useLocationStore();
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const colors = rideyTheme(dark);
  const entrance = useRef(new Animated.Value(0)).current;
  const {
    data: rides,
    loading,
    refetch,
  } = useFetch<Ride[]>(user?.id ? "/(api)/ride" : "", undefined, getToken);
  const hasFocused = useRef(false);
  const activeRide = rides?.find((ride) =>
    ["searching", "accepted", "driver_arriving", "in_progress"].includes(String(ride.status)),
  );
  const firstName = user?.firstName?.trim() || "there";
  const accent = colors.accent;

  useFocusEffect(
    useCallback(() => {
      if (hasFocused.current) void refetch();
      hasFocused.current = true;
    }, [refetch]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refetch();
    });
    return () => subscription.remove();
  }, [refetch]);

  useEffect(() => {
    Animated.spring(entrance, {
      toValue: 1,
      damping: 22,
      stiffness: 150,
      useNativeDriver: true,
    }).start();
  }, [entrance]);

  const locate = useCallback(async () => {
    try {
      let permission = await Location.getForegroundPermissionsAsync();
      if (permission.status !== "granted")
        permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") return;
      const position =
        (await Location.getLastKnownPositionAsync()) ??
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      const place = (
        await Location.reverseGeocodeAsync({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        })
      )[0];
      const address = place
        ? [place.name, place.city ?? place.region].filter(Boolean).join(", ")
        : "Current location";
      setUserLocation({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        address,
      });
    } catch {
      /* Keep the home screen usable if location is unavailable. */
    }
  }, [setUserLocation]);

  useEffect(() => {
    void locate();
  }, [locate]);

  const openCopilot = () => router.push("/(root)/(tabs)/chat");
  const openBooking = () => router.push("/(root)/find-ride");
  const greeting =
    new Date().getHours() < 12 ? "morning" : new Date().getHours() < 18 ? "afternoon" : "evening";
  const badgeBg = dark ? "rgba(50,168,117,0.16)" : "#E2F2E9";

  return (
    <View className="flex-1" style={{ backgroundColor: colors.background }}>
      <View
        pointerEvents="none"
        className="absolute -right-28 -top-32 h-[330px] w-[330px] rounded-full"
        style={{ backgroundColor: dark ? "rgba(50,168,117,0.05)" : "rgba(50,168,117,0.09)" }}
      />
      <SafeAreaView className="flex-1" edges={["top"]}>
        <Animated.View
          className="flex-1"
          style={{
            opacity: entrance,
            transform: [
              { translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
            ],
          }}
        >
          <ScrollView
            className="flex-1"
            contentContainerStyle={{
              paddingHorizontal: 24,
              paddingTop: 14,
              paddingBottom: 122,
              flexGrow: 1,
            }}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={loading}
                onRefresh={() => void refetch()}
                tintColor={accent}
              />
            }
          >
            <View className="mb-12 flex-row items-center justify-between">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Refresh pickup location"
                onPress={() => void locate()}
                className="flex-1 flex-row items-center pr-4"
              >
                <View
                  className="mr-3 h-12 w-12 items-center justify-center rounded-[17px]"
                  style={{ backgroundColor: badgeBg }}
                >
                  <CarFront size={22} color={accent} strokeWidth={2.1} />
                </View>
                <View className="flex-1">
                  <Text
                    className="text-[9px] font-JakartaExtraBold uppercase tracking-[1.8px]"
                    style={{ color: colors.secondaryText }}
                  >
                    PICKUP LOCATION
                  </Text>
                  <Text
                    className="mt-1 text-[13px] font-JakartaBold"
                    style={{ color: colors.text }}
                    numberOfLines={1}
                  >
                    {userAddress || "Set your pickup point"}
                  </Text>
                </View>
                <ChevronDown size={16} color={colors.secondaryText} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open your profile"
                onPress={() => router.push("/(root)/(tabs)/profile")}
                className="h-11 w-11 items-center justify-center overflow-hidden rounded-full border-2"
                style={{ backgroundColor: colors.card, borderColor: accent }}
              >
                {user?.hasImage && user.imageUrl ? (
                  <Image source={{ uri: user.imageUrl }} className="h-full w-full" />
                ) : (
                  <Text className="text-base font-JakartaExtraBold" style={{ color: colors.text }}>
                    {firstName[0].toUpperCase()}
                  </Text>
                )}
              </Pressable>
            </View>

            <View className="mb-8">
              <View className="mb-3 flex-row items-center">
                <View
                  className="mr-2 h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: accent }}
                />
                <Text
                  className="text-[10px] font-JakartaExtraBold uppercase tracking-[2.4px]"
                  style={{ color: accent }}
                >
                  RIDEY · YOUR WAY
                </Text>
              </View>
              <Text
                className="text-[31px] leading-[38px] font-JakartaExtraBold tracking-[-0.8px]"
                style={{ color: colors.text }}
              >
                Good {greeting},{"\n"}
                {firstName} <Text>👋</Text>
              </Text>
              <Text
                className="mt-2 text-[15px] font-JakartaMedium"
                style={{ color: colors.secondaryText }}
              >
                How would you like to ride?
              </Text>
            </View>

            {activeRide?.ride_id ? (
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.push({
                    pathname: "/(root)/ride-status",
                    params: { rideId: String(activeRide.ride_id), mode: "rider" },
                  })
                }
                className="mb-5"
              >
                <GlassSurface
                  dark={dark}
                  style={{
                    borderRadius: 22,
                    paddingHorizontal: 16,
                    paddingVertical: 15,
                    borderColor: dark ? "rgba(50,168,117,0.30)" : "rgba(28,118,81,0.30)",
                  }}
                >
                  <View className="flex-row items-center">
                    <View
                      className="mr-3 h-11 w-11 items-center justify-center rounded-[15px]"
                      style={{ backgroundColor: badgeBg }}
                    >
                      <CarFront size={21} color={accent} />
                    </View>
                    <View className="flex-1 pr-2">
                      <Text
                        className="text-[10px] font-JakartaExtraBold uppercase tracking-[1.2px]"
                        style={{ color: accent }}
                      >
                        {activeRide.status === "searching"
                          ? "Finding your driver"
                          : activeRide.status === "in_progress"
                            ? "Ride in progress"
                            : "Your ride is active"}
                      </Text>
                      <Text
                        className="mt-1 text-[13px] font-JakartaBold"
                        style={{ color: colors.text }}
                        numberOfLines={1}
                      >
                        To {activeRide.destination_address}
                      </Text>
                    </View>
                    <ChevronRight size={18} color={colors.secondaryText} />
                  </View>
                </GlassSurface>
              </Pressable>
            ) : null}

            <View className="gap-4">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Order a ride"
                onPress={openBooking}
                className="overflow-hidden rounded-[30px] border p-5"
                style={{
                  minHeight: 190,
                  backgroundColor: colors.card,
                  borderColor: dark ? "rgba(255,255,255,0.10)" : colors.border,
                }}
              >
                <View className="flex-row items-start justify-between">
                  <View
                    className="h-[54px] w-[54px] items-center justify-center rounded-[19px]"
                    style={{ backgroundColor: dark ? "rgba(50,168,117,0.20)" : "#DCEFE4" }}
                  >
                    <CarFront size={27} color={accent} strokeWidth={2.1} />
                  </View>
                  <View
                    className="h-10 w-10 items-center justify-center rounded-full"
                    style={{ backgroundColor: dark ? "#202722" : "#F1F4F1" }}
                  >
                    <ArrowUpRight size={20} color={colors.text} />
                  </View>
                </View>
                <View className="mt-7">
                  <Text
                    className="text-[20px] font-JakartaExtraBold tracking-[-0.3px]"
                    style={{ color: colors.text }}
                  >
                    Order a ride
                  </Text>
                  <Text
                    className="mt-1.5 text-[13px] font-JakartaMedium"
                    style={{ color: colors.secondaryText }}
                  >
                    Choose where you’re going and your ride.
                  </Text>
                </View>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open Ride Copilot"
                onPress={openCopilot}
                className="overflow-hidden rounded-[30px] border p-5"
                style={{
                  minHeight: 190,
                  backgroundColor: dark ? "#142019" : "#E7F2EB",
                  borderColor: dark ? "rgba(50,168,117,0.23)" : "#C8DED0",
                }}
              >
                <View className="flex-row items-start justify-between">
                  <View
                    className="h-[54px] w-[54px] items-center justify-center rounded-[19px]"
                    style={{ backgroundColor: accent }}
                  >
                    <Sparkles size={25} color={dark ? "#07120C" : "#FFFFFF"} strokeWidth={2.1} />
                  </View>
                  <View
                    className="h-10 w-10 items-center justify-center rounded-full"
                    style={{ backgroundColor: dark ? "rgba(50,168,117,0.14)" : "#D5E9DD" }}
                  >
                    <ArrowUpRight size={20} color={accent} />
                  </View>
                </View>
                <View className="mt-7">
                  <Text
                    className="text-[20px] font-JakartaExtraBold tracking-[-0.3px]"
                    style={{ color: colors.text }}
                  >
                    Ride Copilot
                  </Text>
                  <Text
                    className="mt-1.5 text-[13px] font-JakartaMedium"
                    style={{ color: colors.secondaryText }}
                  >
                    Tell us what you need. We’ll shape the trip.
                  </Text>
                </View>
              </Pressable>
            </View>
          </ScrollView>
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}

import { useAuth } from "@clerk/clerk-expo";
import { router, useLocalSearchParams } from "expo-router";
import {
  ArrowLeft,
  Bike,
  BusFront,
  CarFront,
  Clock3,
  MapPin,
  Navigation2,
  type LucideIcon,
} from "lucide-react-native";
import { useColorScheme } from "nativewind";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import RideRouteMap from "@/components/RideRouteMap";
import { rideyTheme } from "@/constants/theme";
import { authenticatedFetchAPI } from "@/lib/fetch";
import { useLocationStore } from "@/store";

type VehicleType = "car" | "bike" | "keke";
const vehicles: { id: VehicleType; title: string; detail: string; Icon: LucideIcon }[] = [
  { id: "car", title: "Car", detail: "Comfortable ride", Icon: CarFront },
  { id: "bike", title: "Bike", detail: "Quick through traffic", Icon: Bike },
  { id: "keke", title: "Keke", detail: "Easy city trips", Icon: BusFront },
];

function money(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export default function ConfirmRide() {
  const { getToken } = useAuth();
  const params = useLocalSearchParams<{
    quoteId?: string;
    fare?: string;
    currency?: string;
    distance?: string;
    duration?: string;
    /** Optional pre-selection, e.g. from Ride Copilot. */
    vehicle?: string;
  }>();
  const {
    userAddress,
    userLatitude,
    userLongitude,
    destinationAddress,
    destinationLatitude,
    destinationLongitude,
  } = useLocationStore();
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const colors = rideyTheme(dark);
  const { height: screenHeight } = useWindowDimensions();
  const panelEntrance = useRef(new Animated.Value(34)).current;
  const [selected, setSelected] = useState<VehicleType>(
    vehicles.some((vehicle) => vehicle.id === params.vehicle)
      ? (params.vehicle as VehicleType)
      : "car",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const panelHeight = Math.min(screenHeight * 0.8, Math.max(450, screenHeight * 0.62));
  const fare = Number(params.fare);
  const durationMinutes = Math.max(1, Math.ceil(Number(params.duration) / 60));
  const km = Number(params.distance) / 1000;
  const validRoute =
    userLatitude != null &&
    userLongitude != null &&
    destinationLatitude != null &&
    destinationLongitude != null;

  useEffect(() => {
    Animated.spring(panelEntrance, {
      toValue: 0,
      damping: 24,
      stiffness: 180,
      mass: 0.9,
      useNativeDriver: true,
    }).start();
  }, [panelEntrance]);

  const requestRide = async () => {
    if (!params.quoteId) {
      setError("This fare expired. Go back and select your destination again.");
      return;
    }
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await authenticatedFetchAPI("/(api)/ride/create", getToken, {
        method: "POST",
        body: JSON.stringify({ quoteId: params.quoteId, vehicleType: selected }),
      });
      router.replace({
        pathname: "/(root)/ride-status",
        params: { rideId: String(result.data.ride_id), mode: "rider" },
      });
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not request this ride. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  if (!validRoute) {
    return (
      <SafeAreaView
        className="flex-1 items-center justify-center px-8"
        style={{ backgroundColor: colors.background }}
      >
        <Text className="text-center text-base font-JakartaBold" style={{ color: colors.text }}>
          Your route details are missing.
        </Text>
        <Pressable
          onPress={() => router.replace("/(root)/find-ride")}
          className="mt-5 rounded-full px-5 py-3"
          style={{ backgroundColor: colors.accent }}
        >
          <Text className="font-JakartaExtraBold" style={{ color: colors.accentForeground }}>
            Choose destination
          </Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <View className="flex-1" style={{ backgroundColor: colors.background }}>
      <View className="flex-1">
        <RideRouteMap
          fullscreen
          focus="destination"
          pickup={{ latitude: userLatitude!, longitude: userLongitude! }}
          destination={{ latitude: destinationLatitude!, longitude: destinationLongitude! }}
        />
        <SafeAreaView
          pointerEvents="box-none"
          className="absolute left-0 right-0 top-0"
          edges={["top"]}
        >
          <View className="mx-5 mt-2 flex-row items-center">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to destination search"
              onPress={() => router.back()}
              className="h-11 w-11 items-center justify-center rounded-full border"
              style={{
                backgroundColor: dark ? "rgba(20,25,22,0.94)" : "rgba(255,255,255,0.96)",
                borderColor: colors.border,
              }}
            >
              <ArrowLeft size={20} color={colors.text} />
            </Pressable>
            <View
              className="ml-3 flex-1 flex-row items-center rounded-full border px-4 py-3"
              style={{
                backgroundColor: dark ? "rgba(20,25,22,0.94)" : "rgba(255,255,255,0.96)",
                borderColor: colors.border,
              }}
            >
              <Navigation2 size={15} color={colors.accent} />
              <Text
                className="ml-2 flex-1 text-[12px] font-JakartaBold"
                style={{ color: colors.text }}
                numberOfLines={1}
              >
                {destinationAddress}
              </Text>
            </View>
          </View>
        </SafeAreaView>

        <Animated.View
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: panelHeight,
            paddingBottom: 8,
            backgroundColor: colors.card,
            borderTopLeftRadius: 30,
            borderTopRightRadius: 30,
            borderTopWidth: 1,
            borderColor: colors.border,
            shadowColor: "#101510",
            shadowOpacity: dark ? 0.24 : 0.12,
            shadowRadius: 24,
            shadowOffset: { width: 0, height: -8 },
            elevation: 14,
            transform: [{ translateY: panelEntrance }],
          }}
        >
          <View
            className="mb-4 mt-3 h-1 w-10 self-center rounded-full"
            style={{ backgroundColor: dark ? "rgba(255,255,255,0.28)" : "#C6CEC8" }}
          />
          <View className="mb-4 flex-row items-end justify-between px-5">
            <View>
              <Text className="text-[20px] font-JakartaExtraBold" style={{ color: colors.text }}>
                Choose your ride
              </Text>
              <Text
                className="mt-1 text-[12px] font-JakartaMedium"
                style={{ color: colors.secondaryText }}
              >
                A nearby driver will be matched to you.
              </Text>
            </View>
            <View
              className="mb-0.5 flex-row items-center rounded-full px-3 py-2"
              style={{ backgroundColor: dark ? "#20251F" : "#EEF3EF" }}
            >
              <Clock3 size={13} color={colors.accent} />
              <Text className="ml-1.5 text-[11px] font-JakartaBold" style={{ color: colors.text }}>
                {durationMinutes} min
              </Text>
            </View>
          </View>
          <ScrollView
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingBottom: 16,
            }}
            showsVerticalScrollIndicator={false}
          >
            <View
              className="mb-4 overflow-hidden rounded-[20px] border px-3.5 py-3"
              style={{
                backgroundColor: dark ? "rgba(255,255,255,0.035)" : "#F7F9F7",
                borderColor: colors.border,
              }}
            >
              <View className="flex-row items-center">
                <View
                  className="mr-2.5 h-2.5 w-2.5 rounded-full border-2"
                  style={{ borderColor: colors.accent }}
                />
                <Text
                  className="flex-1 text-[11px] font-JakartaBold"
                  style={{ color: colors.text }}
                  numberOfLines={1}
                >
                  {userAddress}
                </Text>
              </View>
              <View className="ml-[4px] my-1 h-3 border-l" style={{ borderColor: colors.border }} />
              <View className="flex-row items-center">
                <MapPin size={13} color={colors.accent} />
                <Text
                  className="ml-2 flex-1 text-[11px] font-JakartaBold"
                  style={{ color: colors.text }}
                  numberOfLines={1}
                >
                  {destinationAddress}
                </Text>
                <Text
                  className="ml-2 text-[10px] font-JakartaMedium"
                  style={{ color: colors.secondaryText }}
                >
                  {Number.isFinite(km) ? `${km.toFixed(1)} km` : ""}
                </Text>
              </View>
            </View>

            <View className="gap-2.5">
              {vehicles.map(({ id, title, detail, Icon }) => {
                const active = selected === id;
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: active }}
                    onPress={() => setSelected(id)}
                    className="min-h-[69px] flex-row items-center rounded-[20px] border px-3.5 py-3"
                    style={{
                      backgroundColor: active
                        ? dark
                          ? "rgba(50,168,117,0.12)"
                          : "#E8F3EC"
                        : dark
                          ? "rgba(255,255,255,0.035)"
                          : "#FFFFFF",
                      borderColor: active ? colors.accent : colors.border,
                      borderWidth: active ? 1.5 : 1,
                    }}
                  >
                    <View
                      className="mr-3 h-11 w-11 items-center justify-center rounded-[15px]"
                      style={{
                        backgroundColor: active
                          ? dark
                            ? "rgba(50,168,117,0.22)"
                            : "#D5E9DC"
                          : dark
                            ? "#20251F"
                            : "#F0F3F0",
                      }}
                    >
                      <Icon size={21} color={colors.accent} strokeWidth={2} />
                    </View>
                    <View className="flex-1">
                      <Text
                        className="text-[14px] font-JakartaExtraBold"
                        style={{ color: colors.text }}
                      >
                        {title}
                      </Text>
                      <Text
                        className="mt-0.5 text-[10px] font-JakartaMedium"
                        style={{ color: colors.secondaryText }}
                      >
                        {detail}
                      </Text>
                    </View>
                    <Text
                      className="text-[14px] font-JakartaExtraBold"
                      style={{ color: colors.text }}
                    >
                      {Number.isFinite(fare) ? money(fare, params.currency ?? "GHS") : "—"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {error ? (
              <Text
                accessibilityRole="alert"
                className="mt-3 text-[11px] leading-4 font-JakartaMedium"
                style={{ color: dark ? "#FF9292" : "#A43232" }}
              >
                {error}
              </Text>
            ) : null}
          </ScrollView>
          <View className="px-5 pt-2" style={{ paddingBottom: 10 }}>
            <Pressable
              accessibilityRole="button"
              onPress={() => void requestRide()}
              disabled={busy}
              className="min-h-[55px] flex-row items-center justify-center rounded-[19px]"
              style={{ backgroundColor: colors.accent, opacity: busy ? 0.75 : 1 }}
            >
              {busy ? (
                <ActivityIndicator color={colors.accentForeground} />
              ) : (
                <Text
                  className="text-[15px] font-JakartaExtraBold"
                  style={{ color: colors.accentForeground }}
                >
                  Order {selected === "keke" ? "Keke" : selected === "bike" ? "Bike" : "a car"}
                </Text>
              )}
            </Pressable>
            <Text
              className="mt-2 text-center text-[10px] leading-4 font-JakartaMedium"
              style={{ color: colors.secondaryText }}
            >
              Pay your driver by cash or mobile money when the trip ends.
            </Text>
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

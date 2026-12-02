import { useAuth } from "@clerk/clerk-expo";
import { CarFront, UserRound } from "lucide-react-native";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { Text, View } from "react-native";
import { Pressable } from "react-native";

import GlassSurface from "@/components/GlassSurface";
import RideyIconBadge from "@/components/RideyIconBadge";
import { RIDEY_COLORS } from "@/constants/theme";
import { formatDate } from "@/lib/utils";
import { Ride } from "@/types/type";

const RideCard = ({ ride, compact = false }: { ride: Ride; compact?: boolean }) => {
  const { userId } = useAuth();
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const status = ride.status || "searching";
  const date = ride.created_at ? formatDate(ride.created_at) : "Trip date unavailable";
  const fare = Number(ride.fare_price);
  const openRide = () => {
    if (!ride.ride_id) return;
    const mode = ride.user_id && ride.user_id !== userId ? "driver" : "rider";
    router.push({
      pathname: "/(root)/ride-status",
      params: { rideId: String(ride.ride_id), mode },
    });
  };

  if (compact) {
    return (
      <Pressable accessibilityRole="button" disabled={!ride.ride_id} onPress={openRide}>
        <GlassSurface dark={dark} style={{ marginBottom: 12, borderRadius: 22, padding: 15 }}>
          <View className="flex-row items-center">
            <RideyIconBadge
              icon={CarFront}
              dark={dark}
              size={46}
              iconSize={22}
              tone="neutral"
              style={{ marginRight: 12 }}
            />
            <View className="flex-1 pr-3">
              <Text
                className="text-[13px] font-JakartaBold"
                style={{ color: dark ? RIDEY_COLORS.text : "#181818" }}
                numberOfLines={1}
              >
                {ride.origin_address} → {ride.destination_address}
              </Text>
              <Text
                className="mt-1 text-[11px] font-JakartaMedium"
                style={{ color: dark ? RIDEY_COLORS.secondaryText : "#858585" }}
              >
                {date}
                {ride.ride_time ? ` · ${ride.ride_time} min` : ""}
              </Text>
            </View>
            <View className="items-end">
              <Text
                className="text-sm font-JakartaExtraBold"
                style={{ color: dark ? RIDEY_COLORS.text : "#181818" }}
              >
                {Number.isFinite(fare) ? formatMoney(fare, ride.currency_code) : "—"}
              </Text>
              <View
                className="mt-1 rounded-full px-2.5 py-1"
                style={{
                  backgroundColor:
                    status === "completed"
                      ? "rgba(53,213,154,0.16)"
                      : dark
                        ? "rgba(255,255,255,0.08)"
                        : "#F3F2F0",
                }}
              >
                <Text
                  className="text-[9px] font-JakartaBold capitalize"
                  style={{
                    color:
                      status === "completed" ? RIDEY_COLORS.success : dark ? "#D1D2D3" : "#767676",
                  }}
                >
                  {status.replaceAll("_", " ")}
                </Text>
              </View>
            </View>
          </View>
        </GlassSurface>
      </Pressable>
    );
  }

  return (
    <Pressable accessibilityRole="button" disabled={!ride.ride_id} onPress={openRide}>
      <GlassSurface dark={dark} style={{ marginBottom: 12, borderRadius: 22, padding: 16 }}>
        <View className="flex-row items-center justify-between">
          <Text
            className="text-xs font-JakartaSemiBold"
            style={{ color: dark ? "#B8BBBE" : "#777A7C" }}
          >
            {date}
          </Text>
          <View
            className="rounded-full px-2.5 py-1"
            style={{
              backgroundColor:
                status === "completed"
                  ? dark
                    ? "rgba(53,213,154,0.16)"
                    : "#E8FBF2"
                  : dark
                    ? "rgba(50,168,117,0.16)"
                    : "rgba(50,168,117,0.25)",
            }}
          >
            <Text
              className="text-[10px] font-JakartaBold capitalize"
              style={{
                color:
                  status === "completed"
                    ? dark
                      ? RIDEY_COLORS.success
                      : "#168C63"
                    : dark
                      ? RIDEY_COLORS.accent
                      : "#1D7653",
              }}
            >
              {status.replaceAll("_", " ")}
            </Text>
          </View>
        </View>

        <View className="mt-4 flex-row">
          <View className="mr-3 items-center pt-1">
            <View className="h-2.5 w-2.5 rounded-full border-2 border-[#32A875]" />
            <View className="my-1 h-7 w-px bg-[#D7D8D5] dark:bg-white/20" />
            <View
              className="h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: dark ? RIDEY_COLORS.accent : RIDEY_COLORS.background }}
            />
          </View>
          <View className="flex-1">
            <Text
              className="text-[10px] font-JakartaSemiBold uppercase tracking-wide"
              style={{ color: dark ? "#A7A9AA" : "#96989A" }}
            >
              PICKUP
            </Text>
            <Text
              className="mt-0.5 text-sm font-JakartaBold"
              style={{ color: dark ? RIDEY_COLORS.text : RIDEY_COLORS.light.text }}
              numberOfLines={1}
            >
              {ride.origin_address}
            </Text>
            <Text
              className="mt-3 text-[10px] font-JakartaSemiBold uppercase tracking-wide"
              style={{ color: dark ? "#A7A9AA" : "#96989A" }}
            >
              DESTINATION
            </Text>
            <Text
              className="mt-0.5 text-sm font-JakartaBold"
              style={{ color: dark ? RIDEY_COLORS.text : RIDEY_COLORS.light.text }}
              numberOfLines={1}
            >
              {ride.destination_address}
            </Text>
          </View>
          <View className="ml-3 items-end justify-center">
            <Text
              className="text-[10px] font-JakartaSemiBold"
              style={{ color: dark ? "#A7A9AA" : "#96989A" }}
            >
              FARE
            </Text>
            <Text
              className="mt-1 text-base font-JakartaExtraBold"
              style={{ color: dark ? RIDEY_COLORS.text : RIDEY_COLORS.light.text }}
            >
              {Number.isFinite(fare) ? formatMoney(fare, ride.currency_code) : "—"}
            </Text>
          </View>
        </View>

        <View
          className="mt-4 flex-row items-center border-t pt-3"
          style={{ borderColor: dark ? "rgba(255,255,255,0.10)" : "#EEEEEB" }}
        >
          <UserRound
            size={16}
            color={dark ? RIDEY_COLORS.accent : "#727477"}
            strokeWidth={2.1}
            style={{ marginRight: 8 }}
          />
          <Text
            className="flex-1 text-xs font-JakartaMedium"
            style={{ color: dark ? "#B8BBBE" : "#777A7C" }}
            numberOfLines={1}
          >
            {ride.driver
              ? `${ride.driver.first_name} ${ride.driver.last_name}`
              : status === "searching"
                ? "Looking for a driver"
                : "Driver details unavailable"}
          </Text>
          <Text
            className="text-xs font-JakartaSemiBold"
            style={{ color: dark ? "#B8BBBE" : "#777A7C" }}
          >
            {ride.ride_time ? `${ride.ride_time} min` : ""}
          </Text>
        </View>
      </GlassSurface>
    </Pressable>
  );
};

function formatMoney(amount: number, currency: string) {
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

export default RideCard;

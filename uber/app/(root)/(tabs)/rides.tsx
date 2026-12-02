import { useAuth, useUser } from "@clerk/clerk-expo";
import { useColorScheme } from "nativewind";
import { useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import GlassSurface from "@/components/GlassSurface";
import RideCard from "@/components/RideCard";
import SoftBackdrop from "@/components/SoftBackdrop";
import { RIDEY_COLORS, rideyTheme } from "@/constants/theme";
import { useFetch } from "@/lib/fetch";
import { Ride } from "@/types/type";

type RideFilter = "All" | "Settled" | "To settle";

const Rides = () => {
  const { getToken } = useAuth();
  const { user } = useUser();
  const { colorScheme } = useColorScheme();
  const [filter, setFilter] = useState<RideFilter>("All");
  const {
    data: rides,
    loading,
    error,
    refetch,
  } = useFetch<Ride[]>(user?.id ? "/(api)/ride" : "", undefined, getToken);
  const allRides = Array.isArray(rides) ? rides : [];
  const visibleRides = allRides.filter((ride) => {
    if (filter === "All") return true;
    if (filter === "Settled")
      return ride.status === "completed" && ride.settlement_status === "driver_confirmed";
    return ride.status === "completed" && ride.settlement_status !== "driver_confirmed";
  });
  const dark = colorScheme === "dark";
  const colors = rideyTheme(dark);

  return (
    <SoftBackdrop dark={dark}>
      <SafeAreaView className="flex-1" edges={["top"]}>
        <FlatList
          data={visibleRides}
          renderItem={({ item }) => <RideCard ride={item} />}
          keyExtractor={(item, index) => `${item.created_at}-${index}`}
          className="px-5"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={() => void refetch()}
              tintColor="#32A875"
            />
          }
          contentContainerStyle={{ paddingTop: 18, paddingBottom: 34, flexGrow: 1 }}
          ListHeaderComponent={
            <View className="mb-3">
              <Text
                className="text-[10px] font-JakartaExtraBold uppercase tracking-[2px]"
                style={{ color: dark ? RIDEY_COLORS.accent : "#1D7653" }}
              >
                RIDE HISTORY
              </Text>
              <Text
                className="mt-2 text-[30px] leading-9 font-JakartaExtraBold"
                style={{ color: colors.text }}
              >
                Your trips
              </Text>
              <Text
                className="mt-1 text-[13px] font-JakartaMedium"
                style={{ color: colors.secondaryText }}
              >
                Every ride, all in one place · {allRides.length} total
              </Text>
              <GlassSurface dark={dark} style={{ marginTop: 18, borderRadius: 999, padding: 4 }}>
                <View className="flex-row rounded-full">
                  {(["All", "Settled", "To settle"] as RideFilter[]).map((option) => {
                    const selected = filter === option;
                    return (
                      <Pressable
                        key={option}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => setFilter(option)}
                        className="flex-1 items-center rounded-full py-2.5"
                        style={{
                          backgroundColor: selected
                            ? dark
                              ? RIDEY_COLORS.accent
                              : RIDEY_COLORS.background
                            : "transparent",
                        }}
                      >
                        <Text
                          className="text-xs font-JakartaBold"
                          style={{
                            color: selected
                              ? dark
                                ? RIDEY_COLORS.background
                                : RIDEY_COLORS.text
                              : colors.secondaryText,
                          }}
                        >
                          {option}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </GlassSurface>
              <View className="mt-6 flex-row items-center justify-between">
                <Text className="text-[17px] font-JakartaExtraBold" style={{ color: colors.text }}>
                  {filter === "All" ? "Recent activity" : `${filter} trips`}
                </Text>
              </View>
            </View>
          }
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center px-2 pb-20">
              <View className="mb-5 h-[76px] w-[76px] items-center justify-center rounded-[27px] bg-[#32A875]">
                {loading ? (
                  <ActivityIndicator color="#32A875" />
                ) : (
                  <Text className="text-[30px] font-JakartaExtraBold text-[#171819]">↗</Text>
                )}
              </View>
              <Text
                className="text-center text-lg font-JakartaExtraBold"
                style={{ color: colors.text }}
              >
                {error
                  ? "Trips aren’t loading"
                  : filter === "All"
                    ? "Your first ride is waiting"
                    : `No ${filter.toLowerCase()} trips yet`}
              </Text>
              <Text
                className="mt-2 text-center text-sm leading-5 font-JakartaMedium"
                style={{ color: colors.secondaryText }}
              >
                {error
                  ? "Pull down to reconnect and try again."
                  : "Once you book a trip, its details will be right here."}
              </Text>
              {error ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void refetch()}
                  className="mt-4 rounded-full bg-[#32A875] px-5 py-3"
                >
                  <Text className="text-sm font-JakartaExtraBold text-[#171819]">Try again</Text>
                </Pressable>
              ) : null}
            </View>
          }
        />
      </SafeAreaView>
    </SoftBackdrop>
  );
};

export default Rides;

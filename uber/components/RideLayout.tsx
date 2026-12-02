import BottomSheet, { BottomSheetScrollView, BottomSheetView } from "@gorhom/bottom-sheet";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import React, { useRef } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Map from "@/components/Map";
import { icons } from "@/constants";
import { rideyTheme } from "@/constants/theme";

const RideLayout = ({
  title,
  snapPoints,
  children,
}: {
  title: string;
  snapPoints?: string[];
  children: React.ReactNode;
}) => {
  const bottomSheetRef = useRef<BottomSheet>(null);
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const colors = rideyTheme(dark);
  const insets = useSafeAreaInsets();

  return (
    <GestureHandlerRootView className="flex-1">
      <View className="flex-1" style={{ backgroundColor: colors.background }}>
        <View className="flex-1 flex-col" style={{ backgroundColor: colors.background }}>
          <View
            className="absolute left-5 right-5 z-10 flex-row items-center"
            style={{ top: insets.top + 10 }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => router.back()}
              className="h-11 w-11 items-center justify-center rounded-[17px] border"
              style={{
                backgroundColor: dark ? "rgba(20,25,22,0.92)" : "rgba(255,255,255,0.94)",
                borderColor: dark ? "rgba(255,255,255,0.12)" : "rgba(20,20,20,0.07)",
              }}
            >
              <Image
                source={icons.backArrow}
                resizeMode="contain"
                className="h-5 w-5"
                tintColor={dark ? "#F5F7F5" : "#171819"}
              />
            </Pressable>
            <View
              className="ml-3 rounded-[16px] border px-4 py-2.5"
              style={{
                backgroundColor: dark ? "rgba(20,25,22,0.92)" : "rgba(255,255,255,0.94)",
                borderColor: dark ? "rgba(255,255,255,0.12)" : "rgba(20,20,20,0.07)",
              }}
            >
              <Text
                className="text-[13px] font-JakartaExtraBold"
                style={{ color: dark ? "#F5F7F5" : "#171819" }}
              >
                {title || "Ridey"}
              </Text>
            </View>
          </View>

          <Map />
        </View>

        <BottomSheet
          ref={bottomSheetRef}
          snapPoints={snapPoints || ["40%", "85%"]}
          index={0}
          backgroundStyle={{
            backgroundColor: dark ? "rgba(18,21,19,0.97)" : "rgba(255,255,255,0.96)",
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            borderTopWidth: 1,
            borderColor: dark ? "rgba(255,255,255,0.12)" : "rgba(31,35,31,0.08)",
          }}
          handleIndicatorStyle={{
            backgroundColor: dark ? "rgba(255,255,255,0.32)" : "rgba(30,32,28,0.20)",
            width: 38,
            height: 4,
          }}
        >
          {title === "Choose a Ride" ? (
            <BottomSheetView
              style={{
                flex: 1,
                paddingHorizontal: 22,
                paddingTop: 10,
                paddingBottom: 28,
              }}
            >
              {children}
            </BottomSheetView>
          ) : (
            <BottomSheetScrollView
              style={{
                flex: 1,
                paddingHorizontal: 22,
                paddingTop: 10,
                paddingBottom: 32,
              }}
            >
              {children}
            </BottomSheetScrollView>
          )}
        </BottomSheet>
      </View>
    </GestureHandlerRootView>
  );
};

export default RideLayout;

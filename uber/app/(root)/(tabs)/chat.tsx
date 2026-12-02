import { useAuth } from "@clerk/clerk-expo";
import { RideyIcon as Ionicons } from "@/components/RideyIcon";
import { useLocalSearchParams } from "expo-router";
import { useColorScheme } from "nativewind";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import RideAiPanel from "@/components/RideAiPanel";
import SoftBackdrop from "@/components/SoftBackdrop";
import { rideyTheme } from "@/constants/theme";

const Chat = () => {
  const { getToken } = useAuth();
  const { prompt } = useLocalSearchParams<{ prompt?: string }>();
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const colors = rideyTheme(dark);

  return (
    <SoftBackdrop dark={dark}>
      <SafeAreaView className="flex-1" edges={["top"]}>
        <ScrollView
          className="flex-1"
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: 20,
            paddingTop: 22,
            paddingBottom: 112,
          }}
        >
          <View className="mb-6 flex-row items-center justify-between">
            <View>
              <Text
                className="text-[10px] font-JakartaExtraBold uppercase tracking-[2px]"
                style={{ color: dark ? "#32A875" : "#1D7653" }}
              >
                RIDEY COPILOT
              </Text>
              <Text
                className="mt-2 text-[30px] leading-[35px] font-JakartaExtraBold tracking-[-0.5px]"
                style={{ color: colors.text }}
              >
                Plan a better ride
              </Text>
            </View>
            <View
              className="h-[50px] w-[50px] items-center justify-center rounded-[18px]"
              style={{ backgroundColor: "#32A875" }}
            >
              <Ionicons name="sparkles" size={22} color="#080B0A" />
            </View>
          </View>

          <Text
            className="mb-5 max-w-[330px] text-[14px] leading-[21px] font-JakartaMedium"
            style={{ color: colors.secondaryText }}
          >
            Describe your destination and the kind of trip you want. We’ll shape a plan for you to
            review.
          </Text>

          <View
            className="mb-1 flex-row items-center rounded-[18px] px-4 py-3.5"
            style={{ backgroundColor: dark ? "rgba(255,255,255,0.045)" : "rgba(255,255,255,0.70)" }}
          >
            <View
              className="mr-3 h-8 w-8 items-center justify-center rounded-full"
              style={{ backgroundColor: dark ? "rgba(53,213,154,0.13)" : "#E8F7EF" }}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={16}
                color={dark ? "#35D59A" : "#168C63"}
              />
            </View>
            <Text
              className="flex-1 text-[11px] leading-[17px] font-JakartaMedium"
              style={{ color: colors.secondaryText }}
            >
              You stay in control. Nothing is booked until you confirm.
            </Text>
          </View>

          <View className="mt-4 pb-8">
            <RideAiPanel
              getAuthToken={getToken}
              initialPrompt={typeof prompt === "string" ? prompt : undefined}
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    </SoftBackdrop>
  );
};

export default Chat;

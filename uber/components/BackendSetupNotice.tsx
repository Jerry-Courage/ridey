import { router } from "expo-router";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import CustomButton from "@/components/CustomButton";

export default function BackendSetupNotice() {
  return (
    <SafeAreaView className="flex-1 justify-center bg-white px-6">
      <View className="rounded-3xl bg-general-100 p-6">
        <Text className="text-2xl font-JakartaExtraBold text-black">Connect your services</Text>
        <Text className="mt-3 text-sm leading-6 text-general-700">
          Configure Clerk, Neon and Geoapify to enable sign-in, ride search and local-currency fare
          quotes. Riders pay their driver directly in cash or mobile money after the trip.
        </Text>
        <CustomButton
          title="Back to onboarding"
          onPress={() => router.replace("/(auth)/welcome")}
          className="mt-6"
        />
      </View>
    </SafeAreaView>
  );
}

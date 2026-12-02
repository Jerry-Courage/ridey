import { useAuth } from "@clerk/clerk-expo";
import { ArrowLeft, LocateFixed, MapPin, Navigation2, Sparkles } from "lucide-react-native";
import * as Location from "expo-location";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import LocationSearchInput from "@/components/LocationSearchInput";
import { rideyTheme } from "@/constants/theme";
import { authenticatedFetchAPI } from "@/lib/fetch";
import { useLocationStore } from "@/store";

type Place = { latitude: number; longitude: number; address: string };

export default function FindRide() {
  const { getToken } = useAuth();
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const colors = rideyTheme(dark);
  const { userAddress, userLatitude, userLongitude, setUserLocation, setDestinationLocation } =
    useLocationStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const chooseDestination = async (place: Place) => {
    if (busy) return;
    setError("");
    setDestinationLocation(place);
    if (userLatitude == null || userLongitude == null || !userAddress) {
      setError("Set your pickup location first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const quote = await authenticatedFetchAPI("/(api)/ride/quote", getToken, {
        method: "POST",
        body: JSON.stringify({
          origin: { latitude: userLatitude, longitude: userLongitude },
          destination: { latitude: place.latitude, longitude: place.longitude },
          originAddress: userAddress,
          destinationAddress: place.address,
        }),
      });
      router.push({
        pathname: "/(root)/confirm-ride",
        params: {
          quoteId: String(quote.data.id),
          fare: String(quote.data.fare_amount),
          currency: String(quote.data.currency_code),
          distance: String(quote.data.distance_m),
          duration: String(quote.data.duration_seconds),
        },
      });
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "We couldn’t price this route. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const setCurrentPickup = async () => {
    try {
      let permission = await Location.getForegroundPermissionsAsync();
      if (permission.status !== "granted")
        permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setError("Allow location access or search for your pickup point.");
        return;
      }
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
      setError("");
    } catch {
      setError("Could not find your location. Search for your pickup point instead.");
    }
  };

  return (
    <SafeAreaView className="flex-1" edges={["top"]} style={{ backgroundColor: colors.background }}>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: 32 }}
        >
          <View className="mb-8 mt-2 flex-row items-center">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => router.back()}
              className="mr-4 h-11 w-11 items-center justify-center rounded-full border"
              style={{ backgroundColor: colors.card, borderColor: colors.border }}
            >
              <ArrowLeft size={20} color={colors.text} />
            </Pressable>
            <View className="flex-1">
              <Text
                className="text-[10px] font-JakartaExtraBold uppercase tracking-[2px]"
                style={{ color: colors.accent }}
              >
                RIDEY · BOOK A RIDE
              </Text>
              <Text
                className="mt-1 text-[21px] font-JakartaExtraBold"
                style={{ color: colors.text }}
              >
                Where to?
              </Text>
            </View>
            <View
              className="h-10 w-10 items-center justify-center rounded-full"
              style={{ backgroundColor: dark ? "rgba(50,168,117,0.16)" : "#DCEFE4" }}
            >
              <Navigation2 size={18} color={colors.accent} />
            </View>
          </View>

          <Text
            className="mb-5 text-[14px] leading-5 font-JakartaMedium"
            style={{ color: colors.secondaryText }}
          >
            Set your pickup, then search for a destination.
          </Text>

          <View
            className="rounded-[27px] border p-4"
            style={{ backgroundColor: colors.card, borderColor: colors.border }}
          >
            <View className="mb-4 flex-row items-center">
              <View
                className="mr-3 h-9 w-9 items-center justify-center rounded-full"
                style={{ backgroundColor: dark ? "rgba(50,168,117,0.18)" : "#DCEFE4" }}
              >
                <LocateFixed size={17} color={colors.accent} />
              </View>
              <View className="flex-1">
                <Text
                  className="text-[9px] font-JakartaExtraBold uppercase tracking-[1.4px]"
                  style={{ color: colors.secondaryText }}
                >
                  PICKUP
                </Text>
                <Text
                  className="mt-1 text-[13px] font-JakartaBold"
                  style={{ color: colors.text }}
                  numberOfLines={1}
                >
                  {userAddress || "Pickup point not set"}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => void setCurrentPickup()}
                hitSlop={9}
              >
                <Text
                  className="text-[11px] font-JakartaExtraBold"
                  style={{ color: colors.accent }}
                >
                  Current
                </Text>
              </Pressable>
            </View>
            <View className="ml-[17px] h-5 border-l" style={{ borderColor: colors.border }} />
            <View className="flex-row items-start" style={{ zIndex: 10 }}>
              <View
                className="mr-3 mt-3 h-9 w-9 items-center justify-center rounded-full"
                style={{ backgroundColor: dark ? "#20251F" : "#F0F3F0" }}
              >
                <MapPin size={17} color={colors.accent} />
              </View>
              <View className="flex-1">
                <Text
                  className="mb-2 mt-1 text-[9px] font-JakartaExtraBold uppercase tracking-[1.4px]"
                  style={{ color: colors.secondaryText }}
                >
                  DESTINATION
                </Text>
                <View
                  className="rounded-[18px] border px-1"
                  style={{
                    backgroundColor: colors.input,
                    borderColor: colors.border,
                    zIndex: 20,
                    elevation: 6,
                  }}
                >
                  <LocationSearchInput
                    initialQuery=""
                    placeholder="Search a place or address"
                    containerStyle="bg-transparent"
                    textInputBackgroundColor="transparent"
                    onUnavailablePress={() =>
                      setError(
                        "Destination search needs the Geoapify Places key in the app configuration.",
                      )
                    }
                    handlePress={(place) => void chooseDestination(place)}
                  />
                </View>
              </View>
            </View>
          </View>

          {busy ? (
            <View
              className="mt-5 flex-row items-center rounded-2xl px-4 py-4"
              style={{ backgroundColor: dark ? "rgba(50,168,117,0.10)" : "#E5F1E9" }}
            >
              <ActivityIndicator color={colors.accent} />
              <Text className="ml-3 text-[13px] font-JakartaBold" style={{ color: colors.text }}>
                Finding the route and fare…
              </Text>
            </View>
          ) : null}
          {error ? (
            <Text
              accessibilityRole="alert"
              className="mt-4 rounded-2xl px-4 py-3 text-[12px] leading-5 font-JakartaMedium"
              style={{
                color: dark ? "#FF9292" : "#A43232",
                backgroundColor: dark ? "rgba(255,92,92,0.10)" : "#FDECEC",
              }}
            >
              {error}
            </Text>
          ) : null}

          <View
            className="mt-8 flex-row items-center rounded-[20px] px-4 py-4"
            style={{ backgroundColor: dark ? "rgba(255,255,255,0.04)" : "#F0F3F0" }}
          >
            <Sparkles size={17} color={colors.accent} />
            <Text
              className="ml-3 flex-1 text-[11px] leading-4 font-JakartaMedium"
              style={{ color: colors.secondaryText }}
            >
              Choose a destination to preview your route and local-currency estimate.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

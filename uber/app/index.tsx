import { useAuth, useUser } from "@clerk/clerk-expo";
import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { authenticatedFetchAPI } from "@/lib/fetch";

type AppDestination = "/(auth)/welcome" | "/(root)/(tabs)/home" | "/(root)/driver-dashboard";

const Page = () => {
  if (!process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return <Redirect href="/(auth)/welcome" />;
  }

  return <AuthenticatedPage />;
};

const AuthenticatedPage = () => {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const { user } = useUser();
  const [destination, setDestination] = useState<AppDestination | null>(null);
  const fallbackDestination: AppDestination =
    user?.unsafeMetadata?.accountIntent === "driver"
      ? "/(root)/driver-dashboard"
      : "/(root)/(tabs)/home";

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      setDestination("/(auth)/welcome");
      return;
    }

    let active = true;
    authenticatedFetchAPI("/(api)/user", getToken, { method: "GET" })
      .then((profile) => {
        if (active) {
          setDestination(
            profile.accountIntent === "driver" ? "/(root)/driver-dashboard" : "/(root)/(tabs)/home",
          );
        }
      })
      .catch(() => {
        // Keep drivers in their selected mode if the API is briefly unavailable at launch.
        if (active) setDestination(fallbackDestination);
      });
    return () => {
      active = false;
    };
  }, [fallbackDestination, getToken, isLoaded, isSignedIn]);

  if (!isLoaded || !destination)
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#32A875" />
      </View>
    );

  return <Redirect href={destination} />;
};

export default Page;

const styles = StyleSheet.create({
  loading: {
    alignItems: "center",
    backgroundColor: "#080B0A",
    flex: 1,
    justifyContent: "center",
  },
});

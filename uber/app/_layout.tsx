import { ClerkLoaded, ClerkProvider } from "@clerk/clerk-expo";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import "react-native-reanimated";
import { useColorScheme as useNativeWindColorScheme } from "nativewind";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useState } from "react";
import { LogBox, View } from "react-native";

import AnimatedSplash from "@/components/brand/AnimatedSplash";
import { ThemeProvider } from "@/context/theme-context";
import { tokenCache } from "@/lib/auth";

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;

if (!publishableKey && !__DEV__) {
  throw new Error(
    "Missing Publishable Key. Please set EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY in your .env",
  );
}

LogBox.ignoreLogs(["Clerk:"]);

function AppStack() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="(root)" options={{ headerShown: false }} />
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}

function AppProviders() {
  useNativeWindColorScheme();
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";

  return (
    <>
      <StatusBar style={dark ? "light" : "dark"} backgroundColor={dark ? "#070A12" : "#EDF1F8"} />
      {publishableKey ? (
        <ClerkProvider tokenCache={tokenCache} publishableKey={publishableKey}>
          <ClerkLoaded>
            <AppStack />
          </ClerkLoaded>
        </ClerkProvider>
      ) : (
        <AppStack />
      )}
    </>
  );
}

export default function RootLayout() {
  const [loaded, fontError] = useFonts({
    "Jakarta-Bold": require("../assets/fonts/PlusJakartaSans-Bold.ttf"),
    "Jakarta-ExtraBold": require("../assets/fonts/PlusJakartaSans-ExtraBold.ttf"),
    "Jakarta-ExtraLight": require("../assets/fonts/PlusJakartaSans-ExtraLight.ttf"),
    "Jakarta-Light": require("../assets/fonts/PlusJakartaSans-Light.ttf"),
    "Jakarta-Medium": require("../assets/fonts/PlusJakartaSans-Medium.ttf"),
    Jakarta: require("../assets/fonts/PlusJakartaSans-Regular.ttf"),
    "Jakarta-SemiBold": require("../assets/fonts/PlusJakartaSans-SemiBold.ttf"),
  });
  const [fontLoadTimedOut, setFontLoadTimedOut] = useState(false);
  const [introDone, setIntroDone] = useState(false);
  const endIntro = useCallback(() => setIntroDone(true), []);

  useEffect(() => {
    const timeout = setTimeout(() => setFontLoadTimedOut(true), 10_000);
    return () => clearTimeout(timeout);
  }, []);

  useEffect(() => {
    if (loaded || fontError || fontLoadTimedOut) {
      void SplashScreen.hideAsync();
    }
  }, [loaded, fontError, fontLoadTimedOut]);

  if (!loaded && !fontError && !fontLoadTimedOut) {
    return null;
  }

  return (
    <ThemeProvider>
      <View style={{ flex: 1 }}>
        <AppProviders />
        {introDone ? null : <AnimatedSplash onDone={endIntro} />}
      </View>
    </ThemeProvider>
  );
}

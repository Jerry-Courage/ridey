import { Stack } from "expo-router";

const Layout = () => {
  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      {/* Ride ordering screens are normal pages, not iOS sheets, so they never stack
          on top of each other and the back gesture always returns one step. */}
      <Stack.Screen name="find-ride" options={{ headerShown: false }} />
      <Stack.Screen
        name="confirm-ride"
        options={{
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="book-ride"
        options={{
          headerShown: false,
        }}
      />
      <Stack.Screen name="ride-status" options={{ headerShown: false }} />
      <Stack.Screen
        name="navigate"
        options={{ headerShown: false, animation: "fade", gestureEnabled: false }}
      />
      <Stack.Screen name="driver-application" options={{ headerShown: false }} />
      <Stack.Screen name="driver-dashboard" options={{ headerShown: false }} />
      <Stack.Screen name="driver-profile" options={{ headerShown: false }} />
      <Stack.Screen name="saved-places" options={{ headerShown: false }} />
      <Stack.Screen name="admin-drivers" options={{ headerShown: false }} />
      <Stack.Screen name="admin-driver-review" options={{ headerShown: false }} />
      <Stack.Screen name="admin-fares" options={{ headerShown: false }} />
      <Stack.Screen name="admin-support" options={{ headerShown: false }} />
    </Stack>
  );
};

export default Layout;

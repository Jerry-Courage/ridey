import { useAuth, useOAuth } from "@clerk/clerk-expo";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";

import { AuthColors } from "@/components/auth-theme";
import { icons } from "@/constants";
import { googleOAuth } from "@/lib/auth";

interface OAuthProps {
  colors: AuthColors;
  accountIntent?: AccountIntent;
}

export default function OAuth({ colors, accountIntent = "rider" }: OAuthProps) {
  const { startOAuthFlow } = useOAuth({ strategy: "oauth_google" });
  const { getToken } = useAuth();
  const [busy, setBusy] = useState(false);

  const handleGoogleSignIn = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await googleOAuth(startOAuthFlow, getToken, accountIntent);
      if (result.success) {
        router.replace(
          result.accountIntent === "driver" ? "/(root)/driver-application" : "/(root)/(tabs)/home",
        );
      } else if (result.code !== "SIGN_IN_CANCELLED" && result.code !== "-5") {
        Alert.alert("Google sign-in couldn't finish", result.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.dividerRow}>
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <Text style={[styles.dividerLabel, { color: colors.mutedText }]}>OR CONTINUE WITH</Text>
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ busy, disabled: busy }}
        disabled={busy}
        onPress={() => void handleGoogleSignIn()}
        style={({ pressed }) => [
          styles.googleButton,
          {
            backgroundColor: colors.dark ? "rgba(255,255,255,0.065)" : "rgba(255,255,255,0.55)",
            borderColor: colors.dark ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.9)",
          },
          pressed && styles.pressed,
          busy && styles.busy,
        ]}
      >
        <View
          pointerEvents="none"
          style={[
            styles.buttonSheen,
            { backgroundColor: colors.dark ? "rgba(255,255,255,0.09)" : "rgba(255,255,255,0.7)" },
          ]}
        />
        <Image source={icons.google} resizeMode="contain" style={styles.googleIcon} />
        <Text style={[styles.googleLabel, { color: colors.text }]}>
          {busy ? "Connecting to Google…" : "Continue with Google"}
        </Text>
      </Pressable>
      <Text style={[styles.providerHint, { color: colors.mutedText }]}>
        Google access is controlled by your Clerk development connection.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 3 },
  dividerRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 11,
    marginBottom: 13,
    marginTop: 17,
  },
  divider: { flex: 1, height: 1 },
  dividerLabel: { fontSize: 9, fontWeight: "800", letterSpacing: 1.2 },
  googleButton: {
    alignItems: "center",
    borderRadius: 17,
    borderWidth: 1,
    flexDirection: "row",
    height: 52,
    justifyContent: "center",
    gap: 11,
    overflow: "hidden",
    position: "relative",
  },
  buttonSheen: { height: 1, left: 18, position: "absolute", right: 18, top: 0 },
  googleIcon: { height: 19, width: 19 },
  googleLabel: { fontSize: 14, fontWeight: "700" },
  busy: { opacity: 0.65 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
  providerHint: { fontSize: 10, lineHeight: 15, marginTop: 9, textAlign: "center" },
});

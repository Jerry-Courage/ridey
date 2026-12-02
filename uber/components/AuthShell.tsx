import { RideyIcon as Ionicons } from "@/components/RideyIcon";
import { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuthColors, AuthColors } from "@/components/auth-theme";
import GlassSurface from "@/components/GlassSurface";

interface AuthShellProps {
  title: string;
  description: string;
  eyebrow?: string;
  children: (colors: AuthColors) => ReactNode;
  footer?: ReactNode;
  compactHero?: boolean;
}

export default function AuthShell({
  title,
  description,
  eyebrow = "RIDEY ACCOUNT",
  children,
  compactHero = false,
}: AuthShellProps) {
  const colors = useAuthColors();

  return (
    <SafeAreaView edges={["top"]} style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <StatusBar
        barStyle={colors.dark ? "light-content" : "dark-content"}
        backgroundColor={colors.background}
      />
      <KeyboardAvoidingView
        style={styles.keyboardFrame}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View pointerEvents="none" style={styles.backdrop}>
          <View
            style={[
              styles.glow,
              styles.glowTop,
              { backgroundColor: colors.dark ? "rgba(50,168,117,0.09)" : "rgba(50,168,117,0.19)" },
            ]}
          />
          <View
            style={[
              styles.glow,
              styles.glowBottom,
              {
                backgroundColor: colors.dark ? "rgba(255,255,255,0.045)" : "rgba(227,211,146,0.22)",
              },
            ]}
          />
          <View
            style={[
              styles.backdropDisc,
              { borderColor: colors.dark ? "rgba(50,168,117,0.09)" : "rgba(190,157,32,0.12)" },
            ]}
          />
          <View
            style={[
              styles.backdropRoute,
              { borderColor: colors.dark ? "rgba(50,168,117,0.11)" : "rgba(190,157,32,0.15)" },
            ]}
          />
          <Ionicons
            name="location"
            size={22}
            color={colors.dark ? "rgba(50,168,117,0.18)" : "rgba(130,103,31,0.23)"}
            style={styles.backdropPin}
          />
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.hero, compactHero && styles.heroCompact]}>
            <View style={styles.header}>
              <View style={styles.brandMark}>
                <Ionicons name="car-sport" size={17} color="#111213" />
              </View>
              <Text style={[styles.brandName, { color: colors.text }]}>
                ridey<Text style={styles.brandPeriod}>.</Text>
              </Text>
            </View>
            <View style={styles.copy}>
              <Text style={[styles.eyebrow, { color: colors.dark ? "#267B58" : "#1D7653" }]}>
                {eyebrow}
              </Text>
              <Text style={[styles.heroTitle, { color: colors.text }]}>{title}</Text>
              <Text style={[styles.description, { color: colors.secondaryText }]}>
                {description}
              </Text>
            </View>
          </View>

          <GlassSurface
            dark={colors.dark}
            style={[
              styles.glassPanel,
              {
                backgroundColor: colors.surfaceGlass,
                borderColor: colors.dark ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.82)",
              },
            ]}
          >
            <View
              pointerEvents="none"
              style={[
                styles.panelHighlight,
                {
                  backgroundColor: colors.dark
                    ? "rgba(255,255,255,0.045)"
                    : "rgba(255,255,255,0.46)",
                },
              ]}
            />
            <View style={styles.form}>{children(colors)}</View>
          </GlassSurface>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  keyboardFrame: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFillObject, overflow: "hidden" },
  glow: { borderRadius: 220, height: 300, position: "absolute", width: 300 },
  glowTop: { right: -115, top: 38 },
  glowBottom: { left: -178, top: 375 },
  backdropDisc: {
    borderRadius: 220,
    borderWidth: 1,
    height: 390,
    position: "absolute",
    right: -232,
    top: 166,
    width: 390,
  },
  backdropRoute: {
    borderBottomWidth: 1,
    borderLeftWidth: 1,
    borderRadius: 85,
    height: 196,
    position: "absolute",
    right: -37,
    top: 260,
    transform: [{ rotate: "-32deg" }],
    width: 196,
  },
  backdropPin: { position: "absolute", right: 55, top: 413 },
  scrollContent: { flexGrow: 1, paddingHorizontal: 14, paddingBottom: 24 },
  hero: { alignItems: "flex-start", minHeight: 236, paddingHorizontal: 13, paddingTop: 15 },
  heroCompact: { minHeight: 205 },
  header: { alignItems: "center", flexDirection: "row", gap: 10 },
  brandMark: {
    alignItems: "center",
    backgroundColor: "#32A875",
    borderRadius: 11,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  brandName: { fontSize: 22, fontWeight: "800", letterSpacing: -0.8 },
  brandPeriod: { color: "#32A875" },
  copy: {
    alignItems: "flex-start",
    maxWidth: 420,
    paddingBottom: 18,
    paddingTop: 32,
    width: "100%",
  },
  eyebrow: { fontSize: 10, fontWeight: "800", letterSpacing: 1.9, marginBottom: 9 },
  heroTitle: {
    fontSize: 29,
    fontWeight: "800",
    letterSpacing: -0.8,
    lineHeight: 35,
    textAlign: "left",
  },
  description: { fontSize: 13, lineHeight: 19, marginTop: 8, maxWidth: 330, textAlign: "left" },
  glassPanel: {
    alignSelf: "center",
    borderRadius: 28,
    borderWidth: 1,
    flexGrow: 1,
    maxWidth: 460,
    overflow: "hidden",
    padding: 2,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.13,
    shadowRadius: 28,
    width: "100%",
    elevation: 9,
  },
  panelHighlight: { ...StyleSheet.absoluteFillObject, borderRadius: 28 },
  form: {
    alignSelf: "center",
    flexGrow: 1,
    maxWidth: 456,
    paddingHorizontal: 19,
    paddingTop: 15,
    paddingBottom: 17,
    width: "100%",
  },
});

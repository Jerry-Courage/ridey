import { router } from "expo-router";
import {
  ChevronRight,
  FileText,
  LogOut,
  Star,
  UserRound,
  type LucideIcon,
} from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ThemeChooser } from "@/components/ThemeChooser";
import { FONT, Sheet, usePalette } from "@/components/ui/RideyUI";
import { RIDEY_BRAND } from "@/constants/theme";

/** The driver's account menu: profile, documents, appearance and sign out. */
export function DriverAccountSheet({
  visible,
  onClose,
  name,
  vehicleLabel,
  rating,
  onSignOut,
}: {
  visible: boolean;
  onClose: () => void;
  name: string;
  vehicleLabel: string;
  rating: { average: number | null; count: number } | null;
  onSignOut: () => void;
}) {
  const palette = usePalette();
  const go = (path: "/(root)/driver-profile" | "/(root)/driver-application") => {
    onClose();
    router.push(path);
  };
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={styles.identity}>
        <View style={[styles.avatar, { backgroundColor: palette.tone.brand.bg }]}>
          <Text style={[styles.avatarText, { color: palette.brandText }]}>
            {name[0]?.toUpperCase() ?? "D"}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: palette.text }]} numberOfLines={1}>
            {name}
          </Text>
          <View style={styles.metaRow}>
            <Star size={13} color={RIDEY_BRAND.sun} fill={RIDEY_BRAND.sun} />
            <Text style={[styles.meta, { color: palette.muted }]} numberOfLines={1}>
              {rating?.average != null ? rating.average.toFixed(2) : "New driver"} · {vehicleLabel}
            </Text>
          </View>
        </View>
      </View>

      <View style={[styles.group, { backgroundColor: palette.raised }]}>
        <MenuRow
          icon={UserRound}
          title="Profile and ratings"
          onPress={() => go("/(root)/driver-profile")}
        />
        <View style={[styles.divider, { backgroundColor: palette.border }]} />
        <MenuRow
          icon={FileText}
          title="Application and documents"
          onPress={() => go("/(root)/driver-application")}
        />
      </View>

      <Text style={[styles.label, { color: palette.faint }]}>APPEARANCE</Text>
      <ThemeChooser />

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          onClose();
          onSignOut();
        }}
        style={({ pressed }) => [
          styles.signOut,
          { backgroundColor: palette.tone.danger.bg, opacity: pressed ? 0.8 : 1 },
        ]}
      >
        <LogOut size={17} color={palette.tone.danger.fg} strokeWidth={2.3} />
        <Text style={[styles.signOutText, { color: palette.tone.danger.fg }]}>Sign out</Text>
      </Pressable>
    </Sheet>
  );
}

function MenuRow({
  icon: Icon,
  title,
  onPress,
}: {
  icon: LucideIcon;
  title: string;
  onPress: () => void;
}) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={[styles.rowIcon, { backgroundColor: palette.card }]}>
        <Icon size={17} color={palette.text} strokeWidth={2.2} />
      </View>
      <Text style={[styles.rowTitle, { color: palette.text }]}>{title}</Text>
      <ChevronRight size={18} color={palette.faint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  identity: { alignItems: "center", flexDirection: "row", gap: 14, marginBottom: 18, marginTop: 6 },
  avatar: {
    alignItems: "center",
    borderRadius: 26,
    height: 52,
    justifyContent: "center",
    width: 52,
  },
  avatarText: { fontFamily: FONT.extrabold, fontSize: 21 },
  name: { fontFamily: FONT.extrabold, fontSize: 19, letterSpacing: -0.3 },
  metaRow: { alignItems: "center", flexDirection: "row", gap: 5, marginTop: 3 },
  meta: { flexShrink: 1, fontFamily: FONT.semibold, fontSize: 13 },
  group: { borderRadius: 18, overflow: "hidden" },
  row: { alignItems: "center", flexDirection: "row", gap: 12, padding: 12 },
  rowIcon: {
    alignItems: "center",
    borderRadius: 12,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  rowTitle: { flex: 1, fontFamily: FONT.bold, fontSize: 15 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 60 },
  label: {
    fontFamily: FONT.bold,
    fontSize: 11.5,
    letterSpacing: 0.8,
    marginBottom: 8,
    marginTop: 22,
  },
  signOut: {
    alignItems: "center",
    borderRadius: 16,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    marginTop: 22,
    minHeight: 50,
  },
  signOutText: { fontFamily: FONT.bold, fontSize: 15 },
});

import { useAuth, useUser } from "@clerk/clerk-expo";
import Constants from "expo-constants";
import { router } from "expo-router";
import {
  BadgeDollarSign,
  ChevronRight,
  ClipboardCheck,
  LifeBuoy,
  LogOut,
  Luggage,
  Mail,
  Moon,
  PawPrint,
  Smartphone,
  Sparkles,
  Sun,
  Thermometer,
  UserRound,
  VolumeOff,
  type LucideIcon,
} from "lucide-react-native";
import { type ReactNode, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Badge, FONT, usePalette, type Tone } from "@/components/ui/RideyUI";
import { useThemePreference, type ThemePreference } from "@/context/theme-context";
import { formatMoney } from "@/lib/copilot";
import { useFetch } from "@/lib/fetch";
import { tripSummary } from "@/lib/trips";
import { useRideAiStore } from "@/store";
import { Ride, RideTemperature } from "@/types/type";

const THEME_CHOICES: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: "system", label: "Auto", icon: Smartphone },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

const TEMPERATURES: { value: RideTemperature; label: string }[] = [
  { value: "cool", label: "Cool" },
  { value: "neutral", label: "Any" },
  { value: "warm", label: "Warm" },
];

export default function Profile() {
  const { user } = useUser();
  const { signOut, getToken, userId } = useAuth();
  const palette = usePalette();
  const { preference, setPreference } = useThemePreference();
  const { preferences, updatePreferences } = useRideAiStore();
  const [signingOut, setSigningOut] = useState(false);
  const {
    data: rides,
    loading,
    refetch,
  } = useFetch<Ride[]>(user?.id ? "/(api)/ride" : "", undefined, getToken);
  const { data: account } = useFetch<{ isAdmin: boolean }>(
    user?.id ? "/(api)/user" : "",
    undefined,
    getToken,
  );

  const summary = useMemo(
    () => tripSummary(Array.isArray(rides) ? rides : [], userId),
    [rides, userId],
  );
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || "Ridey rider";
  const email = user?.primaryEmailAddress?.emailAddress || "No email on file";
  const initials =
    `${user?.firstName?.[0] ?? ""}${user?.lastName?.[0] ?? ""}`.toUpperCase() ||
    (email[0] ?? "R").toUpperCase();
  const memberSince = user?.createdAt
    ? user.createdAt.toLocaleDateString(undefined, { month: "short", year: "numeric" })
    : "—";
  const version = Constants.expoConfig?.version;

  const confirmSignOut = () =>
    Alert.alert("Sign out of Ridey?", "You'll need to sign in again to book rides.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: async () => {
          setSigningOut(true);
          try {
            await signOut();
            router.replace("/(auth)/sign-in");
          } finally {
            setSigningOut(false);
          }
        },
      },
    ]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.canvas }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={loading && !!rides}
            onRefresh={() => void refetch()}
            tintColor={palette.brand}
            colors={[palette.brand]}
          />
        }
      >
        <Text style={[styles.title, { color: palette.text }]}>Profile</Text>

        {/* Identity */}
        <View
          style={[styles.identity, { backgroundColor: palette.card, borderColor: palette.border }]}
        >
          <View style={[styles.avatar, { backgroundColor: palette.tone.brand.bg }]}>
            {user?.hasImage && user.imageUrl ? (
              <Image source={{ uri: user.imageUrl }} style={StyleSheet.absoluteFill} />
            ) : (
              <Text style={[styles.avatarText, { color: palette.brandText }]}>{initials}</Text>
            )}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.name, { color: palette.text }]} numberOfLines={1}>
              {name}
            </Text>
            <Text style={[styles.email, { color: palette.muted }]} numberOfLines={1}>
              {email}
            </Text>
            <View style={{ flexDirection: "row", gap: 6, marginTop: 8 }}>
              <Badge label="Rider" tone="brand" dot />
              {account?.isAdmin ? <Badge label="Admin" tone="neutral" /> : null}
            </View>
          </View>
        </View>

        <View style={styles.stats}>
          <Stat label="Trips" value={String(summary.trips)} />
          <Stat
            label="Spent"
            value={summary.spent ? formatMoney(summary.spent.amount, summary.spent.currency) : "—"}
          />
          <Stat label="Member since" value={memberSince} />
        </View>

        {/* Ride preferences */}
        <Group
          title="Ride preferences"
          footer="Copilot starts every plan with these. You can still change them in the chat."
        >
          <ToggleRow
            icon={VolumeOff}
            title="Quiet rides"
            subtitle="No music or small talk"
            value={preferences.quiet}
            onChange={(quiet) => updatePreferences({ quiet })}
          />
          <ToggleRow
            icon={Luggage}
            title="Help with luggage"
            subtitle="Ask for space and a hand with bags"
            value={preferences.luggageAssist}
            onChange={(luggageAssist) => updatePreferences({ luggageAssist })}
          />
          <ToggleRow
            icon={PawPrint}
            title="Travelling with a pet"
            subtitle="Only match pet-friendly rides"
            value={preferences.petFriendly}
            onChange={(petFriendly) => updatePreferences({ petFriendly })}
          />
          <Row icon={Thermometer} title="Cabin temperature" last>
            <Segmented
              options={TEMPERATURES}
              value={preferences.temperature}
              onChange={(temperature) => updatePreferences({ temperature })}
            />
          </Row>
        </Group>

        {/* Appearance */}
        <Group title="Appearance">
          <View style={{ padding: 6 }}>
            <Segmented
              wide
              options={THEME_CHOICES}
              value={preference}
              onChange={(value) => setPreference(value)}
            />
          </View>
        </Group>

        {/* Admin */}
        {account?.isAdmin ? (
          <Group title="Ridey operations">
            <Row
              icon={ClipboardCheck}
              title="Driver verification"
              subtitle="Review applications and documents"
              onPress={() => router.push("/(root)/admin-drivers")}
            />
            <Row
              icon={BadgeDollarSign}
              title="Local fares"
              subtitle="Country rates and currency"
              onPress={() => router.push("/(root)/admin-fares")}
            />
            <Row
              icon={LifeBuoy}
              title="Support reports"
              subtitle="Trip problems from riders and drivers"
              onPress={() => router.push("/(root)/admin-support")}
              last
            />
          </Group>
        ) : null}

        {/* Account */}
        <Group title="Account">
          <Row icon={UserRound} title="Name" value={name} />
          <Row icon={Mail} title="Email" value={email} />
          <Row
            icon={Sparkles}
            title="Plan a ride with Copilot"
            onPress={() =>
              router.push({
                pathname: "/(root)/(tabs)/chat",
                params: { focus: "1", t: String(Date.now()) },
              })
            }
            last
          />
        </Group>

        <Pressable
          accessibilityRole="button"
          onPress={confirmSignOut}
          disabled={signingOut}
          style={({ pressed }) => [
            styles.signOut,
            { backgroundColor: palette.tone.danger.bg, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          {signingOut ? (
            <ActivityIndicator color={palette.tone.danger.fg} />
          ) : (
            <LogOut size={18} color={palette.tone.danger.fg} strokeWidth={2.3} />
          )}
          <Text style={[styles.signOutText, { color: palette.tone.danger.fg }]}>Sign out</Text>
        </Pressable>

        {version ? (
          <Text style={[styles.version, { color: palette.faint }]}>Ridey · version {version}</Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const palette = usePalette();
  return (
    <View style={[styles.stat, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <Text style={[styles.statLabel, { color: palette.muted }]}>{label}</Text>
      <Text
        style={[styles.statValue, { color: palette.text }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
    </View>
  );
}

function Group({
  title,
  footer,
  children,
}: {
  title: string;
  footer?: string;
  children: ReactNode;
}) {
  const palette = usePalette();
  return (
    <View style={{ marginTop: 28 }}>
      <Text style={[styles.groupTitle, { color: palette.faint }]}>{title.toUpperCase()}</Text>
      <View style={[styles.group, { backgroundColor: palette.card, borderColor: palette.border }]}>
        {children}
      </View>
      {footer ? <Text style={[styles.groupFooter, { color: palette.muted }]}>{footer}</Text> : null}
    </View>
  );
}

function RowIcon({ icon: Icon, tone = "neutral" }: { icon: LucideIcon; tone?: Tone }) {
  const palette = usePalette();
  return (
    <View style={[styles.rowIcon, { backgroundColor: palette.tone[tone].bg }]}>
      <Icon
        size={17}
        color={tone === "neutral" ? palette.text : palette.tone[tone].fg}
        strokeWidth={2.2}
      />
    </View>
  );
}

function Row({
  icon,
  title,
  subtitle,
  value,
  onPress,
  last,
  children,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  last?: boolean;
  children?: ReactNode;
}) {
  const palette = usePalette();
  return (
    <Pressable
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
    >
      <RowIcon icon={icon} />
      <View
        style={[
          styles.rowBody,
          !last && {
            borderBottomColor: palette.border,
            borderBottomWidth: StyleSheet.hairlineWidth,
          },
        ]}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.rowTitle, { color: palette.text }]}>{title}</Text>
          {subtitle ? (
            <Text style={[styles.rowSub, { color: palette.muted }]}>{subtitle}</Text>
          ) : null}
        </View>
        {value ? (
          <Text style={[styles.rowValue, { color: palette.muted }]} numberOfLines={1}>
            {value}
          </Text>
        ) : null}
        {children}
        {onPress ? <ChevronRight size={18} color={palette.faint} /> : null}
      </View>
    </Pressable>
  );
}

function ToggleRow({
  icon,
  title,
  subtitle,
  value,
  onChange,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const palette = usePalette();
  return (
    <Row icon={icon} title={title} subtitle={subtitle}>
      <Switch
        accessibilityLabel={title}
        value={value}
        onValueChange={onChange}
        trackColor={{ false: palette.strongBorder, true: palette.brand }}
        thumbColor="#FFFFFF"
        ios_backgroundColor={palette.strongBorder}
      />
    </Row>
  );
}

function Segmented<T extends string>({
  options,
  value,
  onChange,
  wide,
}: {
  options: { value: T; label: string; icon?: LucideIcon }[];
  value: T;
  onChange: (value: T) => void;
  wide?: boolean;
}) {
  const palette = usePalette();
  return (
    <View style={[styles.segment, { backgroundColor: palette.raised }, wide && { flex: 1 }]}>
      {options.map((option) => {
        const active = option.value === value;
        const Icon = option.icon;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={option.label}
            onPress={() => onChange(option.value)}
            style={[
              styles.segmentItem,
              wide && { flex: 1, paddingVertical: 10 },
              active && { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            {Icon ? (
              <Icon
                size={15}
                color={active ? palette.brandText : palette.muted}
                strokeWidth={2.2}
              />
            ) : null}
            <Text style={[styles.segmentText, { color: active ? palette.text : palette.muted }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 36, paddingHorizontal: 20, paddingTop: 12 },
  title: { fontFamily: FONT.extrabold, fontSize: 30, letterSpacing: -0.9 },
  identity: {
    alignItems: "center",
    borderRadius: 24,
    borderWidth: 1,
    flexDirection: "row",
    gap: 16,
    marginTop: 18,
    padding: 16,
  },
  avatar: {
    alignItems: "center",
    borderRadius: 24,
    height: 68,
    justifyContent: "center",
    overflow: "hidden",
    width: 68,
  },
  avatarText: { fontFamily: FONT.extrabold, fontSize: 24 },
  name: { fontFamily: FONT.extrabold, fontSize: 20, letterSpacing: -0.4 },
  email: { fontFamily: FONT.medium, fontSize: 14, marginTop: 2 },
  stats: { flexDirection: "row", gap: 8, marginTop: 10 },
  stat: { borderRadius: 18, borderWidth: 1, flex: 1, paddingHorizontal: 12, paddingVertical: 12 },
  statLabel: { fontFamily: FONT.semibold, fontSize: 12 },
  statValue: { fontFamily: FONT.extrabold, fontSize: 17, letterSpacing: -0.3, marginTop: 4 },
  groupTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 11,
    letterSpacing: 1.3,
    marginBottom: 8,
    marginLeft: 4,
  },
  group: { borderRadius: 22, borderWidth: 1, overflow: "hidden" },
  groupFooter: {
    fontFamily: FONT.medium,
    fontSize: 12.5,
    lineHeight: 18,
    marginHorizontal: 4,
    marginTop: 8,
  },
  row: { alignItems: "center", flexDirection: "row", gap: 12, paddingLeft: 14 },
  rowIcon: {
    alignItems: "center",
    borderRadius: 11,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  rowBody: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 10,
    minHeight: 58,
    paddingRight: 14,
    paddingVertical: 10,
  },
  rowTitle: { fontFamily: FONT.semibold, fontSize: 15 },
  rowSub: { fontFamily: FONT.medium, fontSize: 12.5, marginTop: 1 },
  rowValue: { flexShrink: 1, fontFamily: FONT.medium, fontSize: 14, maxWidth: "55%" },
  segment: { borderRadius: 13, flexDirection: "row", gap: 2, padding: 3 },
  segmentItem: {
    alignItems: "center",
    borderColor: "transparent",
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    justifyContent: "center",
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  segmentText: { fontFamily: FONT.bold, fontSize: 13 },
  signOut: {
    alignItems: "center",
    borderRadius: 18,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    marginTop: 28,
    paddingVertical: 15,
  },
  signOutText: { fontFamily: FONT.bold, fontSize: 15 },
  version: { fontFamily: FONT.medium, fontSize: 12, marginTop: 16, textAlign: "center" },
});

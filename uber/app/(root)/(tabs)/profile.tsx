import { useAuth, useUser } from "@clerk/clerk-expo";
import {
  BadgeCheck,
  BadgeDollarSign,
  CalendarDays,
  CarFront,
  ChevronRight,
  FileCheck2,
  LogOut,
  Mail,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  UserRound,
  type LucideIcon,
} from "lucide-react-native";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import GlassSurface from "@/components/GlassSurface";
import RideyIconBadge from "@/components/RideyIconBadge";
import SoftBackdrop from "@/components/SoftBackdrop";
import { RIDEY_COLORS, rideyTheme } from "@/constants/theme";
import { useThemePreference, type ThemePreference } from "@/context/theme-context";
import { useFetch } from "@/lib/fetch";
import { Ride } from "@/types/type";

const Profile = () => {
  const { user } = useUser();
  const { signOut, getToken } = useAuth();
  const { colorScheme } = useColorScheme();
  const { preference, setPreference } = useThemePreference();
  const dark = colorScheme === "dark";
  const colors = rideyTheme(dark);
  const [signingOut, setSigningOut] = useState(false);
  const {
    data: rides,
    loading,
    refetch,
  } = useFetch<Ride[]>(user?.id ? "/(api)/ride" : "", undefined, getToken);
  const { data: adminAccess } = useFetch<{ isAdmin: boolean }>(
    user?.id ? "/(api)/user" : "",
    undefined,
    getToken,
  );
  const rideCount = Array.isArray(rides) ? rides.length : 0;
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || "Ridey member";
  const email = user?.primaryEmailAddress?.emailAddress || "No email on file";
  const initial = (user?.firstName?.[0] ?? email[0] ?? "R").toUpperCase();
  const themeChoices: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
    { value: "system", label: "System", icon: Smartphone },
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
  ];

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      router.replace("/(auth)/sign-in");
    } finally {
      setSigningOut(false);
    }
  };

  const Detail = ({
    icon,
    label,
    value,
    separated = false,
  }: {
    icon: LucideIcon;
    label: string;
    value: string;
    separated?: boolean;
  }) => (
    <View
      className={`flex-row items-center rounded-[17px] px-3 py-3.5 ${separated ? "mt-2" : ""}`}
      style={{ backgroundColor: dark ? "rgba(255,255,255,0.035)" : "rgba(23,25,20,0.025)" }}
    >
      <RideyIconBadge
        icon={icon}
        dark={dark}
        size={38}
        iconSize={17}
        style={{ marginRight: 12 }}
      />
      <View className="flex-1">
        <Text
          className="text-xs font-JakartaMedium"
          style={{ color: dark ? "#A7A9AA" : "#555E57" }}
        >
          {label}
        </Text>
        <Text
          className="mt-1 text-sm font-JakartaBold"
          style={{ color: colors.text }}
          numberOfLines={1}
        >
          {value}
        </Text>
      </View>
    </View>
  );

  return (
    <SoftBackdrop dark={dark}>
      <SafeAreaView className="flex-1" edges={["top"]}>
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 22, paddingBottom: 118 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={() => void refetch()}
              tintColor="#32A875"
            />
          }
        >
          <View className="mb-6 flex-row items-center justify-between">
            <View>
              <Text
                className="text-[10px] font-JakartaExtraBold uppercase tracking-[2px]"
                style={{ color: dark ? RIDEY_COLORS.accent : "#1D7653" }}
              >
                YOUR ACCOUNT
              </Text>
              <Text
                className="mt-2 text-[30px] leading-9 font-JakartaExtraBold tracking-[-0.5px]"
                style={{ color: colors.text }}
              >
                Profile
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sign out"
              onPress={() => void handleSignOut()}
              disabled={signingOut}
              className="h-11 w-11 items-center justify-center rounded-[15px]"
              style={{ backgroundColor: dark ? "rgba(255,255,255,0.07)" : "#FFFFFF" }}
            >
              {signingOut ? (
                <ActivityIndicator color={RIDEY_COLORS.accent} />
              ) : (
                <LogOut size={19} color={colors.text} strokeWidth={2.1} />
              )}
            </Pressable>
          </View>

          <GlassSurface dark={dark} style={{ marginTop: 1, borderRadius: 25 }}>
            <View
              className="overflow-hidden rounded-[25px] p-[18px]"
              style={{
                backgroundColor: dark ? "rgba(255,255,255,0.025)" : "rgba(255,255,255,0.32)",
              }}
            >
              <View className="absolute -right-12 -top-14 h-44 w-44 rounded-full bg-[#32A875]/15" />
              <View className="flex-row items-center">
                <View className="h-[66px] w-[66px] items-center justify-center overflow-hidden rounded-[22px] border-2 border-[#32A875] bg-[#32A875]">
                  {user?.hasImage && user.imageUrl ? (
                    <Image source={{ uri: user.imageUrl }} className="h-full w-full" />
                  ) : (
                    <Text
                      className="text-[25px] font-JakartaExtraBold"
                      style={{ color: RIDEY_COLORS.background }}
                    >
                      {initial}
                    </Text>
                  )}
                </View>
                <View className="ml-4 flex-1">
                  <Text
                    className="text-[17px] font-JakartaExtraBold"
                    style={{ color: colors.text }}
                    numberOfLines={1}
                  >
                    {name}
                  </Text>
                  <Text
                    className="mt-1 text-[12px] font-JakartaMedium"
                    style={{ color: dark ? "#A7A9AA" : "#727477" }}
                    numberOfLines={1}
                  >
                    {email}
                  </Text>
                </View>
              </View>
              <View
                className="mt-4 flex-row items-center rounded-[15px] px-3.5 py-3"
                style={{
                  backgroundColor: dark ? "rgba(50,168,117,0.10)" : "rgba(50,168,117,0.18)",
                }}
              >
                <BadgeCheck size={17} color={dark ? RIDEY_COLORS.accent : "#1D7653"} />
                <Text
                  className="ml-2 text-[11px] font-JakartaSemiBold"
                  style={{ color: dark ? "#E8E6DC" : "#555044" }}
                >
                  Your Ridey account is active
                </Text>
              </View>
            </View>
          </GlassSurface>

          <View className="mt-3 flex-row gap-3">
            <GlassSurface dark={dark} style={{ flex: 1, borderRadius: 20, padding: 15 }}>
              <View className="flex-row items-center justify-between">
                <Text
                  className="text-[11px] font-JakartaSemiBold"
                  style={{ color: dark ? "#A7A9AA" : "#555E57" }}
                >
                  Trips taken
                </Text>
                <CarFront size={16} color={dark ? RIDEY_COLORS.accent : "#1D7653"} />
              </View>
              <Text
                className="mt-2 text-[26px] font-JakartaExtraBold"
                style={{ color: dark ? RIDEY_COLORS.accent : "#1D7653" }}
              >
                {rideCount}
              </Text>
            </GlassSurface>
            <GlassSurface dark={dark} style={{ flex: 1, borderRadius: 20, padding: 15 }}>
              <View className="flex-row items-center justify-between">
                <Text
                  className="text-[11px] font-JakartaSemiBold"
                  style={{ color: dark ? "#A7A9AA" : "#555E57" }}
                >
                  Member since
                </Text>
                <CalendarDays size={16} color={dark ? RIDEY_COLORS.accent : "#1D7653"} />
              </View>
              <Text
                className="mt-2 text-[15px] font-JakartaExtraBold"
                style={{ color: colors.text }}
              >
                {user?.createdAt
                  ? user.createdAt.toLocaleDateString(undefined, {
                      month: "short",
                      year: "numeric",
                    })
                  : "—"}
              </Text>
            </GlassSurface>
          </View>

          <View className="mb-3 mt-7 flex-row items-end justify-between">
            <View>
              <Text className="text-[17px] font-JakartaExtraBold" style={{ color: colors.text }}>
                Personal details
              </Text>
              <Text
                className="mt-1 text-[11px] font-JakartaMedium"
                style={{ color: colors.secondaryText }}
              >
                Your account information
              </Text>
            </View>
            <UserRound size={19} color={colors.secondaryText} strokeWidth={2} />
          </View>
          <GlassSurface dark={dark} style={{ borderRadius: 22, padding: 9 }}>
            <Detail icon={UserRound} label="Full name" value={name} />
            <Detail icon={Mail} label="Email address" value={email} separated />
          </GlassSurface>

          <View className="mb-3 mt-7 flex-row items-end justify-between">
            <View>
              <Text className="text-[17px] font-JakartaExtraBold" style={{ color: colors.text }}>
                Appearance
              </Text>
              <Text
                className="mt-1 text-[11px] font-JakartaMedium"
                style={{ color: colors.secondaryText }}
              >
                Choose your display theme
              </Text>
            </View>
            <Sun size={18} color={colors.secondaryText} strokeWidth={2} />
          </View>
          <GlassSurface dark={dark} style={{ borderRadius: 22, padding: 8 }}>
            <View className="flex-row gap-2">
              {themeChoices.map((choice) => {
                const selected = preference === choice.value;
                return (
                  <Pressable
                    key={choice.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${choice.label} theme`}
                    onPress={() => setPreference(choice.value)}
                    className="flex-1 flex-row items-center justify-center rounded-[16px] px-2 py-3"
                    style={{ backgroundColor: selected ? RIDEY_COLORS.accent : "transparent" }}
                  >
                    <choice.icon
                      size={16}
                      color={selected ? RIDEY_COLORS.background : colors.secondaryText}
                      strokeWidth={2.1}
                    />
                    <Text
                      className="ml-1.5 text-xs font-JakartaBold"
                      style={{ color: selected ? RIDEY_COLORS.background : colors.secondaryText }}
                    >
                      {choice.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </GlassSurface>

          {adminAccess?.isAdmin ? (
            <>
              <View className="mb-3 mt-7 flex-row items-end justify-between">
                <View>
                  <Text
                    className="text-[17px] font-JakartaExtraBold"
                    style={{ color: colors.text }}
                  >
                    Ridey operations
                  </Text>
                  <Text
                    className="mt-1 text-[11px] font-JakartaMedium"
                    style={{ color: colors.secondaryText }}
                  >
                    Admin-only driver review and fare setup
                  </Text>
                </View>
                <ShieldCheck size={18} color={colors.secondaryText} strokeWidth={2.1} />
              </View>
              <GlassSurface dark={dark} style={{ borderRadius: 22, padding: 10 }}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push("/(root)/admin-drivers")}
                  className="flex-row items-center rounded-[16px] px-3 py-3.5"
                  style={{
                    backgroundColor: dark ? "rgba(255,255,255,0.035)" : "rgba(246,246,243,0.8)",
                  }}
                >
                  <RideyIconBadge
                    icon={FileCheck2}
                    dark={dark}
                    size={40}
                    iconSize={18}
                    style={{ marginRight: 12 }}
                  />
                  <View className="flex-1">
                    <Text className="text-[12px] font-JakartaBold" style={{ color: colors.text }}>
                      Driver verification
                    </Text>
                    <Text
                      className="mt-0.5 text-[10px] font-JakartaMedium"
                      style={{ color: colors.secondaryText }}
                    >
                      Review applications and documents
                    </Text>
                  </View>
                  <ChevronRight size={17} color={colors.secondaryText} strokeWidth={2.1} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push("/(root)/admin-fares")}
                  className="mt-2 flex-row items-center rounded-[16px] px-3 py-3.5"
                  style={{
                    backgroundColor: dark ? "rgba(255,255,255,0.035)" : "rgba(246,246,243,0.8)",
                  }}
                >
                  <RideyIconBadge
                    icon={BadgeDollarSign}
                    dark={dark}
                    size={40}
                    iconSize={18}
                    style={{ marginRight: 12 }}
                  />
                  <View className="flex-1">
                    <Text className="text-[12px] font-JakartaBold" style={{ color: colors.text }}>
                      Local fares
                    </Text>
                    <Text
                      className="mt-0.5 text-[10px] font-JakartaMedium"
                      style={{ color: colors.secondaryText }}
                    >
                      Set active country and currency rates
                    </Text>
                  </View>
                  <ChevronRight size={17} color={colors.secondaryText} strokeWidth={2.1} />
                </Pressable>
              </GlassSurface>
            </>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </SoftBackdrop>
  );
};

export default Profile;

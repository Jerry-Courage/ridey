import { RideyIcon as Ionicons } from "@/components/RideyIcon";
import { ArrowRight, MessageCircle, Sparkles } from "lucide-react-native";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";

import GlassSurface from "@/components/GlassSurface";
import { RIDEY_COLORS } from "@/constants/theme";
import { planRide } from "@/lib/ride-ai";
import { useRideAiStore } from "@/store";

import type { RideIntent } from "@/types/type";

interface RideAiPanelProps {
  onPlan?: (intent: RideIntent, source: "model" | "smart rules") => void;
  compact?: boolean;
  getAuthToken?: () => Promise<string | null>;
  initialPrompt?: string;
}

const suggestions = [
  { label: "Quiet ride", prompt: "A quiet ride downtown", icon: "volume-mute-outline" as const },
  { label: "Pet friendly", prompt: "A pet friendly ride to work", icon: "paw-outline" as const },
  {
    label: "Extra luggage",
    prompt: "A comfortable ride with two bags",
    icon: "briefcase-outline" as const,
  },
];

export default function RideAiPanel({
  onPlan,
  compact = false,
  getAuthToken,
  initialPrompt,
}: RideAiPanelProps) {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const { preferences, updatePreferences, intent, setIntent } = useRideAiStore();
  const [request, setRequest] = useState("");
  const [source, setSource] = useState<"model" | "smart rules" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestInput = useRef<TextInput>(null);

  useEffect(() => {
    if (initialPrompt) setRequest(initialPrompt);
  }, [initialPrompt]);

  const openCopilot = (prompt?: string) => {
    router.push({
      pathname: "/(root)/(tabs)/chat",
      params: prompt ? { prompt } : {},
    });
  };

  const submit = async (value = request) => {
    if (busy || value.trim().length < 2) return;
    setRequest(value);
    setBusy(true);
    setError(null);
    try {
      const result = await planRide(value, preferences, await getAuthToken?.());
      setIntent(result.intent);
      setSource(result.source);
      updatePreferences({
        quiet: result.intent.quiet,
        temperature: result.intent.temperature,
        luggageAssist: result.intent.luggageAssist,
        petFriendly: result.intent.petFriendly,
        bags: result.intent.bags,
      });
      if (onPlan) onPlan(result.intent, result.source);
      else if (result.intent.destination) router.push("/(root)/find-ride");
    } catch {
      setError("Ride planning is unavailable right now. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  const toggle = (label: string, active: boolean, onPress: () => void) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      className="rounded-full border px-3.5 py-2.5"
      style={{
        borderColor: active ? RIDEY_COLORS.accent : dark ? "rgba(255,255,255,0.16)" : "#D7D8D9",
        backgroundColor: active ? RIDEY_COLORS.accent : dark ? "rgba(255,255,255,0.06)" : "#F5F5F4",
      }}
    >
      <Text
        className="text-xs font-JakartaBold"
        style={{ color: active ? RIDEY_COLORS.background : dark ? RIDEY_COLORS.text : "#4D4F51" }}
      >
        {label}
      </Text>
    </Pressable>
  );

  if (compact) {
    return (
      <GlassSurface dark={dark} style={{ borderRadius: 30, marginTop: 2, padding: 18 }}>
        <View className="flex-row items-center">
          <View
            className="mr-3 h-[50px] w-[50px] items-center justify-center rounded-[18px]"
            style={{ backgroundColor: RIDEY_COLORS.accent }}
          >
            <Sparkles size={23} color={RIDEY_COLORS.background} strokeWidth={2.1} />
            <View
              className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2"
              style={{
                backgroundColor: "#35D59A",
                borderColor: dark ? RIDEY_COLORS.card : "#FFFFFF",
              }}
            />
          </View>
          <View className="flex-1">
            <Text
              className="text-[9px] font-JakartaExtraBold uppercase tracking-[2.4px]"
              style={{ color: dark ? RIDEY_COLORS.accent : "#1D7653" }}
            >
              RIDEY COPILOT
            </Text>
            <Text
              className="mt-1 text-[17px] leading-[21px] font-JakartaExtraBold"
              style={{ color: dark ? RIDEY_COLORS.text : RIDEY_COLORS.light.text }}
            >
              A ride that fits your day
            </Text>
          </View>
          <View
            className="rounded-full px-3 py-2"
            style={{ backgroundColor: dark ? "rgba(50,168,117,0.15)" : "rgba(50,168,117,0.24)" }}
          >
            <Text
              className="text-[9px] font-JakartaExtraBold tracking-wide"
              style={{ color: dark ? RIDEY_COLORS.accent : "#1D7653" }}
            >
              AI PLAN
            </Text>
          </View>
        </View>

        <Text
          className="mb-3 mt-4 text-[13px] leading-5 font-JakartaMedium"
          style={{ color: dark ? RIDEY_COLORS.secondaryText : "#555E57" }}
        >
          Tell Copilot where you’re going. It’ll shape a ride around your preferences.
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open Ridey Copilot to plan your ride"
          onPress={() => openCopilot()}
          className="flex-row items-center rounded-[20px] border px-4 py-3.5"
          style={{
            backgroundColor: dark ? "rgba(255,255,255,0.055)" : "rgba(255,255,255,0.60)",
            borderColor: dark ? "rgba(255,255,255,0.16)" : "rgba(55,58,45,0.10)",
          }}
        >
          <View
            className="mr-3 h-9 w-9 items-center justify-center rounded-full"
            style={{ backgroundColor: dark ? "rgba(50,168,117,0.16)" : "rgba(50,168,117,0.30)" }}
          >
            <MessageCircle
              size={17}
              color={dark ? RIDEY_COLORS.accent : "#1D7653"}
              strokeWidth={2}
            />
          </View>
          <View className="flex-1">
            <Text
              className="text-sm font-JakartaBold"
              style={{ color: dark ? RIDEY_COLORS.text : RIDEY_COLORS.light.text }}
            >
              Plan a ride with AI
            </Text>
            <Text
              className="mt-0.5 text-[11px] font-JakartaMedium"
              style={{ color: dark ? RIDEY_COLORS.secondaryText : "#555E57" }}
            >
              Comfort, timing, bags and more
            </Text>
          </View>
          <ArrowRight size={18} color={dark ? RIDEY_COLORS.accent : "#1D7653"} strokeWidth={2.1} />
        </Pressable>

        <View className="mt-3 flex-row flex-wrap gap-2">
          {suggestions.map((suggestion) => (
            <Pressable
              key={suggestion.label}
              accessibilityRole="button"
              onPress={() => openCopilot(suggestion.prompt)}
              className="rounded-full border px-3.5 py-2"
              style={{
                backgroundColor: dark ? "rgba(255,255,255,0.045)" : "rgba(255,255,255,0.42)",
                borderColor: dark ? "rgba(255,255,255,0.14)" : "rgba(55,58,45,0.11)",
              }}
            >
              <Text
                className="text-[11px] font-JakartaSemiBold"
                style={{ color: dark ? "#E4E5E7" : "#424446" }}
              >
                {suggestion.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </GlassSurface>
    );
  }

  return (
    <GlassSurface dark={dark} style={{ borderRadius: 28, marginTop: 12, padding: 18 }}>
      <View className="flex-row items-center justify-between">
        <View className="flex-1 flex-row items-center pr-2">
          <View
            className="mr-3 h-11 w-11 items-center justify-center rounded-[15px]"
            style={{ backgroundColor: RIDEY_COLORS.accent }}
          >
            <Sparkles size={20} color={RIDEY_COLORS.background} strokeWidth={2.1} />
          </View>
          <View className="flex-1">
            <Text
              className="text-[9px] font-JakartaExtraBold uppercase tracking-[2.4px]"
              style={{ color: dark ? "#32A875" : "#1D7653" }}
            >
              RIDEY COPILOT
            </Text>
            <Text
              className="mt-1 text-[17px] leading-[21px] font-JakartaExtraBold"
              style={{ color: dark ? RIDEY_COLORS.text : RIDEY_COLORS.light.text }}
            >
              {compact ? "A ride that fits your day" : "How should this ride feel?"}
            </Text>
          </View>
        </View>
        <View
          className="rounded-full px-3 py-2"
          style={{ backgroundColor: dark ? "rgba(50,168,117,0.16)" : "rgba(50,168,117,0.25)" }}
        >
          <Text
            className="text-[9px] font-JakartaExtraBold tracking-wide"
            style={{ color: dark ? "#32A875" : "#1D7653" }}
          >
            RIDE PLAN
          </Text>
        </View>
      </View>

      <View
        className="mt-5 rounded-[22px] border p-4"
        style={{
          backgroundColor: dark ? "#191D1B" : "#F7F7F5",
          borderColor: dark ? "rgba(255,255,255,0.09)" : "#ECECE8",
        }}
      >
        <TextInput
          ref={requestInput}
          accessibilityLabel="Describe your ride"
          value={request}
          onChangeText={setRequest}
          onSubmitEditing={() => void submit()}
          placeholder="Where are you going? What matters on this ride?"
          placeholderTextColor={dark ? "#A7A9AA" : "#606962"}
          multiline
          maxLength={1000}
          returnKeyType="send"
          className="min-h-[96px] text-[14px] leading-[21px]"
          textAlignVertical="top"
          style={{ color: dark ? RIDEY_COLORS.text : RIDEY_COLORS.light.text, paddingTop: 3 }}
        />
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => {
            if (request.trim().length < 2) {
              setError("Tell us where you’re going or what matters for this ride.");
              requestInput.current?.focus();
              return;
            }
            void submit();
          }}
          style={{
            height: 54,
            width: "100%",
            marginTop: 8,
            borderRadius: 17,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: RIDEY_COLORS.accent,
            opacity: busy ? 0.7 : 1,
          }}
        >
          {busy ? (
            <ActivityIndicator color={RIDEY_COLORS.background} />
          ) : (
            <View className="flex-row items-center">
              <Text
                className="font-JakartaExtraBold text-[14px]"
                style={{ color: RIDEY_COLORS.background }}
              >
                Build my ride plan
              </Text>
              <ArrowRight size={16} color={RIDEY_COLORS.background} style={{ marginLeft: 8 }} />
            </View>
          )}
        </Pressable>
      </View>

      <View className="mt-4">
        <Text
          className="mb-2.5 text-[11px] font-JakartaBold"
          style={{ color: dark ? RIDEY_COLORS.secondaryText : "#555E57" }}
        >
          START WITH A PREFERENCE
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {suggestions.map((suggestion) => (
            <Pressable
              key={suggestion.label}
              accessibilityRole="button"
              accessibilityState={{ selected: request === suggestion.prompt }}
              onPress={() => setRequest(suggestion.prompt)}
              className="flex-row items-center rounded-full border px-3.5 py-2.5"
              style={{
                backgroundColor:
                  request === suggestion.prompt
                    ? RIDEY_COLORS.accent
                    : dark
                      ? "rgba(255,255,255,0.045)"
                      : "#FFFFFF",
                borderColor:
                  request === suggestion.prompt
                    ? RIDEY_COLORS.accent
                    : dark
                      ? "rgba(255,255,255,0.10)"
                      : "#ECECE8",
              }}
            >
              <Ionicons
                name={suggestion.icon}
                size={13}
                color={
                  request === suggestion.prompt
                    ? RIDEY_COLORS.background
                    : dark
                      ? "#BFC4BF"
                      : "#656A67"
                }
              />
              <Text
                className="ml-1.5 text-[11px] font-JakartaBold"
                style={{
                  color:
                    request === suggestion.prompt
                      ? RIDEY_COLORS.background
                      : dark
                        ? "#E4E5E7"
                        : "#424446",
                }}
              >
                {suggestion.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {!compact && (
        <View className="mt-4 border-t border-[#ECEDEC] pt-4 dark:border-white/10">
          <Text
            className="mb-2 text-xs font-JakartaBold"
            style={{ color: dark ? "#B8BBBE" : "#777A7C" }}
          >
            Ride preferences
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {toggle("Quiet", preferences.quiet, () =>
              updatePreferences({ quiet: !preferences.quiet }),
            )}
            {toggle("Luggage", preferences.luggageAssist, () =>
              updatePreferences({
                luggageAssist: !preferences.luggageAssist,
                bags: preferences.luggageAssist ? 0 : Math.max(1, preferences.bags),
              }),
            )}
            {toggle("Pet friendly", preferences.petFriendly, () =>
              updatePreferences({ petFriendly: !preferences.petFriendly }),
            )}
            {(["cool", "neutral", "warm"] as const).map((temperature) =>
              toggle(
                temperature === "cool" ? "Cool" : temperature === "warm" ? "Warm" : "Any temp",
                preferences.temperature === temperature,
                () => updatePreferences({ temperature }),
              ),
            )}
          </View>
        </View>
      )}

      {error ? (
        <Text
          className="mt-3 text-xs font-JakartaMedium"
          style={{ color: dark ? "#FF9D9D" : "#B42318" }}
        >
          {error}
        </Text>
      ) : null}
      {intent ? (
        <View className="mt-4 rounded-2xl border border-[#287F59]/25 bg-[#32A875]/10 p-3">
          <Text
            className="text-xs font-JakartaExtraBold"
            style={{ color: dark ? "#32A875" : "#1D7653" }}
          >
            {source === "model" ? "AI ride plan" : "Smart ride plan"}
          </Text>
          <Text className="mt-1 text-sm leading-5" style={{ color: dark ? "#F5F5F2" : "#262729" }}>
            {intent.summary}
          </Text>
          {!intent.destination ? (
            <Text className="mt-2 text-xs" style={{ color: dark ? "#B8BBBE" : "#555E57" }}>
              Add a destination to continue. I won’t guess an address.
            </Text>
          ) : null}
        </View>
      ) : null}
    </GlassSurface>
  );
}

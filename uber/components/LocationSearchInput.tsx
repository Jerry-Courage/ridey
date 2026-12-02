import { RideyIcon as Ionicons } from "@/components/RideyIcon";
import { useColorScheme } from "nativewind";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Keyboard, Pressable, Text, TextInput, View } from "react-native";

import { icons } from "@/constants";
import { RIDEY_COLORS, rideyTheme } from "@/constants/theme";

import type { GoogleInputProps } from "@/types/type";

type GeoapifyResult = {
  formatted?: string;
  lat?: number;
  lon?: number;
  result_type?: string;
  address_line1?: string;
  address_line2?: string;
};

const geoapifyApiKey = process.env.EXPO_PUBLIC_GEOAPIFY_API_KEY?.trim();

export default function LocationSearchInput({
  icon,
  initialLocation,
  initialQuery,
  containerStyle,
  textInputBackgroundColor,
  compact = false,
  autoFocus = false,
  placeholder,
  handlePress,
  onUnavailablePress,
  onSearchPress,
}: GoogleInputProps) {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const theme = rideyTheme(dark);
  const [query, setQuery] = useState(initialQuery ?? initialLocation ?? "");
  const [results, setResults] = useState<GeoapifyResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const inputRef = useRef<TextInput>(null);
  const skipNextSearch = useRef<string | null>(null);

  useEffect(() => {
    setQuery(initialQuery ?? initialLocation ?? "");
  }, [initialLocation, initialQuery]);

  useEffect(() => {
    const text = query.trim();
    if (skipNextSearch.current === text) {
      skipNextSearch.current = null;
      setResults([]);
      setLoading(false);
      return;
    }
    if (!geoapifyApiKey || text.length < 3) {
      setResults([]);
      setLoading(false);
      setSearchFailed(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setSearchFailed(false);
      const params = new URLSearchParams({
        text,
        limit: "5",
        format: "json",
        lang: "en",
        apiKey: geoapifyApiKey,
      });

      try {
        const response = await fetch(
          `https://api.geoapify.com/v1/geocode/autocomplete?${params.toString()}`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error("Geoapify request failed");
        const payload = (await response.json()) as { results?: GeoapifyResult[] };
        setResults(Array.isArray(payload.results) ? payload.results : []);
      } catch {
        if (!controller.signal.aborted) {
          setResults([]);
          setSearchFailed(true);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const chooseResult = (result: GeoapifyResult) => {
    if (typeof result.lat !== "number" || typeof result.lon !== "number") return;
    const address =
      result.formatted ?? [result.address_line1, result.address_line2].filter(Boolean).join(", ");
    if (!address) return;
    skipNextSearch.current = address.trim();
    setQuery(address);
    setResults([]);
    setSearchFailed(false);
    Keyboard.dismiss();
    handlePress({ latitude: result.lat, longitude: result.lon, address });
  };

  const placeholderText = placeholder ?? initialLocation ?? "Where do you want to go?";
  const hasSuggestions = results.length > 0;

  if (!geoapifyApiKey) {
    if (compact) {
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Search for a destination"
          onPress={onUnavailablePress}
          className={`min-h-[62px] flex-row items-center px-3 ${containerStyle ?? ""}`}
        >
          <View
            className="mr-3 h-10 w-10 items-center justify-center rounded-full"
            style={{ backgroundColor: RIDEY_COLORS.accent }}
          >
            <Image
              source={icon ?? icons.search}
              className="h-[18px] w-[18px]"
              resizeMode="contain"
              tintColor="#171819"
            />
          </View>
          <Text className="flex-1 text-[14px] font-JakartaBold" style={{ color: theme.text }}>
            {placeholderText}
          </Text>
          <View
            className="h-9 w-9 items-center justify-center rounded-full"
            style={{ backgroundColor: dark ? "#101112" : "#171819" }}
          >
            <Ionicons name="arrow-forward" size={16} color={RIDEY_COLORS.accent} />
          </View>
        </Pressable>
      );
    }

    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Plan a ride with Copilot while location search is unavailable"
        onPress={onUnavailablePress}
        className={`min-h-[78px] flex-row items-center px-4 py-3 ${containerStyle ?? ""}`}
      >
        <View className="mr-4 h-[46px] w-[46px] items-center justify-center rounded-[16px] bg-[#32A875]">
          <Image
            source={icon ?? icons.search}
            className="h-5 w-5"
            resizeMode="contain"
            tintColor="#171819"
          />
        </View>
        <View className="flex-1">
          <Text className="text-[15px] font-JakartaExtraBold" style={{ color: theme.text }}>
            Where to?
          </Text>
          <Text className="mt-1 text-xs leading-[17px]" style={{ color: theme.secondaryText }}>
            Search isn’t configured yet. Plan your trip with Copilot.
          </Text>
        </View>
        <View
          className="ml-2 rounded-full px-3 py-2"
          style={{ backgroundColor: RIDEY_COLORS.accent }}
        >
          <Text
            className="text-[10px] font-JakartaExtraBold"
            style={{ color: RIDEY_COLORS.background }}
          >
            PLAN
          </Text>
        </View>
      </Pressable>
    );
  }

  return (
    <View className={`w-full ${containerStyle ?? ""}`} style={{ zIndex: hasSuggestions ? 20 : 1 }}>
      <View
        className={`flex-row items-center px-3 ${compact ? "min-h-[62px]" : "min-h-[60px]"}`}
        style={{
          backgroundColor:
            textInputBackgroundColor ?? (dark ? RIDEY_COLORS.elevated : RIDEY_COLORS.light.card),
          borderRadius: compact ? 25 : 16,
        }}
      >
        <View
          className={
            compact
              ? "mr-3 h-10 w-10 items-center justify-center rounded-full bg-[#32A875]"
              : "mr-3 h-10 w-10 items-center justify-center rounded-[14px]"
          }
          style={
            !compact ? { backgroundColor: dark ? "rgba(50,168,117,0.18)" : "#E1F0E7" } : undefined
          }
        >
          <Image
            source={icon ?? icons.search}
            className={compact ? "h-[18px] w-[18px]" : "h-[19px] w-[19px]"}
            resizeMode="contain"
            tintColor={compact ? "#171819" : theme.accent}
          />
        </View>
        <TextInput
          ref={inputRef}
          accessibilityLabel={compact ? "Search destination" : placeholderText}
          value={query}
          onChangeText={setQuery}
          placeholder={placeholderText}
          placeholderTextColor={dark ? "#A7A9AA" : "#606962"}
          autoCapitalize="words"
          autoCorrect={false}
          autoFocus={autoFocus}
          clearButtonMode={compact ? "never" : "while-editing"}
          returnKeyType="search"
          onSubmitEditing={() => {
            if (results[0]) chooseResult(results[0]);
            else onSearchPress?.();
          }}
          className={`min-h-[48px] flex-1 font-JakartaMedium ${compact ? "text-[14px]" : "text-[15px]"}`}
          style={{ color: theme.text }}
        />
        {loading ? (
          <ActivityIndicator size="small" color={RIDEY_COLORS.accent} />
        ) : compact ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open destination search"
            onPress={onSearchPress}
            className="h-9 w-9 items-center justify-center rounded-full"
            style={{ backgroundColor: dark ? "#101112" : "#171819" }}
          >
            <Ionicons name="arrow-forward" size={16} color={RIDEY_COLORS.accent} />
          </Pressable>
        ) : null}
      </View>

      {hasSuggestions ? (
        <View
          className="mt-1 overflow-hidden rounded-[16px] border"
          style={{
            backgroundColor: dark ? "#1A1D1B" : "#FFFFFF",
            borderColor: dark ? "rgba(255,255,255,0.10)" : "#ECECE8",
            elevation: 4,
          }}
        >
          {results.map((result, index) => {
            const title = result.address_line1 || result.formatted || "Location";
            const subtitle = result.address_line2 || result.formatted || "";
            return (
              <Pressable
                key={`${result.lat}-${result.lon}-${index}`}
                accessibilityRole="button"
                onPress={() => chooseResult(result)}
                className="flex-row items-center px-3.5 py-3"
                style={{
                  borderBottomWidth: index === results.length - 1 ? 0 : 1,
                  borderBottomColor: dark ? "rgba(255,255,255,0.08)" : "#F0F0ED",
                }}
              >
                <View
                  className="mr-3 h-8 w-8 items-center justify-center rounded-full"
                  style={{ backgroundColor: dark ? "rgba(50,168,117,0.14)" : "#E5F3EA" }}
                >
                  <Ionicons
                    name={
                      result.result_type === "amenity" ? "business-outline" : "location-outline"
                    }
                    size={15}
                    color={dark ? RIDEY_COLORS.accent : "#1D7653"}
                  />
                </View>
                <View className="flex-1">
                  <Text
                    className="text-[13px] font-JakartaBold"
                    style={{ color: theme.text }}
                    numberOfLines={1}
                  >
                    {title}
                  </Text>
                  <Text
                    className="mt-0.5 text-[10px] font-JakartaMedium"
                    style={{ color: theme.secondaryText }}
                    numberOfLines={1}
                  >
                    {subtitle}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={15} color={theme.secondaryText} />
              </Pressable>
            );
          })}
          <Text
            className="px-3.5 py-2 text-[9px] font-JakartaMedium"
            style={{ color: theme.secondaryText }}
          >
            Powered by Geoapify · © OpenStreetMap
          </Text>
        </View>
      ) : searchFailed ? (
        <Text
          className="px-3 pt-2 text-[10px] font-JakartaMedium"
          style={{ color: RIDEY_COLORS.danger }}
        >
          Location search failed. Check your connection and try again.
        </Text>
      ) : null}
    </View>
  );
}

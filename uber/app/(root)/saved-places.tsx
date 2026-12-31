import { useAuth } from "@clerk/clerk-expo";
import { router } from "expo-router";
import {
  ArrowLeft,
  Bookmark,
  Briefcase,
  Church,
  Dumbbell,
  GraduationCap,
  House,
  MapPin,
  Search,
  Trash2,
  type LucideIcon,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { RideyBuddy } from "@/components/brand/RideyBuddy";
import { Callout, FONT, usePalette } from "@/components/ui/RideyUI";
import { shortPlace, type Place } from "@/lib/copilot";
import { resolvePlace, searchPlaces } from "@/lib/places";
import { MAX_LABEL_LENGTH, PLACE_LABELS, cleanLabel } from "@/lib/rider-memory";
import { useLocationStore } from "@/store";
import { useSavedPlaces } from "@/store/saved-places";

const LABEL_ICONS: Record<string, LucideIcon> = {
  home: House,
  work: Briefcase,
  campus: GraduationCap,
  gym: Dumbbell,
  church: Church,
};
const iconFor = (label: string) => LABEL_ICONS[label.toLowerCase()] ?? Bookmark;

/** Places Copilot remembers, so riders can say "take me home" or "to mum's house". */
export default function SavedPlaces() {
  const { getToken } = useAuth();
  const palette = usePalette();
  const { places, loaded, load, save, remove } = useSavedPlaces();
  const [label, setLabel] = useState("Home");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void load(getToken, true);
  }, [getToken, load]);

  // Search as the rider types, after a short pause.
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    const text = query.trim();
    if (text.length < 2) {
      setResults([]);
      return;
    }
    timer.current = setTimeout(() => {
      const state = useLocationStore.getState();
      const near =
        state.userLatitude != null && state.userLongitude != null
          ? { latitude: state.userLatitude, longitude: state.userLongitude }
          : null;
      setSearching(true);
      searchPlaces(getToken, text, near, 5)
        .then(setResults)
        .catch((caught) =>
          setError(caught instanceof Error ? caught.message : "Place search is unavailable."),
        )
        .finally(() => setSearching(false));
    }, 350);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [getToken, query]);

  const pick = async (picked: Place) => {
    const name = cleanLabel(label);
    if (!name) {
      setError("Give the place a short name, like Home or Mum's house.");
      return;
    }
    setSaving(picked.address);
    setError("");
    try {
      const place = await resolvePlace(getToken, picked);
      await save(getToken, name, place);
      setNote(`Saved ${place.title ?? shortPlace(place.address)} as ${name}.`);
      setQuery("");
      setResults([]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't save that place.");
    } finally {
      setSaving(null);
    }
  };

  const confirmRemove = (id: number, name: string) =>
    Alert.alert(`Remove ${name}?`, "Copilot will forget this place.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () =>
          void remove(getToken, id).catch((caught) =>
            setError(caught instanceof Error ? caught.message : "Couldn't remove it."),
          ),
      },
    ]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.canvas }} edges={["top"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            hitSlop={8}
            style={[styles.back, { backgroundColor: palette.raised }]}
          >
            <ArrowLeft size={20} color={palette.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: palette.text }]}>Saved places</Text>
            <Text style={[styles.subtitle, { color: palette.muted }]}>
              Then just tell Copilot “take me home”.
            </Text>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {!loaded ? (
            <ActivityIndicator color={palette.brand} style={{ marginVertical: 24 }} />
          ) : places.length ? (
            <View
              style={[styles.list, { backgroundColor: palette.card, borderColor: palette.border }]}
            >
              {places.map((place, index) => {
                const Icon = iconFor(place.label);
                return (
                  <View
                    key={place.id}
                    style={[
                      styles.row,
                      index > 0 && {
                        borderTopColor: palette.border,
                        borderTopWidth: StyleSheet.hairlineWidth,
                      },
                    ]}
                  >
                    <View style={[styles.icon, { backgroundColor: palette.tone.brand.bg }]}>
                      <Icon size={17} color={palette.brandText} strokeWidth={2.3} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowTitle, { color: palette.text }]}>{place.label}</Text>
                      <Text style={[styles.rowSub, { color: palette.muted }]} numberOfLines={1}>
                        {place.address}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${place.label}`}
                      onPress={() => confirmRemove(place.id, place.label)}
                      hitSlop={8}
                    >
                      <Trash2 size={18} color={palette.muted} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={[styles.empty, { backgroundColor: palette.tone.brand.bg }]}>
              <RideyBuddy width={70} />
              <Text style={[styles.emptyText, { color: palette.text }]}>
                Save the places you go most. Copilot will remember them.
              </Text>
            </View>
          )}

          <Text style={[styles.section, { color: palette.text }]}>Add a place</Text>
          <Text style={[styles.label, { color: palette.muted }]}>Name it</Text>
          <View style={styles.chips}>
            {PLACE_LABELS.map((item) => {
              const Icon = iconFor(item);
              const active = label.toLowerCase() === item.toLowerCase();
              return (
                <Pressable
                  key={item}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setLabel(item)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? palette.brand : palette.card,
                      borderColor: active ? palette.brand : palette.border,
                    },
                  ]}
                >
                  <Icon size={14} color={active ? "#FFFFFF" : palette.muted} strokeWidth={2.3} />
                  <Text style={[styles.chipText, { color: active ? "#FFFFFF" : palette.text }]}>
                    {item}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            value={label}
            onChangeText={setLabel}
            maxLength={MAX_LABEL_LENGTH}
            placeholder="Or type a name, like Mum's house"
            placeholderTextColor={palette.faint}
            accessibilityLabel="Place name"
            style={[
              styles.input,
              { backgroundColor: palette.card, borderColor: palette.border, color: palette.text },
            ]}
          />

          <Text style={[styles.label, { color: palette.muted }]}>Find the place</Text>
          <View
            style={[styles.search, { backgroundColor: palette.card, borderColor: palette.border }]}
          >
            <Search size={17} color={palette.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search a place, street or landmark"
              placeholderTextColor={palette.faint}
              accessibilityLabel="Search for a place"
              style={[styles.searchInput, { color: palette.text }]}
            />
            {searching ? <ActivityIndicator size="small" color={palette.brand} /> : null}
          </View>
          {results.map((place) => (
            <Pressable
              key={place.address + (place.placeId ?? "")}
              accessibilityRole="button"
              accessibilityLabel={`Save ${place.title ?? place.address}`}
              disabled={!!saving}
              onPress={() => void pick(place)}
              style={({ pressed }) => [
                styles.result,
                { borderBottomColor: palette.border, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <MapPin size={17} color={palette.muted} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: palette.text }]} numberOfLines={1}>
                  {place.title ?? shortPlace(place.address)}
                </Text>
                {place.subtitle ? (
                  <Text style={[styles.rowSub, { color: palette.muted }]} numberOfLines={1}>
                    {place.subtitle}
                  </Text>
                ) : null}
              </View>
              {saving === place.address ? (
                <ActivityIndicator size="small" color={palette.brand} />
              ) : (
                <Text style={[styles.saveText, { color: palette.brandText }]}>Save</Text>
              )}
            </Pressable>
          ))}
          {note ? <Callout tone="success" icon={Bookmark} title={note} /> : null}
          {error ? <Callout tone="danger" icon={Bookmark} title={error} /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  back: { alignItems: "center", borderRadius: 20, height: 40, justifyContent: "center", width: 40 },
  title: { fontFamily: FONT.extrabold, fontSize: 22, letterSpacing: -0.4 },
  subtitle: { fontFamily: FONT.medium, fontSize: 13.5, marginTop: 2 },
  body: { gap: 10, paddingBottom: 48, paddingHorizontal: 20, paddingTop: 8 },
  list: { borderRadius: 20, borderWidth: 1, overflow: "hidden" },
  row: { alignItems: "center", flexDirection: "row", gap: 12, padding: 14 },
  icon: { alignItems: "center", borderRadius: 12, height: 38, justifyContent: "center", width: 38 },
  rowTitle: { fontFamily: FONT.bold, fontSize: 15 },
  rowSub: { fontFamily: FONT.medium, fontSize: 12.5, marginTop: 2 },
  empty: { alignItems: "center", borderRadius: 20, flexDirection: "row", gap: 14, padding: 16 },
  emptyText: { flex: 1, fontFamily: FONT.semibold, fontSize: 14, lineHeight: 20 },
  section: { fontFamily: FONT.extrabold, fontSize: 17, marginTop: 18 },
  label: { fontFamily: FONT.semibold, fontSize: 13, marginTop: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipText: { fontFamily: FONT.semibold, fontSize: 13 },
  input: {
    borderRadius: 14,
    borderWidth: 1,
    fontFamily: FONT.medium,
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  search: {
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 14,
  },
  searchInput: { flex: 1, fontFamily: FONT.medium, fontSize: 15, paddingVertical: 12 },
  result: {
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 12,
    paddingVertical: 12,
  },
  saveText: { fontFamily: FONT.bold, fontSize: 14 },
});

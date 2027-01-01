import { CheckCircle2, Star } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { RideyBuddy } from "@/components/brand/RideyBuddy";
import { Button, FONT, type Palette } from "@/components/ui/RideyUI";
import { RIDEY_BRAND } from "@/constants/theme";
import { authenticatedFetchAPI } from "@/lib/fetch";
import {
  MAX_RATING_COMMENT,
  STAR_WORDS,
  tagsForStars,
  type RatingInput,
  type RatingTag,
} from "@/lib/ratings";

type GetToken = Parameters<typeof authenticatedFetchAPI>[1];

/** Shown to the rider when a trip ends: stars, quick compliments or issues, and a note. */
export default function RateDriver({
  rideId,
  driverName,
  getToken,
  palette,
}: {
  rideId: number;
  driverName: string;
  getToken: GetToken;
  palette: Palette;
}) {
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState<RatingInput | null>(null);
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<RatingTag[]>([]);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const pops = useRef([0, 1, 2, 3, 4].map(() => new Animated.Value(1))).current;

  useEffect(() => {
    let active = true;
    authenticatedFetchAPI(`/(api)/ride/${rideId}/rate`, getToken, { method: "GET" })
      .then((result: { data?: { rated?: RatingInput | null } }) => {
        if (active && result.data?.rated) setSaved(result.data.rated);
      })
      .catch(() => {
        /* Show the form; saving will report any real problem. */
      })
      .finally(() => active && setLoaded(true));
    return () => {
      active = false;
    };
  }, [getToken, rideId]);

  const pick = (value: number) => {
    // Changing between good and bad swaps the tag list, so clear picks that no longer apply.
    if (value >= 4 !== stars >= 4) setTags([]);
    setStars(value);
    setError("");
    pops.slice(0, value).forEach((pop, index) => {
      pop.setValue(0.6);
      Animated.spring(pop, {
        toValue: 1,
        delay: index * 40,
        damping: 7,
        stiffness: 260,
        useNativeDriver: true,
      }).start();
    });
  };

  const toggle = (tag: RatingTag) =>
    setTags((prev) => (prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]));

  const send = async () => {
    if (!stars || sending) return;
    setSending(true);
    setError("");
    try {
      const result = await authenticatedFetchAPI(`/(api)/ride/${rideId}/rate`, getToken, {
        method: "POST",
        body: JSON.stringify({ stars, tags, comment: comment.trim() }),
      });
      setSaved(result.data ?? { stars, tags, comment });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't save your rating. Try again.");
    } finally {
      setSending(false);
    }
  };

  if (!loaded) return null;

  if (saved) {
    return (
      <View style={[styles.card, { backgroundColor: palette.tone.success.bg }]}>
        <View style={styles.thanksRow}>
          <CheckCircle2 size={22} color={palette.tone.success.fg} strokeWidth={2.3} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.thanksTitle, { color: palette.text }]}>
              Thanks for rating {driverName}
            </Text>
            <StarRow value={saved.stars} size={16} />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: palette.tone.brand.bg }]}>
      <View style={styles.header}>
        <RideyBuddy width={58} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: palette.text }]}>
            How was your trip with {driverName}?
          </Text>
          <Text style={[styles.subtitle, { color: palette.muted }]}>
            Your rating helps good drivers stand out.
          </Text>
        </View>
      </View>

      <View style={styles.stars} accessibilityRole="radiogroup">
        {[1, 2, 3, 4, 5].map((value) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityLabel={`${value} star${value > 1 ? "s" : ""}`}
            accessibilityState={{ checked: stars === value }}
            hitSlop={6}
            onPress={() => pick(value)}
          >
            <Animated.View style={{ transform: [{ scale: pops[value - 1] }] }}>
              <Star
                size={38}
                color={value <= stars ? RIDEY_BRAND.sun : palette.strongBorder}
                fill={value <= stars ? RIDEY_BRAND.sun : "transparent"}
                strokeWidth={1.8}
              />
            </Animated.View>
          </Pressable>
        ))}
      </View>
      <Text style={[styles.word, { color: stars ? palette.text : palette.faint }]}>
        {stars ? STAR_WORDS[stars] : "Tap a star"}
      </Text>

      {stars ? (
        <>
          <Text style={[styles.ask, { color: palette.muted }]}>
            {stars >= 4 ? "What went well?" : "What went wrong?"}
          </Text>
          <View style={styles.tags}>
            {tagsForStars(stars).map((tag) => {
              const on = tags.includes(tag);
              return (
                <Pressable
                  key={tag}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() => toggle(tag)}
                  style={[
                    styles.tag,
                    {
                      backgroundColor: on ? palette.brand : palette.card,
                      borderColor: on ? palette.brand : palette.border,
                    },
                  ]}
                >
                  <Text style={[styles.tagText, { color: on ? "#FFFFFF" : palette.text }]}>
                    {tag}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            value={comment}
            onChangeText={setComment}
            maxLength={MAX_RATING_COMMENT}
            multiline
            placeholder={stars >= 4 ? "Say thanks (optional)" : "Tell us more (optional)"}
            placeholderTextColor={palette.faint}
            accessibilityLabel="Comment for your driver"
            style={[
              styles.input,
              { backgroundColor: palette.card, borderColor: palette.border, color: palette.text },
            ]}
          />
          {error ? (
            <Text style={[styles.error, { color: palette.tone.danger.fg }]}>{error}</Text>
          ) : null}
          <Button
            label="Submit rating"
            size="lg"
            loading={sending}
            onPress={() => void send()}
            style={{ marginTop: 12 }}
          />
          {stars <= 2 ? (
            <Text style={[styles.note, { color: palette.muted }]}>
              Felt unsafe? Use “Report a problem” below so the Ridey team can follow up.
            </Text>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

export function StarRow({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 2, marginTop: 3 }}>
      {[1, 2, 3, 4, 5].map((index) => (
        <Star
          key={index}
          size={size}
          color={RIDEY_BRAND.sun}
          fill={index <= Math.round(value) ? RIDEY_BRAND.sun : "transparent"}
          strokeWidth={2}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, marginTop: 16, padding: 16 },
  header: { alignItems: "center", flexDirection: "row", gap: 12 },
  title: { fontFamily: FONT.extrabold, fontSize: 17, letterSpacing: -0.3 },
  subtitle: { fontFamily: FONT.medium, fontSize: 13, marginTop: 3 },
  stars: { flexDirection: "row", gap: 8, justifyContent: "center", marginTop: 16 },
  word: { fontFamily: FONT.bold, fontSize: 14, marginTop: 8, textAlign: "center" },
  ask: { fontFamily: FONT.bold, fontSize: 13.5, marginTop: 16 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  tag: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 8 },
  tagText: { fontFamily: FONT.semibold, fontSize: 13 },
  input: {
    borderRadius: 14,
    borderWidth: 1,
    fontFamily: FONT.medium,
    fontSize: 14,
    marginTop: 12,
    minHeight: 60,
    paddingHorizontal: 14,
    paddingVertical: 12,
    textAlignVertical: "top",
  },
  error: { fontFamily: FONT.medium, fontSize: 13, marginTop: 8 },
  note: { fontFamily: FONT.medium, fontSize: 12.5, lineHeight: 18, marginTop: 10 },
  thanksRow: { alignItems: "center", flexDirection: "row", gap: 12 },
  thanksTitle: { fontFamily: FONT.extrabold, fontSize: 15.5 },
});

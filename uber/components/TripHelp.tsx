import { LifeBuoy, MessageCircleQuestion, Send, Share2 } from "lucide-react-native";
import { useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { Button, FONT, Sheet, usePalette, type Palette } from "@/components/ui/RideyUI";
import { shortPlace } from "@/lib/copilot";
import { authenticatedFetchAPI } from "@/lib/fetch";

type GetToken = () => Promise<string | null>;

export type TripFacts = {
  status: string;
  pickup: string;
  dropoff: string;
  driverName?: string | null;
  vehicle?: string | null;
  plate?: string | null;
  /** Minutes until the driver reaches the pickup, or until drop-off during the trip. */
  etaMinutes?: number | null;
  driverPoint?: { latitude: number; longitude: number } | null;
};

/** Plain answers that need no AI, for the two questions riders ask most. */
export function whereIsMyDriver(trip: TripFacts) {
  const who = trip.driverName || "Your driver";
  const car = [trip.vehicle, trip.plate ? `(${trip.plate})` : null].filter(Boolean).join(" ");
  if (trip.status === "searching") return "We're still finding you a driver.";
  if (trip.status === "driver_arriving")
    return `${who} is at the pickup${car ? ` in a ${car}` : ""}. Look out for them at ${shortPlace(trip.pickup)}.`;
  if (trip.status === "accepted")
    return trip.etaMinutes != null
      ? `${who} is about ${trip.etaMinutes} min away${car ? `, in a ${car}` : ""}.`
      : `${who} is on the way${car ? ` in a ${car}` : ""}. The map shows where they are.`;
  if (trip.status === "in_progress")
    return trip.etaMinutes != null
      ? `You're on your way. About ${trip.etaMinutes} min to ${shortPlace(trip.dropoff)}.`
      : `You're on your way to ${shortPlace(trip.dropoff)}.`;
  return "This trip isn't live any more.";
}

export function howLong(trip: TripFacts) {
  if (trip.etaMinutes == null) return "I can't work out the time right now. Check the map.";
  if (trip.status === "accepted")
    return `Your driver should reach you in about ${trip.etaMinutes} min.`;
  if (trip.status === "in_progress")
    return `About ${trip.etaMinutes} min to ${shortPlace(trip.dropoff)}.`;
  return whereIsMyDriver(trip);
}

/** Text for "Share my trip": who's driving and where to, so a friend can follow along. */
export function shareTripText(trip: TripFacts) {
  const lines = [
    `I'm on a Ridey trip from ${shortPlace(trip.pickup)} to ${shortPlace(trip.dropoff)}.`,
    trip.driverName || trip.vehicle
      ? `Driver: ${[trip.driverName, trip.vehicle, trip.plate].filter(Boolean).join(", ")}.`
      : null,
    trip.etaMinutes != null && trip.status === "in_progress"
      ? `Expected to arrive in about ${trip.etaMinutes} min.`
      : null,
    trip.driverPoint
      ? `Car's last position: https://maps.google.com/?q=${trip.driverPoint.latitude.toFixed(5)},${trip.driverPoint.longitude.toFixed(5)}`
      : null,
  ];
  return lines.filter(Boolean).join("\n");
}

/** Rider's trip helper: quick answers, a question box and trip sharing. */
export function TripHelper({
  rideId,
  trip,
  getToken,
  palette,
}: {
  rideId: number;
  trip: TripFacts;
  getToken: GetToken;
  palette: Palette;
}) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [asking, setAsking] = useState(false);

  const ask = async () => {
    const text = question.trim();
    if (text.length < 2 || asking) return;
    setAsking(true);
    setAnswer("");
    try {
      const result = await authenticatedFetchAPI("/(api)/ai/trip", getToken, {
        method: "POST",
        body: JSON.stringify({ rideId, question: text, etaMinutes: trip.etaMinutes }),
      });
      setAnswer(String(result.data?.answer ?? ""));
      setQuestion("");
    } catch (caught) {
      setAnswer(caught instanceof Error ? caught.message : "Couldn't answer that right now.");
    } finally {
      setAsking(false);
    }
  };

  const share = () => void Share.share({ message: shareTripText(trip) }).catch(() => undefined);

  return (
    <View style={[styles.card, { borderColor: palette.border }]}>
      <View style={styles.titleRow}>
        <MessageCircleQuestion size={16} color={palette.brandText} strokeWidth={2.4} />
        <Text style={[styles.title, { color: palette.text }]}>Trip helper</Text>
      </View>
      <View style={styles.chips}>
        <QuickChip
          label="Where's my driver?"
          palette={palette}
          onPress={() => setAnswer(whereIsMyDriver(trip))}
        />
        <QuickChip label="How long?" palette={palette} onPress={() => setAnswer(howLong(trip))} />
        <QuickChip label="Share my trip" icon palette={palette} onPress={share} />
      </View>
      {answer ? (
        <View style={[styles.answer, { backgroundColor: palette.tone.brand.bg }]}>
          <Text style={[styles.answerText, { color: palette.text }]}>{answer}</Text>
        </View>
      ) : null}
      <View
        style={[styles.askRow, { backgroundColor: palette.raised, borderColor: palette.border }]}
      >
        <TextInput
          value={question}
          onChangeText={setQuestion}
          placeholder="Ask about your trip"
          placeholderTextColor={palette.faint}
          maxLength={300}
          returnKeyType="send"
          onSubmitEditing={() => void ask()}
          style={[styles.askInput, { color: palette.text }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ask"
          disabled={asking || question.trim().length < 2}
          onPress={() => void ask()}
          hitSlop={8}
          style={{ opacity: question.trim().length < 2 ? 0.4 : 1 }}
        >
          {asking ? (
            <ActivityIndicator color={palette.brand} />
          ) : (
            <Send size={18} color={palette.brandText} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

function QuickChip({
  label,
  palette,
  onPress,
  icon,
}: {
  label: string;
  palette: Palette;
  onPress: () => void;
  icon?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: palette.raised,
          borderColor: palette.border,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      {icon ? <Share2 size={13} color={palette.text} strokeWidth={2.4} /> : null}
      <Text style={[styles.chipText, { color: palette.text }]}>{label}</Text>
    </Pressable>
  );
}

const CATEGORIES: { value: string; label: string; roles: ("rider" | "driver")[] }[] = [
  { value: "safety", label: "I felt unsafe", roles: ["rider", "driver"] },
  { value: "lost_item", label: "Lost item", roles: ["rider", "driver"] },
  { value: "fare", label: "Fare or payment", roles: ["rider", "driver"] },
  { value: "driver", label: "The driver", roles: ["rider"] },
  { value: "rider", label: "The rider", roles: ["driver"] },
  { value: "app", label: "The app", roles: ["rider", "driver"] },
  { value: "other", label: "Something else", roles: ["rider", "driver"] },
];

/** "Report a problem" link plus its sheet. Safety reports also show the emergency numbers. */
export function ReportProblem({
  rideId,
  role,
  getToken,
}: {
  rideId: number;
  role: "rider" | "driver";
  getToken: GetToken;
}) {
  const palette = usePalette();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const close = () => {
    setOpen(false);
    setError("");
    if (sent) {
      setSent(false);
      setCategory("");
      setMessage("");
    }
  };

  const send = async () => {
    if (sending) return;
    if (!category || message.trim().length < 5) {
      setError("Pick what happened and tell us a little more.");
      return;
    }
    setSending(true);
    setError("");
    try {
      await authenticatedFetchAPI(`/(api)/ride/${rideId}/support`, getToken, {
        method: "POST",
        body: JSON.stringify({ category, message: message.trim() }),
      });
      setSent(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't send your report. Try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={styles.reportLink}
        hitSlop={8}
      >
        <LifeBuoy size={14} color={palette.muted} />
        <Text style={[styles.reportText, { color: palette.muted }]}>Report a problem</Text>
      </Pressable>
      <Sheet
        visible={open}
        onClose={close}
        title={sent ? "Thanks, we've got it" : "Report a problem"}
        subtitle={
          sent
            ? "The Ridey team will look into it and get back to you."
            : "Tell us what happened on this trip."
        }
        footer={
          sent ? (
            <Button label="Done" size="lg" onPress={close} />
          ) : (
            <Button label="Send report" size="lg" loading={sending} onPress={() => void send()} />
          )
        }
      >
        {category === "safety" ? (
          <View style={[styles.sos, { backgroundColor: palette.tone.danger.bg }]}>
            <Text style={[styles.sosText, { color: palette.tone.danger.fg }]}>
              If you're in danger now, call 112 (police 191, ambulance 193).
            </Text>
            <Button
              label="Call 112"
              variant="dangerSoft"
              onPress={() => void Linking.openURL("tel:112").catch(() => undefined)}
            />
          </View>
        ) : null}
        {sent ? null : (
          <View style={{ gap: 12 }}>
            <View style={styles.chips}>
              {CATEGORIES.filter((item) => item.roles.includes(role)).map((item) => {
                const active = item.value === category;
                return (
                  <Pressable
                    key={item.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setCategory(item.value)}
                    style={({ pressed }) => [
                      styles.chip,
                      {
                        backgroundColor: active ? palette.tone.brand.bg : palette.raised,
                        borderColor: active ? palette.brand : palette.border,
                        opacity: pressed ? 0.75 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? palette.brandText : palette.text },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              multiline
              value={message}
              onChangeText={setMessage}
              maxLength={1500}
              placeholder="What happened? Add anything that helps, like what you left behind."
              placeholderTextColor={palette.faint}
              textAlignVertical="top"
              style={[
                styles.reportInput,
                {
                  backgroundColor: palette.raised,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
            />
            {error ? (
              <Text style={[styles.error, { color: palette.tone.danger.fg }]}>{error}</Text>
            ) : null}
          </View>
        )}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, marginTop: 14, padding: 14 },
  titleRow: { alignItems: "center", flexDirection: "row", gap: 8 },
  title: { fontFamily: FONT.extrabold, fontSize: 15 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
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
  answer: { borderRadius: 14, marginTop: 12, padding: 12 },
  answerText: { fontFamily: FONT.medium, fontSize: 14, lineHeight: 20 },
  askRow: {
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
    paddingHorizontal: 12,
  },
  askInput: { flex: 1, fontFamily: FONT.medium, fontSize: 14, minHeight: 44 },
  reportLink: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    gap: 6,
    marginTop: 16,
  },
  reportText: { fontFamily: FONT.semibold, fontSize: 13 },
  sos: { borderRadius: 14, gap: 10, marginBottom: 12, padding: 12 },
  sosText: { fontFamily: FONT.bold, fontSize: 13.5, lineHeight: 19 },
  reportInput: {
    borderRadius: 14,
    borderWidth: 1,
    fontFamily: FONT.medium,
    fontSize: 14,
    minHeight: 110,
    padding: 12,
  },
  error: { fontFamily: FONT.semibold, fontSize: 13 },
});

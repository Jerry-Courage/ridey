import {
  CheckCircle2,
  PackageSearch,
  Phone,
  Receipt,
  Share2,
  ShieldAlert,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  Vibration,
  View,
} from "react-native";

import { shareTripText, type TripFacts } from "@/components/TripHelp";
import { Button, FONT, Sheet, usePalette, type Palette } from "@/components/ui/RideyUI";
import { formatMoney } from "@/lib/copilot";
import { authenticatedFetchAPI } from "@/lib/fetch";
import {
  CHECK_IN_TEXT,
  NO_REPLY_SECONDS,
  QUIET_AFTER_OK_MINUTES,
  addSample,
  checkInReason,
  type CheckInReason,
  type PositionSample,
} from "@/lib/safety";

type GetToken = () => Promise<string | null>;
type Point = { latitude: number; longitude: number };

// ---------- Safety check-in ----------

/**
 * Watches the car during the rider's trip. When it stops for a long time,
 * heads away from the drop-off or the trip runs long, asks "Everything okay?".
 * No answer within 2 minutes sends an urgent report to the Ridey team.
 */
export function SafetyCheckIn({
  rideId,
  active,
  driverPoint,
  destination,
  startedAt,
  expectedMinutes,
  trip,
  getToken,
}: {
  rideId: number;
  active: boolean;
  driverPoint: Point | null;
  destination: Point;
  startedAt: string | null | undefined;
  expectedMinutes: number | null;
  trip: TripFacts;
  getToken: GetToken;
}) {
  const palette = usePalette();
  const samples = useRef<PositionSample[]>([]);
  const quietUntil = useRef(0);
  const [reason, setReason] = useState<CheckInReason | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(NO_REPLY_SECONDS);
  const [held, setHeld] = useState(false);
  const [escalated, setEscalated] = useState(false);

  const send = (answer: "ok" | "no_reply" | "help", why: CheckInReason) =>
    authenticatedFetchAPI(`/(api)/ride/${rideId}/check-in`, getToken, {
      method: "POST",
      body: JSON.stringify({ answer, reason: why }),
    }).catch(() => undefined);

  // Collect the car's positions and check them as they arrive.
  useEffect(() => {
    if (!active || !driverPoint) return;
    const now = Date.now();
    samples.current = addSample(samples.current, { ...driverPoint, at: now });
    if (reason || now < quietUntil.current) return;
    const found = checkInReason({
      samples: samples.current,
      destination,
      startedAt: startedAt ? Date.parse(startedAt) : null,
      expectedMinutes,
      now,
    });
    if (found) {
      setReason(found);
      setSecondsLeft(NO_REPLY_SECONDS);
      setHeld(false);
      setEscalated(false);
      Vibration.vibrate([0, 400, 200, 400]);
    }
    // Only new positions should trigger a check.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, driverPoint?.latitude, driverPoint?.longitude]);

  // Count down while the rider hasn't answered.
  useEffect(() => {
    if (!reason || held || escalated) return;
    if (secondsLeft <= 0) {
      setEscalated(true);
      void send("no_reply", reason);
      return;
    }
    const timer = setTimeout(() => setSecondsLeft((value) => value - 1), 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reason, held, escalated, secondsLeft]);

  if (!active || !reason) return null;
  const text = CHECK_IN_TEXT[reason];

  const fine = () => {
    void send("ok", reason);
    quietUntil.current = Date.now() + QUIET_AFTER_OK_MINUTES * 60_000;
    samples.current = [];
    setReason(null);
  };

  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.checkIn,
        { backgroundColor: palette.card, borderColor: palette.tone.warning.fg },
      ]}
    >
      <View style={styles.row}>
        <ShieldAlert size={22} color={palette.tone.warning.fg} strokeWidth={2.3} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.checkTitle, { color: palette.text }]}>{text.title}</Text>
          <Text style={[styles.checkBody, { color: palette.muted }]}>
            {escalated
              ? "We didn't hear back, so we've alerted the Ridey safety team with your trip details."
              : held
                ? text.body
                : `${text.body} If you don't answer in ${secondsLeft}s, we'll alert the Ridey safety team.`}
          </Text>
        </View>
      </View>
      <View style={styles.checkActions}>
        <Button label="I'm fine" size="sm" onPress={fine} style={{ flex: 1 }} />
        <Button
          label="Share trip"
          icon={Share2}
          size="sm"
          variant="secondary"
          onPress={() => {
            setHeld(true);
            void Share.share({ message: shareTripText(trip) }).catch(() => undefined);
          }}
          style={{ flex: 1 }}
        />
        <Button
          label="Call 112"
          icon={Phone}
          size="sm"
          variant="dangerSoft"
          onPress={() => {
            setHeld(true);
            void send("help", reason);
            void Linking.openURL("tel:112").catch(() => undefined);
          }}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

// ---------- "Why was I charged this?" ----------

type FareAnswer = {
  answer: string;
  lines: { label: string; amount: number }[];
  total: number;
  currency: string;
};

export function FareExplainer({
  rideId,
  getToken,
  palette,
}: {
  rideId: number;
  getToken: GetToken;
  palette: Palette;
}) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<FareAnswer | null>(null);
  const [error, setError] = useState("");

  const show = () => {
    setOpen(true);
    if (data) return;
    setError("");
    authenticatedFetchAPI(`/(api)/ride/${rideId}/fare`, getToken, { method: "GET" })
      .then((result) => setData(result.data as FareAnswer))
      .catch((caught) =>
        setError(caught instanceof Error ? caught.message : "Couldn't explain this fare."),
      );
  };

  return (
    <>
      <Pressable accessibilityRole="button" onPress={show} hitSlop={8} style={styles.link}>
        <Receipt size={15} color={palette.brandText} strokeWidth={2.3} />
        <Text style={[styles.linkText, { color: palette.brandText }]}>Why was I charged this?</Text>
      </Pressable>
      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title="Your fare"
        footer={<Button label="Got it" size="lg" onPress={() => setOpen(false)} />}
      >
        {error ? (
          <Text style={[styles.body, { color: palette.tone.danger.fg }]}>{error}</Text>
        ) : !data ? (
          <ActivityIndicator color={palette.brand} style={{ marginVertical: 24 }} />
        ) : (
          <View style={{ gap: 14 }}>
            <View style={[styles.answer, { backgroundColor: palette.tone.brand.bg }]}>
              <Text style={[styles.body, { color: palette.text }]}>{data.answer}</Text>
            </View>
            <View>
              {data.lines.map((line, index) => (
                <View
                  key={`${line.label}-${index}`}
                  style={[styles.line, { borderBottomColor: palette.border }]}
                >
                  <Text style={[styles.lineLabel, { color: palette.muted }]}>{line.label}</Text>
                  <Text style={[styles.lineAmount, { color: palette.text }]}>
                    {formatMoney(line.amount, data.currency)}
                  </Text>
                </View>
              ))}
              <View style={styles.line}>
                <Text style={[styles.totalLabel, { color: palette.text }]}>You paid</Text>
                <Text style={[styles.totalLabel, { color: palette.text }]}>
                  {formatMoney(data.total, data.currency)}
                </Text>
              </View>
            </View>
          </View>
        )}
      </Sheet>
    </>
  );
}

// ---------- Lost items ----------

type LostReport = { id: number; item: string; message: string; status: string };

const LOST_STATUS: Record<string, string> = {
  open: "Sent. Your driver will see it in their app.",
  found: "Good news: your driver found it. Contact Ridey support to arrange getting it back.",
  not_found: "Your driver checked and didn't find it. The Ridey team has your report too.",
};

export function LostItemHelper({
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
  const [open, setOpen] = useState(false);
  const [report, setReport] = useState<LostReport | null>(null);
  const [description, setDescription] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const load = () =>
    authenticatedFetchAPI(`/(api)/ride/${rideId}/lost-item`, getToken, { method: "GET" })
      .then((result) => setReport((result.data as LostReport | null) ?? null))
      .catch(() => undefined);

  useEffect(() => {
    void load();
    // Once per ride.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rideId]);

  const send = async () => {
    if (sending) return;
    if (description.trim().length < 3) {
      setError("Tell us what you left behind.");
      return;
    }
    setSending(true);
    setError("");
    try {
      const result = await authenticatedFetchAPI(`/(api)/ride/${rideId}/lost-item`, getToken, {
        method: "POST",
        body: JSON.stringify({ description: description.trim() }),
      });
      setReport(result.data as LostReport);
      setDescription("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't send that. Try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setOpen(true);
          void load();
        }}
        hitSlop={8}
        style={styles.link}
      >
        <PackageSearch size={15} color={palette.brandText} strokeWidth={2.3} />
        <Text style={[styles.linkText, { color: palette.brandText }]}>
          {report ? "Your lost item report" : "Left something behind?"}
        </Text>
      </Pressable>
      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={report ? "Lost item" : "Left something behind?"}
        subtitle={
          report
            ? undefined
            : `Describe it and we'll write a note to ${driverName} for you, and let the Ridey team know.`
        }
        footer={
          report ? (
            <Button label="Done" size="lg" onPress={() => setOpen(false)} />
          ) : (
            <Button
              label="Send to my driver"
              size="lg"
              loading={sending}
              onPress={() => void send()}
            />
          )
        }
      >
        {report ? (
          <View style={{ gap: 12 }}>
            <View style={[styles.answer, { backgroundColor: palette.raised }]}>
              <Text style={[styles.lineLabel, { color: palette.muted }]}>
                Note sent to {driverName}
              </Text>
              <Text style={[styles.body, { color: palette.text, marginTop: 4 }]}>
                {report.message}
              </Text>
            </View>
            <View style={styles.row}>
              <CheckCircle2
                size={18}
                color={report.status === "not_found" ? palette.muted : palette.tone.success.fg}
              />
              <Text style={[styles.body, { color: palette.text, flex: 1 }]}>
                {LOST_STATUS[report.status] ?? LOST_STATUS.open}
              </Text>
            </View>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <TextInput
              multiline
              value={description}
              onChangeText={setDescription}
              maxLength={400}
              placeholder="e.g. Black backpack with a laptop, back seat"
              placeholderTextColor={palette.faint}
              textAlignVertical="top"
              accessibilityLabel="What did you leave behind?"
              style={[
                styles.input,
                {
                  backgroundColor: palette.raised,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
            />
            {error ? (
              <Text style={[styles.body, { color: palette.tone.danger.fg }]}>{error}</Text>
            ) : null}
          </View>
        )}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  checkIn: {
    borderRadius: 22,
    borderWidth: 2,
    elevation: 8,
    gap: 12,
    padding: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
  },
  row: { alignItems: "flex-start", flexDirection: "row", gap: 10 },
  checkTitle: { fontFamily: FONT.extrabold, fontSize: 16 },
  checkBody: { fontFamily: FONT.medium, fontSize: 13.5, lineHeight: 19, marginTop: 2 },
  checkActions: { flexDirection: "row", gap: 8 },
  link: { alignItems: "center", alignSelf: "center", flexDirection: "row", gap: 6, marginTop: 14 },
  linkText: { fontFamily: FONT.bold, fontSize: 13.5 },
  answer: { borderRadius: 14, padding: 12 },
  body: { fontFamily: FONT.medium, fontSize: 14, lineHeight: 20 },
  line: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 10,
  },
  lineLabel: { flex: 1, fontFamily: FONT.medium, fontSize: 13.5, paddingRight: 12 },
  lineAmount: { fontFamily: FONT.bold, fontSize: 13.5 },
  totalLabel: { fontFamily: FONT.extrabold, fontSize: 15 },
  input: {
    borderRadius: 14,
    borderWidth: 1,
    fontFamily: FONT.medium,
    fontSize: 14,
    minHeight: 100,
    padding: 12,
  },
});

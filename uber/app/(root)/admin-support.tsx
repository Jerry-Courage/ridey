import { useAuth } from "@clerk/clerk-expo";
import { router } from "expo-router";
import { ArrowLeft, CheckCircle2, LifeBuoy } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  Badge,
  Button,
  Callout,
  Card,
  FONT,
  IconButton,
  Sheet,
  usePalette,
  type Tone,
} from "@/components/ui/RideyUI";
import { shortPlace } from "@/lib/copilot";
import { authenticatedFetchAPI } from "@/lib/fetch";

type Report = {
  id: number;
  ride_id: number;
  created_at: string;
  origin_address: string;
  destination_address: string;
  ride_status: string;
  resolved_at: string | null;
  resolution_note: string | null;
  details: {
    category?: string;
    message?: string;
    role?: "rider" | "driver";
    summary?: string;
    urgency?: "high" | "normal" | "low";
  };
};

const CATEGORY_LABEL: Record<string, string> = {
  safety: "Safety",
  lost_item: "Lost item",
  fare: "Fare or payment",
  driver: "About the driver",
  rider: "About the rider",
  app: "App",
  other: "Other",
};
const URGENCY: Record<string, { label: string; tone: Tone }> = {
  high: { label: "Urgent", tone: "danger" },
  normal: { label: "Normal", tone: "warning" },
  low: { label: "Low", tone: "neutral" },
};

const when = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString(undefined, {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
};

/** Trip problems riders and drivers reported, most urgent first, with AI summaries. */
export default function AdminSupport() {
  const { getToken } = useAuth();
  const palette = usePalette();
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<Report | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [sheetError, setSheetError] = useState("");

  const load = useCallback(async () => {
    try {
      const result = await authenticatedFetchAPI("/(api)/admin/support", getToken, {
        method: "GET",
      });
      setReports(Array.isArray(result.data) ? result.data : []);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't load support reports.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [getToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const resolve = async () => {
    if (!open || saving) return;
    setSaving(true);
    setSheetError("");
    try {
      await authenticatedFetchAPI("/(api)/admin/support", getToken, {
        method: "POST",
        body: JSON.stringify({ reportId: open.id, note: note.trim() }),
      });
      setOpen(null);
      setNote("");
      await load();
    } catch (caught) {
      setSheetError(caught instanceof Error ? caught.message : "Couldn't update the report.");
    } finally {
      setSaving(false);
    }
  };

  const openCount = reports.filter((report) => !report.resolved_at).length;
  const urgentCount = reports.filter(
    (report) => !report.resolved_at && report.details.urgency === "high",
  ).length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.canvas }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
            tintColor={palette.brand}
            colors={[palette.brand]}
          />
        }
      >
        <IconButton icon={ArrowLeft} label="Go back" onPress={() => router.back()} />
        <Text style={[styles.eyebrow, { color: palette.brandText }]}>RIDEY OPERATIONS</Text>
        <Text style={[styles.title, { color: palette.text }]}>Support reports</Text>
        <Text style={[styles.subtitle, { color: palette.muted }]}>
          {loading
            ? "Loading…"
            : openCount
              ? `${openCount} open${urgentCount ? `, ${urgentCount} urgent` : ""}. Summaries are written by AI; read the full report before acting.`
              : "No open reports. Reports from the last 30 days show here."}
        </Text>

        {loading ? <ActivityIndicator color={palette.brand} style={{ marginTop: 30 }} /> : null}
        {error ? (
          <Callout tone="danger" icon={LifeBuoy} style={{ marginTop: 16 }}>
            {error}
          </Callout>
        ) : null}

        <View style={{ gap: 12, marginTop: 18 }}>
          {reports.map((report) => {
            const urgency = URGENCY[report.details.urgency ?? "normal"] ?? URGENCY.normal;
            const resolved = !!report.resolved_at;
            return (
              <Card key={report.id} style={resolved ? { opacity: 0.65 } : undefined}>
                <View style={styles.cardTop}>
                  <Text style={[styles.category, { color: palette.text }]}>
                    {CATEGORY_LABEL[report.details.category ?? ""] ?? "Report"}
                  </Text>
                  {resolved ? (
                    <Badge label="Resolved" tone="success" />
                  ) : (
                    <Badge label={urgency.label} tone={urgency.tone} dot />
                  )}
                </View>
                <Text style={[styles.meta, { color: palette.muted }]}>
                  {[
                    `From the ${report.details.role ?? "rider"}`,
                    `ride #${report.ride_id}`,
                    when(report.created_at),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
                {report.details.summary ? (
                  <Text style={[styles.summary, { color: palette.text }]}>
                    {report.details.summary}
                  </Text>
                ) : null}
                <Text style={[styles.route, { color: palette.muted }]} numberOfLines={1}>
                  {shortPlace(report.origin_address)} → {shortPlace(report.destination_address)}
                </Text>
                {resolved && report.resolution_note ? (
                  <Text style={[styles.note, { color: palette.muted }]}>
                    Note: {report.resolution_note}
                  </Text>
                ) : null}
                <Button
                  label={resolved ? "Read report" : "Read and resolve"}
                  variant="secondary"
                  size="sm"
                  onPress={() => {
                    setOpen(report);
                    setNote("");
                    setSheetError("");
                  }}
                  style={{ marginTop: 12 }}
                />
              </Card>
            );
          })}
        </View>
      </ScrollView>

      <Sheet
        visible={!!open}
        onClose={() => setOpen(null)}
        title={CATEGORY_LABEL[open?.details.category ?? ""] ?? "Report"}
        subtitle={open ? `Ride #${open.ride_id} · ${when(open.created_at)}` : undefined}
        footer={
          open && !open.resolved_at ? (
            <Button
              label="Mark resolved"
              icon={CheckCircle2}
              size="lg"
              loading={saving}
              onPress={() => void resolve()}
            />
          ) : (
            <Button label="Close" variant="secondary" size="lg" onPress={() => setOpen(null)} />
          )
        }
      >
        {open ? (
          <View style={{ gap: 12 }}>
            <Text style={[styles.label, { color: palette.faint }]}>
              WHAT THE {open.details.role === "driver" ? "DRIVER" : "RIDER"} WROTE
            </Text>
            <Text style={[styles.message, { color: palette.text }]} selectable>
              {open.details.message || "(No message)"}
            </Text>
            {!open.resolved_at ? (
              <TextInput
                multiline
                value={note}
                onChangeText={setNote}
                maxLength={500}
                placeholder="What did you do? (only the team sees this)"
                placeholderTextColor={palette.faint}
                textAlignVertical="top"
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.raised,
                    borderColor: palette.border,
                    color: palette.text,
                  },
                ]}
              />
            ) : open.resolution_note ? (
              <Text style={[styles.note, { color: palette.muted }]}>
                Note: {open.resolution_note}
              </Text>
            ) : null}
            {sheetError ? (
              <Text style={[styles.note, { color: palette.tone.danger.fg }]}>{sheetError}</Text>
            ) : null}
          </View>
        ) : null}
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  eyebrow: { fontFamily: FONT.bold, fontSize: 12, letterSpacing: 1, marginTop: 18 },
  title: { fontFamily: FONT.extrabold, fontSize: 28, letterSpacing: -0.6, marginTop: 4 },
  subtitle: { fontFamily: FONT.medium, fontSize: 14, lineHeight: 20, marginTop: 6 },
  cardTop: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  category: { fontFamily: FONT.extrabold, fontSize: 16 },
  meta: { fontFamily: FONT.medium, fontSize: 12.5, marginTop: 3 },
  summary: { fontFamily: FONT.semibold, fontSize: 14.5, lineHeight: 20, marginTop: 10 },
  route: { fontFamily: FONT.medium, fontSize: 12.5, marginTop: 8 },
  note: { fontFamily: FONT.medium, fontSize: 13, lineHeight: 18, marginTop: 6 },
  label: { fontFamily: FONT.bold, fontSize: 11.5, letterSpacing: 0.8 },
  message: { fontFamily: FONT.medium, fontSize: 15, lineHeight: 22 },
  input: {
    borderRadius: 14,
    borderWidth: 1,
    fontFamily: FONT.medium,
    fontSize: 14,
    minHeight: 90,
    padding: 12,
  },
});

import { useAuth } from "@clerk/clerk-expo";
import { router, useFocusEffect } from "expo-router";
import {
  ArrowLeft,
  BadgeCheck,
  Bike,
  CarFront,
  ChevronRight,
  Inbox,
  RefreshCw,
  Search,
  SearchX,
  ShieldOff,
  SlidersHorizontal,
  X,
} from "lucide-react-native";
import { ReactNode, useCallback, useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  ApplicationStatusBadge,
  Avatar,
  Badge,
  Button,
  FONT,
  IconButton,
  ProgressSegments,
  useAdminPalette,
} from "@/components/admin/AdminUI";
import { RIDEY_COLORS } from "@/constants/theme";
import {
  QUEUE_FILTERS,
  canDecide,
  filterForStatus,
  formatRelative,
  fullName,
  initials,
  matchesSearch,
  reviewChecklist,
  vehicleSummary,
  verificationProgress,
  type DriverApplication,
  type DriverDocument,
  type QueueFilter,
} from "@/lib/admin-driver-review";
import { fetchReviewQueue } from "@/lib/admin-driver-review-api";

type LoadState = "loading" | "ready" | "error";

export default function AdminDrivers() {
  const { getToken } = useAuth();
  const palette = useAdminPalette();
  const [applications, setApplications] = useState<DriverApplication[]>([]);
  const [documents, setDocuments] = useState<DriverDocument[]>([]);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<QueueFilter>("review");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    try {
      const queue = await fetchReviewQueue(getToken);
      setApplications(queue.applications);
      setDocuments(queue.documents);
      setError("");
      setLoadState("ready");
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Admin access is unavailable. Check ADMIN_CLERK_USER_IDS.",
      );
      setLoadState((current) => (current === "ready" ? "ready" : "error"));
    } finally {
      setRefreshing(false);
    }
  }, [getToken]);

  // Reload whenever the queue comes back into view, e.g. after a decision on the review screen.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const progressById = useMemo(() => {
    const map = new Map<number, ReturnType<typeof summarize>>();
    for (const app of applications) map.set(app.id, summarize(app, documents));
    return map;
  }, [applications, documents]);

  const counts = useMemo(() => {
    const result: Record<QueueFilter, number> = {
      review: 0,
      needs_changes: 0,
      approved: 0,
      rejected: 0,
    };
    for (const app of applications) result[filterForStatus(app.status)] += 1;
    return result;
  }, [applications]);

  const visible = useMemo(
    () =>
      applications.filter(
        (app) => filterForStatus(app.status) === filter && matchesSearch(app, query),
      ),
    [applications, filter, query],
  );

  const waiting = applications.filter((app) => canDecide(app.status));
  const readyCount = waiting.filter((app) => progressById.get(app.id)?.progress.ready).length;
  const oldestWaiting = waiting
    .map((app) => app.submitted_at ?? app.created_at)
    .filter(Boolean)
    .sort()[0];

  const subtitle =
    loadState !== "ready"
      ? "Review driver applications and documents."
      : waiting.length === 0
        ? "No applications are waiting for review."
        : [
            `${waiting.length} waiting`,
            readyCount ? `${readyCount} ready to approve` : null,
            oldestWaiting ? `oldest ${formatRelative(oldestWaiting)}` : null,
          ]
            .filter(Boolean)
            .join(" · ");

  const openApplication = (id: number) =>
    router.push({ pathname: "/(root)/admin-driver-review", params: { id: String(id) } });

  const header = (
    <View>
      <View style={styles.topBar}>
        <IconButton icon={ArrowLeft} label="Go back" onPress={() => router.back()} />
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/(root)/admin-fares")}
          style={({ pressed }) => [
            styles.faresButton,
            {
              backgroundColor: palette.card,
              borderColor: palette.border,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <SlidersHorizontal size={15} color={palette.brandText} strokeWidth={2.3} />
          <Text style={[styles.faresText, { color: palette.text }]}>Fare settings</Text>
        </Pressable>
      </View>

      <Text style={[styles.eyebrow, { color: palette.brandText }]}>RIDEY OPERATIONS</Text>
      <Text style={[styles.title, { color: palette.text }]}>Driver verification</Text>
      <Text style={[styles.subtitle, { color: palette.muted }]}>{subtitle}</Text>

      {loadState === "ready" && applications.length > 0 ? (
        <>
          <View
            style={[styles.search, { backgroundColor: palette.card, borderColor: palette.border }]}
          >
            <Search size={17} color={palette.faint} strokeWidth={2.2} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search name, email or plate"
              placeholderTextColor={palette.faint}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              style={[styles.searchInput, { color: palette.text }]}
            />
            {query ? (
              <Pressable
                accessibilityLabel="Clear search"
                hitSlop={10}
                onPress={() => setQuery("")}
              >
                <X size={17} color={palette.muted} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabs}
            style={styles.tabsScroll}
          >
            {QUEUE_FILTERS.map((item) => {
              const active = item.id === filter;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => setFilter(item.id)}
                  style={[
                    styles.tab,
                    {
                      backgroundColor: active ? palette.text : palette.card,
                      borderColor: active ? palette.text : palette.border,
                    },
                  ]}
                >
                  <Text style={[styles.tabText, { color: active ? palette.canvas : palette.text }]}>
                    {item.label}
                  </Text>
                  <View
                    style={[
                      styles.tabCount,
                      {
                        backgroundColor: active
                          ? item.id === "review" && counts.review
                            ? palette.brand
                            : "rgba(127,127,127,0.25)"
                          : palette.raised,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tabCountText,
                        {
                          color: active
                            ? item.id === "review" && counts.review
                              ? palette.onBrand
                              : palette.canvas
                            : palette.muted,
                        },
                      ]}
                    >
                      {counts[item.id]}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </>
      ) : null}

      {loadState === "ready" && error ? (
        <View style={[styles.inlineError, { backgroundColor: palette.tone.danger.bg }]}>
          <Text style={[styles.inlineErrorText, { color: palette.tone.danger.fg }]}>
            Couldn't refresh: {error}
          </Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.canvas }} edges={["top"]}>
      <FlatList
        data={loadState === "ready" ? visible : []}
        keyExtractor={(item) => String(item.id)}
        ListHeaderComponent={header}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
            tintColor={RIDEY_COLORS.accent}
            colors={[RIDEY_COLORS.accent]}
          />
        }
        renderItem={({ item }) => {
          const summary = progressById.get(item.id);
          return summary ? (
            <ApplicationRow
              application={item}
              summary={summary}
              onPress={() => openApplication(item.id)}
            />
          ) : null;
        }}
        ListEmptyComponent={
          loadState === "loading" ? (
            <LoadingRows />
          ) : loadState === "error" ? (
            <EmptyState
              icon={ShieldOff}
              title="Couldn't load the review queue"
              body={error}
              action={
                <Button
                  label="Try again"
                  icon={RefreshCw}
                  variant="secondary"
                  onPress={() => {
                    setLoadState("loading");
                    void load();
                  }}
                />
              }
            />
          ) : query.trim() && applications.length ? (
            <EmptyState
              icon={SearchX}
              title="No matches"
              body={`Nothing in "${QUEUE_FILTERS.find((f) => f.id === filter)?.label}" matches "${query.trim()}".`}
            />
          ) : (
            <EmptyState icon={filter === "review" ? BadgeCheck : Inbox} {...EMPTY_COPY[filter]} />
          )
        }
      />
    </SafeAreaView>
  );
}

const EMPTY_COPY: Record<QueueFilter, { title: string; body: string }> = {
  review: {
    title: "You're all caught up",
    body: "New driver applications will show up here as soon as they're submitted.",
  },
  needs_changes: {
    title: "Nothing waiting on drivers",
    body: "Applications you send back for changes will appear here until the driver resubmits.",
  },
  approved: { title: "No approved drivers yet", body: "Drivers you approve will be listed here." },
  rejected: {
    title: "No rejected applications",
    body: "Rejected applications and suspended drivers appear here.",
  },
};

function summarize(application: DriverApplication, documents: DriverDocument[]) {
  const checklist = reviewChecklist(application, documents).filter((item) => item.required);
  return { states: checklist.map((item) => item.state), progress: verificationProgress(checklist) };
}

function ApplicationRow({
  application,
  summary,
  onPress,
}: {
  application: DriverApplication;
  summary: ReturnType<typeof summarize>;
  onPress: () => void;
}) {
  const palette = useAdminPalette();
  const { progress } = summary;
  const reviewable = canDecide(application.status);
  const VehicleIcon = application.vehicle_type === "bike" ? Bike : CarFront;
  const submitted = formatRelative(application.submitted_at ?? application.created_at);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${fullName(application)}, ${progress.verified} of ${progress.total} documents verified`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: palette.card,
          borderColor: palette.border,
          transform: [{ scale: pressed ? 0.985 : 1 }],
          opacity: pressed ? 0.9 : 1,
        },
      ]}
    >
      <View style={styles.rowTop}>
        <Avatar label={initials(application.legal_first_name, application.legal_last_name)} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.rowName, { color: palette.text }]} numberOfLines={1}>
            {fullName(application)}
          </Text>
          <Text style={[styles.rowEmail, { color: palette.muted }]} numberOfLines={1}>
            {application.email}
          </Text>
        </View>
        {reviewable ? (
          progress.ready ? (
            <Badge label="Ready to approve" tone="success" icon={BadgeCheck} />
          ) : (
            <ApplicationStatusBadge status={application.status} />
          )
        ) : (
          <ApplicationStatusBadge status={application.status} />
        )}
      </View>

      <View style={[styles.vehicle, { backgroundColor: palette.raised }]}>
        <VehicleIcon size={16} color={palette.muted} strokeWidth={2.1} />
        <Text style={[styles.vehicleText, { color: palette.text }]} numberOfLines={1}>
          {vehicleSummary(application)}
          {application.vehicle_color ? (
            <Text style={{ color: palette.muted }}> · {application.vehicle_color}</Text>
          ) : null}
        </Text>
        <View style={[styles.plate, { borderColor: palette.strongBorder }]}>
          <Text style={[styles.plateText, { color: palette.text }]}>
            {application.license_plate}
          </Text>
        </View>
      </View>

      <View style={styles.rowFooter}>
        <View style={{ flex: 1, gap: 7 }}>
          <ProgressSegments states={summary.states} />
          <Text style={[styles.meta, { color: palette.muted }]}>
            {progress.verified} of {progress.total} documents verified
            {submitted ? ` · ${submitted}` : ""}
          </Text>
        </View>
        <ChevronRight size={18} color={palette.faint} />
      </View>
    </Pressable>
  );
}

function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: typeof Inbox;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  const palette = useAdminPalette();
  return (
    <View style={[styles.empty, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <View style={[styles.emptyIcon, { backgroundColor: palette.tone.brand.bg }]}>
        <Icon size={24} color={palette.brandText} strokeWidth={2.1} />
      </View>
      <Text style={[styles.emptyTitle, { color: palette.text }]}>{title}</Text>
      <Text style={[styles.emptyBody, { color: palette.muted }]}>{body}</Text>
      {action ? <View style={{ marginTop: 18, alignSelf: "stretch" }}>{action}</View> : null}
    </View>
  );
}

function LoadingRows() {
  const palette = useAdminPalette();
  const block = (width: number | `${number}%`, height: number) => (
    <View style={{ backgroundColor: palette.raised, borderRadius: 8, height, width }} />
  );
  return (
    <View style={{ gap: 10, marginTop: 22 }} accessibilityLabel="Loading applications">
      {[0, 1, 2].map((key) => (
        <View
          key={key}
          style={[
            styles.row,
            { backgroundColor: palette.card, borderColor: palette.border, gap: 14 },
          ]}
        >
          <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <View
              style={{ backgroundColor: palette.raised, borderRadius: 16, height: 44, width: 44 }}
            />
            <View style={{ flex: 1, gap: 8 }}>
              {block("55%", 13)}
              {block("40%", 10)}
            </View>
          </View>
          {block("100%", 40)}
          {block("70%", 8)}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 40, paddingHorizontal: 20, paddingTop: 8 },
  topBar: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  faresButton: {
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 7,
    height: 42,
    paddingHorizontal: 13,
  },
  faresText: { fontFamily: FONT.bold, fontSize: 13 },
  eyebrow: { fontFamily: FONT.extrabold, fontSize: 11, letterSpacing: 1.6, marginTop: 22 },
  title: { fontFamily: FONT.extrabold, fontSize: 30, letterSpacing: -0.9, marginTop: 6 },
  subtitle: { fontFamily: FONT.medium, fontSize: 14, lineHeight: 20, marginTop: 6 },
  search: {
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    height: 50,
    marginTop: 20,
    paddingHorizontal: 14,
  },
  searchInput: { flex: 1, fontFamily: FONT.medium, fontSize: 15, paddingVertical: 0 },
  tabsScroll: { marginHorizontal: -20, marginTop: 14 },
  tabs: { gap: 8, paddingBottom: 18, paddingHorizontal: 20 },
  tab: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    height: 40,
    paddingLeft: 15,
    paddingRight: 6,
  },
  tabText: { fontFamily: FONT.bold, fontSize: 13.5 },
  tabCount: {
    alignItems: "center",
    borderRadius: 999,
    height: 28,
    justifyContent: "center",
    minWidth: 28,
    paddingHorizontal: 8,
  },
  tabCountText: { fontFamily: FONT.extrabold, fontSize: 12 },
  inlineError: { borderRadius: 14, marginBottom: 14, padding: 12 },
  inlineErrorText: { fontFamily: FONT.semibold, fontSize: 13 },
  row: { borderRadius: 22, borderWidth: 1, gap: 12, padding: 14 },
  rowTop: { alignItems: "center", flexDirection: "row", gap: 12 },
  rowName: { fontFamily: FONT.extrabold, fontSize: 16, letterSpacing: -0.2 },
  rowEmail: { fontFamily: FONT.medium, fontSize: 13, marginTop: 2 },
  vehicle: {
    alignItems: "center",
    borderRadius: 14,
    flexDirection: "row",
    gap: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  vehicleText: { flex: 1, fontFamily: FONT.semibold, fontSize: 13.5 },
  plate: { borderRadius: 7, borderWidth: 1.5, paddingHorizontal: 7, paddingVertical: 3 },
  plateText: { fontFamily: FONT.extrabold, fontSize: 11.5, letterSpacing: 0.8 },
  rowFooter: { alignItems: "center", flexDirection: "row", gap: 12 },
  meta: { fontFamily: FONT.medium, fontSize: 12.5 },
  empty: { alignItems: "center", borderRadius: 24, borderWidth: 1, marginTop: 8, padding: 28 },
  emptyIcon: {
    alignItems: "center",
    borderRadius: 20,
    height: 56,
    justifyContent: "center",
    width: 56,
  },
  emptyTitle: { fontFamily: FONT.extrabold, fontSize: 17, marginTop: 16, textAlign: "center" },
  emptyBody: {
    fontFamily: FONT.medium,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
    textAlign: "center",
  },
});

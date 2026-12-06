import { useAuth } from "@clerk/clerk-expo";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import {
  ArrowLeft,
  BadgeCheck,
  Ban,
  Bike,
  CarFront,
  Check,
  ChevronRight,
  CircleX,
  ClipboardCheck,
  Clock3,
  Eye,
  IdCard,
  Info,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  UserRound,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import {
  ApplicationStatusBadge,
  Avatar,
  Badge,
  Button,
  Callout,
  Card,
  DOCUMENT_STATE_META,
  FONT,
  IconButton,
  ProgressSegments,
  ReasonField,
  SectionHeader,
  Sheet,
  Toast,
  useAdminPalette,
  type AdminPalette,
  type Tone,
} from "@/components/ui/RideyUI";
import { RIDEY_COLORS } from "@/constants/theme";
import {
  DOCUMENT_LABELS,
  MIN_REASON_LENGTH,
  REJECT_APPLICATION_REASONS,
  REJECT_DOCUMENT_REASONS,
  REQUEST_CHANGES_REASONS,
  SUSPEND_REASONS,
  ageFrom,
  canDecide,
  daysUntil,
  formatDate,
  formatRelative,
  fullName,
  initials,
  nextReviewableId,
  reviewChecklist,
  vehicleSummary,
  vehicleTypeLabel,
  verificationProgress,
  type ChecklistItem,
  type DriverApplication,
  type DriverDocumentType,
} from "@/lib/admin-driver-review";
import {
  checkDocumentWithAi,
  decideApplication,
  documentViewUrl,
  type DocumentAiCheck,
  fetchReviewQueue,
  reviewDocument,
  type ReviewQueue,
} from "@/lib/admin-driver-review-api";

import type { LucideIcon } from "lucide-react-native";

type Decision = "approve" | "needs_changes" | "reject" | "suspend";

type SheetState =
  | { kind: "rejectDocument"; item: ChecklistItem }
  | { kind: "decline" }
  | { kind: "approve" }
  | { kind: "suspend" }
  | {
      kind: "result";
      tone: Tone;
      icon: LucideIcon;
      title: string;
      body: string;
      nextId: number | null;
    }
  | null;

const DOCUMENT_ICONS: Record<DriverDocumentType, LucideIcon> = {
  identity: UserRound,
  license: IdCard,
  registration: CarFront,
  insurance: ShieldCheck,
  inspection: ClipboardCheck,
};

const errorMessage = (caught: unknown, fallback: string) =>
  caught instanceof Error && caught.message ? caught.message : fallback;

export default function AdminDriverReview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const applicationId = Number(id);
  const { getToken } = useAuth();
  const palette = useAdminPalette();
  const insets = useSafeAreaInsets();

  const [queue, setQueue] = useState<ReviewQueue | null>(null);
  const [loadError, setLoadError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [opened, setOpened] = useState<Set<number>>(new Set());
  const [sheet, setSheet] = useState<SheetState>(null);
  const [reason, setReason] = useState("");
  const [declineMode, setDeclineMode] = useState<"needs_changes" | "reject">("needs_changes");
  const [sheetError, setSheetError] = useState("");
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);
  const [barHeight, setBarHeight] = useState(0);
  const [aiChecks, setAiChecks] = useState<Map<number, DocumentAiCheck>>(new Map());
  // Keep the last sheet's content on screen while it animates closed.
  const shownSheet = useRef<SheetState>(null);
  if (sheet) shownSheet.current = sheet;

  const load = useCallback(async (): Promise<ReviewQueue | null> => {
    try {
      const next = await fetchReviewQueue(getToken);
      setQueue(next);
      setLoadError("");
      return next;
    } catch (caught) {
      setLoadError(errorMessage(caught, "Unable to load this application."));
      return null;
    } finally {
      setRefreshing(false);
    }
  }, [getToken]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setOpened(new Set());
    setSheet(null);
  }, [applicationId]);

  const hideToast = useCallback(() => setToast(null), []);
  const showToast = (message: string, tone: Tone = "neutral") => setToast({ message, tone });

  const application = queue?.applications.find((app) => app.id === applicationId) ?? null;
  const checklist = useMemo(
    () => (application && queue ? reviewChecklist(application, queue.documents) : []),
    [application, queue],
  );
  const progress = verificationProgress(checklist);
  const decidable = application ? canDecide(application.status) : false;
  const nextId = queue && application ? nextReviewableId(queue.applications, application.id) : null;
  const firstName = application?.legal_first_name?.trim() || "the driver";

  const openSheet = (next: Exclude<SheetState, null>) => {
    setReason("");
    setSheetError("");
    setSheet(next);
  };
  const closeSheet = () => {
    if (busy === "sheet") return;
    setSheet(null);
  };

  const goToApplication = (target: number) => {
    setSheet(null);
    router.replace({ pathname: "/(root)/admin-driver-review", params: { id: String(target) } });
  };

  const openDocument = async (item: ChecklistItem) => {
    const document = item.document;
    if (!document || busy) return;
    setBusy(`open:${document.id}`);
    try {
      const url = await documentViewUrl(getToken, document.id);
      setOpened((current) => new Set(current).add(document.id));
      try {
        await WebBrowser.openBrowserAsync(url, {
          presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
          controlsColor: RIDEY_COLORS.accent,
        });
      } catch {
        await Linking.openURL(url);
      }
    } catch (caught) {
      showToast(errorMessage(caught, "Couldn't open this document."), "danger");
    } finally {
      setBusy(null);
    }
  };

  const aiCheckDocument = async (item: ChecklistItem) => {
    const document = item.document;
    if (!document || busy) return;
    setBusy(`ai:${document.id}`);
    try {
      const check = await checkDocumentWithAi(getToken, document.id);
      setAiChecks((current) => new Map(current).set(document.id, check));
    } catch (caught) {
      showToast(errorMessage(caught, "The AI check didn't work this time."), "danger");
    } finally {
      setBusy(null);
    }
  };

  const verifyDocument = async (item: ChecklistItem) => {
    const document = item.document;
    if (!document || busy) return;
    setBusy(`doc:${document.id}`);
    try {
      await reviewDocument(getToken, document.id, "approve");
      const fresh = await load();
      const app = fresh?.applications.find((entry) => entry.id === applicationId);
      const ready = app
        ? verificationProgress(reviewChecklist(app, fresh!.documents)).ready
        : false;
      showToast(
        ready
          ? "All required documents verified. Ready to approve."
          : `${DOCUMENT_LABELS[item.type]} verified`,
        "success",
      );
    } catch (caught) {
      showToast(errorMessage(caught, "Couldn't verify this document."), "danger");
    } finally {
      setBusy(null);
    }
  };

  const showResult = (
    fresh: ReviewQueue | null,
    result: Omit<Extract<SheetState, { kind: "result" }>, "kind" | "nextId">,
  ) => {
    const next = fresh ? nextReviewableId(fresh.applications, applicationId) : null;
    setSheet({ kind: "result", ...result, nextId: next });
  };

  const submitDocumentRejection = async (item: ChecklistItem) => {
    const document = item.document;
    if (!document || busy) return;
    setBusy("sheet");
    setSheetError("");
    try {
      await reviewDocument(getToken, document.id, "reject", reason.trim());
      const fresh = await load();
      showResult(fresh, {
        tone: "warning",
        icon: RotateCcw,
        title: "Sent back to the driver",
        body: `We've asked ${firstName} to upload a new ${DOCUMENT_LABELS[item.type].toLowerCase()}. The application is now marked "Changes requested".`,
      });
    } catch (caught) {
      setSheetError(errorMessage(caught, "Couldn't reject this document."));
    } finally {
      setBusy(null);
    }
  };

  const submitDecision = async (decision: Decision) => {
    if (!application || busy) return;
    setBusy("sheet");
    setSheetError("");
    try {
      await decideApplication(getToken, application.id, decision, reason.trim());
      const fresh = await load();
      const copy: Record<
        Decision,
        Omit<Extract<SheetState, { kind: "result" }>, "kind" | "nextId">
      > = {
        approve: {
          tone: "success",
          icon: BadgeCheck,
          title: "Driver approved",
          body: `${firstName} can now go online and accept ride requests.`,
        },
        needs_changes: {
          tone: "warning",
          icon: RotateCcw,
          title: "Changes requested",
          body: `${firstName} will see your message and can update their application.`,
        },
        reject: {
          tone: "danger",
          icon: Ban,
          title: "Application rejected",
          body: `${firstName} has been told why their application was rejected.`,
        },
        suspend: {
          tone: "danger",
          icon: ShieldOff,
          title: "Driver suspended",
          body: `${firstName} has been taken offline and can't accept new rides.`,
        },
      };
      showResult(fresh, copy[decision]);
    } catch (caught) {
      setSheetError(errorMessage(caught, "Couldn't save this decision."));
    } finally {
      setBusy(null);
    }
  };

  const reasonValid = reason.trim().length >= MIN_REASON_LENGTH;
  const hasActionBar = !!application && (decidable || application.status === "approved");

  // ---------- Loading / missing states ----------
  if (!queue || !application) {
    const missing = !!queue && !application;
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.canvas }} edges={["top"]}>
        <View style={[styles.topBar, { paddingHorizontal: 20 }]}>
          <IconButton icon={ArrowLeft} label="Go back" onPress={() => router.back()} />
        </View>
        <View style={styles.centerState}>
          {!queue && !loadError ? (
            <ActivityIndicator color={RIDEY_COLORS.accent} />
          ) : (
            <>
              <View style={[styles.stateIcon, { backgroundColor: palette.tone.neutral.bg }]}>
                {missing ? (
                  <ClipboardCheck size={24} color={palette.muted} />
                ) : (
                  <CircleX size={24} color={palette.tone.danger.fg} />
                )}
              </View>
              <Text style={[styles.stateTitle, { color: palette.text }]}>
                {missing ? "Application not in the queue" : "Couldn't load this application"}
              </Text>
              <Text style={[styles.stateBody, { color: palette.muted }]}>
                {missing
                  ? "It may have been suspended or removed. Go back to see the latest queue."
                  : loadError}
              </Text>
              <View style={{ alignSelf: "stretch", gap: 10, marginTop: 20 }}>
                {!missing ? (
                  <Button label="Try again" icon={RefreshCw} onPress={() => void load()} />
                ) : null}
                <Button label="Back to queue" variant="secondary" onPress={() => router.back()} />
              </View>
            </>
          )}
        </View>
        {renderSheet()}
      </SafeAreaView>
    );
  }

  // ---------- Main review screen ----------
  const submitted = formatRelative(application.submitted_at ?? application.created_at);
  const requiredStates = checklist.filter((item) => item.required).map((item) => item.state);
  const hint = !decidable
    ? null
    : progress.ready
      ? "Everything checks out. You can approve this driver."
      : progress.blocked
        ? `${progress.blocked} required ${progress.blocked === 1 ? "document needs" : "documents need"} the driver to act. Decline and request changes.`
        : `Verify ${progress.remaining} more ${progress.remaining === 1 ? "document" : "documents"} to approve this driver.`;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.canvas }} edges={["top"]}>
      <View style={[styles.topBar, { paddingHorizontal: 20 }]}>
        <IconButton icon={ArrowLeft} label="Back to queue" onPress={() => router.back()} />
        <Text style={[styles.topTitle, { color: palette.text }]}>
          Application #{application.id}
        </Text>
        {decidable && nextId ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Skip to next application"
            onPress={() => goToApplication(nextId)}
            style={({ pressed }) => [
              styles.skip,
              {
                backgroundColor: palette.card,
                borderColor: palette.border,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text style={[styles.skipText, { color: palette.text }]}>Skip</Text>
            <ChevronRight size={16} color={palette.muted} />
          </Pressable>
        ) : (
          <View style={{ width: 42 }} />
        )}
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: (hasActionBar ? barHeight : insets.bottom) + 28 },
        ]}
        showsVerticalScrollIndicator={false}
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
      >
        {/* Applicant summary + verification progress */}
        <Card style={{ padding: 18 }}>
          <View style={styles.heroTop}>
            <Avatar
              size={58}
              label={initials(application.legal_first_name, application.legal_last_name)}
            />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.heroName, { color: palette.text }]} numberOfLines={2}>
                {fullName(application)}
              </Text>
              <Text style={[styles.heroEmail, { color: palette.muted }]} numberOfLines={1}>
                {application.email}
              </Text>
            </View>
          </View>
          <View style={styles.heroMeta}>
            <ApplicationStatusBadge status={application.status} />
            {submitted ? (
              <Text style={[styles.heroMetaText, { color: palette.faint }]}>
                Submitted {submitted}
              </Text>
            ) : null}
          </View>

          <View style={[styles.divider, { backgroundColor: palette.border }]} />

          <View style={styles.progressHead}>
            <Text style={[styles.progressLabel, { color: palette.muted }]}>Required documents</Text>
            <Text style={[styles.progressValue, { color: palette.text }]}>
              {progress.verified}
              <Text style={{ color: palette.faint }}> / {progress.total} verified</Text>
            </Text>
          </View>
          <ProgressSegments states={requiredStates} height={8} />
          <View style={styles.legend}>
            {checklist
              .filter((item) => item.required)
              .map((item) => (
                <Text
                  key={item.type}
                  style={[styles.legendText, { color: palette.muted }]}
                  numberOfLines={1}
                >
                  {shortLabel(item.type)}
                </Text>
              ))}
          </View>
          {hint ? (
            <Text
              style={[
                styles.hint,
                { color: progress.ready ? palette.tone.success.fg : palette.text },
              ]}
            >
              {hint}
            </Text>
          ) : null}
        </Card>

        <StatusCallout application={application} />

        {/* Documents */}
        <SectionHeader
          title="Documents"
          subtitle={
            decidable
              ? "Open each file and check it against the details shown."
              : "Files submitted with this application."
          }
        />
        <View style={{ gap: 12 }}>
          {checklist.map((item) => (
            <DocumentCard
              key={item.type}
              item={item}
              application={application}
              decidable={decidable}
              opened={!!item.document && opened.has(item.document.id)}
              opening={busy === `open:${item.document?.id}`}
              verifying={busy === `doc:${item.document?.id}`}
              aiChecking={busy === `ai:${item.document?.id}`}
              aiCheck={item.document ? aiChecks.get(item.document.id) : undefined}
              onAiCheck={() => void aiCheckDocument(item)}
              disabled={busy !== null}
              onOpen={() => void openDocument(item)}
              onVerify={() => void verifyDocument(item)}
              onReject={() => openSheet({ kind: "rejectDocument", item })}
            />
          ))}
        </View>

        {/* Applicant */}
        <SectionHeader title="Applicant" />
        <Card style={{ paddingVertical: 6 }}>
          <FactRow label="Legal name" value={fullName(application)} />
          {application.account_name && application.account_name.trim() !== fullName(application) ? (
            <FactRow label="Account name" value={application.account_name} />
          ) : null}
          <FactRow label="Email" value={application.email} />
          <FactRow
            label="Date of birth"
            value={formatDate(application.date_of_birth)}
            detail={ageLabel(application)}
          />
          <FactRow label="Country" value={application.country_code || "Not provided"} />
          <FactRow label="Home address" value={application.address || "Not provided"} last />
        </Card>

        {/* Vehicle */}
        <SectionHeader title="Vehicle" />
        <VehicleCard application={application} />
      </ScrollView>

      {hasActionBar ? (
        <View
          onLayout={(event) => setBarHeight(event.nativeEvent.layout.height)}
          style={[
            styles.bar,
            {
              backgroundColor: palette.card,
              borderTopColor: palette.border,
              paddingBottom: Math.max(insets.bottom, 12) + 4,
            },
          ]}
        >
          {decidable ? (
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Button
                label="Decline"
                variant="secondary"
                size="lg"
                disabled={busy !== null}
                onPress={() => {
                  setDeclineMode(progress.blocked ? "needs_changes" : declineMode);
                  openSheet({ kind: "decline" });
                }}
                style={{ flex: 1 }}
              />
              <Button
                label={progress.ready ? "Approve driver" : `${progress.remaining} left to verify`}
                icon={progress.ready ? BadgeCheck : undefined}
                size="lg"
                disabled={!progress.ready || busy !== null}
                onPress={() => openSheet({ kind: "approve" })}
                accessibilityHint="Opens a confirmation before the driver is activated"
                style={{ flex: 1.6 }}
              />
            </View>
          ) : (
            <Button
              label="Suspend driver"
              icon={ShieldOff}
              variant="dangerSoft"
              size="lg"
              disabled={busy !== null}
              onPress={() => openSheet({ kind: "suspend" })}
            />
          )}
        </View>
      ) : null}

      <Toast
        message={toast?.message ?? null}
        tone={toast?.tone}
        offset={(hasActionBar ? barHeight : insets.bottom) + 12}
        onHide={hideToast}
      />
      {renderSheet()}
    </SafeAreaView>
  );

  // ---------- Sheets ----------
  function renderSheet() {
    const current = shownSheet.current;
    const visible = sheet !== null;
    if (!current) return null;
    const saving = busy === "sheet";
    const errorLine = sheetError ? (
      <Text style={[styles.sheetError, { color: palette.tone.danger.fg }]}>{sheetError}</Text>
    ) : null;
    const cancel = (
      <Button
        label="Cancel"
        variant="secondary"
        onPress={closeSheet}
        disabled={saving}
        style={{ flex: 1 }}
      />
    );

    if (current.kind === "rejectDocument") {
      return (
        <Sheet
          visible={visible}
          onClose={closeSheet}
          dismissible={!saving}
          title={`Reject ${DOCUMENT_LABELS[current.item.type].toLowerCase()}`}
          subtitle={`Tell ${firstName} what's wrong so they can upload a new one.`}
          footer={
            <>
              {cancel}
              <Button
                label="Reject document"
                variant="danger"
                loading={saving}
                disabled={!reasonValid}
                onPress={() => void submitDocumentRejection(current.item)}
                style={{ flex: 1.4 }}
              />
            </>
          }
        >
          <ReasonField presets={REJECT_DOCUMENT_REASONS} value={reason} onChange={setReason} />
          <Callout tone="warning" icon={Info} style={{ marginTop: 16 }}>
            {`This also sends the application back to ${firstName} as "Changes requested".`}
          </Callout>
          {errorLine}
        </Sheet>
      );
    }

    if (current.kind === "decline") {
      const requesting = declineMode === "needs_changes";
      return (
        <Sheet
          visible={visible}
          onClose={closeSheet}
          dismissible={!saving}
          title="Decline application"
          subtitle="Choose what happens next, then tell the driver why."
          footer={
            <>
              {cancel}
              <Button
                label={requesting ? "Send back to driver" : "Reject application"}
                variant={requesting ? "primary" : "danger"}
                loading={saving}
                disabled={!reasonValid}
                onPress={() => void submitDecision(declineMode)}
                style={{ flex: 1.5 }}
              />
            </>
          }
        >
          <View style={{ gap: 10 }}>
            <ChoiceCard
              selected={requesting}
              icon={RotateCcw}
              title="Request changes"
              body="The driver fixes the issues and resubmits. Best for unclear photos or wrong details."
              onPress={() => {
                setDeclineMode("needs_changes");
                setReason("");
              }}
            />
            <ChoiceCard
              selected={!requesting}
              tone="danger"
              icon={Ban}
              title="Reject application"
              body="Closes the application. Use this when the driver isn't eligible."
              onPress={() => {
                setDeclineMode("reject");
                setReason("");
              }}
            />
          </View>
          <Text style={[styles.fieldLabel, { color: palette.text }]}>Message to {firstName}</Text>
          <ReasonField
            presets={requesting ? REQUEST_CHANGES_REASONS : REJECT_APPLICATION_REASONS}
            value={reason}
            onChange={setReason}
          />
          {errorLine}
        </Sheet>
      );
    }

    if (current.kind === "approve" && application) {
      return (
        <Sheet
          visible={visible}
          onClose={closeSheet}
          dismissible={!saving}
          title={`Approve ${firstName}?`}
          subtitle="They'll be able to go online and accept ride requests straight away."
          footer={
            <>
              {cancel}
              <Button
                label="Approve driver"
                icon={BadgeCheck}
                loading={saving}
                onPress={() => void submitDecision("approve")}
                style={{ flex: 1.5 }}
              />
            </>
          }
        >
          <View style={[styles.approveSummary, { backgroundColor: palette.raised }]}>
            <View style={styles.heroTop}>
              <Avatar label={initials(application.legal_first_name, application.legal_last_name)} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.summaryName, { color: palette.text }]}>
                  {fullName(application)}
                </Text>
                <Text style={[styles.summaryMeta, { color: palette.muted }]}>
                  {vehicleSummary(application)} · {application.license_plate}
                </Text>
              </View>
            </View>
            <View style={{ gap: 9, marginTop: 14 }}>
              {checklist
                .filter((item) => item.required)
                .map((item) => (
                  <View key={item.type} style={styles.summaryCheck}>
                    <View style={[styles.checkDot, { backgroundColor: palette.tone.success.bg }]}>
                      <Check size={12} color={palette.tone.success.fg} strokeWidth={3} />
                    </View>
                    <Text style={[styles.summaryCheckText, { color: palette.text }]}>
                      {DOCUMENT_LABELS[item.type]} verified
                    </Text>
                  </View>
                ))}
            </View>
          </View>
          {errorLine}
        </Sheet>
      );
    }

    if (current.kind === "suspend") {
      return (
        <Sheet
          visible={visible}
          onClose={closeSheet}
          dismissible={!saving}
          title={`Suspend ${firstName}?`}
          subtitle="They'll be taken offline immediately and can't accept new rides."
          footer={
            <>
              {cancel}
              <Button
                label="Suspend driver"
                variant="danger"
                loading={saving}
                disabled={!reasonValid}
                onPress={() => void submitDecision("suspend")}
                style={{ flex: 1.4 }}
              />
            </>
          }
        >
          <ReasonField presets={SUSPEND_REASONS} value={reason} onChange={setReason} />
          {errorLine}
        </Sheet>
      );
    }

    if (current.kind === "result") {
      const { fg, bg } = palette.tone[current.tone];
      const Icon = current.icon;
      return (
        <Sheet
          visible={visible}
          onClose={closeSheet}
          footer={
            current.nextId ? (
              <>
                <Button
                  label="Back to queue"
                  variant="secondary"
                  onPress={() => {
                    setSheet(null);
                    router.back();
                  }}
                  style={{ flex: 1 }}
                />
                <Button
                  label="Next application"
                  icon={ChevronRight}
                  onPress={() => goToApplication(current.nextId!)}
                  style={{ flex: 1.4 }}
                />
              </>
            ) : (
              <Button
                label="Back to queue"
                onPress={() => {
                  setSheet(null);
                  router.back();
                }}
                style={{ flex: 1 }}
              />
            )
          }
        >
          <View style={styles.result}>
            <View style={[styles.resultIcon, { backgroundColor: bg }]}>
              <Icon size={30} color={fg} strokeWidth={2.2} />
            </View>
            <Text style={[styles.resultTitle, { color: palette.text }]}>{current.title}</Text>
            <Text style={[styles.resultBody, { color: palette.muted }]}>{current.body}</Text>
            <Text style={[styles.resultNext, { color: palette.faint }]}>
              {current.nextId
                ? "More applications are waiting for review."
                : "No other applications are waiting."}
            </Text>
          </View>
        </Sheet>
      );
    }
    return null;
  }
}

// ---------- Pieces ----------

function shortLabel(type: DriverDocumentType) {
  return type === "identity"
    ? "ID"
    : type === "license"
      ? "Licence"
      : type === "registration"
        ? "Registration"
        : DOCUMENT_LABELS[type];
}

function ageLabel(application: DriverApplication) {
  const age = ageFrom(application.date_of_birth);
  return age == null ? undefined : `${age} years old`;
}

function expiryDetail(expiry: string | null): { text: string; tone?: Tone } | undefined {
  const days = daysUntil(expiry);
  if (days == null) return undefined;
  if (days < 0)
    return { text: `Expired ${-days} ${-days === 1 ? "day" : "days"} ago`, tone: "danger" };
  if (days === 0) return { text: "Expires today", tone: "danger" };
  if (days <= 30)
    return { text: `Expires in ${days} ${days === 1 ? "day" : "days"}`, tone: "warning" };
  return undefined;
}

function formatBytes(bytes?: number | null) {
  if (!bytes) return null;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function StatusCallout({ application }: { application: DriverApplication }) {
  const reason = application.review_reason?.trim();
  switch (application.status) {
    case "needs_changes":
      return (
        <Callout
          tone="warning"
          icon={Clock3}
          title="Waiting on the driver"
          style={{ marginTop: 14 }}
        >
          {reason
            ? `You asked: "${reason}"`
            : "The driver needs to update their application and resubmit."}
        </Callout>
      );
    case "approved":
      return (
        <Callout tone="success" icon={BadgeCheck} title="Active driver" style={{ marginTop: 14 }}>
          Approved and able to go online. Suspend them below if something changes.
        </Callout>
      );
    case "rejected":
      return (
        <Callout tone="danger" icon={Ban} title="Application rejected" style={{ marginTop: 14 }}>
          {reason ? `Reason given: "${reason}"` : "This application was closed."}
        </Callout>
      );
    case "suspended":
      return (
        <Callout tone="danger" icon={ShieldOff} title="Driver suspended" style={{ marginTop: 14 }}>
          {reason ? `Reason given: "${reason}"` : "This driver can't accept rides."}
        </Callout>
      );
    default:
      return null;
  }
}

function FactRow({
  label,
  value,
  detail,
  detailTone,
  last,
  compact,
}: {
  label: string;
  value: string;
  detail?: string;
  detailTone?: Tone;
  last?: boolean;
  compact?: boolean;
}) {
  const palette = useAdminPalette();
  return (
    <View
      style={[
        styles.fact,
        compact && { paddingVertical: 6 },
        !last &&
          !compact && {
            borderBottomColor: palette.border,
            borderBottomWidth: StyleSheet.hairlineWidth,
          },
      ]}
    >
      <Text style={[styles.factLabel, { color: palette.muted }]}>{label}</Text>
      <View style={{ alignItems: "flex-end", flex: 1.4 }}>
        <Text style={[styles.factValue, { color: palette.text }]} selectable>
          {value}
        </Text>
        {detail ? (
          <Text
            style={[
              styles.factDetail,
              { color: detailTone ? palette.tone[detailTone].fg : palette.faint },
            ]}
          >
            {detail}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function DocumentFacts({
  item,
  application,
}: {
  item: ChecklistItem;
  application: DriverApplication;
}) {
  const expiry = expiryDetail(item.expiry);
  const expiryRow = (
    <FactRow
      compact
      label="Expires"
      value={item.expiry ? formatDate(item.expiry) : "Not provided"}
      detail={expiry?.text}
      detailTone={expiry?.tone}
    />
  );
  switch (item.type) {
    case "identity":
      return (
        <>
          <FactRow compact label="Legal name" value={fullName(application)} />
          <FactRow
            compact
            label="Date of birth"
            value={formatDate(application.date_of_birth)}
            detail={ageLabel(application)}
          />
        </>
      );
    case "license":
      return (
        <>
          <FactRow
            compact
            label="Licence no."
            value={application.license_number || "Not provided"}
          />
          <FactRow compact label="Name" value={fullName(application)} />
          {expiryRow}
        </>
      );
    case "registration":
      return (
        <>
          <FactRow compact label="Plate" value={application.license_plate} />
          <FactRow
            compact
            label="Vehicle"
            value={`${vehicleSummary(application)}${application.vehicle_color ? ` · ${application.vehicle_color}` : ""}`}
          />
          {expiryRow}
        </>
      );
    default:
      return (
        <>
          <FactRow compact label="Plate" value={application.license_plate} />
          {expiryRow}
        </>
      );
  }
}

function DocumentCard({
  item,
  application,
  decidable,
  opened,
  opening,
  verifying,
  aiChecking,
  aiCheck,
  onAiCheck,
  disabled,
  onOpen,
  onVerify,
  onReject,
}: {
  item: ChecklistItem;
  application: DriverApplication;
  decidable: boolean;
  opened: boolean;
  opening: boolean;
  verifying: boolean;
  aiChecking: boolean;
  aiCheck?: DocumentAiCheck;
  onAiCheck: () => void;
  disabled: boolean;
  onOpen: () => void;
  onVerify: () => void;
  onReject: () => void;
}) {
  const palette = useAdminPalette();
  const { document, state } = item;
  const meta = DOCUMENT_STATE_META[state];
  const Icon = DOCUMENT_ICONS[item.type];
  const tone = palette.tone[meta.tone];
  const absent = state === "missing" || state === "uploading";
  const fileLine = document
    ? [
        document.original_file_name,
        formatBytes(document.file_size_bytes),
        document.uploaded_at ? `uploaded ${formatRelative(document.uploaded_at)}` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : item.required
      ? "Required"
      : "Optional";
  const canReject =
    decidable && ["pending", "verified", "expired", "missing_expiry"].includes(state);
  const canVerify = decidable && state === "pending";
  const highlight = decidable && state === "pending";

  return (
    <View
      style={[
        styles.docCard,
        {
          backgroundColor: palette.card,
          borderColor: highlight ? palette.tone.warning.fg + "55" : palette.border,
          borderStyle: absent ? "dashed" : "solid",
        },
      ]}
    >
      <View style={styles.docBody}>
        <View style={styles.docHead}>
          <View style={[styles.docIcon, { backgroundColor: tone.bg }]}>
            <Icon size={20} color={tone.fg} strokeWidth={2.1} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.docTitle, { color: palette.text }]} numberOfLines={1}>
              {DOCUMENT_LABELS[item.type]}
            </Text>
            <Text style={[styles.docFile, { color: palette.muted }]} numberOfLines={1}>
              {fileLine}
            </Text>
          </View>
          <Badge label={meta.label} tone={meta.tone} dot />
        </View>

        {state === "missing" ? (
          <Text style={[styles.docNote, { color: palette.muted }]}>
            {item.required
              ? "The driver hasn't uploaded this yet. It's required before you can approve them."
              : "Not uploaded."}
          </Text>
        ) : state === "uploading" ? (
          <Text style={[styles.docNote, { color: palette.muted }]}>
            The driver started uploading this file but it hasn't finished yet.
          </Text>
        ) : (
          <View style={[styles.facts, { backgroundColor: palette.raised }]}>
            <Text style={[styles.factsLabel, { color: palette.faint }]}>CHECK AGAINST</Text>
            <DocumentFacts item={item} application={application} />
          </View>
        )}

        {document?.upload_confirmed && state !== "missing" && state !== "uploading" ? (
          aiCheck ? (
            <AiCheckResult check={aiCheck} />
          ) : (
            <Button
              label="AI check"
              icon={Sparkles}
              variant="ghost"
              size="sm"
              loading={aiChecking}
              disabled={disabled && !aiChecking}
              onPress={onAiCheck}
              accessibilityHint="Asks AI to read the photo and point out problems. You still decide."
            />
          )
        ) : null}

        {state === "rejected" && document?.review_reason ? (
          <Callout tone="danger" icon={CircleX}>
            {`Sent to driver: "${document.review_reason}"`}
          </Callout>
        ) : null}
        {decidable && (state === "expired" || state === "missing_expiry") ? (
          <Callout tone="danger" icon={Info}>
            {state === "expired"
              ? "This document has expired, so the driver can't be approved with it. Reject it to ask for a current one."
              : "There's no expiry date on file for this document. Reject it so the driver can resubmit with one."}
          </Callout>
        ) : null}
      </View>

      {document && document.upload_confirmed ? (
        <View style={[styles.docActions, { borderTopColor: palette.border }]}>
          <Button
            label={opened ? "Opened" : "Open file"}
            icon={opened ? Check : Eye}
            variant="secondary"
            size="sm"
            loading={opening}
            disabled={disabled && !opening}
            onPress={onOpen}
            style={{ flex: 1 }}
          />
          {canReject ? (
            <Button
              label="Reject"
              icon={X}
              variant="dangerSoft"
              size="sm"
              disabled={disabled}
              onPress={onReject}
              style={{ flex: canVerify ? 0.9 : 1 }}
            />
          ) : null}
          {canVerify ? (
            <Button
              label="Verify"
              icon={Check}
              size="sm"
              loading={verifying}
              disabled={disabled && !verifying}
              onPress={onVerify}
              style={{ flex: 1 }}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const AI_CHECK_SKIPPED: Record<string, string> = {
  NOT_A_PHOTO: "This file is a PDF, so AI can't read it. Open it and check by hand.",
  TOO_LARGE: "This photo is too large for the AI check. Open it and check by hand.",
  AI_UNAVAILABLE: "AI isn't available right now. Open the file and check by hand.",
};

function AiCheckResult({ check }: { check: DocumentAiCheck }) {
  if (!check.checked)
    return (
      <Callout tone="neutral" icon={Info}>
        {AI_CHECK_SKIPPED[check.reason ?? ""] ?? "AI couldn't read this file. Check it by hand."}
      </Callout>
    );
  const seen = [
    check.seen?.nameOnDocument ? `Name: ${check.seen.nameOnDocument}` : null,
    check.seen?.expiry ? `Expiry: ${check.seen.expiry}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Callout
      tone={check.ok ? "success" : "warning"}
      icon={Sparkles}
      title={check.ok ? "AI found no problems" : "AI suggests a closer look"}
    >
      {[...check.issues, seen ? `AI read: ${seen}.` : "", "Advice only. You decide."]
        .filter(Boolean)
        .join(" ")}
    </Callout>
  );
}

function VehicleCard({ application }: { application: DriverApplication }) {
  const palette = useAdminPalette();
  const VehicleIcon = application.vehicle_type === "bike" ? Bike : CarFront;
  return (
    <Card>
      <View style={styles.vehicleHead}>
        <View style={[styles.docIcon, { backgroundColor: palette.tone.brand.bg }]}>
          <VehicleIcon size={20} color={palette.brandText} strokeWidth={2.1} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.docTitle, { color: palette.text }]}>
            {vehicleSummary(application)}
          </Text>
          <Text style={[styles.docFile, { color: palette.muted }]}>
            {vehicleTypeLabel(application.vehicle_type)}
          </Text>
        </View>
      </View>
      <View
        style={[
          styles.bigPlate,
          { backgroundColor: palette.dark ? "#F5F7F5" : "#FFFFFF", borderColor: "#151914" },
        ]}
      >
        <Text style={styles.bigPlateText} selectable>
          {application.license_plate}
        </Text>
      </View>
      <View style={styles.vehicleStats}>
        <VehicleStat label="Colour" value={application.vehicle_color || "—"} palette={palette} />
        <VehicleStat
          label="Seats"
          value={String(application.vehicle_seats ?? "—")}
          palette={palette}
        />
        <VehicleStat
          label="Year"
          value={String(application.vehicle_year ?? "—")}
          palette={palette}
        />
      </View>
    </Card>
  );
}

function VehicleStat({
  label,
  value,
  palette,
}: {
  label: string;
  value: string;
  palette: AdminPalette;
}) {
  return (
    <View style={[styles.vehicleStat, { backgroundColor: palette.raised }]}>
      <Text style={[styles.vehicleStatLabel, { color: palette.muted }]}>{label}</Text>
      <Text style={[styles.vehicleStatValue, { color: palette.text }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function ChoiceCard({
  selected,
  icon: Icon,
  title,
  body,
  onPress,
  tone = "brand",
}: {
  selected: boolean;
  icon: LucideIcon;
  title: string;
  body: string;
  onPress: () => void;
  tone?: Tone;
}) {
  const palette = useAdminPalette();
  const accent = palette.tone[tone];
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        {
          backgroundColor: selected ? accent.bg : palette.raised,
          borderColor: selected ? accent.fg : palette.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <Icon size={20} color={selected ? accent.fg : palette.muted} strokeWidth={2.2} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.choiceTitle, { color: palette.text }]}>{title}</Text>
        <Text style={[styles.choiceBody, { color: palette.muted }]}>{body}</Text>
      </View>
      <View style={[styles.radio, { borderColor: selected ? accent.fg : palette.strongBorder }]}>
        {selected ? <View style={[styles.radioDot, { backgroundColor: accent.fg }]} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  topBar: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
    paddingBottom: 10,
    paddingTop: 8,
  },
  topTitle: { flex: 1, fontFamily: FONT.bold, fontSize: 15, textAlign: "center" },
  skip: {
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 2,
    height: 42,
    paddingLeft: 13,
    paddingRight: 8,
  },
  skipText: { fontFamily: FONT.bold, fontSize: 13 },
  content: { paddingHorizontal: 20, paddingTop: 6 },
  heroTop: { alignItems: "center", flexDirection: "row", gap: 14 },
  heroName: { fontFamily: FONT.extrabold, fontSize: 22, letterSpacing: -0.5 },
  heroEmail: { fontFamily: FONT.medium, fontSize: 14, marginTop: 3 },
  heroMeta: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 14,
  },
  heroMetaText: { fontFamily: FONT.medium, fontSize: 12.5 },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 16 },
  progressHead: {
    alignItems: "baseline",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  progressLabel: { fontFamily: FONT.semibold, fontSize: 13 },
  progressValue: { fontFamily: FONT.extrabold, fontSize: 15 },
  legend: { flexDirection: "row", gap: 4, marginTop: 7 },
  legendText: { flex: 1, fontFamily: FONT.medium, fontSize: 11.5 },
  hint: { fontFamily: FONT.semibold, fontSize: 13.5, lineHeight: 19, marginTop: 14 },
  docCard: { borderRadius: 20, borderWidth: 1, overflow: "hidden" },
  docBody: { gap: 14, padding: 16 },
  docHead: { alignItems: "center", flexDirection: "row", gap: 12 },
  docIcon: {
    alignItems: "center",
    borderRadius: 14,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  docTitle: { fontFamily: FONT.extrabold, fontSize: 15.5, letterSpacing: -0.2 },
  docFile: { fontFamily: FONT.medium, fontSize: 12.5, marginTop: 2 },
  docNote: { fontFamily: FONT.medium, fontSize: 13.5, lineHeight: 19 },
  facts: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  factsLabel: {
    fontFamily: FONT.extrabold,
    fontSize: 10.5,
    letterSpacing: 1.1,
    marginBottom: 2,
    marginTop: 2,
  },
  docActions: {
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  fact: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 14,
    paddingHorizontal: 2,
    paddingVertical: 12,
  },
  factLabel: { flex: 1, fontFamily: FONT.medium, fontSize: 13.5 },
  factValue: { fontFamily: FONT.semibold, fontSize: 14, textAlign: "right" },
  factDetail: { fontFamily: FONT.semibold, fontSize: 12, marginTop: 2, textAlign: "right" },
  vehicleHead: { alignItems: "center", flexDirection: "row", gap: 12 },
  bigPlate: {
    alignItems: "center",
    alignSelf: "center",
    borderRadius: 10,
    borderWidth: 2.5,
    marginVertical: 18,
    paddingHorizontal: 22,
    paddingVertical: 9,
  },
  bigPlateText: { color: "#151914", fontFamily: FONT.extrabold, fontSize: 22, letterSpacing: 2.5 },
  vehicleStats: { flexDirection: "row", gap: 8 },
  vehicleStat: { borderRadius: 14, flex: 1, paddingHorizontal: 12, paddingVertical: 10 },
  vehicleStatLabel: { fontFamily: FONT.medium, fontSize: 12 },
  vehicleStatValue: {
    fontFamily: FONT.bold,
    fontSize: 14.5,
    marginTop: 3,
    textTransform: "capitalize",
  },
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    bottom: 0,
    left: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    position: "absolute",
    right: 0,
  },
  centerState: { alignItems: "center", flex: 1, justifyContent: "center", padding: 28 },
  stateIcon: {
    alignItems: "center",
    borderRadius: 20,
    height: 56,
    justifyContent: "center",
    width: 56,
  },
  stateTitle: { fontFamily: FONT.extrabold, fontSize: 18, marginTop: 16, textAlign: "center" },
  stateBody: {
    fontFamily: FONT.medium,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
    textAlign: "center",
  },
  sheetError: { fontFamily: FONT.semibold, fontSize: 13, lineHeight: 18, marginTop: 14 },
  fieldLabel: { fontFamily: FONT.bold, fontSize: 14, marginBottom: 10, marginTop: 20 },
  choice: {
    alignItems: "center",
    borderRadius: 18,
    borderWidth: 1.5,
    flexDirection: "row",
    gap: 12,
    padding: 14,
  },
  choiceTitle: { fontFamily: FONT.bold, fontSize: 15 },
  choiceBody: { fontFamily: FONT.medium, fontSize: 12.5, lineHeight: 17, marginTop: 2 },
  radio: {
    alignItems: "center",
    borderRadius: 11,
    borderWidth: 2,
    height: 22,
    justifyContent: "center",
    width: 22,
  },
  radioDot: { borderRadius: 5, height: 10, width: 10 },
  approveSummary: { borderRadius: 18, padding: 14 },
  summaryName: { fontFamily: FONT.extrabold, fontSize: 16 },
  summaryMeta: { fontFamily: FONT.medium, fontSize: 13, marginTop: 2 },
  summaryCheck: { alignItems: "center", flexDirection: "row", gap: 10 },
  checkDot: {
    alignItems: "center",
    borderRadius: 10,
    height: 20,
    justifyContent: "center",
    width: 20,
  },
  summaryCheckText: { fontFamily: FONT.semibold, fontSize: 14 },
  result: { alignItems: "center", paddingTop: 12 },
  resultIcon: {
    alignItems: "center",
    borderRadius: 24,
    height: 68,
    justifyContent: "center",
    width: 68,
  },
  resultTitle: { fontFamily: FONT.extrabold, fontSize: 22, letterSpacing: -0.4, marginTop: 16 },
  resultBody: {
    fontFamily: FONT.medium,
    fontSize: 14.5,
    lineHeight: 21,
    marginTop: 6,
    textAlign: "center",
  },
  resultNext: { fontFamily: FONT.medium, fontSize: 12.5, marginTop: 14 },
});

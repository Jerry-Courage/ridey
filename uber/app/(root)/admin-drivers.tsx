import { useAuth } from "@clerk/clerk-expo";
import { RideyIcon as Ionicons } from "@/components/RideyIcon";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  CalendarDays,
  CarFront,
  Check,
  ChevronRight,
  Clock3,
  Eye,
  FileCheck2,
  FileText,
  Mail,
  MapPin,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react-native";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Pressable,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import CustomButton from "@/components/CustomButton";
import GlassSurface from "@/components/GlassSurface";
import { RIDEY_COLORS } from "@/constants/theme";
import { authenticatedFetchAPI } from "@/lib/fetch";

type DriverApplication = {
  id: number;
  country_code: string;
  legal_first_name: string;
  legal_last_name: string;
  date_of_birth: string;
  address: string;
  license_number: string;
  license_expiry: string;
  vehicle_make: string;
  vehicle_model: string;
  vehicle_year: number;
  vehicle_color: string;
  license_plate: string;
  vehicle_seats: number;
  vehicle_type: "car" | "bike" | "keke";
  status: string;
  review_reason: string | null;
  email: string;
};
type DriverDocument = {
  id: number;
  application_id: number;
  document_type: string;
  original_file_name: string;
  status: string;
  upload_confirmed: boolean;
  expires_on: string | null;
  review_reason: string | null;
};

export default function AdminDrivers() {
  const { getToken } = useAuth();
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const text = dark ? "#F5F7F5" : "#151914";
  const muted = dark ? "#A7ADA8" : "#555E57";
  const [applications, setApplications] = useState<DriverApplication[]>([]);
  const [documents, setDocuments] = useState<DriverDocument[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [reasonAction, setReasonAction] = useState<"reject" | "needs_changes" | null>(null);
  const [reasonText, setReasonText] = useState("");

  const refresh = useCallback(async () => {
    setError("");
    try {
      const result = await authenticatedFetchAPI("/(api)/admin/driver-applications", getToken, {
        method: "GET",
      });
      setApplications(result.data ?? []);
      setDocuments(result.documents ?? []);
      if (!selectedId && result.data?.length) setSelectedId(result.data[0].id);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Admin access is unavailable. Check ADMIN_CLERK_USER_IDS.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [getToken, selectedId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const selected = applications.find((app) => app.id === selectedId) ?? applications[0];
  const applicationDocs = documents.filter((doc) => doc.application_id === selected?.id);
  const latestDocuments = new Map<string, DriverDocument>();
  for (const document of applicationDocs) {
    if (!latestDocuments.has(document.document_type))
      latestDocuments.set(document.document_type, document);
  }
  const requiredDocumentTypes = ["identity", "license", "registration"];
  const approvedRequiredCount = requiredDocumentTypes.filter((type) => {
    const document = latestDocuments.get(type);
    if (!document || document.status !== "approved" || !document.upload_confirmed) return false;
    const expiry = type === "license" ? selected?.license_expiry : document.expires_on;
    return (
      type === "identity" ||
      (!!expiry && String(expiry).slice(0, 10) >= new Date().toISOString().slice(0, 10))
    );
  }).length;
  const canApproveDriver = approvedRequiredCount === requiredDocumentTypes.length;
  const canReviewApplication = ["submitted", "in_review"].includes(selected?.status ?? "");
  const reviewDocuments = [...latestDocuments.values()].sort((a, b) => {
    const aIndex = requiredDocumentTypes.indexOf(a.document_type);
    const bIndex = requiredDocumentTypes.indexOf(b.document_type);
    return (aIndex < 0 ? 99 : aIndex) - (bIndex < 0 ? 99 : bIndex);
  });

  const reviewDocument = async (document: DriverDocument, action: "approve" | "reject") => {
    if (busyId) return;
    const reason = action === "reject" ? "Please upload a clearer or current document." : "";
    setBusyId(document.id);
    setError("");
    try {
      await authenticatedFetchAPI(`/(api)/admin/driver-documents/${document.id}`, getToken, {
        method: "PATCH",
        body: JSON.stringify({ action, reason }),
      });
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to review the document.");
    } finally {
      setBusyId(null);
    }
  };

  const openDocument = async (document: DriverDocument) => {
    try {
      const result = await authenticatedFetchAPI(
        `/(api)/admin/driver-documents/${document.id}/url`,
        getToken,
        { method: "GET" },
      );
      await Linking.openURL(result.data.url);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not open this private document.");
    }
  };

  const saveApplicationDecision = async (
    action: "approve" | "reject" | "needs_changes",
    reason: string,
  ) => {
    if (!selected || busyId) return;
    const applicationId = selected.id;
    setBusyId(applicationId);
    setError("");
    try {
      await authenticatedFetchAPI("/(api)/admin/driver-applications", getToken, {
        method: "POST",
        body: JSON.stringify({ applicationId, action, reason }),
      });
      setReasonAction(null);
      setReasonText("");
      await refresh();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Unable to save the application decision.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const reviewApplication = (action: "approve" | "reject" | "needs_changes") => {
    if (!selected || busyId) return;
    if (action === "approve") {
      void saveApplicationDecision(action, "");
      return;
    }
    setReasonText("");
    setReasonAction(action);
  };

  const panel = dark ? "rgba(255,255,255,0.045)" : "rgba(255,255,255,0.76)";
  const surface = dark ? "rgba(255,255,255,0.045)" : "#F6F7F4";
  const subtleBorder = dark ? "rgba(255,255,255,0.085)" : "#DDE1DB";
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: dark ? "#080B0A" : RIDEY_COLORS.light.background }}
      edges={["top"]}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void refresh();
            }}
            tintColor={RIDEY_COLORS.accent}
          />
        }
      >
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            style={[styles.backButton, { backgroundColor: panel, borderColor: subtleBorder }]}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <ArrowLeft size={18} color={text} strokeWidth={2.2} />
          </Pressable>
          <Text style={[styles.eyebrow, { color: dark ? RIDEY_COLORS.accent : "#1D7653" }]}>
            RIDEY OPERATIONS
          </Text>
          <Pressable
            onPress={() => router.push("/(root)/admin-fares")}
            style={[styles.fareButton, { backgroundColor: panel, borderColor: subtleBorder }]}
            accessibilityRole="button"
          >
            <FileCheck2 size={15} color={dark ? RIDEY_COLORS.accent : "#1D7653"} />
            <Text style={[styles.fareButtonText, { color: text }]}>Fare settings</Text>
            <ChevronRight size={15} color={muted} />
          </Pressable>
        </View>
        <Text style={[styles.title, { color: text }]}>Driver review</Text>
        <Text style={[styles.subtitle, { color: muted }]}>
          Check the application and verify each required document before approval.
        </Text>

        {loading ? (
          <ActivityIndicator color={RIDEY_COLORS.accent} style={{ marginTop: 28 }} />
        ) : null}
        {error ? (
          <View
            style={[
              styles.errorCard,
              {
                backgroundColor: dark ? "rgba(255,92,92,0.10)" : "#FFF0EF",
                borderColor: dark ? "rgba(255,92,92,0.22)" : "#F1D1CE",
              },
            ]}
          >
            <Ionicons name="alert-circle-outline" size={18} color={RIDEY_COLORS.danger} />
            <Text style={[styles.error, { flex: 1, marginTop: 0 }]}>{error}</Text>
          </View>
        ) : null}
        {!loading && !error && applications.length === 0 ? (
          <GlassSurface dark={dark} style={styles.empty}>
            <View
              style={[
                styles.emptyIcon,
                { backgroundColor: dark ? "rgba(50,168,117,0.13)" : "#E6F4EC" },
              ]}
            >
              <FileCheck2 size={23} color={dark ? RIDEY_COLORS.accent : "#1D7653"} />
            </View>
            <Text style={[styles.cardTitle, { color: text, marginTop: 13 }]}>
              You’re all caught up
            </Text>
            <Text style={[styles.cardText, { color: muted, marginTop: 6, textAlign: "center" }]}>
              New driver applications will appear here for review.
            </Text>
          </GlassSurface>
        ) : null}

        {applications.length > 0 ? (
          <View style={styles.queueSection}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={[styles.sectionTitle, { color: text }]}>Review queue</Text>
                <Text style={[styles.sectionSubtitle, { color: muted }]}>
                  Select an application to inspect
                </Text>
              </View>
              <View
                style={[
                  styles.queueCount,
                  { backgroundColor: dark ? "rgba(50,168,117,0.14)" : "#E6F4EC" },
                ]}
              >
                <Text
                  style={[styles.queueCountText, { color: dark ? RIDEY_COLORS.accent : "#1D7653" }]}
                >
                  {applications.length}
                </Text>
              </View>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.appTabs}
            >
              {applications.map((app) => {
                const active = selected?.id === app.id;
                return (
                  <Pressable
                    key={app.id}
                    onPress={() => setSelectedId(app.id)}
                    style={[
                      styles.appTab,
                      {
                        backgroundColor: active ? (dark ? "#25271F" : "#FFFFFF") : panel,
                        borderColor: active ? RIDEY_COLORS.accent : subtleBorder,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.appInitial,
                        { backgroundColor: active ? RIDEY_COLORS.accent : surface },
                      ]}
                    >
                      <Text style={[styles.appInitialText, { color: active ? "#171819" : text }]}>
                        {app.legal_first_name?.[0] ?? "D"}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.appTabTitle, { color: text }]} numberOfLines={1}>
                        {app.legal_first_name} {app.legal_last_name}
                      </Text>
                      <Text style={[styles.appTabStatus, { color: muted }]}>
                        {app.status.replaceAll("_", " ")}
                      </Text>
                    </View>
                    {active ? (
                      <ChevronRight size={15} color={dark ? RIDEY_COLORS.accent : "#1D7653"} />
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {selected ? (
          <View>
            <GlassSurface dark={dark} style={styles.applicantCard}>
              <View style={styles.applicantHeader}>
                <View style={[styles.applicantAvatar, { backgroundColor: RIDEY_COLORS.accent }]}>
                  <Text style={styles.applicantInitial}>
                    {selected.legal_first_name?.[0] ?? "D"}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.applicantName, { color: text }]}>
                    {selected.legal_first_name} {selected.legal_last_name}
                  </Text>
                  <View style={styles.emailRow}>
                    <Mail size={13} color={muted} />
                    <Text style={[styles.applicantEmail, { color: muted }]} numberOfLines={1}>
                      {selected.email}
                    </Text>
                  </View>
                </View>
                <StatusPill status={selected.status} />
              </View>

              <View style={[styles.infoGrid, { borderTopColor: subtleBorder }]}>
                <ReviewInfo
                  label="Date of birth"
                  value={
                    selected.date_of_birth
                      ? String(selected.date_of_birth).slice(0, 10)
                      : "Not provided"
                  }
                  icon={CalendarDays}
                  dark={dark}
                  text={text}
                  muted={muted}
                  surface={surface}
                />
                <ReviewInfo
                  label="Country"
                  value={selected.country_code || "—"}
                  icon={MapPin}
                  dark={dark}
                  text={text}
                  muted={muted}
                  surface={surface}
                />
              </View>
              <View style={[styles.addressRow, { backgroundColor: surface }]}>
                <MapPin size={16} color={muted} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.infoLabel, { color: muted }]}>Home address</Text>
                  <Text style={[styles.infoValue, { color: text }]}>
                    {selected.address || "Not provided"}
                  </Text>
                </View>
              </View>

              <View
                style={[
                  styles.vehicleCard,
                  { backgroundColor: surface, borderColor: subtleBorder },
                ]}
              >
                <View
                  style={[
                    styles.vehicleIcon,
                    { backgroundColor: dark ? "rgba(50,168,117,0.13)" : "#E6F4EC" },
                  ]}
                >
                  <CarFront size={19} color={dark ? RIDEY_COLORS.accent : "#1D7653"} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.vehicleName, { color: text }]}>
                    {selected.vehicle_year} {selected.vehicle_make} {selected.vehicle_model}
                  </Text>
                  <Text style={[styles.vehicleMeta, { color: muted }]}>
                    {selected.vehicle_type?.toUpperCase() ?? "CAR"} · {selected.vehicle_color} ·{" "}
                    {selected.vehicle_seats} seats
                  </Text>
                </View>
                <View
                  style={[
                    styles.platePill,
                    { backgroundColor: dark ? "rgba(255,255,255,0.07)" : "rgba(23,25,20,0.055)" },
                  ]}
                >
                  <Text style={[styles.plateText, { color: text }]}>{selected.license_plate}</Text>
                </View>
              </View>
              <View style={[styles.licenceRow, { borderTopColor: subtleBorder }]}>
                <FileText size={15} color={muted} />
                <Text style={[styles.licenceText, { color: muted }]}>
                  Licence {selected.license_number} · expires{" "}
                  {String(selected.license_expiry).slice(0, 10)}
                </Text>
              </View>
            </GlassSurface>

            <View style={styles.sectionHeader}>
              <View>
                <Text style={[styles.sectionTitle, { color: text }]}>Documents</Text>
                <Text style={[styles.sectionSubtitle, { color: muted }]}>
                  Review each file before approving the driver
                </Text>
              </View>
              <View
                style={[
                  styles.progressCount,
                  {
                    backgroundColor: canApproveDriver
                      ? "rgba(53,213,154,0.13)"
                      : dark
                        ? "rgba(50,168,117,0.13)"
                        : "#E6F4EC",
                  },
                ]}
              >
                {canApproveDriver ? (
                  <BadgeCheck size={14} color={RIDEY_COLORS.success} />
                ) : (
                  <FileCheck2 size={14} color={dark ? RIDEY_COLORS.accent : "#1D7653"} />
                )}
                <Text
                  style={[
                    styles.progressCountText,
                    {
                      color: canApproveDriver
                        ? RIDEY_COLORS.success
                        : dark
                          ? RIDEY_COLORS.accent
                          : "#1D7653",
                    },
                  ]}
                >
                  {approvedRequiredCount}/3
                </Text>
              </View>
            </View>
            {reviewDocuments.length ? (
              reviewDocuments.map((doc) => (
                <DocumentReviewCard
                  key={doc.id}
                  document={doc}
                  text={text}
                  muted={muted}
                  dark={dark}
                  surface={surface}
                  border={subtleBorder}
                  busy={busyId === doc.id}
                  open={() => void openDocument(doc)}
                  approve={() => void reviewDocument(doc, "approve")}
                  reject={() => void reviewDocument(doc, "reject")}
                />
              ))
            ) : (
              <View
                style={[styles.noDocuments, { backgroundColor: panel, borderColor: subtleBorder }]}
              >
                <FileText size={18} color={muted} />
                <Text style={[styles.noDocumentsText, { color: muted }]}>
                  No documents have been uploaded yet.
                </Text>
              </View>
            )}

            {canReviewApplication ? (
              <GlassSurface dark={dark} style={styles.decisionCard}>
                <View style={styles.decisionHeading}>
                  <ShieldCheck size={18} color={dark ? RIDEY_COLORS.accent : "#1D7653"} />
                  <Text style={[styles.decisionTitle, { color: text }]}>Application decision</Text>
                </View>
                <Text style={[styles.decisionHint, { color: muted }]}>
                  {canApproveDriver
                    ? "All required documents are approved. This driver can now be activated."
                    : `Approve ${3 - approvedRequiredCount} remaining required ${3 - approvedRequiredCount === 1 ? "document" : "documents"} before approving the driver.`}
                </Text>
                <CustomButton
                  title={busyId === selected.id ? "Approving…" : "Approve driver"}
                  onPress={() => void reviewApplication("approve")}
                  disabled={busyId !== null || !canApproveDriver}
                  className="mt-4"
                />
                <View style={styles.secondaryActions}>
                  <Pressable
                    onPress={() => void reviewApplication("needs_changes")}
                    disabled={busyId !== null}
                    style={[
                      styles.secondaryDecision,
                      { backgroundColor: surface, borderColor: subtleBorder },
                    ]}
                  >
                    <Text style={[styles.secondaryDecisionText, { color: text }]}>
                      Request changes
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void reviewApplication("reject")}
                    disabled={busyId !== null}
                    style={[styles.secondaryDecision, styles.rejectDecision]}
                  >
                    <Text style={[styles.secondaryDecisionText, { color: RIDEY_COLORS.danger }]}>
                      Reject
                    </Text>
                  </Pressable>
                </View>
              </GlassSurface>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
      <Modal
        visible={reasonAction !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setReasonAction(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View
            style={[
              styles.reasonDialog,
              { backgroundColor: dark ? "#181C19" : "#FFFFFF", borderColor: panel },
            ]}
          >
            <Text style={[styles.cardTitle, { color: text }]}>
              {reasonAction === "reject" ? "Reject application" : "Request changes"}
            </Text>
            <Text style={[styles.cardText, { color: muted, marginTop: 7 }]}>
              Explain what needs attention. The driver will see this reason.
            </Text>
            <TextInput
              autoFocus
              multiline
              maxLength={500}
              value={reasonText}
              onChangeText={setReasonText}
              placeholder="Write a clear reason (at least 5 characters)"
              placeholderTextColor={muted}
              textAlignVertical="top"
              style={[
                styles.reasonInput,
                {
                  color: text,
                  backgroundColor: dark ? "#20251F" : "#F5F5F1",
                  borderColor: dark ? "rgba(255,255,255,0.12)" : "#E5E5DF",
                },
              ]}
            />
            <View style={styles.reasonActions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setReasonAction(null)}
                style={[styles.reasonButton, { backgroundColor: panel }]}
              >
                <Text style={[styles.reasonButtonText, { color: text }]}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={reasonText.trim().length < 5 || busyId !== null}
                onPress={() => {
                  if (reasonAction) void saveApplicationDecision(reasonAction, reasonText.trim());
                }}
                style={[
                  styles.reasonButton,
                  {
                    backgroundColor:
                      reasonAction === "reject" ? RIDEY_COLORS.danger : RIDEY_COLORS.accent,
                    opacity: reasonText.trim().length < 5 || busyId !== null ? 0.55 : 1,
                  },
                ]}
              >
                <Text style={[styles.reasonButtonText, { color: "#171819" }]}>
                  {busyId !== null ? "Saving…" : "Submit"}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function StatusPill({ status }: { status: string }) {
  const normalized = status?.replaceAll("_", " ") || "pending";
  const good = normalized === "approved";
  const bad = normalized === "rejected";
  const color = good ? RIDEY_COLORS.success : bad ? RIDEY_COLORS.danger : "#D5AD39";
  return (
    <View style={[styles.statusPill, { backgroundColor: `${color}1A` }]}>
      <View style={[styles.statusDot, { backgroundColor: color }]} />
      <Text style={[styles.statusText, { color }]}>{normalized}</Text>
    </View>
  );
}

function ReviewInfo({
  label,
  value,
  icon: Icon,
  dark,
  text,
  muted,
  surface,
}: {
  label: string;
  value: string;
  icon: typeof CalendarDays;
  dark: boolean;
  text: string;
  muted: string;
  surface: string;
}) {
  return (
    <View style={[styles.infoCell, { backgroundColor: surface }]}>
      <View
        style={[styles.infoIcon, { backgroundColor: dark ? "rgba(50,168,117,0.12)" : "#E5F4EB" }]}
      >
        <Icon size={15} color={dark ? RIDEY_COLORS.accent : "#1D7653"} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.infoLabel, { color: muted }]}>{label}</Text>
        <Text style={[styles.infoValue, { color: text }]} numberOfLines={2}>
          {value}
        </Text>
      </View>
    </View>
  );
}

function DocumentReviewCard({
  document,
  text,
  muted,
  dark,
  surface,
  border,
  busy,
  open,
  approve,
  reject,
}: {
  document: DriverDocument;
  text: string;
  muted: string;
  dark: boolean;
  surface: string;
  border: string;
  busy: boolean;
  open: () => void;
  approve: () => void;
  reject: () => void;
}) {
  const label = document.document_type.replaceAll("_", " ");
  return (
    <View style={[styles.documentCard, { backgroundColor: surface, borderColor: border }]}>
      <View style={styles.documentTop}>
        <View
          style={[
            styles.documentIcon,
            { backgroundColor: dark ? "rgba(50,168,117,0.12)" : "#E5F4EB" },
          ]}
        >
          <FileText size={18} color={dark ? RIDEY_COLORS.accent : "#1D7653"} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.documentTitle, { color: text }]}>{label}</Text>
          <Text style={[styles.documentName, { color: muted }]} numberOfLines={1}>
            {document.original_file_name}
          </Text>
        </View>
        <StatusPill status={document.status} />
      </View>
      {document.review_reason ? (
        <Text style={styles.reviewReason}>{document.review_reason}</Text>
      ) : null}
      <View style={styles.documentActions}>
        <Pressable
          onPress={open}
          style={[styles.docAction, { borderColor: border }]}
          accessibilityRole="button"
        >
          <Eye size={15} color={text} />
          <Text style={[styles.docActionText, { color: text }]}>View</Text>
        </Pressable>
        <Pressable
          onPress={approve}
          disabled={busy}
          style={[styles.docAction, styles.docApprove, { opacity: busy ? 0.6 : 1 }]}
          accessibilityRole="button"
        >
          {busy ? (
            <ActivityIndicator size="small" color={RIDEY_COLORS.success} />
          ) : (
            <Check size={15} color={RIDEY_COLORS.success} />
          )}
          <Text style={[styles.docActionText, { color: RIDEY_COLORS.success }]}>Approve</Text>
        </Pressable>
        <Pressable
          onPress={reject}
          disabled={busy}
          style={[styles.docAction, styles.docReject, { opacity: busy ? 0.6 : 1 }]}
          accessibilityRole="button"
        >
          <X size={15} color={RIDEY_COLORS.danger} />
          <Text style={[styles.docActionText, { color: RIDEY_COLORS.danger }]}>Reject</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 38 },
  topBar: { alignItems: "center", flexDirection: "row", gap: 11, marginBottom: 13 },
  backButton: {
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  eyebrow: { flex: 1, fontSize: 9, fontWeight: "900", letterSpacing: 1.7 },
  fareButton: {
    alignItems: "center",
    borderRadius: 13,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  fareButtonText: { fontSize: 10, fontWeight: "800" },
  title: { fontSize: 29, fontWeight: "900", letterSpacing: -0.9, marginTop: 4 },
  subtitle: { fontSize: 13, lineHeight: 19, marginTop: 7, maxWidth: 360 },
  errorCard: {
    alignItems: "center",
    borderRadius: 15,
    borderWidth: 1,
    flexDirection: "row",
    gap: 9,
    marginTop: 17,
    padding: 13,
  },
  error: { color: "#C93C35", fontSize: 12, lineHeight: 17 },
  empty: { alignItems: "center", borderRadius: 24, marginTop: 24, padding: 25 },
  cardTitle: { fontSize: 16, fontWeight: "900" },
  cardText: { fontSize: 12, lineHeight: 17 },
  emptyIcon: {
    alignItems: "center",
    borderRadius: 18,
    height: 52,
    justifyContent: "center",
    width: 52,
  },
  queueSection: { marginTop: 28 },
  sectionHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 13,
    marginTop: 25,
  },
  sectionTitle: { fontSize: 18, fontWeight: "900", letterSpacing: -0.35 },
  sectionSubtitle: { fontSize: 11, lineHeight: 16, marginTop: 4 },
  queueCount: {
    alignItems: "center",
    borderRadius: 12,
    height: 34,
    justifyContent: "center",
    minWidth: 36,
    paddingHorizontal: 9,
  },
  queueCountText: { fontSize: 13, fontWeight: "900" },
  appTabs: { gap: 9, paddingBottom: 3 },
  appTab: {
    alignItems: "center",
    borderRadius: 17,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    minWidth: 200,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  appInitial: {
    alignItems: "center",
    borderRadius: 13,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  appInitialText: { fontSize: 15, fontWeight: "900" },
  appTabTitle: { fontSize: 12, fontWeight: "800" },
  appTabStatus: { fontSize: 10, marginTop: 4, textTransform: "capitalize" },
  applicantCard: { borderRadius: 24, marginTop: 19, padding: 17 },
  applicantHeader: { alignItems: "center", flexDirection: "row", gap: 11 },
  applicantAvatar: {
    alignItems: "center",
    borderRadius: 16,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  applicantInitial: { color: "#171819", fontSize: 18, fontWeight: "900" },
  applicantName: { fontSize: 16, fontWeight: "900", letterSpacing: -0.3 },
  emailRow: { alignItems: "center", flexDirection: "row", gap: 5, marginTop: 5 },
  applicantEmail: { flex: 1, fontSize: 11 },
  statusPill: {
    alignItems: "center",
    borderRadius: 30,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  statusDot: { borderRadius: 4, height: 6, width: 6 },
  statusText: { fontSize: 9, fontWeight: "800", textTransform: "capitalize" },
  infoGrid: { borderTopWidth: 1, flexDirection: "row", gap: 9, marginTop: 17, paddingTop: 14 },
  infoCell: {
    alignItems: "center",
    borderRadius: 15,
    flex: 1,
    flexDirection: "row",
    gap: 9,
    minHeight: 62,
    padding: 10,
  },
  infoIcon: {
    alignItems: "center",
    borderRadius: 11,
    height: 31,
    justifyContent: "center",
    width: 31,
  },
  infoLabel: { fontSize: 9, fontWeight: "700" },
  infoValue: { fontSize: 11, fontWeight: "800", marginTop: 4 },
  addressRow: {
    alignItems: "center",
    borderRadius: 14,
    flexDirection: "row",
    gap: 10,
    marginTop: 9,
    padding: 12,
  },
  vehicleCard: {
    alignItems: "center",
    borderColor: "transparent",
    borderRadius: 17,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
    padding: 12,
  },
  vehicleIcon: {
    alignItems: "center",
    borderRadius: 13,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  vehicleName: { fontSize: 12, fontWeight: "900" },
  vehicleMeta: { fontSize: 10, marginTop: 4, textTransform: "capitalize" },
  platePill: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6 },
  plateText: { fontSize: 9, fontWeight: "900", letterSpacing: 0.5 },
  licenceRow: {
    alignItems: "center",
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 8,
    marginTop: 13,
    paddingTop: 12,
  },
  licenceText: { flex: 1, fontSize: 10, lineHeight: 15 },
  progressCount: {
    alignItems: "center",
    borderRadius: 12,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  progressCountText: { fontSize: 11, fontWeight: "900" },
  documentCard: { borderRadius: 18, borderWidth: 1, marginTop: 10, padding: 13 },
  documentTop: { alignItems: "center", flexDirection: "row", gap: 10 },
  documentIcon: {
    alignItems: "center",
    borderRadius: 13,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  documentTitle: { fontSize: 12, fontWeight: "900", textTransform: "capitalize" },
  documentName: { fontSize: 10, marginTop: 4 },
  reviewReason: { color: RIDEY_COLORS.danger, fontSize: 10, lineHeight: 15, marginTop: 10 },
  documentActions: { flexDirection: "row", gap: 7, marginTop: 12 },
  docAction: {
    alignItems: "center",
    borderColor: "transparent",
    borderRadius: 11,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    gap: 5,
    justifyContent: "center",
    minHeight: 39,
  },
  docApprove: { backgroundColor: "rgba(53,213,154,0.10)" },
  docReject: { backgroundColor: "rgba(255,92,92,0.09)" },
  docActionText: { fontSize: 10, fontWeight: "800" },
  noDocuments: {
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    gap: 9,
    marginTop: 9,
    padding: 15,
  },
  noDocumentsText: { fontSize: 12 },
  decisionCard: { borderRadius: 22, marginTop: 21, padding: 16 },
  decisionHeading: { alignItems: "center", flexDirection: "row", gap: 8 },
  decisionTitle: { fontSize: 15, fontWeight: "900" },
  decisionHint: { fontSize: 11, lineHeight: 16, marginTop: 8 },
  secondaryActions: { flexDirection: "row", gap: 9, marginTop: 10 },
  secondaryDecision: {
    alignItems: "center",
    borderRadius: 13,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    minHeight: 43,
  },
  secondaryDecisionText: { fontSize: 11, fontWeight: "800" },
  rejectDecision: { backgroundColor: "rgba(255,92,92,0.08)", borderColor: "rgba(255,92,92,0.17)" },
  modalOverlay: {
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.58)",
    flex: 1,
    justifyContent: "center",
    padding: 22,
  },
  reasonDialog: {
    borderRadius: 25,
    borderWidth: 1,
    maxWidth: 460,
    padding: 20,
    width: "100%",
  },
  reasonInput: {
    borderRadius: 16,
    borderWidth: 1,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 18,
    minHeight: 120,
    padding: 14,
  },
  reasonActions: { flexDirection: "row", gap: 10, marginTop: 16 },
  reasonButton: {
    alignItems: "center",
    borderRadius: 15,
    flex: 1,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: 14,
  },
  reasonButtonText: { fontSize: 13, fontWeight: "800" },
});

import { useAuth } from "@clerk/clerk-expo";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { router } from "expo-router";
import {
  CarFront,
  ClipboardCheck,
  KeyRound,
  LogOut,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from "lucide-react-native";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import CustomButton from "@/components/CustomButton";
import GlassSurface from "@/components/GlassSurface";
import { RideyIcon as Ionicons } from "@/components/RideyIcon";
import RideyIconBadge from "@/components/RideyIconBadge";
import { RIDEY_COLORS } from "@/constants/theme";
import { authenticatedFetchAPI } from "@/lib/fetch";

type DriverDocumentType = "identity" | "license" | "registration" | "insurance" | "inspection";
type Application = {
  id: number;
  status: string;
  review_reason?: string | null;
  legal_first_name: string;
  legal_last_name: string;
  date_of_birth: string;
  country_code: string;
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
};
type AppDocument = {
  id: number;
  document_type: DriverDocumentType;
  original_file_name: string;
  status: string;
  upload_confirmed: boolean;
  expires_on?: string | null;
};
type ApplicationStep = "profile" | "vehicle" | "documents";

const applicationSteps: {
  id: ApplicationStep;
  label: string;
  title: string;
  hint: string;
  icon: string;
}[] = [
  {
    id: "profile",
    label: "You",
    title: "Let’s get to know you",
    hint: "Your identity details",
    icon: "person-outline",
  },
  {
    id: "vehicle",
    label: "Vehicle",
    title: "Tell us about your vehicle",
    hint: "Vehicle and licence",
    icon: "car-sport",
  },
  {
    id: "documents",
    label: "Verify",
    title: "A few documents, then you’re set",
    hint: "Securely reviewed by Ridey",
    icon: "shield-checkmark-outline",
  },
];

const documentRows: { type: DriverDocumentType; title: string; detail: string }[] = [
  { type: "identity", title: "Identity document", detail: "A government-issued photo ID" },
  { type: "license", title: "Driving licence", detail: "The licence you will drive with" },
  { type: "registration", title: "Vehicle registration", detail: "Registration for your vehicle" },
];

const documentIcons: Record<DriverDocumentType, LucideIcon> = {
  identity: UserRound,
  license: KeyRound,
  registration: CarFront,
  insurance: ShieldCheck,
  inspection: ClipboardCheck,
};

const initialForm = {
  countryCode: "GH",
  firstName: "",
  lastName: "",
  dateOfBirth: "",
  address: "",
  licenseNumber: "",
  licenseExpiry: "",
  vehicleMake: "",
  vehicleType: "car" as "car" | "bike" | "keke",
  vehicleModel: "",
  vehicleYear: String(new Date().getFullYear()),
  vehicleColor: "",
  licensePlate: "",
  vehicleSeats: "4",
};

export default function DriverApplication() {
  const { getToken, signOut } = useAuth();
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const [form, setForm] = useState(initialForm);
  const [application, setApplication] = useState<Application | null>(null);
  const [documents, setDocuments] = useState<AppDocument[]>([]);
  const [documentExpiries, setDocumentExpiries] = useState<Record<string, string>>({});
  const [step, setStep] = useState<ApplicationStep>("profile");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<{
    title: string;
    message: string;
    tone: "success" | "info";
  } | null>(null);
  const [uploadingType, setUploadingType] = useState<DriverDocumentType | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const text = dark ? "#F4F7FC" : "#0E1628";
  const muted = dark ? "#A3A8B1" : "#525761";
  const surface = dark ? "rgba(255,255,255,0.045)" : "rgba(255,255,255,0.72)";
  const border = dark ? "rgba(255,255,255,0.12)" : "rgba(19,21,26,0.10)";

  const loadApplication = useCallback(async () => {
    try {
      const result = await authenticatedFetchAPI("/(api)/driver/application", getToken, {
        method: "GET",
      });
      if (result.data) {
        const app = result.data as Application;
        setApplication(app);
        setForm({
          countryCode: app.country_code ?? "GH",
          firstName: app.legal_first_name ?? "",
          lastName: app.legal_last_name ?? "",
          dateOfBirth: String(app.date_of_birth ?? "").slice(0, 10),
          address: app.address ?? "",
          licenseNumber: app.license_number ?? "",
          licenseExpiry: String(app.license_expiry ?? "").slice(0, 10),
          vehicleMake: app.vehicle_make ?? "",
          vehicleType: app.vehicle_type ?? "car",
          vehicleModel: app.vehicle_model ?? "",
          vehicleYear: String(app.vehicle_year ?? ""),
          vehicleColor: app.vehicle_color ?? "",
          licensePlate: app.license_plate ?? "",
          vehicleSeats: String(app.vehicle_seats ?? 4),
        });
        setDocuments(result.documents ?? []);
        const expiries: Record<string, string> = {};
        for (const doc of result.documents ?? [])
          if (doc.expires_on && !expiries[doc.document_type])
            expiries[doc.document_type] = String(doc.expires_on).slice(0, 10);
        setDocumentExpiries(expiries);
        setStep(
          app.status === "draft" || app.status === "needs_changes" || app.status === "rejected"
            ? "profile"
            : "documents",
        );
      }
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not load your driver application.",
      );
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    void loadApplication();
  }, [loadApplication]);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setError("");
    try {
      if (application?.status === "approved") {
        await authenticatedFetchAPI("/(api)/driver/availability", getToken, {
          method: "PATCH",
          body: JSON.stringify({ online: false }),
        });
      }
      await signOut();
      router.replace("/(auth)/sign-in");
    } catch {
      setError("Could not sign out right now. Please try again.");
      setSigningOut(false);
    }
  };

  const saveApplication = async () => {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      const result = await authenticatedFetchAPI("/(api)/driver/application", getToken, {
        method: "POST",
        body: JSON.stringify({
          ...form,
          vehicleYear: Number(form.vehicleYear),
          vehicleSeats: Number(form.vehicleSeats),
        }),
      });
      setApplication(
        (current) =>
          ({ ...(current ?? ({} as Application)), ...result.data, ...form }) as Application,
      );
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save your driver details.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const continueFromProfile = () => {
    const required = [
      form.firstName,
      form.lastName,
      form.dateOfBirth,
      form.address,
      form.countryCode,
    ];
    if (required.some((value) => !value.trim())) {
      setError("Add your name, date of birth, country, and address to continue.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.dateOfBirth)) {
      setError("Enter your date of birth in YYYY-MM-DD format.");
      return;
    }
    setError("");
    setStep("vehicle");
  };

  const uploadDocument = async (type: DriverDocumentType, renewal = false) => {
    if (busy) return;
    setError("");
    setNotice(null);
    if (type === "registration") {
      const expiry = documentExpiries.registration?.trim();
      if (
        !expiry ||
        !/^\d{4}-\d{2}-\d{2}$/.test(expiry) ||
        expiry < new Date().toISOString().slice(0, 10)
      ) {
        setError("Add the registration expiry date first, using YYYY-MM-DD.");
        return;
      }
    }
    const selection = await DocumentPicker.getDocumentAsync({
      type: ["image/jpeg", "image/png", "application/pdf"],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (selection.canceled) return;
    const asset = selection.assets[0];
    if (!asset.size || asset.size > 15_000_000) {
      setError("This file is over 15 MB. Choose a smaller PDF or photo.");
      return;
    }
    if (!renewal) {
      const saved = await saveApplication();
      if (!saved) return;
    }

    setBusy(true);
    setError("");
    setUploadingType(type);
    setUploadProgress(0);
    try {
      if (renewal && type === "license") {
        await authenticatedFetchAPI("/(api)/driver/license-renewal", getToken, {
          method: "POST",
          body: JSON.stringify({
            licenseNumber: form.licenseNumber,
            licenseExpiry: form.licenseExpiry,
          }),
        });
      }
      const signed = await authenticatedFetchAPI("/(api)/driver/documents/upload-url", getToken, {
        method: "POST",
        body: JSON.stringify({
          documentType: type,
          fileName: asset.name,
          contentType: asset.mimeType,
          fileSize: asset.size,
          expiresOn: documentExpiries[type] || null,
        }),
      });
      const uploadTask = FileSystem.createUploadTask(
        signed.data.uploadUrl,
        asset.uri,
        {
          httpMethod: "PUT",
          uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
          headers: signed.data.headers,
        },
        (progress) => {
          if (progress.totalBytesExpectedToSend > 0) {
            setUploadProgress(
              Math.min(
                100,
                Math.round((progress.totalBytesSent / progress.totalBytesExpectedToSend) * 100),
              ),
            );
          }
        },
      );
      const upload = await uploadTask.uploadAsync();
      if (!upload || upload.status < 200 || upload.status >= 300)
        throw new Error("The private file upload did not complete. Try again.");
      await authenticatedFetchAPI("/(api)/driver/documents/complete", getToken, {
        method: "POST",
        body: JSON.stringify({ documentId: signed.data.documentId }),
      });
      setDocuments((current) => [
        {
          id: signed.data.documentId,
          document_type: type,
          original_file_name: asset.name,
          status: "pending",
          upload_confirmed: true,
          expires_on: documentExpiries[type] || null,
        },
        ...current.filter((item) => item.document_type !== type),
      ]);
      // Quick AI look at photos so the driver can fix a blurry or wrong picture before review.
      const check = asset.mimeType?.startsWith("image/")
        ? await authenticatedFetchAPI("/(api)/driver/documents/check", getToken, {
            method: "POST",
            body: JSON.stringify({ documentId: signed.data.documentId }),
          }).catch(() => null)
        : null;
      const issues: string[] =
        check?.data?.checked && !check.data.ok && Array.isArray(check.data.issues)
          ? check.data.issues
          : [];
      setNotice(
        issues.length
          ? {
              title: "Saved, but please check this photo",
              message: `${issues.join(" ")} You can upload a clearer one now, or keep it and a reviewer will look.`,
              tone: "info",
            }
          : {
              title: "Document saved",
              message:
                "Your file is stored securely. Add the remaining documents when you’re ready.",
              tone: "success",
            },
      );
      if (!renewal) setStep("documents");
      else await loadApplication();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not upload this document.");
    } finally {
      setBusy(false);
      setUploadingType(null);
      setUploadProgress(null);
    }
  };

  const submitApplication = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice(null);
    try {
      const result = await authenticatedFetchAPI("/(api)/driver/application/submit", getToken, {
        method: "POST",
        body: "{}",
      });
      setApplication((current) => (current ? { ...current, ...result.data } : current));
      setNotice({
        title: "Application submitted",
        message:
          "Your documents are with our review team. We’ll let you know when there’s an update.",
        tone: "success",
      });
      await loadApplication();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not submit your application.");
    } finally {
      setBusy(false);
    }
  };

  const editable =
    !application || ["draft", "needs_changes", "rejected"].includes(application.status);
  const latestDocuments = new Map<DriverDocumentType, AppDocument>();
  for (const doc of documents)
    if (!latestDocuments.has(doc.document_type)) latestDocuments.set(doc.document_type, doc);
  const completeDocs = new Set(
    [...latestDocuments.values()]
      .filter(
        (doc) =>
          doc.upload_confirmed &&
          doc.status !== "rejected" &&
          (doc.document_type !== "registration" ||
            (!!doc.expires_on &&
              String(doc.expires_on).slice(0, 10) >= new Date().toISOString().slice(0, 10))),
      )
      .map((doc) => doc.document_type),
  );
  const activeStepIndex = applicationSteps.findIndex((item) => item.id === step);

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: dark ? "#070A12" : RIDEY_COLORS.light.background }}
      edges={["top"]}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        // Android draws edge-to-edge (SDK 54), so the window no longer resizes for the keyboard.
        behavior="padding"
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.topBar}>
            <Pressable
              onPress={() => router.replace("/(root)/driver-dashboard")}
              style={styles.back}
              accessibilityRole="button"
              accessibilityLabel="Back to driver dashboard"
            >
              <Ionicons name="arrow-back" size={19} color={text} />
              <Text style={[styles.backText, { color: text }]}>Back</Text>
            </Pressable>
            <Pressable
              onPress={() => void handleSignOut()}
              disabled={signingOut}
              style={[styles.signOutButton, { backgroundColor: surface, borderColor: border }]}
              accessibilityRole="button"
              accessibilityLabel="Sign out"
            >
              {signingOut ? (
                <ActivityIndicator size="small" color={muted} />
              ) : (
                <LogOut size={16} color={text} />
              )}
              <Text style={[styles.signOutText, { color: text }]}>
                {signingOut ? "Signing out" : "Sign out"}
              </Text>
            </Pressable>
          </View>
          <Text style={[styles.eyebrow, { color: dark ? RIDEY_COLORS.accent : "#1D56D6" }]}>
            YOUR DRIVER JOURNEY
          </Text>
          <Text style={[styles.title, { color: text }]}>Drive with Ridey.</Text>
          <Text style={[styles.subtitle, { color: muted }]}>
            A few quick steps to get verified. We’ll guide you as you go.
          </Text>
          {notice ? (
            <InlineFeedback
              title={notice.title}
              message={notice.message}
              tone={notice.tone}
              dark={dark}
            />
          ) : null}
          {error ? (
            <InlineFeedback title="Needs attention" message={error} tone="error" dark={dark} />
          ) : null}
          {!loading && (!application || editable) && step !== "documents" ? (
            <DriverJourneyArt dark={dark} step={step} />
          ) : null}

          {loading ? (
            <ActivityIndicator color={RIDEY_COLORS.accent} style={{ marginTop: 28 }} />
          ) : null}
          {!loading && application && !editable ? (
            <GlassSurface dark={dark} style={styles.statusCard}>
              <View style={styles.statusHeader}>
                <View style={styles.statusIcon}>
                  <Ionicons
                    name={application.status === "approved" ? "checkmark-circle" : "time-outline"}
                    size={23}
                    color="#171819"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: text }]}>
                    {application.status === "approved"
                      ? "Driver account approved"
                      : "Application under review"}
                  </Text>
                  <Text style={[styles.cardDetail, { color: muted }]}>
                    {application.status === "approved"
                      ? "You can finish your driver setup and go online."
                      : `Status: ${application.status.replaceAll("_", " ")}`}
                  </Text>
                </View>
              </View>
              {application.review_reason ? (
                <Text style={[styles.reason, { color: RIDEY_COLORS.danger }]}>
                  {application.review_reason}
                </Text>
              ) : null}
              {application.status === "approved" ? (
                <CustomButton
                  title="Open driver mode"
                  onPress={() => router.replace("/(root)/driver-dashboard")}
                  className="mt-5"
                />
              ) : null}
              {application.status === "approved" ? (
                <GlassSurface dark={dark} style={[styles.formCard, { marginTop: 18 }]}>
                  <Text style={[styles.cardTitle, { color: text }]}>
                    Keep your documents current
                  </Text>
                  <Text style={[styles.cardDetail, { color: muted }]}>
                    Renewing a document pauses ride requests until Ridey reviews the replacement.
                  </Text>
                  <Field
                    label="Driving licence number"
                    value={form.licenseNumber}
                    onChange={(value) => setForm((old) => ({ ...old, licenseNumber: value }))}
                    dark={dark}
                  />
                  <Field
                    label="Licence expiry (YYYY-MM-DD)"
                    placeholder="YYYY-MM-DD"
                    value={form.licenseExpiry}
                    onChange={(value) => setForm((old) => ({ ...old, licenseExpiry: value }))}
                    dark={dark}
                  />
                  {documentRows.map((row) => {
                    const doc = documents.find((item) => item.document_type === row.type);
                    return (
                      <View key={row.type}>
                        {row.type === "registration" ? (
                          <Field
                            label={`${row.title} expiry (YYYY-MM-DD)`}
                            placeholder="YYYY-MM-DD"
                            value={
                              documentExpiries[row.type] ??
                              String(doc?.expires_on ?? "").slice(0, 10)
                            }
                            onChange={(value) =>
                              setDocumentExpiries((current) => ({ ...current, [row.type]: value }))
                            }
                            dark={dark}
                          />
                        ) : null}
                        <Pressable
                          onPress={() => void uploadDocument(row.type, true)}
                          style={[
                            styles.documentRow,
                            { backgroundColor: surface, borderColor: border },
                          ]}
                        >
                          <View
                            style={[
                              styles.documentIcon,
                              {
                                backgroundColor:
                                  doc?.status === "approved"
                                    ? "rgba(53,213,154,0.14)"
                                    : "rgba(43,108,240,0.15)",
                              },
                            ]}
                          >
                            <Ionicons
                              name={
                                doc?.status === "approved" ? "checkmark" : "document-text-outline"
                              }
                              size={19}
                              color={
                                doc?.status === "approved"
                                  ? RIDEY_COLORS.success
                                  : RIDEY_COLORS.warning
                              }
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.docTitle, { color: text }]}>{row.title}</Text>
                            <Text style={[styles.docDetail, { color: muted }]} numberOfLines={1}>
                              {doc
                                ? `${doc.status.replaceAll("_", " ")} · ${doc.original_file_name}`
                                : "Tap to upload current document"}
                            </Text>
                          </View>
                          <Ionicons name="cloud-upload-outline" size={19} color={muted} />
                        </Pressable>
                      </View>
                    );
                  })}
                </GlassSurface>
              ) : null}
              <CustomButton
                title="Return to driver dashboard"
                bgVariant="outline"
                onPress={() => router.replace("/(root)/driver-dashboard")}
                className="mt-3"
              />
            </GlassSurface>
          ) : null}

          {!loading && editable ? (
            <>
              <View style={styles.progressWrap}>
                <View style={styles.progressHeader}>
                  <Text style={[styles.progressTitle, { color: text }]}>
                    STEP {activeStepIndex + 1} OF 3
                  </Text>
                  <Text style={[styles.progressHint, { color: muted }]}>
                    {applicationSteps[activeStepIndex]?.hint}
                  </Text>
                </View>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${((activeStepIndex + 1) / 3) * 100}%` },
                    ]}
                  />
                </View>
                <View style={styles.stepLabels}>
                  {applicationSteps.map((item, index) => {
                    const done = index < activeStepIndex;
                    const active = index === activeStepIndex;
                    return (
                      <Pressable
                        key={item.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          if (done) setStep(item.id);
                        }}
                        style={styles.stepLabel}
                      >
                        <View
                          style={[
                            styles.stepDot,
                            {
                              backgroundColor: active || done ? RIDEY_COLORS.accent : surface,
                              borderColor: active || done ? RIDEY_COLORS.accent : border,
                            },
                          ]}
                        >
                          <Ionicons
                            name={done ? "checkmark" : item.icon}
                            size={14}
                            color={active || done ? "#171819" : muted}
                          />
                        </View>
                        <Text style={[styles.stepText, { color: active ? text : muted }]}>
                          {item.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              {application?.review_reason ? (
                <Text style={[styles.reason, { color: RIDEY_COLORS.danger }]}>
                  {application.review_reason}
                </Text>
              ) : null}
              {step === "profile" ? (
                <GlassSurface dark={dark} style={styles.formCard}>
                  <Text style={[styles.cardTitle, { color: text }]}>
                    {applicationSteps[0].title}
                  </Text>
                  <Text style={[styles.cardDetail, { color: muted }]}>
                    Use the same details shown on your identity documents.
                  </Text>
                  <View style={styles.row}>
                    <Field
                      label="First name"
                      value={form.firstName}
                      onChange={(value) => setForm((old) => ({ ...old, firstName: value }))}
                      dark={dark}
                    />
                    <Field
                      label="Last name"
                      value={form.lastName}
                      onChange={(value) => setForm((old) => ({ ...old, lastName: value }))}
                      dark={dark}
                    />
                  </View>
                  <Field
                    label="Date of birth (YYYY-MM-DD)"
                    placeholder="1990-05-21"
                    value={form.dateOfBirth}
                    onChange={(value) => setForm((old) => ({ ...old, dateOfBirth: value }))}
                    dark={dark}
                  />
                  <Field
                    label="Country code"
                    placeholder="GH"
                    value={form.countryCode}
                    onChange={(value) =>
                      setForm((old) => ({ ...old, countryCode: value.toUpperCase().slice(0, 2) }))
                    }
                    dark={dark}
                  />
                  <Field
                    label="Home address"
                    value={form.address}
                    onChange={(value) => setForm((old) => ({ ...old, address: value }))}
                    dark={dark}
                  />
                  <View style={styles.tipRow}>
                    <Ionicons
                      name="shield-checkmark-outline"
                      size={17}
                      color={dark ? RIDEY_COLORS.accent : "#1D56D6"}
                    />
                    <Text style={[styles.tipText, { color: muted }]}>
                      Your information is only shared with Ridey’s verification team.
                    </Text>
                  </View>
                  <CustomButton
                    title="Continue to vehicle"
                    onPress={continueFromProfile}
                    className="mt-4"
                    IconRight={() => <Ionicons name="arrow-forward" size={18} color="#171819" />}
                  />
                </GlassSurface>
              ) : step === "vehicle" ? (
                <GlassSurface dark={dark} style={styles.formCard}>
                  <Text style={[styles.cardTitle, { color: text }]}>
                    {applicationSteps[1].title}
                  </Text>
                  <Text style={[styles.cardDetail, { color: muted }]}>
                    Choose your service type, then add the vehicle you’ll use for Ridey trips.
                  </Text>
                  <Text style={[styles.fieldLabel, { color: text }]}>Vehicle class</Text>
                  <View style={styles.row}>
                    {(["car", "bike", "keke"] as const).map((vehicleType) => {
                      const active = form.vehicleType === vehicleType;
                      return (
                        <Pressable
                          key={vehicleType}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: active }}
                          onPress={() =>
                            setForm((old) => ({
                              ...old,
                              vehicleType,
                              vehicleSeats:
                                vehicleType === "bike" ? "1" : vehicleType === "keke" ? "3" : "4",
                            }))
                          }
                          style={[
                            styles.vehicleTypeOption,
                            {
                              backgroundColor: active
                                ? dark
                                  ? "rgba(43,108,240,0.18)"
                                  : "#DCE5FA"
                                : surface,
                              borderColor: active
                                ? dark
                                  ? RIDEY_COLORS.accent
                                  : "#1A4FC4"
                                : border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: active ? (dark ? RIDEY_COLORS.accent : "#173F9A") : muted,
                              fontFamily: "Jakarta-Bold",
                              textTransform: "capitalize",
                              fontSize: 12,
                            }}
                          >
                            {vehicleType}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <View style={styles.row}>
                    <Field
                      label="Driving licence number"
                      value={form.licenseNumber}
                      onChange={(value) => setForm((old) => ({ ...old, licenseNumber: value }))}
                      dark={dark}
                    />
                    <Field
                      label="Licence expiry"
                      placeholder="YYYY-MM-DD"
                      value={form.licenseExpiry}
                      onChange={(value) => setForm((old) => ({ ...old, licenseExpiry: value }))}
                      dark={dark}
                    />
                  </View>
                  <View style={styles.row}>
                    <Field
                      label="Make"
                      placeholder="Toyota"
                      value={form.vehicleMake}
                      onChange={(value) => setForm((old) => ({ ...old, vehicleMake: value }))}
                      dark={dark}
                    />
                    <Field
                      label="Model"
                      placeholder="Corolla"
                      value={form.vehicleModel}
                      onChange={(value) => setForm((old) => ({ ...old, vehicleModel: value }))}
                      dark={dark}
                    />
                  </View>
                  <View style={styles.row}>
                    <Field
                      label="Year"
                      keyboardType="number-pad"
                      value={form.vehicleYear}
                      onChange={(value) => setForm((old) => ({ ...old, vehicleYear: value }))}
                      dark={dark}
                    />
                    <Field
                      label="Colour"
                      value={form.vehicleColor}
                      onChange={(value) => setForm((old) => ({ ...old, vehicleColor: value }))}
                      dark={dark}
                    />
                  </View>
                  <View style={styles.row}>
                    <Field
                      label="Plate number"
                      value={form.licensePlate}
                      onChange={(value) =>
                        setForm((old) => ({ ...old, licensePlate: value.toUpperCase() }))
                      }
                      dark={dark}
                    />
                    <Field
                      label="Seats"
                      keyboardType="number-pad"
                      value={form.vehicleSeats}
                      onChange={(value) => setForm((old) => ({ ...old, vehicleSeats: value }))}
                      dark={dark}
                    />
                  </View>
                  <CustomButton
                    title={busy ? "Saving your details…" : "Save and continue"}
                    disabled={busy}
                    onPress={async () => {
                      if (await saveApplication()) setStep("documents");
                    }}
                    className="mt-4"
                    IconRight={() => <Ionicons name="arrow-forward" size={18} color="#171819" />}
                  />
                  <Pressable onPress={() => setStep("profile")} style={styles.backToDetails}>
                    <Text style={[styles.backLink, { color: muted }]}>
                      Back to personal details
                    </Text>
                  </Pressable>
                </GlassSurface>
              ) : (
                <GlassSurface dark={dark} style={styles.formCard}>
                  <View style={styles.docsHeader}>
                    <View
                      style={[
                        styles.docsHeaderIcon,
                        { backgroundColor: dark ? "rgba(43,108,240,0.15)" : "#D8E3FD" },
                      ]}
                    >
                      <Ionicons
                        name="shield-checkmark-outline"
                        size={21}
                        color={dark ? RIDEY_COLORS.accent : "#1D56D6"}
                      />
                    </View>
                    <View style={styles.docsHeaderCopy}>
                      <Text style={[styles.cardTitle, { color: text }]}>Verification kit</Text>
                      <Text style={[styles.cardDetail, { color: muted, marginTop: 3 }]}>
                        Three files · reviewed privately
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.docsCountChip,
                        {
                          backgroundColor: dark ? "rgba(43,108,240,0.13)" : "#D8E3FD",
                          borderColor: dark ? "rgba(43,108,240,0.22)" : "#AABBE0",
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.docsCount,
                          { color: dark ? RIDEY_COLORS.accent : "#1D56D6" },
                        ]}
                      >
                        {completeDocs.size}/{documentRows.length}
                      </Text>
                    </View>
                  </View>
                  <View
                    accessibilityLabel={`${completeDocs.size} of ${documentRows.length} documents uploaded`}
                    style={styles.docsMeter}
                  >
                    {documentRows.map((row) => (
                      <View
                        key={row.type}
                        style={[
                          styles.docsMeterSegment,
                          {
                            backgroundColor: completeDocs.has(row.type)
                              ? RIDEY_COLORS.accent
                              : dark
                                ? "rgba(255,255,255,0.11)"
                                : "rgba(19,21,26,0.09)",
                          },
                        ]}
                      />
                    ))}
                  </View>
                  <Text style={[styles.docsHint, { color: muted }]}>
                    Upload your ID, driving licence and vehicle registration. Any order is fine.
                  </Text>
                  {documentRows.map((row) => {
                    const doc = latestDocuments.get(row.type);
                    const hasExpiry = row.type === "registration";
                    const isUploading = uploadingType === row.type;
                    const isReady = completeDocs.has(row.type);
                    const isRejected = doc?.status === "rejected";
                    return (
                      <View
                        key={row.type}
                        style={[
                          styles.documentGroup,
                          {
                            backgroundColor: dark
                              ? "rgba(255,255,255,0.026)"
                              : "rgba(250,250,247,0.86)",
                            borderColor: dark ? "rgba(255,255,255,0.075)" : "rgba(25,27,32,0.075)",
                          },
                        ]}
                      >
                        <Pressable
                          disabled={busy}
                          onPress={() => void uploadDocument(row.type)}
                          accessibilityRole="button"
                          accessibilityLabel={`${isReady ? "Replace" : "Upload"} ${row.title}`}
                          accessibilityHint="Choose a PDF, JPG, or PNG file under 15 megabytes"
                          style={({ pressed }) => [
                            styles.documentRow,
                            { opacity: busy ? 0.55 : pressed ? 0.82 : 1 },
                          ]}
                        >
                          <RideyIconBadge
                            icon={documentIcons[row.type]}
                            dark={dark}
                            size={42}
                            iconSize={19}
                            tone={completeDocs.has(row.type) ? "success" : "brand"}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.docTitle, { color: text }]}>{row.title}</Text>
                            <Text style={[styles.docDetail, { color: muted }]} numberOfLines={1}>
                              {isReady ? doc?.original_file_name : row.detail}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.uploadAction,
                              {
                                backgroundColor: isReady
                                  ? dark
                                    ? "rgba(53,213,154,0.10)"
                                    : "#E1EAFE"
                                  : dark
                                    ? "rgba(255,255,255,0.055)"
                                    : "#E9ECF2",
                              },
                            ]}
                          >
                            {isUploading ? (
                              <ActivityIndicator size="small" color={RIDEY_COLORS.accent} />
                            ) : (
                              <Ionicons
                                name={isReady ? "checkmark" : "cloud-upload-outline"}
                                size={15}
                                color={isReady ? RIDEY_COLORS.success : muted}
                              />
                            )}
                            <Text
                              style={[
                                styles.uploadActionText,
                                { color: isReady ? RIDEY_COLORS.success : muted },
                              ]}
                            >
                              {isUploading
                                ? "Uploading"
                                : isReady
                                  ? "Added"
                                  : isRejected
                                    ? "Replace"
                                    : "Add file"}
                            </Text>
                          </View>
                        </Pressable>
                        {isUploading ? (
                          <View style={styles.uploadProgressWrap}>
                            <View
                              style={[
                                styles.uploadProgressTrack,
                                {
                                  backgroundColor: dark
                                    ? "rgba(255,255,255,0.10)"
                                    : "rgba(19,21,26,0.08)",
                                },
                              ]}
                            >
                              <View
                                style={[
                                  styles.uploadProgressFill,
                                  { width: `${uploadProgress ?? 0}%` },
                                ]}
                              />
                            </View>
                            <Text style={[styles.uploadProgressText, { color: muted }]}>
                              {uploadProgress === null
                                ? "Preparing secure upload…"
                                : `${uploadProgress}% uploaded`}
                            </Text>
                          </View>
                        ) : null}
                        {hasExpiry ? (
                          <View
                            style={[
                              styles.expiryRow,
                              {
                                borderTopColor: dark
                                  ? "rgba(255,255,255,0.065)"
                                  : "rgba(25,27,32,0.065)",
                              },
                            ]}
                          >
                            <Ionicons name="calendar-outline" size={15} color={muted} />
                            <Field
                              label="Valid until"
                              placeholder="YYYY-MM-DD"
                              value={
                                documentExpiries[row.type] ??
                                String(doc?.expires_on ?? "").slice(0, 10)
                              }
                              onChange={(value) =>
                                setDocumentExpiries((current) => ({
                                  ...current,
                                  [row.type]: value,
                                }))
                              }
                              dark={dark}
                              compact
                            />
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                  <Text style={[styles.finePrint, { color: muted }]}>
                    PDF or photo · under 15 MB. Make sure every name and date is readable.
                  </Text>
                  <CustomButton
                    title={
                      busy
                        ? "Please wait…"
                        : completeDocs.size === documentRows.length
                          ? "Submit for review"
                          : `Add ${documentRows.length - completeDocs.size} more ${documentRows.length - completeDocs.size === 1 ? "document" : "documents"}`
                    }
                    disabled={busy || completeDocs.size < documentRows.length}
                    onPress={() => void submitApplication()}
                    className="mt-4"
                    IconRight={() => <Ionicons name="arrow-forward" size={18} color="#171819" />}
                  />
                  <Pressable onPress={() => setStep("vehicle")} style={styles.backToDetails}>
                    <Text style={[styles.backLink, { color: muted }]}>Back to vehicle details</Text>
                  </Pressable>
                </GlassSurface>
              )}
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({
  label,
  value,
  onChange,
  dark,
  placeholder,
  keyboardType,
  compact = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  dark: boolean;
  placeholder?: string;
  keyboardType?: "default" | "number-pad";
  compact?: boolean;
}) {
  const text = dark ? "#F4F7FC" : "#171819";
  return (
    <View style={[styles.field, compact && styles.compactField]}>
      <Text
        style={[
          styles.fieldLabel,
          compact && styles.compactFieldLabel,
          { color: dark ? "#C0C3CA" : "#515660" },
        ]}
      >
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder ?? label}
        placeholderTextColor={dark ? "#717784" : "#5E646F"}
        keyboardType={keyboardType ?? "default"}
        autoCapitalize="words"
        style={[
          styles.input,
          compact && styles.compactInput,
          {
            backgroundColor: dark ? "rgba(255,255,255,0.055)" : "rgba(242,244,247,0.92)",
            borderColor: dark ? "rgba(255,255,255,0.10)" : "rgba(22,24,28,0.08)",
            color: text,
          },
        ]}
      />
    </View>
  );
}

function InlineFeedback({
  title,
  message,
  tone,
  dark,
}: {
  title: string;
  message: string;
  tone: "success" | "info" | "error";
  dark: boolean;
}) {
  const color =
    tone === "success"
      ? RIDEY_COLORS.success
      : tone === "error"
        ? RIDEY_COLORS.danger
        : RIDEY_COLORS.accent;
  const icon =
    tone === "success"
      ? "checkmark-circle"
      : tone === "error"
        ? "alert-circle"
        : "information-circle";
  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.inlineFeedback,
        {
          backgroundColor: dark ? "rgba(255,255,255,0.055)" : "rgba(255,255,255,0.84)",
          borderColor: dark ? "rgba(255,255,255,0.10)" : "rgba(19,21,26,0.08)",
        },
      ]}
    >
      <View style={[styles.inlineFeedbackIcon, { backgroundColor: `${color}20` }]}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.inlineFeedbackTitle, { color: dark ? "#F4F7FC" : "#171819" }]}>
          {title}
        </Text>
        <Text style={[styles.inlineFeedbackMessage, { color: dark ? "#A3A8B1" : "#525761" }]}>
          {message}
        </Text>
      </View>
    </View>
  );
}

function DriverJourneyArt({ dark, step }: { dark: boolean; step: ApplicationStep }) {
  const float = useRef(new Animated.Value(0)).current;
  const stepArt = applicationSteps.find((item) => item.id === step) ?? applicationSteps[0];

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(float, { toValue: -5, duration: 1300, useNativeDriver: true }),
        Animated.timing(float, { toValue: 0, duration: 1300, useNativeDriver: true }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [float]);

  const ink = dark ? "#F4F7FC" : "#0E1628";
  const quiet = dark ? "#A3A8B1" : "#525761";
  const tile = dark ? "#1B2233" : "#FFFFFF";
  const stroke = dark ? "rgba(255,255,255,0.12)" : "rgba(29,33,41,0.10)";

  return (
    <View accessibilityLabel={`Illustration: ${stepArt.title}`} style={styles.artwork}>
      <View
        style={[
          styles.artGlow,
          { backgroundColor: dark ? "rgba(43,108,240,0.10)" : "rgba(43,108,240,0.17)" },
        ]}
      />
      <View
        style={[
          styles.artRoad,
          { backgroundColor: dark ? "rgba(255,255,255,0.055)" : "rgba(255,255,255,0.75)" },
        ]}
      >
        <View
          style={[
            styles.roadDash,
            { backgroundColor: dark ? "rgba(43,108,240,0.50)" : "rgba(177,142,38,0.55)" },
          ]}
        />
      </View>
      <View
        style={[
          styles.artSmallCard,
          styles.artSmallLeft,
          { backgroundColor: tile, borderColor: stroke },
        ]}
      >
        <Ionicons name="checkmark-circle" size={17} color={RIDEY_COLORS.success} />
        <View style={[styles.artLine, { backgroundColor: stroke, width: 32 }]} />
        <View style={[styles.artLine, { backgroundColor: stroke, width: 22 }]} />
      </View>
      <Animated.View
        style={[
          styles.artMainBadge,
          { backgroundColor: RIDEY_COLORS.accent, transform: [{ translateY: float }] },
        ]}
      >
        <Ionicons name={stepArt.icon} size={35} color="#171819" />
      </Animated.View>
      <View
        style={[
          styles.artSmallCard,
          styles.artSmallRight,
          { backgroundColor: tile, borderColor: stroke },
        ]}
      >
        <View
          style={[
            styles.artShield,
            { backgroundColor: dark ? "rgba(43,108,240,0.15)" : "#DCE6FD" },
          ]}
        >
          <Ionicons
            name="shield-checkmark-outline"
            size={20}
            color={dark ? RIDEY_COLORS.accent : "#1D56D6"}
          />
        </View>
        <Text style={[styles.artMicro, { color: ink }]}>RIDEY</Text>
        <View style={[styles.artLine, { backgroundColor: stroke, width: 36 }]} />
      </View>
      <View style={[styles.artSpark, styles.artSparkOne]}>
        <Ionicons name="sparkles" size={14} color={RIDEY_COLORS.accent} />
      </View>
      <View style={[styles.artSpark, styles.artSparkTwo]}>
        <Ionicons name="sparkles" size={10} color={quiet} />
      </View>
      <Text style={[styles.artCaption, { color: quiet }]}>{stepArt.hint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 34 },
  topBar: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 23,
  },
  back: { alignItems: "center", flexDirection: "row", gap: 7, paddingVertical: 8 },
  signOutButton: {
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 7,
    minHeight: 38,
    paddingHorizontal: 11,
  },
  signOutText: { fontSize: 11, fontWeight: "700" },
  backText: { fontSize: 13, fontWeight: "700" },
  eyebrow: { fontSize: 10, fontWeight: "900", letterSpacing: 2, marginBottom: 8 },
  title: { fontSize: 28, fontWeight: "900", letterSpacing: -0.8, lineHeight: 33, maxWidth: 340 },
  subtitle: { fontSize: 13, lineHeight: 19, marginTop: 8, maxWidth: 350 },
  artwork: {
    alignItems: "center",
    height: 180,
    justifyContent: "center",
    marginBottom: 12,
    marginTop: 12,
    overflow: "hidden",
    position: "relative",
  },
  artGlow: { borderRadius: 90, height: 150, position: "absolute", width: 270 },
  artRoad: {
    alignItems: "center",
    borderRadius: 30,
    bottom: 29,
    height: 42,
    justifyContent: "center",
    position: "absolute",
    transform: [{ rotate: "-4deg" }],
    width: "88%",
  },
  roadDash: { borderRadius: 3, height: 3, width: 94 },
  artSmallCard: {
    alignItems: "center",
    borderRadius: 17,
    borderWidth: 1,
    gap: 5,
    height: 68,
    justifyContent: "center",
    position: "absolute",
    top: 28,
    width: 76,
  },
  artSmallLeft: { left: "13%", transform: [{ rotate: "-9deg" }] },
  artSmallRight: { right: "13%", transform: [{ rotate: "9deg" }] },
  artMainBadge: {
    alignItems: "center",
    borderColor: "rgba(255,255,255,0.7)",
    borderRadius: 29,
    borderWidth: 4,
    elevation: 7,
    height: 82,
    justifyContent: "center",
    shadowColor: "#1D56D6",
    shadowOffset: { height: 6, width: 0 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    width: 82,
  },
  artShield: {
    alignItems: "center",
    borderRadius: 11,
    height: 31,
    justifyContent: "center",
    width: 35,
  },
  artMicro: { fontSize: 7, fontWeight: "900", letterSpacing: 1.1 },
  artLine: { borderRadius: 3, height: 3 },
  artSpark: { alignItems: "center", justifyContent: "center", position: "absolute" },
  artSparkOne: { left: "34%", top: 20 },
  artSparkTwo: { right: "34%", bottom: 55 },
  artCaption: {
    bottom: 2,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.2,
    position: "absolute",
  },
  progressWrap: { marginBottom: 17, marginTop: 10 },
  progressHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 9,
  },
  progressTitle: { fontSize: 9, fontWeight: "900", letterSpacing: 1.2 },
  progressHint: { fontSize: 10, fontWeight: "600" },
  progressTrack: {
    backgroundColor: "rgba(118,125,138,0.17)",
    borderRadius: 5,
    height: 5,
    overflow: "hidden",
  },
  progressFill: { backgroundColor: RIDEY_COLORS.accent, borderRadius: 5, height: 5 },
  stepLabels: { flexDirection: "row", justifyContent: "space-between", marginTop: 10 },
  stepLabel: { alignItems: "center", flexDirection: "row", gap: 6, minWidth: 70 },
  stepDot: {
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    height: 24,
    justifyContent: "center",
    width: 24,
  },
  stepText: { fontSize: 10, fontWeight: "800" },
  formCard: { borderRadius: 24, padding: 16, marginTop: 4 },
  statusCard: { borderRadius: 24, padding: 18, marginTop: 28 },
  statusHeader: { alignItems: "center", flexDirection: "row", gap: 12 },
  statusIcon: {
    alignItems: "center",
    backgroundColor: RIDEY_COLORS.accent,
    borderRadius: 16,
    height: 45,
    justifyContent: "center",
    width: 45,
  },
  cardTitle: { fontSize: 16, fontWeight: "900" },
  cardDetail: { fontSize: 11, lineHeight: 16, marginTop: 5 },
  tipRow: { alignItems: "center", flexDirection: "row", gap: 8, marginTop: 16 },
  tipText: { flex: 1, fontSize: 10, lineHeight: 15 },
  reason: { fontSize: 12, lineHeight: 18, marginTop: 14 },
  row: { flexDirection: "row", gap: 10 },
  vehicleTypeOption: {
    alignItems: "center",
    borderRadius: 13,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    minHeight: 42,
  },
  field: { flex: 1, marginTop: 14 },
  fieldLabel: { fontSize: 11, fontWeight: "700", marginBottom: 7 },
  input: { borderRadius: 14, borderWidth: 1, fontSize: 13, minHeight: 47, paddingHorizontal: 12 },
  compactField: { marginTop: 0 },
  compactFieldLabel: { fontSize: 9, marginBottom: 5 },
  compactInput: { borderRadius: 12, fontSize: 12, minHeight: 41, paddingHorizontal: 11 },
  sectionLabel: { fontSize: 9, fontWeight: "900", letterSpacing: 1.6, marginTop: 20 },
  documentRow: {
    alignItems: "center",
    borderRadius: 17,
    borderWidth: 1,
    flexDirection: "row",
    gap: 11,
    marginTop: 11,
    minHeight: 62,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  documentIcon: {
    alignItems: "center",
    borderRadius: 13,
    height: 39,
    justifyContent: "center",
    width: 39,
  },
  docTitle: { fontSize: 12, fontWeight: "800" },
  docDetail: { fontSize: 10, marginTop: 4 },
  uploadProgressWrap: { paddingHorizontal: 13, paddingBottom: 10 },
  uploadProgressTrack: { borderRadius: 4, height: 4, overflow: "hidden" },
  uploadProgressFill: { backgroundColor: RIDEY_COLORS.accent, borderRadius: 4, height: 4 },
  uploadProgressText: { fontSize: 9, fontWeight: "600", marginTop: 6 },
  inlineFeedback: {
    alignItems: "flex-start",
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
    padding: 12,
  },
  inlineFeedbackIcon: {
    alignItems: "center",
    borderRadius: 12,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  inlineFeedbackTitle: { fontSize: 12, fontWeight: "800" },
  inlineFeedbackMessage: { fontSize: 10, lineHeight: 15, marginTop: 3 },
  docsHeader: { alignItems: "center", flexDirection: "row", gap: 11 },
  docsHeaderIcon: {
    alignItems: "center",
    borderRadius: 15,
    height: 43,
    justifyContent: "center",
    width: 43,
  },
  docsHeaderCopy: { flex: 1 },
  docsCountChip: {
    alignItems: "center",
    borderRadius: 13,
    borderWidth: 1,
    minWidth: 50,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  docsCount: { fontSize: 12, fontWeight: "900" },
  docsMeter: { flexDirection: "row", gap: 5, marginTop: 17 },
  docsMeterSegment: { borderRadius: 3, flex: 1, height: 4 },
  docsHint: { fontSize: 10, lineHeight: 15, marginTop: 9 },
  documentGroup: { borderRadius: 19, borderWidth: 1, marginTop: 11, overflow: "hidden" },
  uploadAction: {
    alignItems: "center",
    borderRadius: 11,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  uploadActionText: { fontSize: 9, fontWeight: "800" },
  expiryRow: {
    alignItems: "center",
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 8,
    paddingBottom: 9,
    paddingHorizontal: 12,
    paddingTop: 7,
  },
  finePrint: { fontSize: 10, lineHeight: 15, marginTop: 12 },
  error: { fontSize: 12, lineHeight: 18, marginTop: 12 },
  backToDetails: { alignItems: "center", paddingVertical: 13 },
  backLink: { fontSize: 12, fontWeight: "700" },
});

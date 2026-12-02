import { REQUIRED_DRIVER_DOCUMENTS, isDocumentExpired } from "@/lib/server/document-expiry";

export type ApplicationStatus =
  | "draft"
  | "submitted"
  | "in_review"
  | "needs_changes"
  | "approved"
  | "rejected"
  | "suspended";

export type DriverDocumentType =
  | "identity"
  | "license"
  | "registration"
  | "insurance"
  | "inspection";

export type DriverApplication = {
  id: number;
  country_code: string;
  legal_first_name: string;
  legal_last_name: string;
  date_of_birth: string | null;
  address: string | null;
  license_number: string;
  license_expiry: string | null;
  vehicle_make: string;
  vehicle_model: string;
  vehicle_year: number;
  vehicle_color: string;
  license_plate: string;
  vehicle_seats: number;
  vehicle_type: "car" | "bike" | "keke" | null;
  status: ApplicationStatus;
  review_reason: string | null;
  submitted_at: string | null;
  created_at: string | null;
  account_name: string | null;
  email: string;
};

export type DriverDocument = {
  id: number;
  application_id: number;
  document_type: DriverDocumentType;
  original_file_name: string;
  content_type?: string | null;
  file_size_bytes?: number | null;
  status: "pending" | "approved" | "rejected" | "expired";
  upload_confirmed: boolean;
  expires_on: string | null;
  review_reason: string | null;
  uploaded_at?: string | null;
  reviewed_at?: string | null;
};

/** What the reviewer should see for one slot in the document checklist. */
export type DocumentState =
  | "missing"
  | "uploading"
  | "pending"
  | "verified"
  | "rejected"
  | "expired"
  | "missing_expiry";

export type ChecklistItem = {
  type: DriverDocumentType;
  required: boolean;
  document: DriverDocument | null;
  state: DocumentState;
  /** Licence expiry comes from the application; other documents carry their own. */
  expiry: string | null;
};

export type QueueFilter = "review" | "needs_changes" | "approved" | "rejected";

export const QUEUE_FILTERS: { id: QueueFilter; label: string; statuses: ApplicationStatus[] }[] = [
  { id: "review", label: "To review", statuses: ["submitted", "in_review"] },
  { id: "needs_changes", label: "Changes requested", statuses: ["needs_changes"] },
  { id: "approved", label: "Approved", statuses: ["approved"] },
  { id: "rejected", label: "Rejected", statuses: ["rejected", "suspended"] },
];

export const DOCUMENT_LABELS: Record<DriverDocumentType, string> = {
  identity: "Identity document",
  license: "Driver's licence",
  registration: "Vehicle registration",
  insurance: "Insurance",
  inspection: "Inspection certificate",
};

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  draft: "Draft",
  submitted: "New",
  in_review: "In review",
  needs_changes: "Changes requested",
  approved: "Approved",
  rejected: "Rejected",
  suspended: "Suspended",
};

export const REJECT_DOCUMENT_REASONS = [
  "The photo is blurry or hard to read.",
  "The document has expired.",
  "The details don't match the application.",
  "This is the wrong type of document.",
  "Part of the document is cut off or covered.",
];

export const REQUEST_CHANGES_REASONS = [
  "Please re-upload clearer photos of your documents.",
  "Your vehicle details don't match your registration.",
  "Your name doesn't match your identity document.",
  "Please upload a licence that hasn't expired.",
];

export const REJECT_APPLICATION_REASONS = [
  "The applicant doesn't meet Ridey's driver requirements.",
  "The vehicle isn't eligible for Ridey trips.",
  "We couldn't verify the applicant's identity.",
];

export const SUSPEND_REASONS = [
  "Safety concerns reported by riders.",
  "Documents have expired and need renewing.",
  "Repeated breaches of Ridey's driver guidelines.",
];

export const MIN_REASON_LENGTH = 5;

const REQUIRED = REQUIRED_DRIVER_DOCUMENTS as readonly string[];
const OPTIONAL_TYPES: DriverDocumentType[] = ["insurance", "inspection"];

export function todayIso(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

export function isoDate(value: unknown): string | null {
  if (value == null || value === "") return null;
  return String(value).slice(0, 10);
}

export function canDecide(status: ApplicationStatus | string | undefined) {
  return status === "submitted" || status === "in_review";
}

export function filterForStatus(status: ApplicationStatus): QueueFilter {
  return QUEUE_FILTERS.find((filter) => filter.statuses.includes(status))?.id ?? "review";
}

/** The API returns newest uploads first per type, so the first one seen per type is current. */
export function latestDocumentsByType(documents: DriverDocument[], applicationId: number) {
  const latest = new Map<DriverDocumentType, DriverDocument>();
  for (const document of documents) {
    if (document.application_id !== applicationId) continue;
    if (!latest.has(document.document_type)) latest.set(document.document_type, document);
  }
  return latest;
}

export function documentState(
  document: DriverDocument | null | undefined,
  type: DriverDocumentType,
  expiry: string | null,
  today = todayIso(),
): DocumentState {
  if (!document) return "missing";
  if (!document.upload_confirmed) return "uploading";
  if (document.status === "rejected") return "rejected";
  if (document.status === "expired") return "expired";
  if (type !== "identity" && expiry && isDocumentExpired(expiry, today)) return "expired";
  if (document.status === "approved") {
    // Matches the server rule: an approved non-identity document still needs an expiry date.
    if (type !== "identity" && REQUIRED.includes(type) && !expiry) return "missing_expiry";
    return "verified";
  }
  return "pending";
}

export function reviewChecklist(
  application: DriverApplication,
  documents: DriverDocument[],
  today = todayIso(),
): ChecklistItem[] {
  const latest = latestDocumentsByType(documents, application.id);
  const types: DriverDocumentType[] = [
    ...(REQUIRED as DriverDocumentType[]),
    ...OPTIONAL_TYPES.filter((type) => latest.has(type)),
  ];
  return types.map((type) => {
    const document = latest.get(type) ?? null;
    const expiry =
      type === "license" ? isoDate(application.license_expiry) : isoDate(document?.expires_on);
    return {
      type,
      required: REQUIRED.includes(type),
      document,
      state: documentState(document, type, expiry, today),
      expiry,
    };
  });
}

export function verificationProgress(checklist: ChecklistItem[]) {
  const required = checklist.filter((item) => item.required);
  const verified = required.filter((item) => item.state === "verified").length;
  const blocked = required.filter((item) =>
    ["missing", "uploading", "rejected", "expired", "missing_expiry"].includes(item.state),
  ).length;
  return {
    verified,
    total: required.length,
    remaining: required.length - verified,
    /** Required documents the admin cannot verify without the driver doing something. */
    blocked,
    ready: verified === required.length,
  };
}

export function matchesSearch(application: DriverApplication, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [
    application.legal_first_name,
    application.legal_last_name,
    `${application.legal_first_name} ${application.legal_last_name}`,
    application.email,
    application.license_plate,
    application.vehicle_make,
    application.vehicle_model,
  ]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(needle));
}

/** Next application still waiting for a decision, wrapping around the queue. */
export function nextReviewableId(applications: DriverApplication[], currentId: number) {
  const pending = applications.filter((app) => canDecide(app.status) && app.id !== currentId);
  if (!pending.length) return null;
  const index = applications.findIndex((app) => app.id === currentId);
  const after = applications
    .slice(index + 1)
    .find((app) => canDecide(app.status) && app.id !== currentId);
  return (after ?? pending[0]).id;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Formats a YYYY-MM-DD (or ISO) value without shifting it through the device time zone. */
export function formatDate(value: unknown) {
  const date = isoDate(value);
  if (!date) return "Not provided";
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) return date;
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

export function formatRelative(value: unknown, now = new Date()) {
  if (value == null || value === "") return "";
  const then = new Date(String(value));
  if (Number.isNaN(then.getTime())) return "";
  const seconds = Math.max(0, Math.round((now.getTime() - then.getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(then.toISOString());
}

export function ageFrom(dateOfBirth: unknown, today = todayIso()) {
  const dob = isoDate(dateOfBirth);
  if (!dob) return null;
  const [y, m, d] = dob.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  if (!y || !m || !d) return null;
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}

/** Days until a YYYY-MM-DD date; negative once it has passed. */
export function daysUntil(value: unknown, today = todayIso()) {
  const date = isoDate(value);
  if (!date) return null;
  const ms = Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`);
  return Number.isNaN(ms) ? null : Math.round(ms / 86_400_000);
}

export function initials(first?: string | null, last?: string | null) {
  const value = `${first?.trim()?.[0] ?? ""}${last?.trim()?.[0] ?? ""}`.toUpperCase();
  return value || "D";
}

export function fullName(
  application: Pick<DriverApplication, "legal_first_name" | "legal_last_name">,
) {
  return (
    `${application.legal_first_name ?? ""} ${application.legal_last_name ?? ""}`.trim() || "Driver"
  );
}

export function vehicleSummary(application: DriverApplication) {
  return [application.vehicle_year, application.vehicle_make, application.vehicle_model]
    .filter(Boolean)
    .join(" ");
}

export function vehicleTypeLabel(type: DriverApplication["vehicle_type"]) {
  if (type === "bike") return "Motorbike";
  if (type === "keke") return "Keke";
  return "Car";
}

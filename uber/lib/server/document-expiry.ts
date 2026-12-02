export function isDocumentExpired(value: unknown, today = new Date().toISOString().slice(0, 10)) {
  if (value == null || value === "") return false;
  return String(value).slice(0, 10) < today;
}

export const REQUIRED_DRIVER_DOCUMENTS = [
  "identity",
  "license",
  "registration",
] as const;

type DriverDocumentReviewState = Record<string, any>;

export function getRequiredDriverDocumentIssue(
  documents: DriverDocumentReviewState[],
  today = new Date().toISOString().slice(0, 10),
) {
  const latest = new Map<string, DriverDocumentReviewState>();
  // Callers query newest uploads first. Keep even unconfirmed uploads so they cannot
  // accidentally fall back to an older approved document while a replacement is pending.
  for (const document of documents)
    if (!latest.has(document.document_type)) latest.set(document.document_type, document);
  return (
    REQUIRED_DRIVER_DOCUMENTS.find((type) => {
      const document = latest.get(type);
      if (!document || document.status !== "approved" || document.upload_confirmed !== true)
        return true;
      const expiry = type === "license" ? document.license_expiry : document.expires_on;
      if (type !== "identity" && (expiry == null || expiry === "")) return true;
      return isDocumentExpired(expiry, today);
    }) ?? null
  );
}

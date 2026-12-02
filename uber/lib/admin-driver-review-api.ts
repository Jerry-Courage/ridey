import { authenticatedFetchAPI } from "@/lib/fetch";

import type { DriverApplication, DriverDocument } from "@/lib/admin-driver-review";

type GetToken = () => Promise<string | null>;

export type ReviewQueue = { applications: DriverApplication[]; documents: DriverDocument[] };

export async function fetchReviewQueue(getToken: GetToken): Promise<ReviewQueue> {
  const result = await authenticatedFetchAPI("/(api)/admin/driver-applications", getToken, {
    method: "GET",
  });
  return { applications: result.data ?? [], documents: result.documents ?? [] };
}

export async function reviewDocument(
  getToken: GetToken,
  documentId: number,
  action: "approve" | "reject",
  reason = "",
) {
  return authenticatedFetchAPI(`/(api)/admin/driver-documents/${documentId}`, getToken, {
    method: "PATCH",
    body: JSON.stringify({ action, reason }),
  });
}

export async function decideApplication(
  getToken: GetToken,
  applicationId: number,
  action: "approve" | "reject" | "needs_changes" | "suspend",
  reason = "",
) {
  return authenticatedFetchAPI("/(api)/admin/driver-applications", getToken, {
    method: "POST",
    body: JSON.stringify({ applicationId, action, reason }),
  });
}

export async function documentViewUrl(getToken: GetToken, documentId: number): Promise<string> {
  const result = await authenticatedFetchAPI(
    `/(api)/admin/driver-documents/${documentId}/url`,
    getToken,
    { method: "GET" },
  );
  return result.data.url;
}

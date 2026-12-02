export type DriverApplicationReviewAction = "approve" | "reject" | "needs_changes" | "suspend";

const reviewableStatuses = new Set(["submitted", "in_review"]);

export function isDriverApplicationSelfReview(
  reviewerClerkId: unknown,
  applicantClerkId: unknown,
): boolean {
  return (
    typeof reviewerClerkId === "string" &&
    reviewerClerkId.length > 0 &&
    typeof applicantClerkId === "string" &&
    applicantClerkId.length > 0 &&
    reviewerClerkId === applicantClerkId
  );
}

export function canReviewDriverApplication(status: unknown, action: unknown): boolean {
  if (action === "suspend") return status === "approved";
  return (
    (action === "approve" || action === "reject" || action === "needs_changes") &&
    typeof status === "string" &&
    reviewableStatuses.has(status)
  );
}

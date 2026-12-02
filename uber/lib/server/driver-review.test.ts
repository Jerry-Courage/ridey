import { canReviewDriverApplication, isDriverApplicationSelfReview } from "./driver-review";

describe("driver application review transitions", () => {
  it("prevents an applicant from reviewing their own application", () => {
    expect(isDriverApplicationSelfReview("user_admin", "user_admin")).toBe(true);
    expect(isDriverApplicationSelfReview("user_admin", "user_driver")).toBe(false);
    expect(isDriverApplicationSelfReview("", "user_driver")).toBe(false);
  });

  it.each(["submitted", "in_review"])("allows review of %s applications", (status) => {
    expect(canReviewDriverApplication(status, "approve")).toBe(true);
    expect(canReviewDriverApplication(status, "reject")).toBe(true);
    expect(canReviewDriverApplication(status, "needs_changes")).toBe(true);
  });

  it("only allows suspension for an approved driver", () => {
    expect(canReviewDriverApplication("approved", "suspend")).toBe(true);
    expect(canReviewDriverApplication("submitted", "suspend")).toBe(false);
  });

  it.each(["draft", "needs_changes", "rejected", "suspended", "approved"])(
    "does not allow approval from %s",
    (status) => {
      expect(canReviewDriverApplication(status, "approve")).toBe(false);
    },
  );

  it("rejects unknown actions and statuses", () => {
    expect(canReviewDriverApplication("submitted", "go_online")).toBe(false);
    expect(canReviewDriverApplication(undefined, "approve")).toBe(false);
  });
});

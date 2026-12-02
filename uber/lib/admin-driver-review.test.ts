import {
  ageFrom,
  daysUntil,
  documentState,
  formatDate,
  formatRelative,
  matchesSearch,
  nextReviewableId,
  reviewChecklist,
  verificationProgress,
  type DriverApplication,
  type DriverDocument,
} from "./admin-driver-review";

const TODAY = "2026-12-02";

const application = (overrides: Partial<DriverApplication> = {}): DriverApplication => ({
  id: 1,
  country_code: "GH",
  legal_first_name: "Ama",
  legal_last_name: "Owusu",
  date_of_birth: "1994-12-03",
  address: "12 Ring Road, Accra",
  license_number: "DL-123",
  license_expiry: "2028-01-01",
  vehicle_make: "Toyota",
  vehicle_model: "Corolla",
  vehicle_year: 2019,
  vehicle_color: "Silver",
  license_plate: "GR 1234-21",
  vehicle_seats: 4,
  vehicle_type: "car",
  status: "submitted",
  review_reason: null,
  submitted_at: "2026-12-01T10:00:00Z",
  created_at: "2026-12-01T09:00:00Z",
  account_name: "Ama",
  email: "ama@example.com",
  ...overrides,
});

const doc = (overrides: Partial<DriverDocument>): DriverDocument => ({
  id: Math.floor(Math.random() * 100000),
  application_id: 1,
  document_type: "identity",
  original_file_name: "file.jpg",
  status: "pending",
  upload_confirmed: true,
  expires_on: null,
  review_reason: null,
  ...overrides,
});

describe("documentState", () => {
  it("covers every reviewer-facing state", () => {
    expect(documentState(null, "identity", null, TODAY)).toBe("missing");
    expect(documentState(doc({ upload_confirmed: false }), "identity", null, TODAY)).toBe(
      "uploading",
    );
    expect(documentState(doc({ status: "rejected" }), "identity", null, TODAY)).toBe("rejected");
    expect(documentState(doc({}), "registration", "2026-12-01", TODAY)).toBe("expired");
    expect(documentState(doc({ status: "approved" }), "registration", null, TODAY)).toBe(
      "missing_expiry",
    );
    expect(documentState(doc({ status: "approved" }), "identity", null, TODAY)).toBe("verified");
    expect(documentState(doc({}), "license", "2027-01-01", TODAY)).toBe("pending");
  });
});

describe("reviewChecklist", () => {
  it("always lists required documents, uses the newest upload, and adds optional uploads", () => {
    const documents = [
      doc({ id: 3, document_type: "license", status: "approved" }),
      doc({ id: 2, document_type: "license", status: "rejected" }),
      doc({ id: 4, document_type: "insurance", expires_on: "2027-05-01" }),
      doc({ id: 9, application_id: 2, document_type: "identity", status: "approved" }),
    ];
    const checklist = reviewChecklist(application(), documents, TODAY);
    expect(checklist.map((item) => item.type)).toEqual([
      "identity",
      "license",
      "registration",
      "insurance",
    ]);
    expect(checklist[0].state).toBe("missing");
    expect(checklist[1].document?.id).toBe(3);
    expect(checklist[1].state).toBe("verified");
    expect(checklist[1].expiry).toBe("2028-01-01");
    expect(checklist[3].required).toBe(false);
  });

  it("is ready only when every required document is verified", () => {
    const documents = [
      doc({ document_type: "identity", status: "approved" }),
      doc({ document_type: "license", status: "approved" }),
      doc({ document_type: "registration", status: "approved", expires_on: "2027-03-01" }),
      doc({ document_type: "inspection" }),
    ];
    const progress = verificationProgress(reviewChecklist(application(), documents, TODAY));
    expect(progress).toMatchObject({ verified: 3, total: 3, remaining: 0, ready: true });

    const notReady = verificationProgress(
      reviewChecklist(application(), documents.slice(0, 2), TODAY),
    );
    expect(notReady).toMatchObject({ verified: 2, remaining: 1, blocked: 1, ready: false });
  });
});

describe("queue helpers", () => {
  it("finds the next application still awaiting a decision", () => {
    const apps = [
      application({ id: 1 }),
      application({ id: 2, status: "approved" }),
      application({ id: 3, status: "in_review" }),
    ];
    expect(nextReviewableId(apps, 1)).toBe(3);
    expect(nextReviewableId(apps, 3)).toBe(1);
    expect(nextReviewableId([application({ id: 1 })], 1)).toBeNull();
  });

  it("searches names, email and plate", () => {
    expect(matchesSearch(application(), "ama owu")).toBe(true);
    expect(matchesSearch(application(), "1234")).toBe(true);
    expect(matchesSearch(application(), "kofi")).toBe(false);
  });
});

describe("formatting", () => {
  it("formats dates without time-zone drift", () => {
    expect(formatDate("2028-01-01T00:00:00.000Z")).toBe("1 Jan 2028");
    expect(formatDate(null)).toBe("Not provided");
  });

  it("computes age, days remaining and relative time", () => {
    expect(ageFrom("1994-12-03", TODAY)).toBe(31);
    expect(ageFrom("1994-12-02", TODAY)).toBe(32);
    expect(daysUntil("2026-12-12", TODAY)).toBe(10);
    expect(daysUntil("2026-11-30", TODAY)).toBe(-2);
    const now = new Date("2026-12-02T12:00:00Z");
    expect(formatRelative("2026-12-02T11:30:00Z", now)).toBe("30m ago");
    expect(formatRelative("2026-11-30T12:00:00Z", now)).toBe("2d ago");
  });
});

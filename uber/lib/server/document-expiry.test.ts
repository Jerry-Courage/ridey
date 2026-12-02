import { getRequiredDriverDocumentIssue, isDocumentExpired } from "./document-expiry";

const approvedDocuments = [
  { document_type: "identity", status: "approved", upload_confirmed: true },
  {
    document_type: "license",
    status: "approved",
    upload_confirmed: true,
    license_expiry: "2027-01-01",
  },
  {
    document_type: "registration",
    status: "approved",
    upload_confirmed: true,
    expires_on: "2027-01-01",
  },
  {
    document_type: "insurance",
    status: "approved",
    upload_confirmed: true,
    expires_on: "2027-01-01",
  },
  {
    document_type: "inspection",
    status: "approved",
    upload_confirmed: true,
    expires_on: "2027-01-01",
  },
];

describe("driver document eligibility", () => {
  it("keeps a document valid through its expiry date", () => {
    expect(isDocumentExpired("2026-11-24", "2026-11-24")).toBe(false);
    expect(isDocumentExpired("2026-11-23", "2026-11-24")).toBe(true);
  });

  it("accepts the complete latest approved document set", () => {
    expect(getRequiredDriverDocumentIssue(approvedDocuments, "2026-11-24")).toBeNull();
  });

  it("requires every approved document to have a confirmed private upload", () => {
    const documents = approvedDocuments.map((doc) =>
      doc.document_type === "identity" ? { ...doc, upload_confirmed: false } : doc,
    );
    expect(getRequiredDriverDocumentIssue(documents, "2026-11-24")).toBe("identity");
  });

  it("blocks when the newest replacement is unconfirmed instead of falling back to an older approval", () => {
    const documents = [
      { ...approvedDocuments[1], status: "pending", upload_confirmed: false },
      ...approvedDocuments,
    ];
    expect(getRequiredDriverDocumentIssue(documents, "2026-11-24")).toBe("license");
  });

  it("does not require legacy insurance or roadworthiness uploads", () => {
    const documents = approvedDocuments.map((doc) =>
      doc.document_type === "insurance" ? { ...doc, expires_on: null } : doc,
    );
    expect(getRequiredDriverDocumentIssue(documents, "2026-11-24")).toBeNull();
  });

  it("still requires an approved vehicle registration with a valid expiry", () => {
    const documents = approvedDocuments.filter((doc) => doc.document_type !== "registration");
    expect(getRequiredDriverDocumentIssue(documents, "2026-11-24")).toBe("registration");
  });
});

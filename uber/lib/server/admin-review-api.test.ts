import { POST as reviewApplication } from "@/app/(api)/admin/driver-applications+api";
import { PATCH as reviewDocument } from "@/app/(api)/admin/driver-documents/[id]+api";
import { authenticatedClerkUserId, isRideyAdmin } from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";

jest.mock("@/lib/server/auth", () => ({
  authenticatedClerkUserId: jest.fn(),
  forbiddenResponse: jest.fn(() => Response.json({ error: "Forbidden." }, { status: 403 })),
  isRideyAdmin: jest.fn(),
  unauthorizedResponse: jest.fn(() => Response.json({ error: "Unauthorized." }, { status: 401 })),
}));

jest.mock("@/lib/server/db", () => ({ getSql: jest.fn() }));

const mockSql = jest.fn();

function lastQuery() {
  const [strings] = mockSql.mock.calls.at(-1) ?? [];
  return (strings as TemplateStringsArray | undefined)?.join(" ") ?? "";
}

const application = {
  id: 8,
  status: "submitted",
  clerk_id: "driver_clerk",
  owner_user_id: 12,
  legal_first_name: "Test",
  legal_last_name: "Driver",
  vehicle_seats: 4,
  vehicle_make: "Toyota",
  vehicle_model: "Corolla",
  vehicle_year: 2020,
  vehicle_color: "Blue",
  license_plate: "TEST-001",
};

const approvedDocuments = [
  { document_type: "identity", status: "approved", upload_confirmed: true, expires_on: null },
  {
    document_type: "license",
    status: "approved",
    upload_confirmed: true,
    license_expiry: "2099-12-31",
  },
  ...["registration", "insurance", "inspection"].map((document_type) => ({
    document_type,
    status: "approved",
    upload_confirmed: true,
    expires_on: "2099-12-31",
    license_expiry: "2099-12-31",
  })),
];

describe("admin driver review API", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authenticatedClerkUserId as jest.Mock).mockResolvedValue("admin_clerk");
    (isRideyAdmin as jest.Mock).mockReturnValue(true);
    (getSql as jest.Mock).mockReturnValue(mockSql);
    mockSql.mockResolvedValue([]);
  });

  it.each([
    ["no documents", []],
    [
      "a document pending review",
      [
        approvedDocuments[0],
        { ...approvedDocuments[1], status: "pending" },
        ...approvedDocuments.slice(2),
      ],
    ],
  ])("refuses application approval with %s", async (_label, documents) => {
    mockSql.mockResolvedValueOnce([application]).mockResolvedValueOnce(documents);

    const response = await reviewApplication(
      new Request("http://localhost/admin/driver-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId: 8, action: "approve" }),
      }),
    );

    expect(response.status).toBe(409);
    expect(mockSql).toHaveBeenCalledTimes(2);
    expect(lastQuery()).toContain("SELECT doc.document_type, doc.status, doc.expires_on, doc.upload_confirmed");
  });

  it("creates a driver only after all latest required documents are approved", async () => {
    mockSql
      .mockResolvedValueOnce([application])
      .mockResolvedValueOnce(approvedDocuments)
      .mockResolvedValueOnce([{ id: 8 }]);

    const response = await reviewApplication(
      new Request("http://localhost/admin/driver-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId: 8, action: "approve" }),
      }),
    );

    expect(response.status).toBe(200);
    expect(mockSql).toHaveBeenCalledTimes(3);
    expect(lastQuery()).toContain("INSERT INTO drivers");
    expect(lastQuery()).toContain("is_online, is_suspended");
    expect(lastQuery()).toContain("FALSE, FALSE");
  });

  it("does not let an administrator approve their own application", async () => {
    mockSql.mockResolvedValueOnce([{ ...application, clerk_id: "admin_clerk" }]);

    const response = await reviewApplication(
      new Request("http://localhost/admin/driver-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId: 8, action: "approve" }),
      }),
    );

    expect(response.status).toBe(403);
    expect(mockSql).toHaveBeenCalledTimes(1);
  });

  it("does not let an administrator review their own uploaded documents", async () => {
    mockSql.mockResolvedValueOnce([{ clerk_id: "admin_clerk" }]);

    const response = await reviewDocument(
      new Request("http://localhost/admin/driver-documents/4", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve" }),
      }),
      { id: "4" },
    );

    expect(response.status).toBe(403);
    expect(mockSql).toHaveBeenCalledTimes(1);
  });

  it("reviews only the latest completed upload and records the admin action", async () => {
    mockSql
      .mockResolvedValueOnce([{ clerk_id: "driver_clerk" }])
      .mockResolvedValueOnce([
        { id: 4, application_id: 8, document_type: "license", status: "approved" },
      ]);

    const response = await reviewDocument(
      new Request("http://localhost/admin/driver-documents/4", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve" }),
      }),
      { id: "4" },
    );

    expect(response.status).toBe(200);
    expect(lastQuery()).toContain("upload_confirmed = TRUE");
    expect(lastQuery()).toContain("newer.uploaded_at, newer.id");
    expect(lastQuery()).toContain("INSERT INTO driver_document_reviews");
  });
});

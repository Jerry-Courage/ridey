import { GET, POST } from "@/app/(api)/user+api";
import { authenticatedClerkUserId, getClerkUser } from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";

jest.mock("@/lib/server/auth", () => ({
  authenticatedClerkUserId: jest.fn(),
  getClerkUser: jest.fn(),
  isRideyAdmin: jest.fn(() => false),
  unauthorizedResponse: jest.fn(() =>
    Response.json({ error: "Sign in to continue." }, { status: 401 }),
  ),
}));

jest.mock("@/lib/server/db", () => ({ getSql: jest.fn() }));

const mockSql = jest.fn();

describe("account profile sync", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authenticatedClerkUserId as jest.Mock).mockResolvedValue("user_ridey_test");
    (getClerkUser as jest.Mock).mockResolvedValue({
      emailAddresses: [{ id: "email_1", emailAddress: "driver@example.com" }],
      primaryEmailAddressId: "email_1",
      fullName: "Ridey Test",
      unsafeMetadata: { accountIntent: "rider" },
    });
    (getSql as jest.Mock).mockReturnValue(mockSql);
    mockSql.mockResolvedValue([
      {
        id: 1,
        clerk_id: "user_ridey_test",
        name: "Ridey Test",
        email: "driver@example.com",
        account_intent: "driver",
        country_code: "GH",
      },
    ]);
  });

  it("keeps the saved database role when existing Clerk metadata is stale", async () => {
    const response = (await GET(
      new Request("http://localhost/user", { method: "GET" }),
    )) as Response;
    const body = await response.json();
    const [query, ...values] = mockSql.mock.calls[0];

    expect(response.status).toBe(200);
    expect(query.join(" ")).toContain("account_intent = CASE");
    expect(values[4]).toBe(false);
    expect(body.accountIntent).toBe("driver");
    expect(body.data.account_intent).toBe("driver");
  });

  it("lets the explicit onboarding choice set the account role", async () => {
    const response = (await POST(
      new Request("http://localhost/user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountIntent: "driver" }),
      }),
    )) as Response;
    const [query, ...values] = mockSql.mock.calls[0];

    expect(response.status).toBe(200);
    expect(query.join(" ")).toContain("account_intent = CASE");
    expect(values[4]).toBe(true);
  });
});

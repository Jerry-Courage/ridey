import { checkDocumentPhoto, interpretCheck } from "@/lib/server/document-check";

describe("interpretCheck", () => {
  const today = "2026-12-06";

  it("passes a clear, matching, current document", () => {
    expect(
      interpretCheck(
        {
          readable: true,
          rightDocument: true,
          nameMatches: true,
          expiry: "2028-01-01",
          issues: [],
        },
        today,
      ),
    ).toMatchObject({ checked: true, ok: true, issues: [] });
  });

  it("explains problems the model flagged without words", () => {
    const check = interpretCheck(
      { readable: true, rightDocument: true, nameMatches: false, expiry: "2025-01-01", issues: [] },
      today,
    );
    expect(check.ok).toBe(false);
    expect(check.issues.join(" ")).toMatch(/name/);
    expect(check.issues.join(" ")).toMatch(/expired/);
  });

  it("says when the check couldn't run", () => {
    expect(interpretCheck(null, today)).toMatchObject({ checked: false, ok: true });
  });
});

describe("checkDocumentPhoto", () => {
  it("leaves PDFs to the human reviewer", async () => {
    process.env.AI_API_KEY = "k";
    process.env.AI_MODEL = "m";
    const check = await checkDocumentPhoto({
      bytes: new Uint8Array([1, 2, 3]),
      contentType: "application/pdf",
      documentType: "license",
      applicantName: "Ama Mensah",
    });
    expect(check).toMatchObject({ checked: false, reason: "NOT_A_PHOTO" });
    delete process.env.AI_API_KEY;
    delete process.env.AI_MODEL;
  });
});

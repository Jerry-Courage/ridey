import { rm } from "node:fs/promises";
import path from "node:path";

import {
  createDriverDocumentUploadUrl,
  inspectDriverDocument,
  makeDriverDocumentKey,
  readDriverDocumentUrl,
  readLocalDriverDocument,
  saveLocalDriverDocument,
} from "@/lib/server/storage";

jest.mock("@aws-sdk/client-s3", () => ({
  HeadObjectCommand: class {},
  GetObjectCommand: class {},
  PutObjectCommand: class {},
  S3Client: class {},
}));
jest.mock("@aws-sdk/s3-request-presigner", () => ({ getSignedUrl: jest.fn() }));

describe("development private driver document storage", () => {
  const keys = [
    "NODE_ENV",
    "R2_ACCOUNT_ID",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
    "R2_BUCKET_NAME",
  ] as const;
  const original = new Map(keys.map((key) => [key, process.env[key]]));
  const testUserId = "user_ridey_local_test";
  const testDirectory = path.resolve(
    process.cwd(),
    ".ridey-private",
    "driver-documents",
    testUserId,
  );
  const testTokens: string[] = [];

  beforeAll(() => {
    Reflect.set(process.env, "NODE_ENV", "development");
    for (const key of keys.slice(1)) delete process.env[key];
  });

  afterAll(async () => {
    await rm(testDirectory, { recursive: true, force: true });
    await Promise.all(
      testTokens.map((token) =>
        Promise.all([
          rm(path.resolve(process.cwd(), ".ridey-private", ".links", `${token}.upload.json`), {
            force: true,
          }),
          rm(path.resolve(process.cwd(), ".ridey-private", ".links", `${token}.read.json`), {
            force: true,
          }),
        ]),
      ),
    );
    for (const [key, value] of original) {
      if (value === undefined) Reflect.deleteProperty(process.env, key);
      else Reflect.set(process.env, key, value);
    }
  });

  it("stores only the expected file and issues a temporary read link", async () => {
    const bytes = new TextEncoder().encode("Ridey private document test fixture");
    const objectKey = makeDriverDocumentKey(testUserId, "identity", "test.pdf");
    const upload = await createDriverDocumentUploadUrl(
      objectKey,
      "application/pdf",
      "http://127.0.0.1:8081/driver/documents/upload-url",
      bytes.byteLength,
    );

    expect(upload).not.toBeNull();
    const uploadToken = new URL(upload!.url).searchParams.get("token");
    expect(uploadToken).toBeTruthy();
    testTokens.push(uploadToken!);
    expect(await saveLocalDriverDocument(uploadToken!, "image/png", bytes)).toBe(false);
    expect(await inspectDriverDocument(objectKey)).toBeNull();

    const retry = await createDriverDocumentUploadUrl(
      objectKey,
      "application/pdf",
      "http://127.0.0.1:8081/driver/documents/upload-url",
      bytes.byteLength,
    );
    const retryToken = new URL(retry!.url).searchParams.get("token")!;
    testTokens.push(retryToken);
    expect(await saveLocalDriverDocument(retryToken, "application/pdf", bytes)).toBe(true);
    expect(await saveLocalDriverDocument(retryToken, "application/pdf", bytes)).toBe(false);
    await expect(inspectDriverDocument(objectKey)).resolves.toEqual({
      size: bytes.byteLength,
      contentType: "application/pdf",
    });

    const readUrl = await readDriverDocumentUrl(
      objectKey,
      "http://127.0.0.1:8081/admin/driver-documents/1/url",
    );
    expect(readUrl).not.toBeNull();
    expect(new URL(readUrl!).pathname).toBe("/admin/driver-documents/local-read");
    const readToken = new URL(readUrl!).searchParams.get("token")!;
    testTokens.push(readToken);
    const document = await readLocalDriverDocument(readToken);
    expect(document?.contentType).toBe("application/pdf");
    expect(new TextDecoder().decode(document?.bytes)).toBe("Ridey private document test fixture");
  });
});

import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const localStorageRoot = path.resolve(process.cwd(), ".ridey-private");
const localTokenRoot = path.join(localStorageRoot, ".links");
const maxDocumentBytes = 15_000_000;
type LocalUploadToken = {
  objectKey: string;
  contentType: string;
  expectedSize: number;
  expiresAt: number;
};
type LocalReadToken = { objectKey: string; expiresAt: number };

function storageSettings() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET_NAME;
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) return null;
  return { accountId, accessKeyId, secretAccessKey, bucket };
}

let cachedClient: S3Client | null = null;
let cachedBucket: string | null = null;

function getPrivateBucket() {
  const settings = storageSettings();
  if (!settings) return null;
  if (!cachedClient || cachedBucket !== settings.bucket) {
    cachedClient = new S3Client({
      region: "auto",
      endpoint: `https://${settings.accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: settings.accessKeyId, secretAccessKey: settings.secretAccessKey },
    });
    cachedBucket = settings.bucket;
  }
  return { client: cachedClient, bucket: settings.bucket };
}

export function privateStorageReady() {
  return storageSettings() !== null || isLocalStorageEnabled();
}

function isLocalStorageEnabled() {
  return process.env.NODE_ENV === "development";
}

function localDocumentPath(objectKey: string) {
  if (
    !/^driver-documents\/[A-Za-z0-9_-]+\/(identity|license|registration|insurance|inspection)\/[a-f0-9-]+\.(pdf|png|jpe?g)$/i.test(
      objectKey,
    )
  ) {
    throw new Error("Invalid private driver document key.");
  }
  const fullPath = path.resolve(localStorageRoot, objectKey);
  if (!fullPath.startsWith(`${localStorageRoot}${path.sep}`))
    throw new Error("Invalid private driver document path.");
  return fullPath;
}

function localTokenPath(token: string, kind: "upload" | "read") {
  if (!/^[a-f0-9-]{36}$/i.test(token)) throw new Error("Invalid local document token.");
  return path.join(localTokenRoot, `${token}.${kind}.json`);
}

async function pruneExpiredLocalTokens() {
  const entries = await readdir(localTokenRoot).catch(() => []);
  const now = Date.now();
  await Promise.all(
    entries
      .filter((entry) => entry.endsWith(".json"))
      .map(async (entry) => {
        const tokenPath = path.join(localTokenRoot, entry);
        try {
          const record = JSON.parse(await readFile(tokenPath, "utf8")) as { expiresAt?: number };
          if (typeof record.expiresAt !== "number" || record.expiresAt <= now)
            await rm(tokenPath, { force: true });
        } catch {
          await rm(tokenPath, { force: true });
        }
      }),
  );
}

export function makeDriverDocumentKey(clerkUserId: string, documentType: string, fileName: string) {
  const extension = fileName.toLowerCase().match(/\.(pdf|png|jpe?g)$/)?.[0] ?? "";
  return `driver-documents/${clerkUserId}/${documentType}/${randomUUID()}${extension}`;
}

export async function createDriverDocumentUploadUrl(
  objectKey: string,
  contentType: string,
  requestUrl: string,
  expectedSize: number,
) {
  const storage = getPrivateBucket();
  if (storage) {
    const command = new PutObjectCommand({
      Bucket: storage.bucket,
      Key: objectKey,
      ContentType: contentType,
    });
    const url = await getSignedUrl(storage.client, command, { expiresIn: 300 });
    return { url, expiresInSeconds: 300 };
  }
  if (!isLocalStorageEnabled() || expectedSize < 1 || expectedSize > maxDocumentBytes) return null;
  localDocumentPath(objectKey);
  await mkdir(localTokenRoot, { recursive: true });
  await pruneExpiredLocalTokens();
  const token = randomUUID();
  const record: LocalUploadToken = {
    objectKey,
    contentType,
    expectedSize,
    expiresAt: Date.now() + 300_000,
  };
  await writeFile(localTokenPath(token, "upload"), JSON.stringify(record), { flag: "wx" });
  const url = new URL("/driver/documents/local-upload", requestUrl);
  url.searchParams.set("token", token);
  return { url: url.toString(), expiresInSeconds: 300 };
}

export async function readDriverDocumentUrl(objectKey: string, requestUrl: string) {
  const storage = getPrivateBucket();
  if (storage) {
    const command = new GetObjectCommand({ Bucket: storage.bucket, Key: objectKey });
    return getSignedUrl(storage.client, command, { expiresIn: 180 });
  }
  if (!isLocalStorageEnabled()) return null;
  localDocumentPath(objectKey);
  await mkdir(localTokenRoot, { recursive: true });
  await pruneExpiredLocalTokens();
  const token = randomUUID();
  const record: LocalReadToken = { objectKey, expiresAt: Date.now() + 180_000 };
  await writeFile(localTokenPath(token, "read"), JSON.stringify(record), { flag: "wx" });
  const url = new URL("/admin/driver-documents/local-read", requestUrl);
  url.searchParams.set("token", token);
  return url.toString();
}

export async function inspectDriverDocument(objectKey: string) {
  const storage = getPrivateBucket();
  if (storage) {
    const result = await storage.client.send(
      new HeadObjectCommand({ Bucket: storage.bucket, Key: objectKey }),
    );
    return { size: result.ContentLength ?? 0, contentType: result.ContentType ?? "" };
  }
  if (!isLocalStorageEnabled()) return null;
  const filePath = localDocumentPath(objectKey);
  try {
    const [file, metadata] = await Promise.all([
      stat(filePath),
      readFile(`${filePath}.json`, "utf8").then(
        (value) => JSON.parse(value) as { contentType: string },
      ),
    ]);
    return { size: file.size, contentType: metadata.contentType };
  } catch {
    return null;
  }
}

export async function saveLocalDriverDocument(
  token: string,
  contentType: string,
  bytes: Uint8Array,
) {
  if (!isLocalStorageEnabled()) return false;
  let source: string;
  try {
    source = localTokenPath(token, "upload");
  } catch {
    return false;
  }
  const claimed = `${source}.${randomUUID()}.claimed`;
  try {
    await rename(source, claimed);
  } catch {
    return false;
  }
  try {
    const record = JSON.parse(await readFile(claimed, "utf8")) as LocalUploadToken;
    if (
      record.expiresAt <= Date.now() ||
      contentType !== record.contentType ||
      bytes.byteLength !== record.expectedSize ||
      bytes.byteLength > maxDocumentBytes
    )
      return false;
    const filePath = localDocumentPath(record.objectKey);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, bytes, { flag: "wx" });
    await writeFile(`${filePath}.json`, JSON.stringify({ contentType: record.contentType }), {
      flag: "wx",
    });
    return true;
  } catch {
    return false;
  } finally {
    await rm(claimed, { force: true });
  }
}

export async function readLocalDriverDocument(token: string) {
  if (!isLocalStorageEnabled()) return null;
  let record: LocalReadToken;
  try {
    record = JSON.parse(await readFile(localTokenPath(token, "read"), "utf8")) as LocalReadToken;
  } catch {
    return null;
  }
  if (record.expiresAt <= Date.now()) {
    await rm(localTokenPath(token, "read"), { force: true });
    return null;
  }
  let filePath: string;
  try {
    filePath = localDocumentPath(record.objectKey);
  } catch {
    return null;
  }
  try {
    const [bytes, metadata] = await Promise.all([
      readFile(filePath),
      readFile(`${filePath}.json`, "utf8").then(
        (value) => JSON.parse(value) as { contentType: string },
      ),
    ]);
    return { bytes, contentType: metadata.contentType };
  } catch {
    return null;
  }
}

/** The stored file itself, for server-side checks. Null when storage is unavailable. */
export async function readDriverDocumentBytes(objectKey: string) {
  const storage = getPrivateBucket();
  if (storage) {
    const result = await storage.client.send(
      new GetObjectCommand({ Bucket: storage.bucket, Key: objectKey }),
    );
    if (!result.Body) return null;
    const bytes = await result.Body.transformToByteArray();
    return { bytes, contentType: result.ContentType ?? "" };
  }
  if (!isLocalStorageEnabled()) return null;
  try {
    const filePath = localDocumentPath(objectKey);
    const [bytes, metadata] = await Promise.all([
      readFile(filePath),
      readFile(`${filePath}.json`, "utf8").then(
        (value) => JSON.parse(value) as { contentType: string },
      ),
    ]);
    return { bytes: new Uint8Array(bytes), contentType: metadata.contentType };
  } catch {
    return null;
  }
}

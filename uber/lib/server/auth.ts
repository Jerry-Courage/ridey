import { createClerkClient, verifyToken } from "@clerk/backend";

const secretKey = () => process.env.CLERK_SECRET_KEY;

export async function authenticatedClerkUserId(request: Request): Promise<string | null> {
  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const key = secretKey();
  if (!token || !key) return null;

  try {
    const claims = await verifyToken(token, { secretKey: key });
    return typeof claims.sub === "string" ? claims.sub : null;
  } catch {
    return null;
  }
}

export async function getClerkUser(userId: string) {
  const key = secretKey();
  if (!key) throw new Error("CLERK_SECRET_KEY is not configured on the server.");
  return createClerkClient({ secretKey: key }).users.getUser(userId);
}

export function isRideyAdmin(userId: string): boolean {
  const configured = process.env.ADMIN_CLERK_USER_IDS;
  if (!configured) return false;
  return new Set(
    configured
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  ).has(userId);
}

export function unauthorizedResponse() {
  return Response.json({ error: "Sign in to continue." }, { status: 401 });
}

export function forbiddenResponse() {
  return Response.json(
    { error: "You do not have permission to perform this action." },
    { status: 403 },
  );
}

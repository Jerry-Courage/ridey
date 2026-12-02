import {
  authenticatedClerkUserId,
  getClerkUser,
  isRideyAdmin,
  unauthorizedResponse,
} from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";

async function syncAccount(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return { response: unauthorizedResponse() };

  const clerkUser = await getClerkUser(clerkId);
  const primaryEmail = clerkUser.emailAddresses.find(
    (email) => email.id === clerkUser.primaryEmailAddressId,
  )?.emailAddress;
  const email = primaryEmail ?? clerkUser.emailAddresses[0]?.emailAddress;
  if (!email)
    return {
      response: Response.json(
        { error: "Your Clerk account needs a verified email address." },
        { status: 422 },
      ),
    };

  let requestedIntent: AccountIntent | undefined;
  if (request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    requestedIntent =
      body?.accountIntent === "driver"
        ? "driver"
        : body?.accountIntent === "rider"
          ? "rider"
          : undefined;
  }
  const metadataIntent = clerkUser.unsafeMetadata?.accountIntent;
  const accountIntent = requestedIntent ?? (metadataIntent === "driver" ? "driver" : "rider");
  const name =
    clerkUser.fullName?.trim() ||
    [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ") ||
    email.split("@")[0];

  const sql = getSql();
  const rows = await sql`
    INSERT INTO users (name, email, clerk_id, account_intent)
    VALUES (${name}, ${email}, ${clerkId}, ${accountIntent})
    ON CONFLICT (clerk_id) DO UPDATE SET
      name = EXCLUDED.name,
      email = EXCLUDED.email,
      account_intent = CASE
        WHEN ${requestedIntent !== undefined} THEN EXCLUDED.account_intent
        ELSE users.account_intent
      END
    RETURNING id, clerk_id, name, email, account_intent, country_code;
  `;
  const persistedIntent = rows[0].account_intent === "driver" ? "driver" : "rider";
  return {
    data: {
      ...rows[0],
      account_intent: persistedIntent,
      accountIntent: persistedIntent,
      isAdmin: isRideyAdmin(clerkId),
    },
  };
}

export async function GET(request: Request) {
  try {
    const result = await syncAccount(request);
    if ("response" in result) return result.response;
    return Response.json({ data: result.data, accountIntent: result.data.accountIntent });
  } catch (error) {
    console.error("Ridey profile sync failed:", error instanceof Error ? error.name : "unknown");
    return Response.json({ error: "Unable to sync your Ridey profile." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const result = await syncAccount(request);
    if ("response" in result) return result.response;
    return Response.json(
      { data: result.data, accountIntent: result.data.accountIntent },
      { status: 200 },
    );
  } catch (error) {
    console.error("Ridey profile sync failed:", error instanceof Error ? error.name : "unknown");
    return Response.json({ error: "Unable to sync your Ridey profile." }, { status: 500 });
  }
}

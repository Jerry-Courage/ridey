import { getSql } from "@/lib/server/db";

export async function getRideyUser(clerkId: string) {
  const sql = getSql();
  const rows =
    await sql`SELECT id, clerk_id, name, email, account_intent, country_code FROM users WHERE clerk_id = ${clerkId} LIMIT 1`;
  return rows[0] ?? null;
}

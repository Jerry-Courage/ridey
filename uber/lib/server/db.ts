import { neon } from "@neondatabase/serverless";

export function getSql() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not configured on the server.");
  return neon(connectionString);
}

/**
 * Short reason for a server log: error type, Postgres code and message, with
 * the connection string removed. Never includes request data.
 */
export function describeError(error: unknown) {
  // Errors from fetch or other libraries can come from another realm, so check the shape.
  if (!error || typeof error !== "object") return "unknown";
  const {
    name,
    code,
    message: raw,
    cause,
  } = error as {
    name?: unknown;
    code?: unknown;
    message?: unknown;
    cause?: { message?: unknown };
  };
  const url = process.env.DATABASE_URL;
  let message = [raw, cause?.message].filter((part) => typeof part === "string").join(": ");
  if (url) message = message.split(url).join("[database]");
  for (const secret of [process.env.AI_API_KEY, process.env.GOOGLE_PLACES_API_KEY]) {
    if (secret) message = message.split(secret).join("[key]");
  }
  return [
    typeof name === "string" ? name : null,
    typeof code === "string" ? code : null,
    message.slice(0, 240),
  ]
    .filter(Boolean)
    .join(" | ");
}

interface ClerkErrorLike {
  errors?: { longMessage?: string; message?: string }[];
  message?: string;
}

export function getAuthErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === "object") {
    const candidate = error as ClerkErrorLike;
    const details = candidate.errors
      ?.map((item) => item.longMessage || item.message)
      .filter((message): message is string => Boolean(message));
    if (details?.length) return details.join("\n");
    if (typeof candidate.message === "string" && candidate.message.trim()) return candidate.message;
  }
  return fallback;
}

export function describeIncompleteSignUp(
  missingFields: string[],
  unverifiedFields: string[],
): string {
  if (unverifiedFields.length) {
    return `Clerk still needs to verify: ${unverifiedFields.join(", ")}. Check the newest email code and try again.`;
  }
  if (missingFields.length) {
    return `The code was accepted, but Clerk still needs: ${missingFields.join(", ")}. Go back and complete those details.`;
  }
  return "The code was accepted, but Clerk needs another signup step. Check the required fields in the Clerk dashboard and try again.";
}

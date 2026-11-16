const TOKEN_KEY = "ridey_token";
const USER_KEY = "ridey_user";

export interface LocalUser {
  id: string;
  email?: string | undefined;
  display_name?: string | undefined;
  is_driver?: boolean | undefined;
}

export function getStoredUser(): LocalUser | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as LocalUser;
    return parsed && parsed.id ? parsed : null;
  } catch {
    return null;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function saveSession(user: LocalUser, token?: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
}

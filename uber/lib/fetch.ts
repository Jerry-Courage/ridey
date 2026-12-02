import { useState, useEffect, useCallback } from "react";

function normalizeApiRoute(url: string) {
  if (!url.startsWith("/")) return url;
  // Expo Router groups organize files but do not appear in the API URL.
  return url.replace(/\/\([^/]+\)(?=\/|$)/g, "") || "/";
}

export const fetchAPI = async (url: string, options?: RequestInit) => {
  try {
    const response = await fetch(normalizeApiRoute(url), options);
    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      try {
        const payload = await response.json();
        if (typeof payload?.error === "string") message = payload.error;
      } catch {
        // Keep the status-based message when the server returned no JSON body.
      }
      throw new Error(message);
    }
    return await response.json();
  } catch (error) {
    throw error;
  }
};

export const authenticatedFetchAPI = async (
  url: string,
  getToken: () => Promise<string | null>,
  options?: RequestInit,
) => {
  const token = await getToken();
  if (!token) throw new Error("Your session expired. Sign in again to continue.");
  const headers = new Headers(options?.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (options?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  return fetchAPI(url, { ...options, headers });
};

export const useFetch = <T>(
  url: string,
  options?: RequestInit,
  getToken?: () => Promise<string | null>,
) => {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!url) {
      setData(null);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const result = getToken
        ? await authenticatedFetchAPI(url, getToken, options)
        : await fetchAPI(url, options);
      setData(result.data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [url, options, getToken]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
};

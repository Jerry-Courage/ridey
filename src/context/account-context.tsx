import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "@tanstack/react-router";
import { getStoredUser } from "@/lib/local-auth";
import type { LocalUser } from "@/lib/local-auth";

const AccountContext = createContext<{ user: LocalUser | null; ready: boolean }>({
  user: null,
  ready: false,
});
export function AccountProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<LocalUser | null>(null);
  const [ready, setReady] = useState(false);
  const router = useRouter();

  useEffect(() => {
    let active = true;
    const read = () => {
      if (active) {
        setUser(getStoredUser());
        setReady(true);
      }
    };
    read();

    const onStorage = (e: StorageEvent) => {
      if (e.key !== "ridey_user" && e.key !== "ridey_token") return;
      read();
      void router.invalidate();
    };
    const onAuth = () => {
      read();
      void router.invalidate();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("ridey-auth", onAuth);

    return () => {
      active = false;
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("ridey-auth", onAuth);
    };
  }, [router]);

  return <AccountContext.Provider value={{ user, ready }}>{children}</AccountContext.Provider>;
}
export function useAccount() {
  return useContext(AccountContext);
}

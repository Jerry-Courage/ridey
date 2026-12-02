import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { getCurrentAccountUser, type AccountUser } from "@/services/account-api";

const AccountContext = createContext<{ user: AccountUser | null; ready: boolean }>({
  user: null,
  ready: false,
});

export function AccountProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AccountUser | null>(null);
  const [ready, setReady] = useState(false);
  const router = useRouter();

  useEffect(() => {
    let active = true;
    let revision = 0;
    const refresh = () => {
      const currentRevision = ++revision;
      void getCurrentAccountUser()
        .then((nextUser) => {
          if (!active || currentRevision !== revision) return;
          setUser(nextUser);
          setReady(true);
          void router.invalidate();
        })
        .catch((error: unknown) => {
          if (!active || currentRevision !== revision) return;
          console.error("Could not load Ridey account state", error);
          setUser(null);
          setReady(true);
          void router.invalidate();
        });
    };

    const { data } = supabase.auth.onAuthStateChange(() => {
      // Supabase documents deferring additional auth calls out of this callback to avoid lock contention.
      queueMicrotask(refresh);
    });
    window.addEventListener("ridey-account-refresh", refresh);
    refresh();

    return () => {
      active = false;
      data.subscription.unsubscribe();
      window.removeEventListener("ridey-account-refresh", refresh);
    };
  }, [router]);

  return <AccountContext.Provider value={{ user, ready }}>{children}</AccountContext.Provider>;
}

export function useAccount() {
  return useContext(AccountContext);
}

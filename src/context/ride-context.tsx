import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import type { Driver, RidePrefs, TierId, ParsedIntent } from "@/lib/types";
import { SAVED_PLACES } from "@/lib/mock-data";
import { quoteFare } from "@/services/api";

type Mode = "rider" | "driver";

interface RideState {
  mode: Mode;
  setMode: (m: Mode) => void;
  theme: "dark" | "light";
  toggleTheme: () => void;
  destination: string;
  setDestination: (d: string) => void;
  tier: TierId;
  setTier: (t: TierId) => void;
  prefs: RidePrefs;
  setPrefs: (p: RidePrefs) => void;
  driver: Driver | null;
  setDriver: (d: Driver | null) => void;
  intent: ParsedIntent | null;
  setIntent: (i: ParsedIntent | null) => void;
  lockedPrice: number | null;
  setLockedPrice: (n: number | null) => void;
  fare: ReturnType<typeof quoteFare>;
}

const Ctx = createContext<RideState | null>(null);

export function RideProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>("rider");
  const [theme, setTheme] = useState<"dark" | "light">("light");
  const [destination, setDestination] = useState(SAVED_PLACES[1]?.address ?? "500 Howard St");
  const [tier, setTier] = useState<TierId>("comfort");
  const [prefs, setPrefs] = useState<RidePrefs>({
    quiet: false,
    temperature: "neutral",
    luggage: false,
    pet: false,
  });
  const [driver, setDriver] = useState<Driver | null>(null);
  const [intent, setIntent] = useState<ParsedIntent | null>(null);
  const [lockedPrice, setLockedPrice] = useState<number | null>(null);
  const fare = useMemo(() => quoteFare(tier), [tier]);
  const value: RideState = {
    mode,
    setMode,
    theme,
    toggleTheme: () => setTheme((t) => (t === "dark" ? "light" : "dark")),
    destination,
    setDestination,
    tier,
    setTier,
    prefs,
    setPrefs,
    driver,
    setDriver,
    intent,
    setIntent,
    lockedPrice,
    setLockedPrice,
    fare,
  };
  return (
    <Ctx.Provider value={value}>
      <div className={theme}>{children}</div>
    </Ctx.Provider>
  );
}

export function useRide() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useRide must be inside RideProvider");
  return c;
}

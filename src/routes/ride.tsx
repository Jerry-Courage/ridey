import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Lock,
  Leaf,
  Users,
  Crown,
  Car,
  Truck,
  VolumeX,
  Thermometer,
  Luggage,
  PawPrint,
  Footprints,
  Timer,
  ChevronDown,
  Loader2,
  Sparkles,
  ShieldCheck,
  Info,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell, Panel, PrimaryButton } from "@/components/app/AppShell";
import { MockMap } from "@/components/app/MockMap";
import { NEARBY_DRIVERS, ROUTE, TIERS, USER_POS } from "@/lib/mock-data";
import { useRide } from "@/context/ride-context";
import { forecastFares, quoteFare, requestRide } from "@/services/api";
import { cn } from "@/lib/utils";
import type { TierId } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { useAccount } from "@/context/account-context";

export const Route = createFileRoute("/ride")({
  head: () => ({
    meta: [
      { title: "Choose your ride — Ridey Premium" },
      {
        name: "description",
        content:
          "Compare tiers with transparent price breakdowns and an AI fare forecast for the next 45 minutes.",
      },
    ],
  }),
  component: RidePage,
});

const TIER_ICON: Record<TierId, typeof Car> = {
  eco: Leaf,
  comfort: Car,
  smartpool: Users,
  black: Crown,
  xl: Truck,
};

function RidePage() {
  const { user } = useAccount();
  const nav = useNavigate();
  const {
    tier,
    setTier,
    prefs,
    setPrefs,
    destination,
    intent,
    lockedPrice,
    setLockedPrice,
    setDriver,
  } = useRide();
  const [open, setOpen] = useState(false);
  const [booking, setBooking] = useState(false);
  const fare = quoteFare(tier);
  const forecast = useMemo(() => forecastFares(tier), [tier]);
  const best = forecast.filter((f) => f.minute <= 15).reduce((a, b) => (b.price < a.price ? b : a));
  const save = +(fare.total - best.price).toFixed(2);
  const price = lockedPrice ?? fare.total;

  async function book() {
    if (!user) {
      toast.error("Log in to request this ride.");
      await nav({ to: "/login" });
      return;
    }
    setBooking(true);
    try {
      await requestRide({
        data: {
          pickup: USER_POS,
          dropoff: destination,
          fare: fare.total,
          tier,
        },
      });
      setDriver(NEARBY_DRIVERS[0]!);
      toast.success("Searching for nearby driver…", {
        description: `Requested ${tier} ride • $${fare.total.toFixed(2)}`,
        icon: <Car className="h-4 w-4" />,
      });
      await nav({ to: "/pickup" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not request your ride.");
    } finally {
      setBooking(false);
    }
  }

  return (
    <AppShell
      map={
        <MockMap
          drivers={NEARBY_DRIVERS}
          route={ROUTE}
          user={USER_POS}
          destination={ROUTE[ROUTE.length - 1]!}
        />
      }
    >
      <div className="animate-slide-up pb-10">
        <header className="mb-6">
          <div className="flex items-center justify-between gap-4">
            <h1 className="text-3xl font-black tracking-tight leading-none">Select Tier</h1>
            <div className="bg-primary/10 px-3 py-1 rounded-full border border-primary/20">
              <span className="text-[10px] font-black uppercase tracking-widest text-primary">
                Live Pricing
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 mt-3 text-muted-foreground bg-muted/30 px-3 py-2 rounded-xl w-fit">
            <Info className="h-3.5 w-3.5" />
            <span className="text-xs font-bold truncate max-w-[200px]">To {destination}</span>
          </div>
        </header>

        {intent && (
          <div className="mb-6 p-4 rounded-[20px] bg-primary/5 border border-primary/20 flex items-start gap-4">
            <div className="h-10 w-10 rounded-2xl bg-primary flex items-center justify-center shrink-0">
              <Sparkles className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary mb-1">
                Copilot Optimization
              </p>
              <p className="text-sm font-bold leading-tight">{intent.summary}</p>
            </div>
          </div>
        )}

        <div className="space-y-3 mb-6">
          {TIERS.map((t) => {
            const Icon = TIER_ICON[t.id];
            const q = quoteFare(t.id);
            const active = t.id === tier;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setTier(t.id);
                  setLockedPrice(null);
                }}
                className={cn(
                  "tactile flex w-full items-center gap-4 rounded-[24px] border p-4 text-left transition-all",
                  active
                    ? "border-primary bg-primary/10 shadow-xl shadow-primary/5"
                    : "border-white/5 bg-muted/20 hover:bg-muted/40",
                )}
              >
                <div
                  className={cn(
                    "grid h-14 w-14 place-items-center rounded-2xl transition-all",
                    active
                      ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20"
                      : "bg-card text-muted-foreground shadow-sm",
                  )}
                >
                  <Icon className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 font-display text-base font-black tracking-tight">
                    {t.name}
                    {t.ev && (
                      <span className="rounded-lg bg-primary/20 border border-primary/20 px-2 py-0.5 text-[9px] font-black text-primary uppercase tracking-tighter">
                        Pure EV
                      </span>
                    )}
                  </div>
                  <div className="block truncate text-xs font-bold text-muted-foreground mt-0.5">
                    {t.etaMin} min · {t.seats} seats · {t.tagline}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-display text-lg font-black tracking-tight">
                    ${q.total.toFixed(2)}
                  </div>
                  {active && (
                    <div className="text-[9px] font-black uppercase tracking-widest text-primary mt-1">
                      Best Choice
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Forecaster */}
        <Panel className="mb-4 bg-muted/20 border-white/5 relative overflow-hidden">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-display text-sm font-black uppercase tracking-widest">
                Price Forecaster
              </h2>
              <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase tracking-tighter italic flex items-center gap-1.5">
                <ShieldCheck className="h-3 w-3 text-accent" />
                Real-time AI Analysis
              </p>
            </div>
            <div className="bg-accent/15 px-3 py-1 rounded-full border border-accent/20">
              <span className="text-[10px] font-black uppercase tracking-widest text-accent">
                87% CONFIDENCE
              </span>
            </div>
          </div>

          <div className="h-32 mb-6">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={forecast} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="fc" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="var(--color-accent)" stopOpacity={0.4} />
                    <stop offset="1" stopColor="var(--color-accent)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="minute"
                  tickFormatter={(m) => `+${m}m`}
                  tick={{ fontSize: 10, fontWeight: 700, fill: "var(--color-muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={["dataMin - 1", "dataMax + 1"]}
                  tickFormatter={(v: number) => `$${Math.round(v)}`}
                  tick={{ fontSize: 10, fontWeight: 700, fill: "var(--color-muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--color-card)",
                    border: "1px solid var(--color-border)",
                    borderRadius: 16,
                    fontSize: 12,
                    fontWeight: 800,
                    padding: 12,
                    boxShadow: "0 20px 50px rgba(0,0,0,0.3)",
                  }}
                  itemStyle={{ color: "var(--color-accent)" }}
                  formatter={(v: number) => [`$${v.toFixed(2)}`, "Fare"]}
                  labelFormatter={(m) => `In ${m} min`}
                />
                <Area
                  type="monotone"
                  dataKey="price"
                  stroke="var(--color-accent)"
                  strokeWidth={3}
                  fill="url(#fc)"
                />
                <ReferenceDot
                  x={best.minute}
                  y={best.price}
                  r={6}
                  fill="var(--color-primary)"
                  stroke="var(--color-card)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="rounded-2xl bg-primary/10 p-4 border border-primary/10">
              <Timer className="mb-2 h-5 w-5 text-primary" />
              <p className="text-xs font-bold leading-tight">
                Wait {best.minute}m and save{" "}
                <span className="text-primary font-black">${save.toFixed(2)}</span>
              </p>
            </div>
            <div className="rounded-2xl bg-accent/10 p-4 border border-accent/10">
              <Footprints className="mb-2 h-5 w-5 text-accent" />
              <p className="text-xs font-bold leading-tight">
                Walk 2 blocks to save <span className="text-accent font-black">$3.40</span>
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              setLockedPrice(fare.total);
              toast.success(`Price locked for 15 min`, { icon: <Lock className="h-4 w-4" /> });
            }}
            className={cn(
              "tactile flex w-full items-center justify-center gap-3 py-4 rounded-2xl text-sm font-black uppercase tracking-widest transition-all shadow-lg",
              lockedPrice
                ? "bg-primary text-primary-foreground shadow-primary/20"
                : "bg-card border border-white/5 text-foreground shadow-black/20",
            )}
          >
            <Lock className={cn("h-4 w-4", !lockedPrice && "text-muted-foreground")} />
            {lockedPrice ? `Smart Lock: $${lockedPrice.toFixed(2)}` : "Smart Lock Price"}
          </button>
        </Panel>

        {/* Breakdown */}
        <Panel className="mb-4 bg-muted/20 border-white/5">
          <button
            onClick={() => setOpen(!open)}
            className="flex w-full items-center justify-between text-xs font-black uppercase tracking-widest"
          >
            Fare Integrity Breakdown
            <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
          </button>
          <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-black/20 p-0.5">
            <div
              className="rounded-full bg-primary transition-all duration-1000"
              style={{ width: `${(fare.driverShare / fare.total) * 100}%` }}
            />
            <div
              className="rounded-full bg-accent transition-all duration-1000"
              style={{ width: `${(fare.base / fare.total) * 100}%` }}
            />
            <div
              className="rounded-full bg-warning transition-all duration-1000"
              style={{ width: `${(fare.fuel / fare.total) * 100}%` }}
            />
            <div
              className="rounded-full bg-muted-foreground transition-all duration-1000"
              style={{ width: `${(fare.platformFee / fare.total) * 100}%` }}
            />
          </div>
          {open && (
            <div className="mt-6 space-y-3 animate-slide-up">
              {[
                ["Driver Earnings", fare.driverShare, "bg-primary"],
                ["Base Infrastructure", fare.base, "bg-accent"],
                ["Energy / Fuel", fare.fuel, "bg-warning"],
                ["Ridey Service Fee", fare.platformFee, "bg-muted-foreground"],
              ].map(([l, v, c]) => (
                <div key={l as string} className="flex justify-between items-center text-sm">
                  <div className="flex items-center gap-3 font-bold text-muted-foreground">
                    <div
                      className={cn("h-2 w-2 rounded-full shadow-lg shadow-black/40", c as string)}
                    />
                    {l as string}
                  </div>
                  <div className="font-black tabular-nums">${(v as number).toFixed(2)}</div>
                </div>
              ))}
            </div>
          )}
        </Panel>

        {/* Personalization */}
        <Panel className="mb-6 bg-muted/20 border-white/5">
          <h2 className="font-display text-sm font-black uppercase tracking-widest mb-4">
            Personalize Journey
          </h2>
          <div className="grid grid-cols-3 gap-3 mb-6">
            {(
              [
                ["quiet", "Quiet", VolumeX],
                ["luggage", "Luggage", Luggage],
                ["pet", "Pet", PawPrint],
              ] as const
            ).map(([k, l, Icon]) => (
              <button
                key={k}
                onClick={() => setPrefs({ ...prefs, [k]: !prefs[k] })}
                className={cn(
                  "tactile flex flex-col items-center gap-2 rounded-2xl border py-4 text-[10px] font-black uppercase tracking-widest transition-all",
                  prefs[k]
                    ? "border-primary bg-primary/10 text-primary shadow-lg shadow-primary/5"
                    : "border-white/5 bg-card text-muted-foreground",
                )}
              >
                <Icon
                  className={cn(
                    "h-5 w-5 mb-1",
                    prefs[k] ? "text-primary" : "text-muted-foreground/40",
                  )}
                />
                {l}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 p-1.5 rounded-2xl bg-black/20 border border-white/5">
            <div className="h-10 w-10 rounded-xl bg-card flex items-center justify-center shrink-0">
              <Thermometer className="h-5 w-5 text-muted-foreground" />
            </div>
            <div className="grid flex-1 grid-cols-3 gap-1">
              {(["cool", "neutral", "warm"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setPrefs({ ...prefs, temperature: t })}
                  className={cn(
                    "rounded-xl py-2.5 text-[10px] font-black uppercase tracking-widest transition-all",
                    prefs.temperature === t
                      ? "bg-primary text-primary-foreground shadow-lg"
                      : "text-muted-foreground hover:bg-white/5",
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </Panel>

        <PrimaryButton className="h-16 text-lg tracking-tight" onClick={book} disabled={booking}>
          {booking ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin mr-2" /> Dispatching Agent…
            </>
          ) : (
            `Confirm ${TIERS.find((t) => t.id === tier)!.name} • $${price.toFixed(2)}`
          )}
        </PrimaryButton>
      </div>
    </AppShell>
  );
}

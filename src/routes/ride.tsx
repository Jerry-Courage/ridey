import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Area, AreaChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Lock, Leaf, Users, Crown, Car, Truck, VolumeX, Thermometer, Luggage, PawPrint, Footprints, Timer, ChevronDown, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { AppShell, Panel, PrimaryButton } from "@/components/app/AppShell";
import { MockMap } from "@/components/app/MockMap";
import { NEARBY_DRIVERS, ROUTE, TIERS, USER_POS } from "@/lib/mock-data";
import { useRide } from "@/context/ride-context";
import { forecastFares, quoteFare, requestRide } from "@/services/api";
import { cn } from "@/lib/utils";
import type { TierId } from "@/lib/types";

export const Route = createFileRoute("/ride")({
  head: () => ({
    meta: [
      { title: "Choose your ride — VelaAI fare forecaster" },
      { name: "description", content: "Compare tiers with transparent price breakdowns and an AI fare forecast for the next 45 minutes." },
      { property: "og:title", content: "Choose your ride — VelaAI" },
      { property: "og:description", content: "Transparent fares, AI price forecasting and Smart Lock." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RidePage,
});

const TIER_ICON: Record<TierId, typeof Car> = { eco: Leaf, comfort: Car, smartpool: Users, black: Crown, xl: Truck };

function RidePage() {
  const nav = useNavigate();
  const { tier, setTier, prefs, setPrefs, destination, intent, lockedPrice, setLockedPrice, setDriver } = useRide();
  const [open, setOpen] = useState(false);
  const [booking, setBooking] = useState(false);
  const fare = quoteFare(tier);
  const forecast = useMemo(() => forecastFares(tier), [tier]);
  const best = forecast.filter((f) => f.minute <= 15).reduce((a, b) => (b.price < a.price ? b : a));
  const save = +(fare.total - best.price).toFixed(2);
  const price = lockedPrice ?? fare.total;

  async function book() {
    setBooking(true);
    const d = await requestRide(tier);
    setDriver(d);
    toast.success(`${d.name} is on the way`);
    nav({ to: "/pickup" });
  }

  return (
    <AppShell map={<MockMap drivers={NEARBY_DRIVERS} route={ROUTE} user={USER_POS} destination={ROUTE[ROUTE.length - 1]} />}>
      <div className="flex items-baseline justify-between">
        <h1 className="text-xl font-bold">Choose a ride</h1>
        <span className="truncate pl-3 text-xs text-muted-foreground">to {destination}</span>
      </div>
      {intent && <p className="mt-1 flex items-center gap-1 text-xs text-primary"><Sparkles className="h-3 w-3" /> Pre-filled by Copilot: {intent.summary}</p>}

      <div className="mt-3 space-y-2">
        {TIERS.map((t) => {
          const Icon = TIER_ICON[t.id];
          const q = quoteFare(t.id);
          const active = t.id === tier;
          return (
            <button key={t.id} onClick={() => { setTier(t.id); setLockedPrice(null); }}
              className={cn("tactile flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors", active ? "border-primary bg-primary/10" : "bg-background/40")}>
              <span className={cn("grid h-11 w-11 place-items-center rounded-xl", active ? "bg-brand text-primary-foreground" : "bg-muted text-accent")}><Icon className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 font-display text-sm font-semibold">{t.name}{t.ev && <span className="rounded bg-primary/15 px-1.5 text-[10px] text-primary">EV</span>}</span>
                <span className="block truncate text-xs text-muted-foreground">{t.etaMin} min · {t.seats} seats · {t.tagline}</span>
              </span>
              <span className="font-display font-bold">${q.total.toFixed(2)}</span>
            </button>
          );
        })}
      </div>

      <Panel className="mt-3">
        <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between text-sm font-semibold">
          Transparent breakdown <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
        </button>
        <div className="mt-3 flex h-2.5 overflow-hidden rounded-full">
          <div className="bg-primary" style={{ width: `${(fare.driverShare / fare.total) * 100}%` }} />
          <div className="bg-accent" style={{ width: `${(fare.base / fare.total) * 100}%` }} />
          <div className="bg-warning" style={{ width: `${(fare.fuel / fare.total) * 100}%` }} />
          <div className="bg-muted-foreground" style={{ width: `${(fare.platformFee / fare.total) * 100}%` }} />
        </div>
        {open && (
          <dl className="mt-3 space-y-1.5 text-sm animate-slide-up">
            {[["Driver share", fare.driverShare, "bg-primary"], ["Base", fare.base, "bg-accent"], ["Energy / fuel", fare.fuel, "bg-warning"], ["Platform fee", fare.platformFee, "bg-muted-foreground"]].map(([l, v, c]) => (
              <div key={l as string} className="flex justify-between"><dt className="flex items-center gap-2 text-muted-foreground"><span className={cn("h-2 w-2 rounded-full", c as string)} />{l as string}</dt><dd>${(v as number).toFixed(2)}</dd></div>
            ))}
          </dl>
        )}
      </Panel>

      <Panel className="mt-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold">AI Fare Forecaster</h2>
          <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent">87% confidence</span>
        </div>
        <div className="mt-2 h-32">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={forecast} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
              <defs>
                <linearGradient id="fc" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="var(--color-accent)" stopOpacity={0.5} />
                  <stop offset="1" stopColor="var(--color-accent)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="minute" tickFormatter={(m) => `+${m}m`} tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} axisLine={false} tickLine={false} />
              <YAxis domain={["dataMin - 2", "dataMax + 2"]} tickFormatter={(v: number) => `$${Math.round(v)}`} tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: "var(--color-popover)", border: "1px solid var(--color-border)", borderRadius: 12, fontSize: 12 }} formatter={(v: number) => [`$${v.toFixed(2)}`, "Fare"]} labelFormatter={(m) => `In ${m} min`} />
              <Area type="monotone" dataKey="price" stroke="var(--color-accent)" strokeWidth={2} fill="url(#fc)" />
              <ReferenceDot x={best.minute} y={best.price} r={5} fill="var(--color-primary)" stroke="var(--color-card)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl bg-primary/10 p-2.5"><Timer className="mb-1 h-4 w-4 text-primary" />Wait {best.minute} min to save <b>${save.toFixed(2)}</b></div>
          <div className="rounded-xl bg-accent/10 p-2.5"><Footprints className="mb-1 h-4 w-4 text-accent" />Walk 2 blocks to Valencia to save <b>$3.40</b></div>
        </div>
        <button onClick={() => { setLockedPrice(fare.total); toast.success(`Price locked at $${fare.total.toFixed(2)} for 15 min`); }}
          className={cn("tactile mt-3 flex w-full items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold", lockedPrice ? "border-primary text-primary" : "")}>
          <Lock className="h-4 w-4" /> {lockedPrice ? `Smart Lock active · $${lockedPrice.toFixed(2)}` : "Smart Lock this price for 15 min"}
        </button>
      </Panel>

      <Panel className="mt-3">
        <h2 className="font-display text-sm font-semibold">Personalize</h2>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {([["quiet", "Quiet", VolumeX], ["luggage", "Luggage", Luggage], ["pet", "Pet", PawPrint]] as const).map(([k, l, Icon]) => (
            <button key={k} onClick={() => setPrefs({ ...prefs, [k]: !prefs[k] })}
              className={cn("tactile flex flex-col items-center gap-1 rounded-xl border py-3 text-xs font-semibold", prefs[k] ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground")}>
              <Icon className="h-4 w-4" />{l}
            </button>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <Thermometer className="h-4 w-4 text-muted-foreground" />
          <div className="grid flex-1 grid-cols-3 rounded-xl bg-muted p-1 text-xs font-semibold">
            {(["cool", "neutral", "warm"] as const).map((t) => (
              <button key={t} onClick={() => setPrefs({ ...prefs, temperature: t })} className={cn("rounded-lg py-1.5 capitalize", prefs.temperature === t ? "bg-card shadow" : "text-muted-foreground")}>{t}</button>
            ))}
          </div>
        </div>
      </Panel>

      <PrimaryButton className="sticky bottom-0 mt-4 flex items-center justify-center gap-2" onClick={book} disabled={booking}>
        {booking ? <><Loader2 className="h-4 w-4 animate-spin" /> Matching with best driver…</> : `Confirm ${TIERS.find((t) => t.id === tier)!.name} · $${price.toFixed(2)}`}
      </PrimaryButton>
    </AppShell>
  );
}

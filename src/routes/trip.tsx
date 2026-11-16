import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowUp,
  ShieldCheck,
  Share2,
  Siren,
  CheckCircle2,
  Activity,
  BellRing,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell, Panel, PrimaryButton } from "@/components/app/AppShell";
import { MockMap } from "@/components/app/MockMap";
import { DriverCard } from "@/components/app/DriverCard";
import { ROUTE, ROUTE_STEPS } from "@/lib/mock-data";
import { useRide } from "@/context/ride-context";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/trip")({
  head: () => ({
    meta: [
      { title: "On trip — Ridey Safety Sentinel" },
      {
        name: "description",
        content:
          "Live turn-by-turn progress with AI anomaly detection, silent check-ins and one-tap trip sharing.",
      },
      { property: "og:title", content: "On trip — Ridey" },
      { property: "og:description", content: "Active ride HUD with AI Safety Sentinel." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TripPage,
});

function TripPage() {
  const nav = useNavigate();
  const { driver, destination } = useRide();
  const [p, setP] = useState(0.05);
  const [shared, setShared] = useState(false);
  const [checkin, setCheckin] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setP((x) => (x >= 1 ? 1 : +(x + 0.01).toFixed(3))), 700);
    return () => clearInterval(id);
  }, []);
  const step = [...ROUTE_STEPS].reverse().find((s) => p >= s.at) ?? ROUTE_STEPS[0]!;
  const eta = Math.max(0, Math.round((1 - p) * 14));

  return (
    <AppShell
      map={
        <MockMap route={ROUTE} progress={p} destination={ROUTE[ROUTE.length - 1]!}>
          <div className="glass absolute left-3 right-3 top-16 flex items-center gap-3 rounded-lg p-3 lg:right-auto lg:w-96">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-primary text-primary-foreground">
              <ArrowUp className="h-5 w-5" />
            </span>
            <div>
              <div className="font-display text-sm font-semibold">{step.instruction}</div>
              <div className="text-xs text-muted-foreground">{step.distance}</div>
            </div>
          </div>
        </MockMap>
      }
    >
      <div className="flex items-end justify-between">
        <div>
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Arriving</p>
          <h1 className="text-3xl font-bold tabular-nums">{eta} min</h1>
        </div>
        <p className="max-w-[55%] truncate text-right text-sm text-muted-foreground">
          {destination}
        </p>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full bg-brand transition-all duration-700"
          style={{ width: `${p * 100}%` }}
        />
      </div>

      <Panel className="mt-4 border-primary/40">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-display text-sm font-semibold">
            <ShieldCheck className="h-4 w-4 text-primary" />
            AI Safety Sentinel
          </div>
          <span className="flex items-center gap-1 text-[10px] font-semibold text-primary">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
            Monitoring
          </span>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
          {[
            ["Route", "On path", "99%"],
            ["Speed", "Normal", "28 mph"],
            ["Stops", "Expected", "0 anomalies"],
          ].map(([k, v, m]) => (
            <div key={k} className="rounded-lg bg-primary/10 p-2">
              <CheckCircle2 className="mx-auto h-4 w-4 text-primary" />
              <div className="mt-1 font-semibold">{k}</div>
              <div className="text-muted-foreground">{v}</div>
              <div className="text-[10px] text-muted-foreground">{m}</div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2 text-[11px] text-muted-foreground">
          <Activity className="h-3.5 w-3.5 text-accent" />
          Route deviation &gt; 400 m or unusual stop triggers a silent check-in.
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            onClick={() => {
              setShared(true);
              toast.success("Live trip shared with Mom & Alex");
            }}
            className={cn(
              "tactile flex items-center justify-center gap-2 rounded-lg border py-2.5 text-sm font-semibold",
              shared && "border-accent text-accent",
            )}
          >
            <Share2 className="h-4 w-4" />
            {shared ? "Sharing live" : "Share trip"}
          </button>
          <button
            onClick={() => setCheckin(true)}
            className="tactile flex items-center justify-center gap-2 rounded-lg border py-2.5 text-sm font-semibold"
          >
            <BellRing className="h-4 w-4" />
            Silent check-in
          </button>
        </div>
        <button
          onClick={() => toast.error("Emergency services & trusted contacts alerted (demo)")}
          className="tactile mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-destructive/15 py-2.5 text-sm font-bold text-destructive"
        >
          <Siren className="h-4 w-4" />
          Hold for emergency
        </button>
        {checkin && (
          <div className="mt-3 animate-slide-up rounded-lg bg-muted p-3 text-sm">
            <p className="font-semibold">Discreet check-in: are you okay?</p>
            <div className="mt-2 flex gap-2">
              <button
                onClick={() => {
                  setCheckin(false);
                  toast("Thanks — Sentinel stays on");
                }}
                className="flex-1 rounded-lg bg-primary py-2 text-xs font-bold text-primary-foreground"
              >
                I'm fine
              </button>
              <button
                onClick={() => {
                  setCheckin(false);
                  toast.error("Silent alert sent to safety team");
                }}
                className="flex-1 rounded-lg bg-destructive py-2 text-xs font-bold text-destructive-foreground"
              >
                Need help
              </button>
            </div>
          </div>
        )}
      </Panel>

      <div className="mt-3">
        <DriverCard driver={driver} />
      </div>
      <PrimaryButton className="mt-4" onClick={() => nav({ to: "/receipt" })}>
        {p >= 1 ? "Arrived — view receipt" : "End trip (demo)"}
      </PrimaryButton>
    </AppShell>
  );
}

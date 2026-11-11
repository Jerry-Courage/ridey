import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Footprints, Lightbulb, MapPin } from "lucide-react";
import { AppShell, Panel, PrimaryButton } from "@/components/app/AppShell";
import { MockMap } from "@/components/app/MockMap";
import { DriverCard } from "@/components/app/DriverCard";
import { USER_POS } from "@/lib/mock-data";
import { useRide } from "@/context/ride-context";
import type { LatLng } from "@/lib/types";

export const Route = createFileRoute("/pickup")({
  head: () => ({
    meta: [
      { title: "Smart curb pickup — VelaAI" },
      { name: "description", content: "Walk to the optimal curb zone while your driver approaches. Live ETA and approach radar." },
      { property: "og:title", content: "Smart curb pickup — VelaAI" },
      { property: "og:description", content: "No more 5-minute pickup dance." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PickupPage,
});

const CURB: LatLng = { x: 42.6, y: 42.6 };
const WALK: LatLng[] = [USER_POS, { x: 46, y: 46 }, { x: 42.6, y: 42.6 }];
const DRIVER_PATH: LatLng[] = [{ x: 14, y: 14.6 }, { x: 28.6, y: 14.6 }, { x: 28.6, y: 42.6 }, CURB];
const TOTAL = 180;

function PickupPage() {
  const nav = useNavigate();
  const { driver } = useRide();
  const [left, setLeft] = useState(TOTAL);
  useEffect(() => {
    const id = setInterval(() => setLeft((s) => Math.max(0, s - 3)), 1000);
    return () => clearInterval(id);
  }, []);
  const progress = 1 - left / TOTAL;
  const mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, "0");

  return (
    <AppShell map={<MockMap user={USER_POS} walkPath={WALK} route={DRIVER_PATH} progress={progress}>
      <div className="absolute -translate-x-1/2 -translate-y-full" style={{ left: `${CURB.x}%`, top: `${CURB.y}%` }}>
        <div className="flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[10px] font-bold text-primary-foreground glow-primary"><Lightbulb className="h-3 w-3" />Zone B · lit awning</div>
      </div>
    </MockMap>}>
      <div className="flex items-center gap-4">
        <div className="relative grid h-24 w-24 shrink-0 place-items-center rounded-full border border-primary/30 bg-primary/5">
          <div className="absolute inset-2 rounded-full border border-primary/20" />
          <div className="absolute inset-0 animate-radar rounded-full" style={{ background: "conic-gradient(from 0deg, transparent 70%, color-mix(in oklab, var(--color-primary) 50%, transparent))" }} />
          <span className="absolute h-2 w-2 rounded-full bg-accent" style={{ left: `${50 - (1 - progress) * 35}%`, top: `${30 + progress * 18}%` }} />
          <span className="relative h-2.5 w-2.5 rounded-full bg-primary" />
        </div>
        <div>
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Driver arriving in</p>
          <p className="font-display text-4xl font-bold tabular-nums">{left === 0 ? "Here" : `${mm}:${ss}`}</p>
          <p className="text-xs text-muted-foreground">{(0.9 * (1 - progress)).toFixed(2)} mi away · approaching on 16th St</p>
        </div>
      </div>

      <Panel className="mt-4 border-accent/40">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent"><Footprints className="h-4 w-4" />Curb-aware guidance</div>
        <ol className="mt-3 space-y-3 text-sm">
          <li className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent text-xs font-bold text-accent-foreground">1</span>Walk 60 m north on Mission St (≈1 min)</li>
          <li className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent text-xs font-bold text-accent-foreground">2</span>Cross at the signal toward the blue lit awning</li>
          <li className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground"><MapPin className="h-3 w-3" /></span>Wait at <b>Zone B</b> — legal stop, no U-turn needed. Saves ~3 min.</li>
        </ol>
      </Panel>

      <div className="mt-3"><DriverCard driver={driver} /></div>
      <PrimaryButton className="mt-4" onClick={() => nav({ to: "/trip" })}>I'm in the car — start trip</PrimaryButton>
    </AppShell>
  );
}

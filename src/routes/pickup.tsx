import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Footprints, Lightbulb, MapPin, Navigation, Clock, ShieldCheck, Star } from "lucide-react";
import { AppShell, Panel, PrimaryButton } from "@/components/app/AppShell";
import { MockMap } from "@/components/app/MockMap";
import { DriverCard } from "@/components/app/DriverCard";
import { USER_POS } from "@/lib/mock-data";
import { useRide } from "@/context/ride-context";
import type { LatLng } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/pickup")({
  head: () => ({
    meta: [
      { title: "Arrival Radar — Ridey Premium" },
      { name: "description", content: "Intelligent arrival guidance with real-time radar and curb-aware instructions." },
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
        <div className="flex items-center gap-2 rounded-full bg-primary px-4 py-1.5 text-[10px] font-black uppercase tracking-widest text-primary-foreground shadow-2xl animate-bounce">
          <Lightbulb className="h-3 w-3" />
          Optimized Point
        </div>
      </div>
    </MockMap>}>
      <div className="animate-slide-up pb-10">
        <div className="flex items-center gap-6 mb-8">
          <div className="relative group shrink-0">
            {/* Visual Radar */}
            <div className="absolute inset-0 bg-primary/20 rounded-full blur-2xl group-hover:bg-primary/40 transition-all duration-700" />
            <div className="relative grid h-28 w-28 place-items-center rounded-full border border-primary/20 bg-card shadow-2xl">
              <div className="absolute inset-3 rounded-full border border-primary/10" />
              <div className="absolute inset-0 animate-radar rounded-full" style={{ background: "conic-gradient(from 0deg, transparent 75%, color-mix(in oklab, var(--color-primary) 40%, transparent))" }} />
              {/* Approaching Point */}
              <div 
                className="absolute h-3 w-3 rounded-full bg-primary shadow-[0_0_12px_var(--color-primary)] transition-all duration-1000" 
                style={{ 
                  left: `${50 - (1 - progress) * 40}%`, 
                  top: `${30 + progress * 20}%` 
                }} 
              />
              <div className="relative h-4 w-4 rounded-full bg-accent animate-pulse shadow-[0_0_15px_var(--color-accent)]" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.3em] text-primary mb-1">
              <Navigation className="h-3 w-3 fill-primary" />
              Real-time Arrival
            </div>
            <p className="font-display text-5xl font-black tabular-nums tracking-tighter">
              {left === 0 ? "Arrived" : `${mm}:${ss}`}
            </p>
            <p className="text-xs font-bold text-muted-foreground mt-1 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
              {(0.9 * (1 - progress)).toFixed(2)} mi away • 16th Street
            </p>
          </div>
        </div>

        {/* Intelligence Insight */}
        <Panel className="mb-6 bg-accent/5 border-accent/20 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-3 opacity-5">
            <Footprints className="h-16 w-16 text-accent" />
          </div>
          <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-accent mb-4">
            <Lightbulb className="h-3 w-3 fill-accent" />
            Curb-Aware Intelligence
          </div>
          <ol className="space-y-4">
            {[
              { step: 1, text: "Walk 60m North to Mission intersection", sub: "Estimated 55s walk" },
              { step: 2, text: "Wait at the Blue Awning (Zone B)", sub: "Optimal for traffic flow" },
              { step: "B", text: "Legal standing zone secured", sub: "No U-turns required for pickup" }
            ].map((item, i) => (
              <li key={i} className="flex gap-4 group">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-card border border-white/5 text-xs font-black text-accent shadow-sm group-hover:bg-accent group-hover:text-accent-foreground transition-all">
                  {item.step}
                </span>
                <div>
                  <p className="text-sm font-bold leading-none mb-1">{item.text}</p>
                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{item.sub}</p>
                </div>
              </li>
            ))}
          </ol>
        </Panel>

        <div className="mb-6">
          <div className="flex items-center justify-between mb-4 px-1">
            <h2 className="text-[10px] font-black uppercase tracking-[0.25em] text-muted-foreground flex items-center gap-2">
              <Star className="h-3 w-3 fill-muted-foreground/20" />
              Verified Partner
            </h2>
            <div className="flex items-center gap-1 text-[10px] font-black text-primary uppercase">
              <ShieldCheck className="h-3 w-3" /> Secure Ride
            </div>
          </div>
          <DriverCard driver={driver} />
        </div>

        <PrimaryButton 
          className="h-16 text-lg tracking-tight bg-brand" 
          onClick={() => nav({ to: "/trip" })}
        >
          Confirm Entry & Start Trip
        </PrimaryButton>
        
        <p className="mt-6 text-center text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground/40 italic px-6">
          By boarding, you agree to our Terms of Conduct and safety protocols.
        </p>
      </div>
    </AppShell>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Power, TrendingUp, Brain, Check, X, DollarSign } from "lucide-react";
import { toast } from "sonner";
import { AppShell, Panel } from "@/components/app/AppShell";
import { MockMap } from "@/components/app/MockMap";
import { Slider } from "@/components/ui/slider";
import { DEMAND, USER_POS } from "@/lib/mock-data";
import { fetchTripOffers } from "@/services/api";
import { useRide } from "@/context/ride-context";
import { cn } from "@/lib/utils";
import type { TripOffer } from "@/lib/types";

export const Route = createFileRoute("/driver")({
  head: () => ({
    meta: [
      { title: "Driver Partner — VelaAI demand & earnings" },
      { name: "description", content: "AI demand heatmaps, transparent earnings calculator and smart trip offers for driver partners." },
      { property: "og:title", content: "Driver Partner — VelaAI" },
      { property: "og:description", content: "Know exactly what you earn and where demand is heading." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DriverPage,
});

function DriverPage() {
  const { setMode } = useRide();
  useEffect(() => setMode("driver"), [setMode]);
  const [online, setOnline] = useState(true);
  const [hours, setHours] = useState([6]);
  const [offers, setOffers] = useState<TripOffer[]>([]);
  useEffect(() => { fetchTripOffers().then(setOffers); }, []);

  const tripsPerHr = 2.4, avgFare = 21.5, share = 0.73, perMileCost = 0.09, milesPerHr = 18;
  const gross = hours[0]! * tripsPerHr * avgFare;
  const yours = gross * share;
  const cost = hours[0]! * milesPerHr * perMileCost;
  const net = yours - cost;

  return (
    <AppShell map={<MockMap heatmap={DEMAND} user={USER_POS}>
      <div className="glass absolute bottom-10 left-3 rounded-2xl px-3 py-2 text-xs lg:bottom-4">
        <div className="flex items-center gap-3"><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-destructive" />1.8× SoMa</span><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-warning" />1.4×</span><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-primary" />Normal</span></div>
      </div>
    </MockMap>}>
      <div className="flex items-center justify-between">
        <div><h1 className="text-xl font-bold">Driver Partner</h1><p className="text-xs text-muted-foreground">Today · $142.80 earned · 7 trips</p></div>
        <button onClick={() => setOnline(!online)} className={cn("tactile flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold", online ? "bg-primary text-primary-foreground glow-primary" : "bg-muted")}><Power className="h-4 w-4" />{online ? "Online" : "Offline"}</button>
      </div>

      <Panel className="mt-4">
        <div className="flex items-center gap-2 font-display text-sm font-semibold"><TrendingUp className="h-4 w-4 text-accent" />AI demand forecast</div>
        <p className="mt-2 text-sm">Head to <b>SoMa / 4th & King</b> — Giants game ends in 22 min. Predicted 1.8× demand for 40 min.</p>
      </Panel>

      <h2 className="mt-5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Smart trip offers</h2>
      <div className="mt-2 space-y-2">
        {offers.map((o) => (
          <div key={o.id} className="rounded-2xl border bg-background/50 p-3 animate-slide-up">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0"><div className="truncate text-sm font-semibold">{o.pickup} → {o.dropoff}</div><div className="text-xs text-muted-foreground">{o.miles} mi · {o.minutes} min · ${(o.payout / o.minutes * 60).toFixed(0)}/hr</div></div>
              <div className="text-right"><div className="font-display text-lg font-bold">${o.payout.toFixed(2)}</div><div className={cn("text-[10px] font-bold", o.aiScore > 80 ? "text-primary" : o.aiScore > 65 ? "text-warning" : "text-destructive")}>AI score {o.aiScore}</div></div>
            </div>
            <p className="mt-2 flex gap-1.5 text-xs text-muted-foreground"><Brain className="h-3.5 w-3.5 shrink-0 text-accent" />{o.reason}</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button onClick={() => { setOffers(offers.filter((x) => x.id !== o.id)); toast("Offer declined — no penalty"); }} className="tactile flex items-center justify-center gap-1 rounded-xl border py-2 text-xs font-semibold"><X className="h-3.5 w-3.5" />Decline</button>
              <button onClick={() => { setOffers(offers.filter((x) => x.id !== o.id)); toast.success(`Accepted · navigating to ${o.pickup}`); }} className="tactile flex items-center justify-center gap-1 rounded-xl bg-primary py-2 text-xs font-bold text-primary-foreground"><Check className="h-3.5 w-3.5" />Accept</button>
            </div>
          </div>
        ))}
        {!offers.length && <p className="rounded-2xl border border-dashed p-4 text-center text-sm text-muted-foreground">Waiting for new offers…</p>}
      </div>

      <Panel className="mt-4">
        <div className="flex items-center gap-2 font-display text-sm font-semibold"><DollarSign className="h-4 w-4 text-primary" />Earnings calculator</div>
        <div className="mt-3 flex items-center justify-between text-sm"><span>Hours online</span><b>{hours[0]} h</b></div>
        <Slider className="mt-2" min={1} max={12} step={1} value={hours} onValueChange={setHours} />
        <dl className="mt-4 space-y-1.5 text-sm">
          <div className="flex justify-between"><dt className="text-muted-foreground">Rider fares ({(hours[0]! * tripsPerHr).toFixed(0)} trips × ${avgFare})</dt><dd>${gross.toFixed(2)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Your share (fixed {share * 100}%)</dt><dd>${yours.toFixed(2)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Platform fee ({Math.round((1 - share) * 100)}%)</dt><dd>−${(gross - yours).toFixed(2)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">EV charging est.</dt><dd>−${cost.toFixed(2)}</dd></div>
          <div className="flex justify-between border-t pt-2 font-display text-base font-bold"><dt>Net take-home</dt><dd className="text-primary">${net.toFixed(2)}</dd></div>
        </dl>
        <p className="mt-2 text-[11px] text-muted-foreground">Algorithmic transparency: your share is never changed by rider surge — surge goes 100% to you.</p>
      </Panel>
    </AppShell>
  );
}

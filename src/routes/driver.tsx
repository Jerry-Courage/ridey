import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Power,
  TrendingUp,
  Brain,
  Check,
  X,
  DollarSign,
  Zap,
  MapPin,
  Navigation,
  History,
  Target,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell, Panel } from "@/components/app/AppShell";
import { MockMap } from "@/components/app/MockMap";
import { Slider } from "@/components/ui/slider";
import { DEMAND, USER_POS } from "@/lib/mock-data";
import { fetchTripOffers, acceptTrip } from "@/services/api";
import { cn } from "@/lib/utils";
import { useAccount } from "@/context/account-context";
import { getStoredToken, getStoredUser } from "@/lib/local-auth";
import type { TripOffer } from "@/lib/types";

export const Route = createFileRoute("/driver")({
  ssr: false,
  beforeLoad: async () => {
    const token = getStoredToken();
    const user = getStoredUser();
    if (!token || !user) throw redirect({ to: "/driver-onboarding" });
    if (!user.is_driver) throw redirect({ to: "/" });
  },
  head: () => ({
    meta: [
      { title: "Driver Command — Ridey Premium" },
      {
        name: "description",
        content:
          "Intelligent driver dashboard with real-time demand heatmaps and AI-driven offer scoring.",
      },
    ],
  }),
  component: DriverPage,
});

function DriverPage() {
  const { user } = useAccount();
  const [online, setOnline] = useState(true);
  const [hours, setHours] = useState([6]);
  const [offers, setOffers] = useState<TripOffer[]>([]);
  useEffect(() => {
    fetchTripOffers().then(setOffers);
    const interval = setInterval(() => {
      fetchTripOffers().then(setOffers);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  async function accept(oId: string) {
    try {
      await acceptTrip({ data: { trip_id: oId, driver_id: user?.id ?? "driver" } });
      setOffers(offers.filter((x) => x.id !== oId));
      toast.success("Route Locked & Accepted");
    } catch {
      toast.error("Could not accept offer");
    }
  }

  const tripsPerHr = 2.4,
    avgFare = 21.5,
    share = 0.73,
    perMileCost = 0.09,
    milesPerHr = 18;
  const gross = hours[0]! * tripsPerHr * avgFare;
  const yours = gross * share;
  const cost = hours[0]! * milesPerHr * perMileCost;
  const net = yours - cost;

  const driverName = user?.display_name?.split(" ")[0] || "Partner";

  return (
    <AppShell
      map={
        <MockMap heatmap={DEMAND} user={USER_POS}>
          <div className="glass absolute bottom-10 left-3 rounded-2xl px-4 py-2 text-[10px] font-black uppercase tracking-widest lg:bottom-4 border border-white/10 shadow-2xl">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-destructive animate-pulse" /> 1.8× SoMa
              </span>
              <span className="flex items-center gap-1.5 opacity-60">
                <span className="h-1.5 w-1.5 rounded-full bg-warning" /> 1.4× Mission
              </span>
              <span className="flex items-center gap-1.5 opacity-40">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" /> Normal
              </span>
            </div>
          </div>
        </MockMap>
      }
    >
      <div className="animate-slide-up pb-10">
        <header className="flex items-center justify-between mb-8">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-primary mb-1">
              Driver Partner · {driverName}
            </p>
            <h1 className="text-3xl font-black tracking-tight leading-none">$142.80</h1>
            <p className="text-[11px] font-bold text-muted-foreground mt-2 uppercase tracking-tighter italic">
              Session Balance • 7 Trips Completed
            </p>
          </div>
          <button
            onClick={() => {
              setOnline(!online);
              toast(online ? "Going offline…" : "Connecting to network…", {
                icon: <Power className="h-4 w-4" />,
              });
            }}
            className={cn(
              "tactile flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-black uppercase tracking-widest transition-all shadow-xl",
              online
                ? "bg-primary text-primary-foreground shadow-primary/20"
                : "bg-muted border border-white/5 text-muted-foreground",
            )}
          >
            <Power className="h-4 w-4" />
            {online ? "Online" : "Connect"}
          </button>
        </header>

        <Panel className="mb-8 bg-accent/5 border-accent/20 relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-3 opacity-5 group-hover:scale-110 transition-transform duration-700">
            <TrendingUp className="h-16 w-16 text-accent" />
          </div>
          <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-accent mb-4">
            <Target className="h-3.5 w-3.5 fill-accent" />
            High Demand Protocol
          </div>
          <p className="text-sm font-bold leading-relaxed">
            Direct routing advised to{" "}
            <span className="text-accent underline decoration-accent/30 underline-offset-4">
              SoMa / 4th & King
            </span>
            . Giants game concludes in 22 min. Predicted{" "}
            <span className="font-black text-accent">1.8× surge</span> windows active for 40 min.
          </p>
        </Panel>

        <section className="mb-10">
          <div className="flex items-center justify-between mb-4 px-1">
            <h2 className="text-[10px] font-black uppercase tracking-[0.25em] text-muted-foreground flex items-center gap-2">
              <Zap className="h-3 w-3 fill-muted-foreground/20" />
              Intelligent Offers
            </h2>
            <div className="bg-primary/10 px-2 py-0.5 rounded-full border border-primary/20">
              <span className="text-[8px] font-black text-primary uppercase">Auto-Refresh</span>
            </div>
          </div>

          <div className="space-y-3">
            {offers.map((o) => (
              <div
                key={o.id}
                className="group rounded-3xl border border-white/5 bg-muted/20 p-5 transition-all hover:bg-muted/40 hover:shadow-2xl animate-slide-up"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="h-8 w-8 rounded-xl bg-primary/20 flex items-center justify-center shrink-0">
                        <MapPin className="h-4 w-4 text-primary" />
                      </div>
                      <div className="truncate text-base font-black tracking-tight">
                        {o.pickup} → {o.dropoff}
                      </div>
                    </div>
                    <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-3">
                      <span>{o.miles} MI</span>
                      <span className="w-1 h-1 rounded-full bg-white/20" />
                      <span>{o.minutes} MIN</span>
                      <span className="w-1 h-1 rounded-full bg-white/20" />
                      <span className="text-primary">
                        ${((o.payout / o.minutes) * 60).toFixed(0)}/HR EST.
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-display text-2xl font-black tracking-tighter text-primary">
                      ${o.payout.toFixed(2)}
                    </div>
                    <div
                      className={cn(
                        "mt-1 py-0.5 px-2 rounded-lg text-[8px] font-black uppercase tracking-widest inline-block border",
                        o.aiScore > 80
                          ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                          : o.aiScore > 65
                            ? "bg-warning/10 text-warning border-warning/20"
                            : "bg-destructive/10 text-destructive border-destructive/20",
                      )}
                    >
                      {o.aiScore}% Match
                    </div>
                  </div>
                </div>

                <div className="mt-4 p-3 rounded-2xl bg-black/20 border border-white/5 flex gap-3 items-start">
                  <Brain className="h-4 w-4 text-accent shrink-0 mt-0.5" />
                  <p className="text-xs font-medium text-muted-foreground italic leading-tight">
                    {o.reason}
                  </p>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <button
                    onClick={() => {
                      setOffers(offers.filter((x) => x.id !== o.id));
                      toast("Offer Archive Updated");
                    }}
                    className="tactile flex items-center justify-center gap-2 py-3 rounded-xl border border-white/10 bg-card text-xs font-black uppercase tracking-widest hover:bg-muted transition-all"
                  >
                    <X className="h-3.5 w-3.5" />
                    Decline
                  </button>
                  <button
                    onClick={() => accept(o.id)}
                    className="tactile flex items-center justify-center gap-2 py-3 rounded-xl bg-primary text-primary-foreground text-xs font-black uppercase tracking-widest shadow-lg shadow-primary/20"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Accept Offer
                  </button>
                </div>
              </div>
            ))}
            {!offers.length && (
              <div className="p-12 rounded-[32px] border border-dashed border-white/10 flex flex-col items-center justify-center text-center opacity-60">
                <div className="h-16 w-16 rounded-full bg-muted/40 flex items-center justify-center mb-4">
                  <Zap className="h-8 w-8 text-muted-foreground/30 animate-pulse" />
                </div>
                <p className="text-sm font-black uppercase tracking-widest text-muted-foreground">
                  Scanning Network For Trips…
                </p>
              </div>
            )}
          </div>
        </section>

        <Panel className="bg-muted/20 border-white/5 relative overflow-hidden">
          <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-primary mb-6">
            <DollarSign className="h-3.5 w-3.5 fill-primary" />
            Earnings Efficiency Matrix
          </div>

          <div className="space-y-6">
            <div className="flex items-end justify-between px-1">
              <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                Planned Capacity
              </span>
              <span className="text-xl font-black">
                {hours[0]} <span className="text-xs opacity-40">HOURS</span>
              </span>
            </div>
            <Slider
              className="mt-2"
              min={1}
              max={12}
              step={1}
              value={hours}
              onValueChange={setHours}
            />

            <div className="space-y-3 pt-4 border-t border-white/5">
              {[
                ["Total Gross Fares", gross, "text-foreground"],
                ["Driver Service Ratio (73%)", yours, "text-emerald-400"],
                ["Network Platform Fee", -(gross - yours), "text-muted-foreground"],
                ["Projected EV Utility Cost", -cost, "text-muted-foreground"],
              ].map(([label, value, color], i) => (
                <div
                  key={i}
                  className="flex justify-between items-center text-xs font-bold uppercase tracking-tighter"
                >
                  <span className="text-muted-foreground/60">{label as string}</span>
                  <span className={cn("tabular-nums", color as string)}>
                    ${Math.abs(value as number).toFixed(2)}
                  </span>
                </div>
              ))}

              <div className="flex justify-between items-center pt-6 mt-4 border-t-2 border-white/5">
                <div className="flex flex-col">
                  <span className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">
                    Est. Take-Home
                  </span>
                  <span className="text-3xl font-black tracking-tighter leading-none mt-1">
                    ${net.toFixed(2)}
                  </span>
                </div>
                <History className="h-8 w-8 text-white/5" />
              </div>
            </div>
          </div>
        </Panel>
      </div>
    </AppShell>
  );
}

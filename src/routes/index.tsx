import { createFileRoute, useNavigate, redirect } from "@tanstack/react-router";
import { useState } from "react";
import {
  Home,
  Briefcase,
  Plane,
  Search,
  Mic,
  Sparkles,
  Send,
  Loader2,
  Zap,
  Clock,
  MapPin,
  Navigation,
  History,
  Star,
} from "lucide-react";
import { AppShell, Panel, PrimaryButton } from "@/components/app/AppShell";
import { MockMap } from "@/components/app/MockMap";
import { NEARBY_DRIVERS, SAVED_PLACES, USER_POS, AI_PROMPTS } from "@/lib/mock-data";
import { useRide } from "@/context/ride-context";
import { parseIntent } from "@/services/api";
import { cn } from "@/lib/utils";
import city from "@/assets/ridey-city.jpg";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useAccount } from "@/context/account-context";
import { getStoredToken, getStoredUser } from "@/lib/local-auth";
import type { ParsedIntent } from "@/lib/types";

export const Route = createFileRoute("/")({
  ssr: false,
  beforeLoad: async () => {
    const token = getStoredToken();
    const user = getStoredUser();
    if (!token || !user) throw redirect({ to: "/onboarding" });
    if (user.is_driver) throw redirect({ to: "/driver" });
  },
  head: () => ({
    meta: [
      { title: "Ridey — Premium AI Transport" },
      {
        name: "description",
        content:
          "Intelligent ride-hailing with a premium midnight aesthetic and AI-first dispatch.",
      },
    ],
  }),
  component: HomePage,
});

const ICONS = { home: Home, work: Briefcase, plane: Plane };

function HomePage() {
  const nav = useNavigate();
  const { user } = useAccount();
  const { setDestination, setIntent, setTier, setPrefs, prefs } = useRide();
  const [mode, setMode] = useState<"search" | "ai">("ai");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [parsed, setParsed] = useState<ParsedIntent | null>(null);

  async function runAI(text: string) {
    if (!text.trim()) return;
    setLoading(true);
    const r = await parseIntent(text);
    setParsed(r);
    setLoading(false);
  }

  function confirmAI() {
    if (!parsed) return;
    setIntent(parsed);
    if (parsed.destination) setDestination(parsed.destination);
    if (parsed.tier) setTier(parsed.tier);
    setPrefs({ ...prefs, quiet: !!parsed.quiet, luggage: !!parsed.bags });
    nav({ to: "/ride" });
  }

  function voice() {
    setListening(true);
    setTimeout(() => {
      setListening(false);
      setQuery("Ride to SFO, keep it quiet");
      runAI("Ride to SFO, keep it quiet");
    }, 1800);
  }

  const firstName = user?.display_name?.split(" ")[0] || "there";

  return (
    <AppShell map={<MockMap drivers={NEARBY_DRIVERS} user={USER_POS} pickupRadius />}>
      <div className="animate-slide-up">
        <header className="mb-6">
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-primary mb-2">
            Welcome Back
          </p>
          <h1 className="text-3xl font-black tracking-tight leading-none">
            Where to, {firstName}?
          </h1>
        </header>

        {/* Mode Selector */}
        <div className="flex p-1 rounded-2xl bg-muted/40 border border-white/5 mb-6">
          {(["ai", "search"] as const).map((m) => (
            <button
              key={m}
              onClick={() => {
                setMode(m);
                setParsed(null);
              }}
              className={cn(
                "flex-1 tactile flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold transition-all",
                mode === m
                  ? "bg-card text-foreground shadow-xl ring-1 ring-white/5"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {m === "ai" ? (
                <>
                  <Sparkles className="h-4 w-4 text-primary" /> AI Assistant
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" /> Standard Search
                </>
              )}
            </button>
          ))}
        </div>

        {mode === "ai" ? (
          <div className="space-y-4">
            <div
              className={cn(
                "rounded-2xl border border-white/5 bg-background/40 backdrop-blur-xl p-1.5 transition-all duration-500",
                (loading || listening) &&
                  "ring-2 ring-primary/20 bg-primary/5 shadow-2xl shadow-primary/10",
              )}
            >
              <div className="flex items-center gap-3 px-3">
                <Sparkles
                  className={cn(
                    "h-5 w-5 shrink-0 transition-colors",
                    loading ? "text-primary animate-pulse" : "text-muted-foreground",
                  )}
                />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && runAI(query)}
                  placeholder={
                    listening ? "Listening for instructions…" : "How can I help you move today?"
                  }
                  className="min-w-0 flex-1 bg-transparent py-4 text-base font-medium outline-none placeholder:text-muted-foreground/60"
                />
                <button
                  aria-label="Voice"
                  onClick={voice}
                  className={cn(
                    "tactile grid h-10 w-10 place-items-center rounded-xl transition-all",
                    listening
                      ? "bg-destructive text-destructive-foreground animate-pulse shadow-lg shadow-destructive/20"
                      : "bg-muted hover:bg-muted-foreground/10",
                  )}
                >
                  <Mic className="h-5 w-5" />
                </button>
                <button
                  aria-label="Send"
                  onClick={() => runAI(query)}
                  className="tactile grid h-10 w-10 place-items-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/20"
                >
                  {loading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Send className="h-5 w-5" />
                  )}
                </button>
              </div>
            </div>

            {!parsed && !loading && (
              <div className="flex flex-wrap gap-2 pt-2">
                {AI_PROMPTS.slice(0, 3).map((p) => (
                  <button
                    key={p}
                    onClick={() => {
                      setQuery(p);
                      runAI(p);
                    }}
                    className="tactile px-4 py-2 rounded-full border border-white/5 bg-muted/20 text-[11px] font-bold text-muted-foreground hover:bg-muted/40 hover:text-foreground transition-all"
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}

            {parsed && (
              <Panel className="animate-slide-up border-primary/20 bg-primary/5 relative overflow-hidden">
                <div className="absolute top-0 right-0 p-3 opacity-5 pointer-events-none">
                  <Zap className="h-16 w-16 text-primary" />
                </div>
                <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-primary mb-3">
                  <Zap className="h-3 w-3 fill-primary" />
                  Intelligence Applied
                </div>
                <p className="text-lg font-bold leading-tight mb-4">{parsed.summary}</p>
                {parsed.arriveBy && (
                  <div className="flex items-center gap-2 py-2 px-3 rounded-lg bg-black/20 w-fit mb-5">
                    <Clock className="h-3.5 w-3.5 text-primary" />
                    <p className="text-xs font-bold text-muted-foreground">
                      Arrive by {parsed.arriveBy}
                    </p>
                  </div>
                )}
                <div className="flex gap-3 pt-2">
                  <PrimaryButton onClick={confirmAI} className="flex-1 h-14">
                    Confirm & Dispatch
                  </PrimaryButton>
                  <Button
                    variant="outline"
                    onClick={() => setParsed(null)}
                    className="h-14 px-6 rounded-xl border-white/5 bg-muted/20 font-bold"
                  >
                    Edit
                  </Button>
                </div>
              </Panel>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="group flex items-center gap-4 p-4 rounded-2xl border border-white/5 bg-muted/20 transition-all hover:bg-muted/30">
              <div className="h-10 w-10 rounded-xl bg-accent/20 flex items-center justify-center text-accent ring-1 ring-accent/20 transition-transform group-hover:scale-110">
                <Navigation className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground leading-none mb-1">
                  Current Origin
                </p>
                <p className="text-base font-bold">Mission District, SF</p>
              </div>
            </div>

            <div className="group flex items-center gap-4 p-1.5 rounded-2xl border border-primary/20 bg-primary/5 transition-all hover:shadow-xl hover:shadow-primary/5">
              <div className="h-12 w-12 rounded-xl bg-primary flex items-center justify-center text-primary-foreground shadow-lg transition-transform group-hover:scale-105">
                <MapPin className="h-6 w-6" />
              </div>
              <input
                placeholder="Where are you going?"
                className="flex-1 bg-transparent px-2 py-3 text-lg font-bold outline-none placeholder:text-muted-foreground/40"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    setDestination((e.target as HTMLInputElement).value || "500 Howard St");
                    nav({ to: "/ride" });
                  }
                }}
              />
            </div>
          </div>
        )}

        {/* Saved Destinations */}
        <section className="mt-10">
          <div className="flex items-center justify-between mb-4 px-1">
            <h2 className="text-xs font-black uppercase tracking-[0.25em] text-muted-foreground flex items-center gap-2">
              <Star className="h-3 w-3 fill-muted-foreground/20" />
              Frequent Destinations
            </h2>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {SAVED_PLACES.map((p) => {
              const Icon = ICONS[p.icon];
              return (
                <button
                  key={p.id}
                  onClick={() => {
                    setDestination(p.address);
                    setIntent(null);
                    nav({ to: "/ride" });
                  }}
                  className="group tactile flex flex-col items-center p-4 rounded-3xl border border-white/5 bg-card hover:bg-muted/40 transition-all shadow-sm hover:shadow-2xl"
                >
                  <div className="h-12 w-12 rounded-2xl bg-muted/40 flex items-center justify-center mb-3 group-hover:bg-primary/20 group-hover:text-primary transition-colors">
                    <Icon className="h-6 w-6" />
                  </div>
                  <span className="text-[11px] font-black uppercase tracking-widest text-center truncate w-full">
                    {p.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Featured Card */}
        <section className="mt-10 mb-8 relative group">
          <div className="absolute inset-0 bg-primary/20 rounded-[32px] blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-700" />
          <div className="relative rounded-[32px] overflow-hidden border border-white/5 bg-card shadow-2xl shadow-black/40">
            <img
              src={city}
              width={1536}
              height={1024}
              alt="Premium Ridey Vehicle"
              className="aspect-[2.2/1] w-full object-cover transition-transform duration-[3s] group-hover:scale-110"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-card via-transparent to-transparent" />
            <div className="absolute bottom-6 left-6 right-6 flex items-end justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-1">
                  New Experience
                </p>
                <h3 className="text-xl font-bold leading-tight">
                  Elevated Travel.
                  <br />
                  Intelligent Motion.
                </h3>
              </div>
              <Button
                size="sm"
                className="rounded-xl font-bold bg-white text-black hover:bg-white/90 shadow-xl"
                asChild
              >
                <Link to="/onboarding">View Story</Link>
              </Button>
            </div>
          </div>
        </section>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 gap-3 mb-10">
          <button
            onClick={() => nav({ to: "/schedule" })}
            className="group tactile flex items-center gap-3 p-4 rounded-2xl bg-muted/20 border border-white/5 hover:bg-muted/40 transition-all"
          >
            <div className="h-10 w-10 rounded-xl bg-card flex items-center justify-center group-hover:bg-primary/10 transition-colors">
              <Clock className="h-5 w-5 text-primary" />
            </div>
            <span className="text-sm font-bold">Schedule</span>
          </button>
          <button
            onClick={() => nav({ to: "/activity" })}
            className="group tactile flex items-center gap-3 p-4 rounded-2xl bg-muted/20 border border-white/5 hover:bg-muted/40 transition-all"
          >
            <div className="h-10 w-10 rounded-xl bg-card flex items-center justify-center group-hover:bg-accent/10 transition-colors">
              <History className="h-5 w-5 text-accent" />
            </div>
            <span className="text-sm font-bold">History</span>
          </button>
        </div>
      </div>
    </AppShell>
  );
}

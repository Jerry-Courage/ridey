import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Home, Briefcase, Plane, Search, Mic, Sparkles, Send, Loader2, Crosshair, Clock, Zap } from "lucide-react";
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
import type { ParsedIntent } from "@/lib/types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ridey — Book a ride with your AI copilot" },
      { name: "description", content: "Search or just tell the AI copilot where you're going. Live drivers, saved places and smart dispatch." },
      { property: "og:title", content: "Ridey — Book a ride with your AI copilot" },
      { property: "og:description", content: "Conversational and voice ride dispatch with live driver map." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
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
    setTimeout(() => { setListening(false); setQuery((AI_PROMPTS[0] ?? "Ride to SFO")); runAI((AI_PROMPTS[0] ?? "Ride to SFO")); }, 1800);
  }

  return (
    <AppShell map={<MockMap drivers={NEARBY_DRIVERS} user={USER_POS} pickupRadius>
      
      <div className="glass absolute bottom-10 left-3 flex items-center gap-2 rounded-lg px-3 py-2 text-xs lg:bottom-4">
        <span className="h-2 w-2 rounded-full bg-primary animate-pulse" /> {NEARBY_DRIVERS.length} EVs nearby · ~3 min
      </div>
    </MockMap>}>
      <h1 className="text-2xl font-bold">Where to{user?.user_metadata.display_name ? `, ${String(user.user_metadata.display_name).split(" ")[0]}` : ""}?</h1>
      <p className="text-sm text-muted-foreground">Mission District · San Francisco</p>

      <div className="mt-4 grid grid-cols-2 rounded-lg bg-muted p-1 text-sm font-semibold">
        {(["ai", "search"] as const).map((m) => (
          <button key={m} onClick={() => setMode(m)} className={cn("tactile flex items-center justify-center gap-1.5 rounded-lg py-2", mode === m ? "bg-card shadow" : "text-muted-foreground")}>
            {m === "ai" ? <><Sparkles className="h-4 w-4 text-primary" /> AI Copilot</> : <><Search className="h-4 w-4" /> Search</>}
          </button>
        ))}
      </div>

      {mode === "ai" ? (
        <div className="mt-3 space-y-3">
          <div className={cn("rounded-lg border bg-background/60 p-1 transition-shadow", (loading || listening) && "glow-accent")}>
            <div className="flex items-center gap-2 px-2">
              <Sparkles className="h-4 w-4 shrink-0 text-primary" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && runAI(query)}
                placeholder={listening ? "Listening…" : "Tell me where & how you want to ride"} className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground" />
              <button aria-label="Voice" onClick={voice} className={cn("tactile grid h-9 w-9 place-items-center rounded-lg", listening ? "bg-destructive text-destructive-foreground animate-pulse" : "bg-muted")}><Mic className="h-4 w-4" /></button>
              <button aria-label="Send" onClick={() => runAI(query)} className="tactile grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </div>
          </div>
          {!parsed && (
            <div className="flex flex-wrap gap-2">
              {AI_PROMPTS.map((p) => (
                <button key={p} onClick={() => { setQuery(p); runAI(p); }} className="tactile rounded-full border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground">{p}</button>
              ))}
            </div>
          )}
          {parsed && (
            <Panel className="animate-slide-up border-primary/40">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary"><Zap className="h-3.5 w-3.5" /> Copilot understood</div>
              <p className="mt-2 font-display font-semibold">{parsed.summary}</p>
              {parsed.arriveBy && <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><Clock className="h-3 w-3" /> Leave by 3:38 PM to arrive {parsed.arriveBy} with 9 min buffer</p>}
              <div className="mt-3 flex gap-2">
                <PrimaryButton onClick={confirmAI}>Review & book</PrimaryButton>
                <button onClick={() => setParsed(null)} className="tactile rounded-lg border px-4 text-sm">Edit</button>
              </div>
            </Panel>
          )}
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          <div className="flex items-center gap-3 rounded-lg border bg-background/60 px-3 py-3 text-sm">
            <span className="h-2.5 w-2.5 rounded-full bg-accent" /> Current location
          </div>
          <div className="flex items-center gap-3 rounded-lg border bg-background/60 px-3 text-sm">
            <span className="h-2.5 w-2.5 rounded-sm bg-primary" />
            <input placeholder="Search destination" className="flex-1 bg-transparent py-3 outline-none" onKeyDown={(e) => { if (e.key === "Enter") { setDestination((e.target as HTMLInputElement).value || "500 Howard St"); nav({ to: "/ride" }); } }} />
          </div>
        </div>
      )}

      <h2 className="mt-6 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Saved places</h2>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {SAVED_PLACES.map((p) => {
          const Icon = ICONS[p.icon];
          return (
            <button key={p.id} onClick={() => { setDestination(p.address); setIntent(null); nav({ to: "/ride" }); }} className="tactile rounded-lg border bg-background/50 p-3 text-left hover:border-primary/50">
              <Icon className="h-5 w-5 text-accent" />
              <div className="mt-2 text-sm font-semibold">{p.label}</div>
              <div className="truncate text-[11px] text-muted-foreground">{p.address}</div>
            </button>
          );
        })}
      </div>

      <div className="mt-6 flex items-center justify-between"><h2 className="text-xs font-semibold uppercase text-muted-foreground">Your next move</h2><Button variant="link" asChild><Link to="/onboarding">Meet Ridey →</Link></Button></div><img src={city} width={1536} height={1024} alt="Mint electric Ridey car" className="mt-2 aspect-[2.4/1] w-full rounded-lg object-cover" />
      <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
        {[["Schedule ride", Clock], ["Cheapest now", Zap]].map(([l, I]) => {
          const Icon = I as typeof Clock;
          return <button key={l as string} onClick={() => nav({ to: l === "Schedule ride" ? "/schedule" : "/ride" })} className="tactile flex items-center gap-2 rounded-lg bg-muted px-3 py-3 font-semibold"><Icon className="h-4 w-4 text-primary" />{l as string}</button>;
        })}
      </div>
    </AppShell>
  );
}

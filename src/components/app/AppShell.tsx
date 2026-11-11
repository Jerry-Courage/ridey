import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { Moon, Sun, Sparkles, Car, Home, Gauge, Receipt, MapPin } from "lucide-react";
import type { ReactNode } from "react";
import { useRide } from "@/context/ride-context";
import { cn } from "@/lib/utils";

const RIDER_NAV = [
  { to: "/", label: "Home", icon: Home },
  { to: "/ride", label: "Ride", icon: Car },
  { to: "/pickup", label: "Pickup", icon: MapPin },
  { to: "/trip", label: "Trip", icon: Gauge },
  { to: "/receipt", label: "Receipt", icon: Receipt },
] as const;

/** Mobile-first shell: map fills left/top; panel is a bottom sheet on mobile, side panel on desktop. */
export function AppShell({ map, children }: { map: ReactNode; children: ReactNode }) {
  const { mode, setMode, theme, toggleTheme } = useRide();
  const nav = useNavigate();
  const loc = useLocation();

  return (
    <div className="relative flex h-dvh flex-col bg-background text-foreground lg:flex-row">
      <div className="relative h-[42dvh] shrink-0 lg:h-auto lg:flex-1">
        {map}
        <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 p-3">
          <Link to="/" className="glass flex items-center gap-2 rounded-2xl px-3 py-2">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand"><Sparkles className="h-4 w-4 text-primary-foreground" /></span>
            <span className="font-display text-sm font-bold">Vela<span className="text-brand">AI</span></span>
          </Link>
          <div className="flex items-center gap-2">
            <div className="glass flex rounded-2xl p-1 text-xs font-semibold">
              {(["rider", "driver"] as const).map((m) => (
                <button key={m} onClick={() => { setMode(m); nav({ to: m === "driver" ? "/driver" : "/" }); }}
                  className={cn("tactile rounded-xl px-3 py-1.5 capitalize", mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
                  {m}
                </button>
              ))}
            </div>
            <button aria-label="Toggle theme" onClick={toggleTheme} className="glass tactile grid h-9 w-9 place-items-center rounded-2xl">
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>
      </div>

      <section className="relative z-10 -mt-6 flex min-h-0 flex-1 flex-col rounded-t-3xl border-t bg-card shadow-2xl lg:mt-0 lg:w-[440px] lg:flex-none lg:rounded-none lg:border-l lg:border-t-0">
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-muted lg:hidden" />
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-3 animate-slide-up" key={loc.pathname}>{children}</div>
        {mode === "rider" && (
          <nav className="grid grid-cols-5 border-t bg-card px-2 py-1.5">
            {RIDER_NAV.map(({ to, label, icon: Icon }) => {
              const active = loc.pathname === to;
              return (
                <Link key={to} to={to} className={cn("tactile flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold", active ? "text-primary" : "text-muted-foreground")}>
                  <Icon className="h-4 w-4" />{label}
                </Link>
              );
            })}
          </nav>
        )}
      </section>
    </div>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("rounded-2xl border bg-background/50 p-4", className)}>{children}</div>;
}

export function PrimaryButton({ className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...p} className={cn("tactile w-full rounded-2xl bg-brand px-4 py-3.5 font-display text-sm font-bold text-primary-foreground glow-primary disabled:opacity-50", className)} />;
}

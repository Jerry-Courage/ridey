import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  Moon,
  Sun,
  Car,
  Home,
  Clock,
  UserRound,
  ArrowUpRight,
  Wallet,
  LifeBuoy,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type ButtonHTMLAttributes,
  type PointerEvent,
} from "react";
import { useRide } from "@/context/ride-context";
import { useAccount } from "@/context/account-context";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2 group">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-lg group-hover:scale-105 transition-transform">
        <ArrowUpRight className="h-6 w-6" />
      </span>
      <span className="font-display text-2xl font-bold tracking-tight">
        Ridey<span className="text-primary">.</span>
      </span>
    </Link>
  );
}

export function AppShell({ map, children }: { map: ReactNode; children: ReactNode }) {
  const { mode, setMode, theme, toggleTheme } = useRide();
  const { user } = useAccount();
  const nav = useNavigate();
  const loc = useLocation();

  useEffect(() => {
    const isDriverPage = loc.pathname.startsWith("/driver") || loc.pathname === "/vehicle";
    const isRiderPage =
      loc.pathname === "/" ||
      loc.pathname === "/wallet" ||
      loc.pathname === "/saved-places" ||
      loc.pathname === "/schedule" ||
      loc.pathname === "/ride" ||
      loc.pathname === "/pickup" ||
      loc.pathname === "/trip" ||
      loc.pathname === "/receipt";

    if (isDriverPage) setMode("driver");
    else if (isRiderPage) setMode("rider");
  }, [loc.pathname, setMode]);

  const SHEET = { peek: 12, half: 62, full: 85 } as const;
  const [sheetH, setSheetH] = useState<number>(SHEET.half);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ y: number; h: number } | null>(null);

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    drag.current = { y: e.clientY, h: sheetH };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!drag.current) return;
    const dy = drag.current.y - e.clientY;
    const next = drag.current.h + (dy / window.innerHeight) * 100;
    setSheetH(Math.min(SHEET.full, Math.max(SHEET.peek, next)));
  };
  const endDrag = () => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    setSheetH((h) =>
      [SHEET.peek, SHEET.half, SHEET.full].reduce((a, b) =>
        Math.abs(b - h) < Math.abs(a - h) ? b : a,
      ),
    );
  };

  const items =
    mode === "driver"
      ? ([
          { to: "/driver", label: "Drive", icon: Car },
          { to: "/activity", label: "Activity", icon: Clock },
          { to: "/vehicle", label: "Vehicle", icon: Car },
          { to: "/account", label: "Account", icon: UserRound },
        ] as const)
      : ([
          { to: "/", label: "Ride", icon: Home },
          { to: "/activity", label: "Activity", icon: Clock },
          { to: "/wallet", label: "Wallet", icon: Wallet },
          { to: "/account", label: "Account", icon: UserRound },
        ] as const);

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground overflow-hidden selection:bg-primary/30">
      {/* Universal Header */}
      <header className="relative z-40 flex h-[72px] shrink-0 items-center justify-between gap-3 bg-card/80 backdrop-blur-md px-4 md:px-7 border-b border-white/5 shadow-sm">
        <Brand />
        <div className="hidden items-center gap-1 md:flex bg-muted/50 p-1 rounded-xl">
          {items.map(({ to, label, icon: Icon }) => (
            <Button
              key={to}
              variant={loc.pathname === to ? "secondary" : "ghost"}
              size="sm"
              className={cn("rounded-lg px-4", loc.pathname === to && "bg-card shadow-sm")}
              asChild
            >
              <Link to={to}>
                <Icon className="mr-2 h-4 w-4" />
                {label}
              </Link>
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="rounded-xl"
            title="Help"
            aria-label="Help"
            asChild
          >
            <Link to="/help">
              <LifeBuoy className="h-5 w-5" />
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="rounded-xl"
            aria-label="Toggle theme"
            title="Toggle theme"
            onClick={toggleTheme}
          >
            {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </Button>
          {user ? (
            <Button
              variant="outline"
              size="icon"
              className="rounded-xl"
              aria-label="Account"
              asChild
            >
              <Link to="/account">
                <UserRound className="h-5 w-5" />
              </Link>
            </Button>
          ) : (
            <Button variant="outline" className="rounded-xl px-5" asChild>
              <Link to={mode === "driver" ? "/driver-login" : "/login"}>Log in</Link>
            </Button>
          )}
        </div>
      </header>

      {/* Main Immersive Area */}
      <main className="relative flex-1 min-h-0 flex flex-col md:flex-row">
        {/* Full Stage Map */}
        <div className="absolute inset-0 md:relative md:flex-1 md:order-2 overflow-hidden">
          {map}
          <div className="absolute top-4 left-4 z-20 hidden md:block">
            <span className="inline-flex items-center rounded-full glass px-3 py-1.5 text-[10px] font-bold tracking-wider uppercase text-foreground/80 shadow-2xl">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse mr-2" />
              Demo · Live Map
            </span>
          </div>
        </div>

        {/* Responsive Content Panel */}
        <section
          className={cn(
            "relative z-30 flex flex-col pointer-events-none mt-auto md:mt-0 md:pointer-events-auto md:w-[400px] xl:w-[460px] md:order-1 h-[var(--sheet-h)] md:h-full",
            dragging ? "" : "transition-[height] duration-300 ease-out",
          )}
          style={{ ["--sheet-h" as string]: `${sheetH}dvh` }}
        >
          <div className="pointer-events-auto flex-1 flex flex-col bg-card/95 dark:bg-card/90 backdrop-blur-2xl md:backdrop-blur-none border-t border-white/10 md:border-t-0 md:border-r shadow-[0_-20px_40px_rgba(0,0,0,0.15)] md:shadow-none rounded-t-[32px] md:rounded-none overflow-hidden transition-all duration-500">
            <button
              type="button"
              aria-label="Drag to resize panel"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              className="touch-none md:hidden flex items-center justify-center pt-3 pb-2 cursor-grab active:cursor-grabbing select-none"
            >
              <span className="h-1.5 w-12 bg-muted-foreground/20 rounded-full" />
            </button>

            <div className="flex items-center justify-between px-6 py-4 border-b border-white/5">
              <span className="text-xs font-black uppercase tracking-widest text-foreground/80">
                {mode === "driver" ? "Driver Dashboard" : "Ride"}
              </span>
              <span className="flex items-center gap-1.5 text-[11px] font-bold text-muted-foreground bg-muted/40 px-2.5 py-1 rounded-full uppercase tracking-tighter">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                San Francisco
              </span>
            </div>

            {/* Dynamic Content Scroll Area */}
            <div
              className="min-h-0 flex-1 overflow-y-auto px-6 pb-12 pt-6 scroll-smooth animate-slide-up"
              key={loc.pathname}
            >
              {children}
            </div>
          </div>
        </section>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="z-50 grid shrink-0 grid-cols-4 border-t border-white/5 bg-card/95 backdrop-blur-xl px-2 py-1 pb-safe md:hidden shadow-[0_-4px_12px_rgba(0,0,0,0.05)]">
        {items.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className={cn(
              "flex flex-col items-center gap-1 py-2 text-[10px] font-bold transition-colors uppercase tracking-wider",
              loc.pathname === to ? "text-primary" : "text-muted-foreground/60",
            )}
          >
            <Icon
              className={cn(
                "h-5 w-5 mb-0.5 transition-transform",
                loc.pathname === to && "scale-110",
              )}
            />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-white/5 bg-background/50 p-5 shadow-sm transition-all hover:shadow-md",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function PrimaryButton({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <Button
      {...props}
      className={cn(
        "tactile h-auto min-h-[52px] w-full whitespace-normal rounded-xl px-6 py-4 font-display font-bold text-base shadow-lg shadow-primary/20 bg-brand hover:scale-[1.02] active:scale-[0.98]",
        className,
      )}
    />
  );
}

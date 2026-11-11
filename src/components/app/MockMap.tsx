import { useEffect, useState, type ReactNode } from "react";
import { Car, Navigation } from "lucide-react";
import type { DemandCell, Driver, LatLng } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Stylized mock map (SVG). Swap for Leaflet/MapLibre later; props are coordinate-based. */
interface Props {
  drivers?: Driver[];
  route?: LatLng[];
  progress?: number; // 0-1 car position along route
  user?: LatLng;
  pickupRadius?: boolean;
  walkPath?: LatLng[];
  heatmap?: DemandCell[];
  destination?: LatLng | undefined;
  className?: string;
  children?: ReactNode;
}

export function pointAlong(path: LatLng[], t: number): LatLng & { angle: number } {
  const segs = path.slice(1).map((p, i) => { const a = path[i]!; return { a, b: p, len: Math.hypot(p.x - a.x, p.y - a.y) }; });
  const total = segs.reduce((s, x) => s + x.len, 0);
  let d = Math.max(0, Math.min(1, t)) * total;
  for (const s of segs) {
    if (d <= s.len) {
      const k = s.len ? d / s.len : 0;
      return { x: s.a.x + (s.b.x - s.a.x) * k, y: s.a.y + (s.b.y - s.a.y) * k, angle: (Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x) * 180) / Math.PI + 90 };
    }
    d -= s.len;
  }
  const l = path[path.length - 1]!;
  return { ...l, angle: 0 };
}

const toPts = (p: LatLng[]) => p.map((q) => `${q.x},${q.y}`).join(" ");

export function MockMap({ drivers = [], route, progress, user, pickupRadius, walkPath, heatmap, destination, className, children }: Props) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1600);
    return () => clearInterval(id);
  }, []);
  const car = route && progress !== undefined ? pointAlong(route, progress) : null;

  return (
    <div className={cn("relative h-full w-full overflow-hidden bg-map", className)}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="routeGrad" x1="0" x2="1">
            <stop offset="0" stopColor="var(--color-primary)" />
            <stop offset="1" stopColor="var(--color-accent)" />
          </linearGradient>
        </defs>
        <path d="M70 100 Q 80 80 100 78 L100 100 Z" className="fill-map-water" />
        <path d="M0 10 Q 12 18 8 34 L0 36 Z" className="fill-map-water" />
        {Array.from({ length: 7 }).map((_, r) =>
          Array.from({ length: 7 }).map((__, c) => (
            <rect key={`${r}-${c}`} x={c * 14 + 3} y={r * 14 + 3} width={10} height={10} rx={1.2} className="fill-map-block" />
          )),
        )}
        {[0, 14, 28, 42, 56, 70, 84, 98].map((v) => (
          <g key={v} className="stroke-map-road" strokeWidth={2.4}>
            <line x1={v + 0.6} y1={0} x2={v + 0.6} y2={100} />
            <line x1={0} y1={v + 0.6} x2={100} y2={v + 0.6} />
          </g>
        ))}
        <line x1={0} y1={100} x2={100} y2={0} className="stroke-map-road" strokeWidth={3.2} />
        {heatmap?.map((c, i) => (
          <circle key={i} cx={c.x} cy={c.y} r={11} fill={c.intensity > 0.6 ? "var(--color-destructive)" : c.intensity > 0.35 ? "var(--color-warning)" : "var(--color-primary)"} opacity={c.intensity * 0.45} />
        ))}
        {route && (
          <>
            <polyline points={toPts(route)} fill="none" stroke="url(#routeGrad)" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" opacity={0.35} />
            <polyline points={toPts(route)} fill="none" stroke="url(#routeGrad)" strokeWidth={0.9} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="3 2" className="animate-dash" />
          </>
        )}
        {walkPath && <polyline points={toPts(walkPath)} fill="none" stroke="var(--color-accent)" strokeWidth={0.7} strokeDasharray="0.1 1.4" strokeLinecap="round" />}
        {pickupRadius && user && <circle cx={user.x} cy={user.y} r={9} fill="var(--color-primary)" opacity={0.1} stroke="var(--color-primary)" strokeWidth={0.2} strokeDasharray="1 1" />}
      </svg>

      {drivers.map((d, i) => {
        const jx = Math.sin(tick + i * 2) * 1.5, jy = Math.cos(tick * 0.8 + i) * 1.5;
        return (
          <div key={d.id} className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-[1600ms] ease-in-out" style={{ left: `${d.pos.x + jx}%`, top: `${d.pos.y + jy}%` }}>
            <div className="grid h-7 w-7 place-items-center rounded-full bg-card shadow-lg ring-1 ring-border">
              <Car className="h-3.5 w-3.5 text-primary" />
            </div>
          </div>
        );
      })}

      {destination && (
        <div className="absolute -translate-x-1/2 -translate-y-full" style={{ left: `${destination.x}%`, top: `${destination.y}%` }}>
          <div className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-accent-foreground shadow-lg">Drop-off</div>
          <div className="mx-auto h-3 w-0.5 bg-accent" />
        </div>
      )}

      {car && (
        <div className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-700 ease-linear" style={{ left: `${car.x}%`, top: `${car.y}%` }}>
          <div className="grid h-9 w-9 place-items-center rounded-full bg-primary glow-primary" style={{ transform: `rotate(${car.angle}deg)` }}>
            <Navigation className="h-4 w-4 fill-primary-foreground text-primary-foreground" />
          </div>
        </div>
      )}

      {user && (
        <div className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${user.x}%`, top: `${user.y}%` }}>
          <span className="absolute inset-0 rounded-full bg-accent animate-ping-soft" />
          <span className="relative block h-4 w-4 rounded-full border-2 border-card bg-accent glow-accent" />
        </div>
      )}
      {children}
    </div>
  );
}

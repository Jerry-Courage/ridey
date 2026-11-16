import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Crosshair, Minus, Plus } from 'lucide-react';
import type { Map as StreetMap, Marker } from 'maplibre-gl';
import { Button } from '@/components/ui/button';
import { useRide } from '@/context/ride-context';
import type { DemandCell, Driver, LatLng } from '@/lib/types';
import { cn } from '@/lib/utils';

interface Props {
  drivers?: Driver[];
  route?: LatLng[];
  progress?: number;
  user?: LatLng;
  pickupRadius?: boolean;
  walkPath?: LatLng[];
  heatmap?: DemandCell[];
  destination?: LatLng;
  className?: string;
  children?: ReactNode;
}

export function pointAlong(path: LatLng[], t: number): LatLng & { angle: number } {
  const segs = path.slice(1).flatMap((b, i) => { const a = path[i]; return a ? [{ a, b, len: Math.hypot(b.x - a.x, b.y - a.y) }] : []; });
  let d = Math.max(0, Math.min(1, t)) * segs.reduce((s, v) => s + v.len, 0);
  for (const s of segs) { if (d <= s.len) { const k = s.len ? d / s.len : 0; return { x: s.a.x + (s.b.x - s.a.x) * k, y: s.a.y + (s.b.y - s.a.y) * k, angle: Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x) * 180 / Math.PI + 90 }; } d -= s.len; }
  return { ...(path.at(-1) ?? { x: 46, y: 58 }), angle: 0 };
}

export function toGeographic(p: LatLng): [number, number] {
  return [-122.447 + p.x * 0.00065, 37.797 - p.y * 0.00058];
}

export function MockMap({ drivers = [], route, progress, user, walkPath, heatmap, destination, className, children }: Props) {
  const { theme } = useRide();
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<StreetMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let disposed = false;
    import('maplibre-gl').then((lib) => {
      if (!container.current || disposed) return;
      const instance = new lib.Map({
        container: container.current,
        style: styleUrl(theme),
        center: toGeographic(user ?? { x: 46, y: 58 }),
        zoom: 13.7,
        attributionControl: { compact: true }
      });
      map.current = instance;
      instance.on('load', () => setLoaded(true));
      instance.on('error', () => setError(true));
      instance.on('style.load', () => { setError(false); setLoaded(true); });
    }).catch(() => setError(true));
    return () => { disposed = true; map.current?.remove(); map.current = null; };
  }, []);

  useEffect(() => { if (map.current) { setLoaded(false); map.current.setStyle(styleUrl(theme)); } }, [theme]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !loaded) return;
    let cancelled = false;
    import('maplibre-gl').then((lib) => {
      if (cancelled || !instance.isStyleLoaded()) return;
      markers.current.forEach(m => m.remove()); markers.current = [];
      const add = (p: LatLng, label: string, kind: string) => {
        const el = document.createElement('div');
        el.className = `ridey-marker ${kind}`;
        el.textContent = label;
        el.setAttribute('aria-label', kind);
        const marker = new lib.Marker({ element: el }).setLngLat(toGeographic(p)).addTo(instance);
        markers.current.push(marker);
      };
      drivers.forEach(d => {
        const el = document.createElement('div');
        el.className = 'ridey-marker map-car';
        el.textContent = '➤';
        el.setAttribute('aria-label', d.name);
        markers.current.push(new lib.Marker({ element: el }).setLngLat(toGeographic(d.pos)).setPopup(new lib.Popup({ offset: 20 }).setText(`${d.name} · ${d.vehicle} · ★ ${d.rating}`)).addTo(instance));
      });
      if (user) add(user, '●', 'map-user'); if (destination) add(destination, '■', 'map-destination');
      if (route && progress !== undefined) add(pointAlong(route, progress), '➤', 'map-active-car');
      for (const [id, path, dashed] of [['ride-route', route, false], ['walk-route', walkPath, true]] as const) {
        if (instance.getLayer(id)) instance.removeLayer(id); if (instance.getSource(id)) instance.removeSource(id);
        if (path?.length) {
          instance.addSource(id, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: path.map(toGeographic) } } });
          instance.addLayer({
            id, type: 'line', source: id, layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': getComputedStyle(container.current ?? document.body).getPropertyValue(dashed ? '--accent' : '--primary').trim(),
              'line-width': dashed ? 3 : 6, ...(dashed ? { 'line-dasharray': [1, 2] } : {})
            }
          });
        }
      }
      if (instance.getLayer('demand')) instance.removeLayer('demand'); if (instance.getSource('demand')) instance.removeSource('demand');
      if (heatmap) {
        instance.addSource('demand', { type: 'geojson', data: { type: 'FeatureCollection', features: heatmap.map(c => ({ type: 'Feature', properties: { intensity: c.intensity }, geometry: { type: 'Point', coordinates: toGeographic(c) } })) } });
        instance.addLayer({ id: 'demand', type: 'heatmap', source: 'demand', paint: { 'heatmap-weight': ['get', 'intensity'], 'heatmap-radius': 55, 'heatmap-opacity': 0.55 } });
      }
    });
    return () => { cancelled = true; };
  }, [loaded, drivers, route, progress, user, walkPath, heatmap, destination]);

  return <div className={cn('relative h-full w-full overflow-hidden bg-map', className)}>
    <div ref={container} className="h-full w-full" aria-label="Interactive San Francisco map" />
    {!loaded && <div className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">{error ? 'Map unavailable. Please check your connection.' : 'Loading San Francisco…'}</div>}
    <div className="absolute bottom-12 right-4 z-10 flex flex-col gap-1 rounded-lg border bg-card p-1 shadow-lg">
      <Button variant="ghost" size="icon" aria-label="Zoom in" title="Zoom in" onClick={() => map.current?.zoomIn()}><Plus /></Button>
      <Button variant="ghost" size="icon" aria-label="Zoom out" title="Zoom out" onClick={() => map.current?.zoomOut()}><Minus /></Button>
      <Button variant="ghost" size="icon" aria-label="Center map" title="Center map" onClick={() => map.current?.flyTo({ center: toGeographic(user ?? { x: 46, y: 58 }), zoom: 13.7 })}><Crosshair /></Button>
    </div>{children}
  </div>;
}
function styleUrl(theme: string) { return `https://basemaps.cartocdn.com/gl/${theme === 'dark' ? 'dark-matter' : 'positron'}-gl-style/style.json`; }

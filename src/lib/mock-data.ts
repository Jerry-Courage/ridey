import type { Driver, DemandCell, RouteStep, SavedPlace, TripOffer, VehicleTier, LatLng } from "./types";

export const USER_POS: LatLng = { x: 46, y: 58 };

export const SAVED_PLACES: SavedPlace[] = [
  { id: "home", label: "Home", address: "1420 Valencia St", icon: "home", pos: { x: 30, y: 78 } },
  { id: "work", label: "Work", address: "500 Howard St", icon: "work", pos: { x: 70, y: 30 } },
  { id: "sfo", label: "Airport", address: "SFO · Terminal 2", icon: "plane", pos: { x: 84, y: 86 } },
];

export const TIERS: VehicleTier[] = [
  { id: "eco", name: "Eco", tagline: "Affordable EV rides", seats: 4, etaMin: 3, multiplier: 1, ev: true },
  { id: "comfort", name: "Comfort", tagline: "Newer cars, extra legroom", seats: 4, etaMin: 4, multiplier: 1.3, ev: true },
  { id: "smartpool", name: "AI SmartPool", tagline: "AI-matched shared route, ≤4 min detour", seats: 2, etaMin: 5, multiplier: 0.72, ev: true },
  { id: "black", name: "Black VIP", tagline: "Premium sedans, top-rated pros", seats: 4, etaMin: 6, multiplier: 2.1, ev: true },
  { id: "xl", name: "XL", tagline: "Room for 6 and luggage", seats: 6, etaMin: 7, multiplier: 1.6, ev: false },
];

export const NEARBY_DRIVERS: Driver[] = [
  { id: "d1", name: "Amara Okafor", photo: "https://i.pravatar.cc/160?img=47", rating: 4.97, trips: 3812, vehicle: "Tesla Model 3", plate: "8KZE214", color: "Pearl White", verified: true, pos: { x: 38, y: 48 } },
  { id: "d2", name: "Diego Ramos", photo: "https://i.pravatar.cc/160?img=12", rating: 4.92, trips: 2104, vehicle: "Polestar 2", plate: "9ABC771", color: "Thunder Grey", verified: true, pos: { x: 58, y: 66 } },
  { id: "d3", name: "Mei Lin", photo: "https://i.pravatar.cc/160?img=32", rating: 4.95, trips: 5120, vehicle: "Hyundai Ioniq 5", plate: "7XYZ330", color: "Atlas White", verified: true, pos: { x: 62, y: 42 } },
  { id: "d4", name: "Sam Patel", photo: "https://i.pravatar.cc/160?img=15", rating: 4.89, trips: 990, vehicle: "Kia EV6", plate: "6LMN502", color: "Midnight Black", verified: true, pos: { x: 26, y: 62 } },
];

/** Mock route polyline (pickup -> dropoff) in map coords */
export const ROUTE: LatLng[] = [
  { x: 46, y: 58 }, { x: 46, y: 50 }, { x: 56, y: 50 }, { x: 56, y: 40 }, { x: 70, y: 40 }, { x: 70, y: 30 },
];

export const ROUTE_STEPS: RouteStep[] = [
  { instruction: "Head north on Mission St", distance: "0.4 mi", at: 0 },
  { instruction: "Turn right onto 16th St", distance: "0.6 mi", at: 0.2 },
  { instruction: "Turn left onto Folsom St", distance: "0.8 mi", at: 0.4 },
  { instruction: "Turn right onto 5th St", distance: "0.7 mi", at: 0.6 },
  { instruction: "Arrive at 500 Howard St", distance: "0.3 mi", at: 0.85 },
];

export const DEMAND: DemandCell[] = Array.from({ length: 36 }, (_, i) => {
  const x = (i % 6) * 16 + 8, y = Math.floor(i / 6) * 16 + 8;
  const d = Math.hypot(x - 64, y - 34);
  const intensity = Math.max(0.08, 1 - d / 60) * (0.75 + ((i * 37) % 10) / 40);
  return { x, y, intensity: Math.min(1, intensity), surge: +(1 + intensity * 0.9).toFixed(1) };
});

export const TRIP_OFFERS: TripOffer[] = [
  { id: "o1", pickup: "Mission & 16th", dropoff: "SFO Terminal 2", miles: 13.4, minutes: 24, payout: 38.6, aiScore: 94, reason: "Ends in high-demand airport zone; 82% chance of return trip" },
  { id: "o2", pickup: "Hayes Valley", dropoff: "Salesforce Tower", miles: 2.1, minutes: 11, payout: 11.2, aiScore: 78, reason: "Short hop toward surge 1.6× in SoMa" },
  { id: "o3", pickup: "Dogpatch", dropoff: "Daly City", miles: 8.9, minutes: 22, payout: 19.4, aiScore: 52, reason: "Low demand at dropoff; ~14 min deadhead likely" },
];

export const AI_PROMPTS = [
  "Book me a quiet ride to SFO with 2 bags arriving by 4:15 PM",
  "Cheapest way to work in the next 20 min",
  "Black car home, keep it cool",
];

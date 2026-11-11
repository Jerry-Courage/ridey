export type LatLng = { x: number; y: number }; // normalized 0-100 mock map coords

export type TierId = "eco" | "comfort" | "smartpool" | "black" | "xl";

export interface VehicleTier {
  id: TierId;
  name: string;
  tagline: string;
  seats: number;
  etaMin: number;
  multiplier: number;
  ev: boolean;
}

export interface FareBreakdown {
  base: number;
  driverShare: number;
  fuel: number;
  platformFee: number;
  total: number;
}

export interface SavedPlace { id: string; label: string; address: string; icon: "home" | "work" | "plane"; pos: LatLng }

export interface Driver {
  id: string; name: string; photo: string; rating: number; trips: number;
  vehicle: string; plate: string; color: string; verified: boolean; pos: LatLng;
}

export interface RidePrefs { quiet: boolean; temperature: "cool" | "neutral" | "warm"; luggage: boolean; pet: boolean }

export interface ForecastPoint { minute: number; price: number }

export interface RouteStep { instruction: string; distance: string; at: number /* progress 0-1 */ }

export interface DemandCell { x: number; y: number; intensity: number; surge: number }

export interface TripOffer { id: string; pickup: string; dropoff: string; miles: number; minutes: number; payout: number; aiScore: number; reason: string }

export interface ParsedIntent { destination?: string | undefined; quiet?: boolean | undefined; bags?: number | undefined; arriveBy?: string | undefined; tier?: TierId | undefined; summary: string }

import { Bike, CarFront, Navigation, type LucideIcon } from "lucide-react-native";

import type { VehicleType } from "@/lib/copilot";

/** One look per ride type, shared by Home and the ordering screens. */
export const VEHICLE_LOOK: Record<
  VehicleType,
  {
    label: string;
    /** Short selling point shown on Home. */
    note: string;
    detail: string;
    icon: LucideIcon;
    /** [tile background, icon colour] */
    light: [string, string];
    dark: [string, string];
  }
> = {
  car: {
    label: "Car",
    note: "Comfy",
    detail: "Comfortable, up to 4 riders",
    icon: CarFront,
    light: ["#E3ECFF", "#1D56D6"],
    dark: ["rgba(43,108,240,0.18)", "#7FA6FF"],
  },
  bike: {
    label: "Bike",
    note: "Quick",
    detail: "Beats the traffic, 1 rider",
    icon: Bike,
    light: ["#FFF1CC", "#A86500"],
    dark: ["rgba(255,200,61,0.16)", "#FFC83D"],
  },
  keke: {
    label: "Keke",
    note: "Budget",
    detail: "Easy city trips, up to 3 riders",
    icon: Navigation,
    light: ["#DDF4E8", "#12804F"],
    dark: ["rgba(53,213,154,0.15)", "#35D59A"],
  },
};

export const VEHICLE_ORDER: VehicleType[] = ["car", "bike", "keke"];

export const vehicleColors = (type: VehicleType, dark: boolean) =>
  dark ? VEHICLE_LOOK[type].dark : VEHICLE_LOOK[type].light;

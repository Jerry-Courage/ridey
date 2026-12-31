import { TextInputProps, TouchableOpacityProps } from "react-native";

declare interface Driver {
  id: number;
  first_name: string;
  last_name: string;
  profile_image_url: string;
  car_image_url: string;
  car_seats: number;
  rating: number;
  latitude?: number;
  longitude?: number;
}

declare interface MarkerData {
  latitude: number;
  longitude: number;
  id: number;
  title: string;
  profile_image_url: string;
  car_image_url: string;
  car_seats: number;
  rating: number;
  first_name: string;
  last_name: string;
  time?: number;
  price?: string;
}

declare interface MapProps {
  destinationLatitude?: number;
  destinationLongitude?: number;
  onDriverTimesCalculated?: (driversWithTimes: MarkerData[]) => void;
  selectedDriver?: number | null;
  onMapReady?: () => void;
}

declare interface Ride {
  ride_id?: number;
  origin_address: string;
  destination_address: string;
  origin_latitude: number;
  origin_longitude: number;
  destination_latitude: number;
  destination_longitude: number;
  ride_time: number;
  fare_price: number;
  payment_status?: string | null;
  currency_code: string;
  status?: string;
  settlement_status?: string;
  settlement_method?: string | null;
  driver_id?: number | null;
  user_id: string;
  created_at: string;
  requested_at?: string | null;
  completed_at?: string | null;
  /** When a booked-ahead ride starts. */
  scheduled_for?: string | null;
  schedule_id?: number | null;
  stops?: { address: string; latitude: number; longitude: number }[] | null;
  driver?: {
    first_name: string;
    last_name: string;
    car_seats: number;
  } | null;
}

declare interface ButtonProps extends TouchableOpacityProps {
  title: string;
  bgVariant?: "primary" | "secondary" | "danger" | "outline" | "success";
  textVariant?: "primary" | "default" | "secondary" | "danger" | "success";
  IconLeft?: React.ComponentType<any>;
  IconRight?: React.ComponentType<any>;
  className?: string;
}

declare interface GoogleInputProps {
  icon?: string;
  initialLocation?: string;
  initialQuery?: string;
  containerStyle?: string;
  textInputBackgroundColor?: string;
  compact?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  onUnavailablePress?: () => void;
  onSearchPress?: () => void;
  handlePress: ({
    latitude,
    longitude,
    address,
  }: {
    latitude: number;
    longitude: number;
    address: string;
  }) => void;
}

declare interface InputFieldProps extends TextInputProps {
  label: string;
  icon?: any;
  secureTextEntry?: boolean;
  labelStyle?: string;
  containerStyle?: string;
  inputStyle?: string;
  iconStyle?: string;
  className?: string;
}

declare interface LocationStore {
  userLatitude: number | null;
  userLongitude: number | null;
  userAddress: string | null;
  destinationLatitude: number | null;
  destinationLongitude: number | null;
  destinationAddress: string | null;
  setUserLocation: ({
    latitude,
    longitude,
    address,
  }: {
    latitude: number;
    longitude: number;
    address: string;
  }) => void;
  setDestinationLocation: ({
    latitude,
    longitude,
    address,
  }: {
    latitude: number;
    longitude: number;
    address: string;
  }) => void;
}

declare interface DriverStore {
  drivers: MarkerData[];
  selectedDriver: number | null;
  setSelectedDriver: (driverId: number) => void;
  setDrivers: (drivers: MarkerData[]) => void;
  clearSelectedDriver: () => void;
}

declare interface DriverCardProps {
  item: MarkerData;
  selected: number;
  setSelected: () => void;
  recommended?: boolean;
}

declare type RideTier = "eco" | "comfort" | "black" | "xl";
declare type RideTemperature = "cool" | "neutral" | "warm";

declare interface RidePreferences {
  quiet: boolean;
  temperature: RideTemperature;
  luggageAssist: boolean;
  petFriendly: boolean;
  bags: number;
}

declare interface RideIntent {
  pickup: string | null;
  destination: string | null;
  quiet: boolean;
  temperature: RideTemperature;
  luggageAssist: boolean;
  petFriendly: boolean;
  bags: number;
  arriveBy: string | null;
  tier: RideTier;
  /** Vehicle the rider named (okada → bike, pragya → keke), if any. */
  vehicle?: "car" | "bike" | "keke" | null;
  /** Rider asked for the cheapest way to get there. */
  cheapest?: boolean;
  /** Details that help the driver find the rider, e.g. "Blue gate, red shirt". */
  pickupNote?: string | null;
  summary: string;
}

declare global {
  type AccountIntent = "rider" | "driver";
}

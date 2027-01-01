import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

import { DriverStore, LocationStore, MarkerData, RideIntent, RidePreferences } from "@/types/type";

import type { CopilotMessage, Place, VehicleType } from "@/lib/copilot";

export const useLocationStore = create<LocationStore>((set) => ({
  userLatitude: null,
  userLongitude: null,
  userAddress: null,
  destinationLatitude: null,
  destinationLongitude: null,
  destinationAddress: null,
  setUserLocation: ({
    latitude,
    longitude,
    address,
  }: {
    latitude: number;
    longitude: number;
    address: string;
  }) => {
    set(() => ({
      userLatitude: latitude,
      userLongitude: longitude,
      userAddress: address,
    }));

    // if driver is selected and now new location is set, clear the selected driver
    const { selectedDriver, clearSelectedDriver } = useDriverStore.getState();
    if (selectedDriver) clearSelectedDriver();
  },

  setDestinationLocation: ({
    latitude,
    longitude,
    address,
  }: {
    latitude: number;
    longitude: number;
    address: string;
  }) => {
    set(() => ({
      destinationLatitude: latitude,
      destinationLongitude: longitude,
      destinationAddress: address,
    }));

    // if driver is selected and now new location is set, clear the selected driver
    const { selectedDriver, clearSelectedDriver } = useDriverStore.getState();
    if (selectedDriver) clearSelectedDriver();
  },
}));

export const useDriverStore = create<DriverStore>((set) => ({
  drivers: [] as MarkerData[],
  selectedDriver: null,
  setSelectedDriver: (driverId: number) => set(() => ({ selectedDriver: driverId })),
  setDrivers: (drivers: MarkerData[]) => set(() => ({ drivers })),
  clearSelectedDriver: () => set(() => ({ selectedDriver: null })),
}));

const defaultRidePreferences: RidePreferences = {
  quiet: false,
  temperature: "neutral",
  luggageAssist: false,
  petFriendly: false,
  bags: 0,
};

interface RideAiStore {
  preferences: RidePreferences;
  intent: RideIntent | null;
  updatePreferences: (patch: Partial<RidePreferences>) => void;
  setIntent: (intent: RideIntent | null) => void;
}

const PREFERENCES_KEY = "ridey.ride-preferences";

export const useRideAiStore = create<RideAiStore>((set, get) => ({
  preferences: defaultRidePreferences,
  intent: null,
  updatePreferences: (patch) => {
    set((state) => ({ preferences: { ...state.preferences, ...patch } }));
    // Remember preferences between launches; failures just mean defaults next time.
    SecureStore.setItemAsync(PREFERENCES_KEY, JSON.stringify(get().preferences)).catch(() => {});
  },
  setIntent: (intent) => set({ intent }),
}));

SecureStore.getItemAsync(PREFERENCES_KEY)
  .then((saved) => {
    if (!saved) return;
    const parsed = JSON.parse(saved) as Partial<RidePreferences>;
    useRideAiStore.setState((state) => ({
      preferences: {
        quiet: typeof parsed.quiet === "boolean" ? parsed.quiet : state.preferences.quiet,
        temperature:
          parsed.temperature === "cool" ||
          parsed.temperature === "warm" ||
          parsed.temperature === "neutral"
            ? parsed.temperature
            : state.preferences.temperature,
        luggageAssist:
          typeof parsed.luggageAssist === "boolean"
            ? parsed.luggageAssist
            : state.preferences.luggageAssist,
        petFriendly:
          typeof parsed.petFriendly === "boolean"
            ? parsed.petFriendly
            : state.preferences.petFriendly,
        bags: state.preferences.bags,
      },
    }));
  })
  .catch(() => {});

type CopilotPlan = {
  intent: RideIntent | null;
  vehicle: VehicleType;
  /** Destination the rider picked, kept while Copilot sorts out the pickup. */
  destination: Place | null;
  /** A time to book ahead for ("tomorrow at 7am"), ISO; null means now. */
  when: string | null;
};

interface CopilotStore extends CopilotPlan {
  messages: CopilotMessage[];
  addMessage: (message: CopilotMessage) => void;
  updateMessage: (id: string, patch: Partial<CopilotMessage>) => void;
  setPlan: (patch: Partial<CopilotPlan>) => void;
  reset: () => void;
}

const emptyPlan: CopilotPlan = { intent: null, vehicle: "car", destination: null, when: null };

/** Lives outside the chat screen so the conversation survives navigating to booking and back. */
export const useCopilotStore = create<CopilotStore>((set) => ({
  ...emptyPlan,
  messages: [],
  addMessage: (message) => set((state) => ({ messages: [...state.messages, message] })),
  updateMessage: (id, patch) =>
    set((state) => ({
      messages: state.messages.map((message) =>
        message.id === id ? ({ ...message, ...patch } as CopilotMessage) : message,
      ),
    })),
  setPlan: (patch) => set(patch),
  reset: () => set({ ...emptyPlan, messages: [] }),
}));

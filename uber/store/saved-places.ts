import { create } from "zustand";

import { authenticatedFetchAPI } from "@/lib/fetch";

import type { Place } from "@/lib/copilot";
import type { SavedPlace } from "@/lib/rider-memory";

type GetToken = () => Promise<string | null>;

interface SavedPlacesStore {
  places: SavedPlace[];
  loaded: boolean;
  load: (getToken: GetToken, force?: boolean) => Promise<SavedPlace[]>;
  save: (getToken: GetToken, label: string, place: Place) => Promise<SavedPlace>;
  remove: (getToken: GetToken, id: number) => Promise<void>;
}

const toSaved = (row: Record<string, unknown>): SavedPlace => ({
  id: Number(row.id),
  label: String(row.label),
  address: String(row.address),
  latitude: Number(row.latitude),
  longitude: Number(row.longitude),
});

/** The rider's saved places (Home, Work…), shared by Copilot, Home and the saved places screen. */
export const useSavedPlaces = create<SavedPlacesStore>((set, get) => ({
  places: [],
  loaded: false,
  load: async (getToken, force = false) => {
    if (get().loaded && !force) return get().places;
    try {
      const result = await authenticatedFetchAPI("/(api)/places/saved", getToken, {
        method: "GET",
      });
      const places = Array.isArray(result.data) ? result.data.map(toSaved) : [];
      set({ places, loaded: true });
      return places;
    } catch {
      // Copilot still works without saved places.
      set({ loaded: true });
      return get().places;
    }
  },
  save: async (getToken, label, place) => {
    const result = await authenticatedFetchAPI("/(api)/places/saved", getToken, {
      method: "POST",
      body: JSON.stringify({
        label,
        address: place.address,
        latitude: place.latitude,
        longitude: place.longitude,
      }),
    });
    const saved = toSaved(result.data);
    set((state) => ({
      places: [
        saved,
        ...state.places.filter(
          (item) => item.id !== saved.id && item.label.toLowerCase() !== saved.label.toLowerCase(),
        ),
      ],
    }));
    return saved;
  },
  remove: async (getToken, id) => {
    await authenticatedFetchAPI(`/(api)/places/saved?id=${id}`, getToken, { method: "DELETE" });
    set((state) => ({ places: state.places.filter((item) => item.id !== id) }));
  },
}));

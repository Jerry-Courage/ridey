import { Driver, MarkerData } from "@/types/type";

export const generateMarkersFromData = ({
  data,
}: {
  data: Driver[];
  userLatitude?: number;
  userLongitude?: number;
}): MarkerData[] => {
  if (!Array.isArray(data)) return [];
  return data.flatMap((driver) => {
    const latitude = Number(driver.latitude);
    const longitude = Number(driver.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return [];
    return [
      {
        ...driver,
        latitude,
        longitude,
        id: Number(driver.id),
        title: `${driver.first_name ?? "Driver"} ${driver.last_name ?? ""}`.trim(),
      },
    ];
  });
};

export const calculateRegion = ({
  userLatitude,
  userLongitude,
  destinationLatitude,
  destinationLongitude,
}: {
  userLatitude: number | null;
  userLongitude: number | null;
  destinationLatitude?: number | null;
  destinationLongitude?: number | null;
}) => {
  if (userLatitude == null || userLongitude == null) {
    return { latitude: 0, longitude: 0, latitudeDelta: 60, longitudeDelta: 60 };
  }
  if (destinationLatitude == null || destinationLongitude == null) {
    return {
      latitude: userLatitude,
      longitude: userLongitude,
      latitudeDelta: 0.025,
      longitudeDelta: 0.025,
    };
  }
  const minLat = Math.min(userLatitude, destinationLatitude);
  const maxLat = Math.max(userLatitude, destinationLatitude);
  const minLng = Math.min(userLongitude, destinationLongitude);
  const maxLng = Math.max(userLongitude, destinationLongitude);
  return {
    latitude: (userLatitude + destinationLatitude) / 2,
    longitude: (userLongitude + destinationLongitude) / 2,
    latitudeDelta: Math.max((maxLat - minLat) * 1.5, 0.015),
    longitudeDelta: Math.max((maxLng - minLng) * 1.5, 0.015),
  };
};

// Driver ETAs and prices come from real route quotes; never synthesize driver locations or USD fares.
export const calculateDriverTimes = async (_input: {
  markers: MarkerData[];
  userLatitude: number | null;
  userLongitude: number | null;
  destinationLatitude: number | null;
  destinationLongitude: number | null;
}) => [] as MarkerData[];

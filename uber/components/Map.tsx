import { useAuth } from "@clerk/clerk-expo";
import { useColorScheme } from "nativewind";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Text, View } from "react-native";
import MapView, { Marker, Polyline, PROVIDER_DEFAULT, type LatLng } from "react-native-maps";

import { icons } from "@/constants";
import { RIDEY_COLORS } from "@/constants/theme";
import { useFetch } from "@/lib/fetch";
import { calculateDriverTimes, calculateRegion, generateMarkersFromData } from "@/lib/map";
import { useDriverStore, useLocationStore } from "@/store";
import { Driver, MarkerData } from "@/types/type";

const geoapifyApiKey = process.env.EXPO_PUBLIC_GEOAPIFY_API_KEY?.trim();

type GeoapifyRoute = {
  features?: {
    geometry?: { type?: string; coordinates?: number[][][] | number[][] };
  }[];
};

function getRouteCoordinates(payload: GeoapifyRoute): LatLng[] {
  const geometry = payload.features?.[0]?.geometry;
  if (!geometry?.coordinates) return [];

  const lines =
    geometry.type === "LineString"
      ? [geometry.coordinates as number[][]]
      : (geometry.coordinates as number[][][]);

  return lines.flatMap((line) =>
    line.flatMap((point) => {
      const [longitude, latitude] = point;
      return Number.isFinite(latitude) && Number.isFinite(longitude)
        ? [{ latitude, longitude }]
        : [];
    }),
  );
}

const Map = () => {
  const { getToken } = useAuth();
  const { colorScheme } = useColorScheme();
  const { userLongitude, userLatitude, destinationLatitude, destinationLongitude } =
    useLocationStore();
  const { selectedDriver, setDrivers } = useDriverStore();
  const mapRef = useRef<MapView>(null);
  const [mapReady, setMapReady] = useState(false);
  const [routeCoordinates, setRouteCoordinates] = useState<LatLng[]>([]);
  const [routeLoading, setRouteLoading] = useState(false);

  const driverUrl =
    userLatitude == null || userLongitude == null
      ? ""
      : `/(api)/driver?latitude=${encodeURIComponent(userLatitude)}&longitude=${encodeURIComponent(userLongitude)}`;
  const { data: drivers, loading, error } = useFetch<Driver[]>(driverUrl, undefined, getToken);
  const [markers, setMarkers] = useState<MarkerData[]>([]);

  useEffect(() => {
    if (Array.isArray(drivers)) {
      if (userLatitude == null || userLongitude == null) return;
      setMarkers(generateMarkersFromData({ data: drivers, userLatitude, userLongitude }));
    }
  }, [drivers, userLatitude, userLongitude]);

  useEffect(() => {
    if (
      markers.length &&
      userLatitude != null &&
      userLongitude != null &&
      destinationLatitude != null &&
      destinationLongitude != null
    ) {
      calculateDriverTimes({
        markers,
        userLatitude,
        userLongitude,
        destinationLatitude,
        destinationLongitude,
      }).then((driversWithTimes) => setDrivers(driversWithTimes ?? []));
    } else {
      setDrivers([]);
    }
  }, [markers, userLatitude, userLongitude, destinationLatitude, destinationLongitude, setDrivers]);

  useEffect(() => {
    if (
      userLatitude == null ||
      userLongitude == null ||
      destinationLatitude == null ||
      destinationLongitude == null ||
      !geoapifyApiKey
    ) {
      setRouteCoordinates([]);
      setRouteLoading(false);
      return;
    }

    const controller = new AbortController();
    const params = new URLSearchParams({
      waypoints: `${userLatitude},${userLongitude}|${destinationLatitude},${destinationLongitude}`,
      mode: "drive",
      format: "geojson",
      apiKey: geoapifyApiKey,
    });

    setRouteLoading(true);
    fetch(`https://api.geoapify.com/v1/routing?${params.toString()}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Route request failed");
        return response.json() as Promise<GeoapifyRoute>;
      })
      .then((payload) => setRouteCoordinates(getRouteCoordinates(payload)))
      .catch((caught: unknown) => {
        if (caught instanceof Error && caught.name === "AbortError") return;
        setRouteCoordinates([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setRouteLoading(false);
      });

    return () => controller.abort();
  }, [userLatitude, userLongitude, destinationLatitude, destinationLongitude]);

  useEffect(() => {
    if (!mapReady || routeCoordinates.length < 2) return;
    mapRef.current?.fitToCoordinates(routeCoordinates, {
      edgePadding: { top: 110, right: 48, bottom: 150, left: 48 },
      animated: true,
    });
  }, [mapReady, routeCoordinates]);

  const region = calculateRegion({
    userLatitude,
    userLongitude,
    destinationLatitude,
    destinationLongitude,
  });

  if (loading || userLatitude == null || userLongitude == null) {
    return (
      <View className="flex-1 w-full items-center justify-center">
        <ActivityIndicator size="small" color={RIDEY_COLORS.accent} />
        <Text className="mt-2 text-xs font-JakartaMedium text-gray-500 dark:text-gray-300">
          Preparing your pickup map…
        </Text>
      </View>
    );
  }

  if (error) {
    return (
      <View className="flex-1 items-center justify-center px-5">
        <Text className="text-center text-sm font-JakartaSemiBold text-gray-500 dark:text-gray-300">
          Map details are temporarily unavailable.
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-1">
      <MapView
        ref={mapRef}
        provider={PROVIDER_DEFAULT}
        className="w-full h-full rounded-2xl"
        tintColor="black"
        // Keep native map style values valid on Android, where mutedStandard is unsupported.
        mapType={Platform.OS === "ios" && colorScheme === "dark" ? "mutedStandard" : "standard"}
        showsPointsOfInterest={false}
        initialRegion={region}
        showsUserLocation
        userInterfaceStyle={colorScheme}
        onMapReady={() => setMapReady(true)}
      >
        {routeCoordinates.length > 1 && (
          <Polyline
            coordinates={routeCoordinates}
            strokeColor={RIDEY_COLORS.accent}
            strokeWidth={5}
            lineCap="round"
            lineJoin="round"
          />
        )}
        {markers.map((marker) => (
          <Marker
            key={marker.id}
            coordinate={{ latitude: marker.latitude, longitude: marker.longitude }}
            title={marker.title}
            image={selectedDriver === +marker.id ? icons.selectedMarker : icons.marker}
          />
        ))}
        {destinationLatitude != null && destinationLongitude != null && (
          <Marker
            key="destination"
            coordinate={{ latitude: destinationLatitude, longitude: destinationLongitude }}
            title="Destination"
            image={icons.pin}
          />
        )}
      </MapView>

      {routeLoading && (
        <View className="absolute right-3 top-3 flex-row items-center rounded-full bg-white/95 px-3 py-2">
          <ActivityIndicator size="small" color={RIDEY_COLORS.accent} />
          <Text className="ml-2 text-[11px] font-JakartaBold text-[#20221F]">Finding route</Text>
        </View>
      )}
      {destinationLatitude != null && destinationLongitude != null && !geoapifyApiKey && (
        <View className="absolute bottom-3 right-3 rounded-full bg-white/95 px-3 py-2">
          <Text className="text-[10px] font-JakartaSemiBold text-[#555750]">
            Add Geoapify key for route preview
          </Text>
        </View>
      )}
    </View>
  );
};

export default Map;

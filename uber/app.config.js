// Ridey's Expo config: app.json is the base, and this file adds the native
// settings that come from environment variables, so no keys live in the repo.
//
// Only custom builds (EAS or `npx expo run:android`) use these. Expo Go ignores them.
//   EXPO_PUBLIC_MAPBOX_TOKEN     public Mapbox token (pk.…) for in-app navigation
//   GOOGLE_MAPS_ANDROID_API_KEY  Google "Maps SDK for Android" key for the app's maps
// The Mapbox SDK download also needs a secret token (sk.…, DOWNLOADS:READ scope)
// as ORG_GRADLE_PROJECT_MAPBOX_DOWNLOADS_TOKEN in the build environment.

/** Must match the Mapbox Maps version @badatgil/expo-mapbox-navigation is built for. */
const MAPBOX_MAPS_VERSION = "11.11.0";

module.exports = ({ config }) => {
  const mapboxToken = process.env.EXPO_PUBLIC_MAPBOX_TOKEN?.trim();
  const googleMapsKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY?.trim();

  return {
    ...config,
    plugins: [
      ...(config.plugins ?? []),
      ["@rnmapbox/maps", { RNMapboxMapsVersion: MAPBOX_MAPS_VERSION }],
      [
        "@badatgil/expo-mapbox-navigation",
        { accessToken: mapboxToken, mapboxMapsVersion: MAPBOX_MAPS_VERSION },
      ],
      // The Mapbox Navigation iOS frameworks need static frameworks.
      ["expo-build-properties", { ios: { useFrameworks: "static" } }],
    ],
    android: {
      ...config.android,
      // Store ID. Change it before the first Play Store release; it can't change afterwards.
      package: config.android?.package ?? "com.ridey.app",
      ...(googleMapsKey
        ? { config: { ...config.android?.config, googleMaps: { apiKey: googleMapsKey } } }
        : {}),
    },
    ios: {
      ...config.ios,
      bundleIdentifier: config.ios?.bundleIdentifier ?? "com.ridey.app",
    },
  };
};

import { requireOptionalNativeModule } from "expo";
import Constants, { ExecutionEnvironment } from "expo-constants";

const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN?.trim();

/**
 * Turn-by-turn navigation inside Ridey needs the Mapbox native code, which is
 * only in custom builds (not Expo Go), and a Mapbox token. Without both,
 * drivers are handed off to Google Maps, Apple Maps or Waze instead.
 */
export const inAppNavigationAvailable =
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient &&
  !!token &&
  !!requireOptionalNativeModule("ExpoMapboxNavigation");

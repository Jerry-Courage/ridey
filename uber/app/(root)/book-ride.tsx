import { router } from "expo-router";

// Keep the legacy route valid for any old deep links; the payment step is removed.
export default function BookRide() {
  router.replace("/(root)/find-ride");
  return null;
}

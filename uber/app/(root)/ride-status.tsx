import { useAuth } from "@clerk/clerk-expo";
import * as Location from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Check,
  CircleSlash,
  Clock3,
  Navigation2,
  RefreshCw,
  Smartphone,
  Star,
  type LucideIcon,
} from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { RideyBuddy } from "@/components/brand/RideyBuddy";
import MapSheet, { type SheetSnap } from "@/components/MapSheet";
import RateDriver from "@/components/RateDriver";
import { FareExplainer, LostItemHelper, SafetyCheckIn } from "@/components/RiderTripExtras";
import { ReportProblem, TripHelper } from "@/components/TripHelp";
import TripMap, { type TripPhase } from "@/components/TripMap";
import { Button, FONT, usePalette, type Palette } from "@/components/ui/RideyUI";
import VoiceButton, { type VoiceAction, type VoiceResult } from "@/components/VoiceButton";
import { formatMoney, shortPlace } from "@/lib/copilot";
import { authenticatedFetchAPI } from "@/lib/fetch";
import { inAppNavigationAvailable } from "@/lib/in-app-navigation";
import {
  TRIP_STEPS,
  driverHeadline,
  driverNextAction,
  formatCountdown,
  isLive,
  pollInterval,
  preferenceLabels,
  riderHeadline,
  searchSecondsLeft,
  tripStep,
  type RidePreferencesData,
} from "@/lib/ride-flow";
import { formatLeg, navigationLinks, type LegStats } from "@/lib/routes";
import { describeWhen } from "@/lib/schedule";
import { cleanStops, nextTarget, type Stop } from "@/lib/stops";

type RideData = {
  ride_id: number;
  origin_address: string;
  destination_address: string;
  origin_latitude: number | string;
  origin_longitude: number | string;
  destination_latitude: number | string;
  destination_longitude: number | string;
  ride_time: number;
  fare_price: string | number;
  requested_at?: string;
  currency_code: string;
  status: string;
  settlement_method: string | null;
  settlement_status: string;
  user_id: string;
  rider_first_name?: string | null;
  ride_preferences?: RidePreferencesData;
  started_at?: string | null;
  stops?: Stop[] | null;
  /** Stops the driver has finished. */
  current_stop?: number | null;
  scheduled_for?: string | null;
  schedule_id?: number | null;
  driver?: {
    first_name: string;
    last_name: string;
    rating?: number | string | null;
    vehicle_make?: string;
    vehicle_model?: string;
    vehicle_color?: string;
    license_plate?: string;
    latitude?: number | string | null;
    longitude?: number | string | null;
    heading?: number | string | null;
  } | null;
};

export default function RideStatus() {
  const { getToken } = useAuth();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const params = useLocalSearchParams<{ rideId?: string; mode?: string }>();
  const rideId = String(params.rideId ?? "");
  const mode = params.mode === "driver" ? "driver" : "rider";
  const [ride, setRide] = useState<RideData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [sheetHeight, setSheetHeight] = useState(Math.round(height * 0.5));
  const [leg, setLeg] = useState<LegStats | null>(null);
  const [myFix, setMyFix] = useState<{
    latitude: number;
    longitude: number;
    heading: number | null;
  } | null>(null);
  const lastStatus = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    if (!rideId) return;
    try {
      const result = await authenticatedFetchAPI(`/(api)/ride/${rideId}`, getToken, {
        method: "GET",
      });
      const next = result.data as RideData;
      // The assigned driver handed the ride back: tell the rider we're searching again.
      if (
        mode === "rider" &&
        next.status === "searching" &&
        (lastStatus.current === "accepted" || lastStatus.current === "driver_arriving")
      ) {
        setNotice("Your driver couldn't make it. We're finding you another one.");
      }
      lastStatus.current = next.status;
      setRide(next);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load this ride.");
    } finally {
      setLoading(false);
    }
  }, [getToken, mode, rideId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const status = ride?.status ?? "";
  const settlement = ride?.settlement_status ?? "";
  useEffect(() => {
    const every = pollInterval(status, settlement);
    if (!every) return;
    const timer = setInterval(() => void refresh(), every);
    return () => clearInterval(timer);
  }, [refresh, settlement, status]);

  useEffect(() => {
    if (status !== "searching") return;
    const tick = () => setSecondsLeft(searchSecondsLeft(ride?.requested_at));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [ride?.requested_at, status]);

  // The driver's phone shares its position with the rider during the trip.
  const liveRideId = ride?.ride_id;
  useEffect(() => {
    if (
      mode !== "driver" ||
      !liveRideId ||
      !["accepted", "driver_arriving", "in_progress"].includes(status)
    )
      return;
    let active = true;
    let subscription: Location.LocationSubscription | null = null;
    let heartbeat: ReturnType<typeof setInterval> | null = null;
    let last: Location.LocationObject | null = null;
    const publish = (position: Location.LocationObject) => {
      last = position;
      setMyFix({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        heading: position.coords.heading,
      });
      return authenticatedFetchAPI("/(api)/driver/location", getToken, {
        method: "PATCH",
        body: JSON.stringify({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          heading: position.coords.heading,
        }),
      }).catch(() => undefined);
    };
    (async () => {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!active || permission.status !== "granted") return;
      try {
        await publish(
          await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        );
        if (!active) return;
        subscription = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 15 },
          (position) => void publish(position),
        );
        // A parked car produces no movement updates; keep the rider's map fresh anyway.
        heartbeat = setInterval(() => last && void publish(last), 25_000);
      } catch {
        /* A location hiccup must not block trip updates. */
      }
    })();
    return () => {
      active = false;
      subscription?.remove();
      if (heartbeat) clearInterval(heartbeat);
    };
  }, [getToken, liveRideId, mode, status]);

  const run = async (task: () => Promise<unknown>, fallback: string) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await task();
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : fallback);
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = (next: string, reason?: string) =>
    run(
      () =>
        authenticatedFetchAPI(`/(api)/ride/${rideId}/status`, getToken, {
          method: "PATCH",
          body: JSON.stringify({ status: next, reason }),
        }),
      "Could not update the ride.",
    );

  const settle = (action: string, method?: "cash" | "mobile_money") =>
    run(
      () =>
        authenticatedFetchAPI(`/(api)/ride/${rideId}/settlement`, getToken, {
          method: "POST",
          body: JSON.stringify({ action, method }),
        }),
      "Could not update the payment.",
    );

  const confirmCancel = () =>
    Alert.alert(
      status === "scheduled"
        ? "Cancel this booking?"
        : status === "searching"
          ? "Cancel this request?"
          : "Cancel your ride?",
      status === "scheduled"
        ? ride?.schedule_id
          ? "Only this trip is cancelled. Your repeat ride stays on."
          : "Nothing has been charged."
        : status === "searching"
          ? "Drivers will stop seeing your request."
          : "Your driver is already on the way.",
      [
        { text: "Keep ride", style: "cancel" },
        {
          text: "Cancel ride",
          style: "destructive",
          onPress: () => void changeStatus("cancelled", "Cancelled by rider"),
        },
      ],
    );

  const confirmRelease = () =>
    Alert.alert("Can't make this pickup?", "The ride goes back to other nearby drivers.", [
      { text: "Keep ride", style: "cancel" },
      {
        text: "Hand it back",
        style: "destructive",
        onPress: () => void changeStatus("released", "Driver could not make the pickup"),
      },
    ]);

  const confirmStopRepeat = () =>
    Alert.alert("Stop this repeat ride?", "Upcoming trips from it will be cancelled.", [
      { text: "Keep it", style: "cancel" },
      {
        text: "Stop repeating",
        style: "destructive",
        onPress: () =>
          void run(
            () =>
              authenticatedFetchAPI(
                `/(api)/ride/upcoming?schedule=${ride?.schedule_id}`,
                getToken,
                { method: "DELETE" },
              ),
            "Couldn't stop the repeat ride.",
          ),
      },
    ]);

  /** Driver finished a stop on a multi-stop trip. */
  const finishStop = (stopNumber: number) =>
    run(
      () =>
        authenticatedFetchAPI(`/(api)/ride/${rideId}/stop`, getToken, {
          method: "POST",
          body: JSON.stringify({ done: stopNumber }),
        }),
      "Couldn't update the stop.",
    );

  const confirmComplete = (next: string, label: string) => {
    if (next !== "completed") return void changeStatus(next);
    Alert.alert("Complete this trip?", "Only do this once the rider has been dropped off.", [
      { text: "Not yet", style: "cancel" },
      { text: label, onPress: () => void changeStatus(next) },
    ]);
  };

  const vehicle = ride?.ride_preferences?.vehicleType ?? "car";

  /** Hands off to a navigation app for turn-by-turn directions to the next stop. */
  const openNavigation = async () => {
    if (!ride) return;
    const toPickup = status === "accepted" || status === "driver_arriving";
    // During the trip: the next stop, then the drop-off.
    const next = nextTarget(cleanStops(ride.stops), Number(ride.current_stop) || 0, {
      address: ride.destination_address,
      latitude: Number(ride.destination_latitude),
      longitude: Number(ride.destination_longitude),
    });
    const target = toPickup
      ? { latitude: Number(ride.origin_latitude), longitude: Number(ride.origin_longitude) }
      : next.point;
    const targetName = shortPlace(toPickup ? ride.origin_address : next.address);
    // Turn-by-turn inside Ridey when this build has it; otherwise hand off to a maps app.
    if (inAppNavigationAvailable) {
      router.push({
        pathname: "/(root)/navigate",
        params: {
          latitude: String(target.latitude),
          longitude: String(target.longitude),
          label: targetName,
          stop: toPickup ? "pickup" : "dropoff",
        },
      });
      return;
    }
    const links = navigationLinks(Platform.OS, target, vehicle);
    const tryOpen = async (urls: string[]) => {
      for (const url of urls) {
        try {
          await Linking.openURL(url);
          return;
        } catch {
          /* That app isn't installed; try the next link. */
        }
      }
      Alert.alert("Couldn't open navigation", `Search for ${targetName} in your maps app.`);
    };
    const { apple, waze } = links;
    if (!apple || !waze) return void tryOpen([...links.google, links.fallback]);
    Alert.alert("Navigate with", undefined, [
      { text: "Google Maps", onPress: () => void tryOpen(links.google) },
      { text: "Apple Maps", onPress: () => void tryOpen([apple, links.fallback]) },
      { text: "Waze", onPress: () => void tryOpen([waze, links.fallback]) },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  // Return to the screen already underneath instead of stacking a second copy of it.
  const leave = () =>
    router.dismissTo(mode === "driver" ? "/(root)/driver-dashboard" : "/(root)/(tabs)/home");

  if (loading && !ride)
    return (
      <View style={[styles.center, { backgroundColor: palette.canvas }]}>
        <ActivityIndicator color={palette.brand} />
      </View>
    );

  if (!ride)
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: palette.canvas, padding: 32 }]}>
        <Text style={[styles.emptyTitle, { color: palette.text }]}>
          {error || "This ride couldn't be found."}
        </Text>
        <Button label="Try again" onPress={() => void refresh()} style={{ marginTop: 16 }} />
        <Button label="Go back" variant="ghost" onPress={leave} style={{ marginTop: 6 }} />
      </SafeAreaView>
    );

  const headline = mode === "driver" ? driverHeadline(status) : riderHeadline(status);
  if (status === "scheduled" && ride.scheduled_for)
    headline.body = `Pickup ${describeWhen(new Date(ride.scheduled_for))}. ${headline.body}`;
  const step = tripStep(status);
  const stops = cleanStops(ride.stops);
  const target = nextTarget(stops, Number(ride.current_stop) || 0, {
    address: ride.destination_address,
    latitude: Number(ride.destination_latitude),
    longitude: Number(ride.destination_longitude),
  });
  // On the trip, a stop that isn't done yet comes before completing.
  const pendingStop = status === "in_progress" ? target.stopNumber : null;
  const fare = formatMoney(Number(ride.fare_price), ride.currency_code);
  const ended = status === "cancelled" || status === "expired";
  const driverAction = mode === "driver" ? driverNextAction(status) : null;
  const preferences = preferenceLabels(ride.ride_preferences ?? null);
  const pickup = {
    latitude: Number(ride.origin_latitude),
    longitude: Number(ride.origin_longitude),
  };
  const dropoff = {
    latitude: Number(ride.destination_latitude),
    longitude: Number(ride.destination_longitude),
  };
  const serverDriver =
    ride.driver?.latitude != null && ride.driver?.longitude != null
      ? { latitude: Number(ride.driver.latitude), longitude: Number(ride.driver.longitude) }
      : null;
  // The driver's own phone knows where it is sooner than the server copy.
  const driverPoint = mode === "driver" ? (myFix ?? serverDriver) : serverDriver;
  // Driver handed the ride back: nothing more for them to do on this trip.
  const driverDone = mode === "driver" && (ended || status === "searching");
  const phase: TripPhase =
    status === "accepted" || status === "driver_arriving"
      ? "toPickup"
      : status === "in_progress"
        ? "trip"
        : "overview";
  const showLeg = leg && (status === "accepted" || status === "in_progress");
  const legText = showLeg
    ? status === "accepted"
      ? mode === "rider"
        ? `Arriving in ${formatLeg(leg)}`
        : `${formatLeg(leg)} to pickup`
      : `${formatLeg(leg)} to ${pendingStop ? `stop ${pendingStop}` : "drop-off"}`
    : "";
  const canNavigate = mode === "driver" && (status === "accepted" || status === "in_progress");
  const etaMinutes = showLeg ? Math.max(1, Math.round(leg.seconds / 60)) : null;
  const tripFacts = {
    status,
    pickup: ride.origin_address,
    dropoff: ride.destination_address,
    driverName: ride.driver?.first_name ?? null,
    vehicle:
      [ride.driver?.vehicle_color, ride.driver?.vehicle_make, ride.driver?.vehicle_model]
        .filter(Boolean)
        .join(" ") || null,
    plate: ride.driver?.license_plate ?? null,
    etaMinutes,
    driverPoint,
  };
  const voiceAction: Record<string, VoiceAction> = {
    driver_arriving: "arrived",
    in_progress: "start_trip",
    completed: "complete_trip",
  };
  const voiceAllowed: VoiceAction[] = [
    ...(driverAction ? [voiceAction[driverAction.next]] : []),
    ...(canNavigate ? (["navigate"] as const) : []),
  ].filter(Boolean);
  const onVoice = (result: VoiceResult) => {
    if (result.action === "navigate" && canNavigate) void openNavigation();
    else if (driverAction && result.action === voiceAction[driverAction.next])
      confirmComplete(driverAction.next, driverAction.label);
  };
  const sheetSnap: SheetSnap =
    status === "completed" || ended || driverDone ? "expanded" : "middle";

  const header = (
    <View style={styles.header}>
      <View style={styles.headRow}>
        {ended ? (
          <View style={[styles.endIcon, { backgroundColor: palette.raised }]}>
            <CircleSlash size={22} color={palette.muted} />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: palette.text }]}>{headline.title}</Text>
          {legText ? (
            <Text style={[styles.eta, { color: palette.brandText }]}>{legText}</Text>
          ) : headline.body ? (
            <Text style={[styles.body, { color: palette.muted }]}>{headline.body}</Text>
          ) : null}
        </View>
        {status === "searching" && mode === "rider" ? (
          <View style={[styles.pill, { backgroundColor: palette.raised }]}>
            <Clock3 size={13} color={palette.muted} strokeWidth={2.4} />
            <Text style={[styles.pillText, { color: palette.text }]}>
              {formatCountdown(secondsLeft)}
            </Text>
          </View>
        ) : null}
      </View>
      {step >= 0 && !driverDone ? <Progress step={step} palette={palette} /> : null}
      {pendingStop ? (
        <Text style={[styles.body, { color: palette.text, marginTop: 8 }]}>
          Next: stop {pendingStop} of {stops.length}, {shortPlace(target.address)}
        </Text>
      ) : null}
      {driverAction || canNavigate ? (
        <View style={styles.headerActions}>
          {canNavigate ? (
            <Button
              label="Navigate"
              icon={Navigation2}
              variant="secondary"
              size="lg"
              onPress={() => void openNavigation()}
              style={{ flex: 1 }}
            />
          ) : null}
          {pendingStop && mode === "driver" ? (
            <Button
              label={`Done at stop ${pendingStop}`}
              size="lg"
              loading={busy}
              onPress={() => void finishStop(pendingStop)}
              style={{ flex: canNavigate ? 1.4 : 1 }}
            />
          ) : driverAction ? (
            <Button
              label={driverAction.label}
              size="lg"
              loading={busy}
              onPress={() => confirmComplete(driverAction.next, driverAction.label)}
              style={{ flex: canNavigate ? 1.4 : 1 }}
            />
          ) : null}
        </View>
      ) : null}
      {mode === "driver" && voiceAllowed.length ? (
        <View style={{ marginTop: 10 }}>
          <VoiceButton
            getToken={getToken}
            allowed={voiceAllowed}
            context={{ screen: "trip", status }}
            onResult={onVoice}
            hint={
              driverAction
                ? `Say “${driverAction.label.toLowerCase()}”${canNavigate ? " or “navigate”" : ""}`
                : undefined
            }
          />
        </View>
      ) : null}
    </View>
  );

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: palette.canvas }}>
      <TripMap
        pickup={pickup}
        dropoff={pendingStop ? target.point : dropoff}
        driver={driverPoint}
        driverHeading={
          mode === "driver" ? (myFix?.heading ?? null) : Number(ride.driver?.heading ?? NaN)
        }
        phase={phase}
        vehicle={vehicle}
        driverLabel={mode === "driver" ? "You" : "Your driver"}
        topInset={insets.top + 64}
        bottomInset={sheetHeight}
        onLeg={setLeg}
      />

      <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={mode === "driver" ? "Back to driver home" : "Back to home"}
          onPress={leave}
          style={({ pressed }) => [
            styles.round,
            { backgroundColor: palette.card, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <ArrowLeft size={20} color={palette.text} />
        </Pressable>
      </View>

      {mode === "rider" ? (
        <View style={[styles.checkInWrap, { top: insets.top + 64 }]} pointerEvents="box-none">
          <SafetyCheckIn
            rideId={ride.ride_id}
            active={status === "in_progress"}
            driverPoint={serverDriver}
            destination={dropoff}
            startedAt={ride.started_at}
            expectedMinutes={Number(ride.ride_time) || null}
            trip={tripFacts}
            getToken={getToken}
          />
        </View>
      ) : null}

      <MapSheet
        header={header}
        snap={sheetSnap}
        onVisibleHeightChange={setSheetHeight}
        backgroundColor={palette.card}
        borderColor={palette.border}
        handleColor={palette.strongBorder}
      >
        <View style={styles.sheetContent}>
          {notice && status === "searching" ? (
            <Banner tone="warning" text={notice} palette={palette} />
          ) : null}

          {status === "searching" && mode === "rider" ? <Searching palette={palette} /> : null}

          {/* Who you're riding with */}
          {mode === "rider" && ride.driver && isLive(status) ? (
            <DriverCard driver={ride.driver} palette={palette} />
          ) : null}
          {mode === "rider" && isLive(status) && status !== "searching" ? (
            <TripHelper
              rideId={ride.ride_id}
              trip={tripFacts}
              getToken={getToken}
              palette={palette}
            />
          ) : null}
          {mode === "rider" && status === "completed" && ride.driver ? (
            <RateDriver
              rideId={ride.ride_id}
              driverName={ride.driver.first_name || "your driver"}
              getToken={getToken}
              palette={palette}
            />
          ) : null}
          {mode === "rider" && status === "completed" ? (
            <View style={styles.extras}>
              <FareExplainer rideId={ride.ride_id} getToken={getToken} palette={palette} />
              {ride.driver ? (
                <LostItemHelper
                  rideId={ride.ride_id}
                  driverName={ride.driver.first_name || "your driver"}
                  getToken={getToken}
                  palette={palette}
                />
              ) : null}
            </View>
          ) : null}
          {mode === "driver" && !driverDone ? (
            <RiderCard
              name={ride.rider_first_name || "Rider"}
              preferences={preferences}
              pickupNote={ride.ride_preferences?.pickupNote}
              palette={palette}
            />
          ) : null}

          {/* Trip */}
          <View style={[styles.card, { borderColor: palette.border }]}>
            <RouteLines
              from={ride.origin_address}
              to={ride.destination_address}
              stops={stops}
              done={Number(ride.current_stop) || 0}
              palette={palette}
            />
            <View style={[styles.fareRow, { borderTopColor: palette.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fareLabel, { color: palette.muted }]}>
                  {mode === "driver" ? "Trip fare" : "Fare"} · cash or MoMo
                </Text>
                <Text style={[styles.fare, { color: palette.text }]}>{fare}</Text>
              </View>
              <Text style={[styles.meta, { color: palette.muted }]}>~{ride.ride_time} min</Text>
            </View>
            {mode === "rider" && preferences.length ? (
              <View style={styles.chips}>
                {preferences.map((label) => (
                  <Chip key={label} label={label} palette={palette} />
                ))}
              </View>
            ) : null}
          </View>

          {status === "completed" ? (
            <Settlement
              mode={mode}
              ride={ride}
              fare={fare}
              busy={busy}
              palette={palette}
              onSettle={(action, method) => void settle(action, method)}
            />
          ) : null}

          {error ? <Banner tone="danger" text={error} palette={palette} /> : null}

          {/* Other actions */}
          <View style={{ gap: 10, marginTop: 18 }}>
            {mode === "driver" && (status === "accepted" || status === "driver_arriving") ? (
              <Button
                label="Can't make it"
                variant="ghost"
                disabled={busy}
                onPress={confirmRelease}
              />
            ) : null}
            {mode === "rider" &&
            ["scheduled", "searching", "accepted", "driver_arriving"].includes(status) ? (
              <Button
                label={
                  status === "scheduled"
                    ? "Cancel this booking"
                    : status === "searching"
                      ? "Cancel request"
                      : "Cancel ride"
                }
                variant="dangerSoft"
                disabled={busy}
                onPress={confirmCancel}
              />
            ) : null}
            {mode === "rider" && ride.schedule_id && status === "scheduled" ? (
              <Button
                label="Stop repeating"
                variant="ghost"
                disabled={busy}
                onPress={confirmStopRepeat}
              />
            ) : null}
            {mode === "rider" && (ended || status === "completed") ? (
              <Button
                label={ended ? "Try again" : "Book another ride"}
                size="lg"
                variant={status === "completed" ? "secondary" : "primary"}
                onPress={() => router.replace("/(root)/find-ride")}
              />
            ) : null}
            {driverDone || (mode === "driver" && status === "completed") ? (
              <Button
                label="Back to requests"
                size="lg"
                variant={status === "completed" ? "secondary" : "primary"}
                onPress={leave}
              />
            ) : null}
          </View>

          {status !== "searching" && status !== "scheduled" ? (
            <ReportProblem rideId={ride.ride_id} role={mode} getToken={getToken} />
          ) : null}

          <Pressable
            accessibilityRole="button"
            onPress={() => void refresh()}
            style={styles.refresh}
            hitSlop={8}
          >
            <RefreshCw size={13} color={palette.faint} />
            <Text style={[styles.refreshText, { color: palette.faint }]}>
              Ride #{ride.ride_id} · updates automatically
            </Text>
          </Pressable>
        </View>
      </MapSheet>
    </GestureHandlerRootView>
  );
}

// ---------- Pieces ----------

function Progress({ step, palette }: { step: number; palette: Palette }) {
  return (
    <View style={{ marginTop: 16 }}>
      <View style={styles.progress}>
        {TRIP_STEPS.map((label, index) => (
          <View
            key={label}
            style={[
              styles.progressSegment,
              { backgroundColor: index <= step ? palette.brand : palette.raised },
            ]}
          />
        ))}
      </View>
      <Text style={[styles.progressLabel, { color: palette.muted }]}>
        {TRIP_STEPS[step]} · step {step + 1} of {TRIP_STEPS.length}
      </Text>
    </View>
  );
}

function Searching({ palette }: { palette: Palette }) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 1800,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <View style={[styles.searching, { backgroundColor: palette.tone.brand.bg }]}>
      <View style={styles.pulseWrap}>
        <Animated.View
          style={[
            styles.pulseRing,
            {
              borderColor: palette.brand,
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }),
              transform: [
                { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.8] }) },
              ],
            },
          ]}
        />
        <RideyBuddy width={40} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.searchingTitle, { color: palette.text }]}>
          Looking for a driver near you
        </Text>
        <Text style={[styles.searchingText, { color: palette.muted }]}>
          Hang tight. You'll see your driver here as soon as they accept.
        </Text>
      </View>
    </View>
  );
}

function DriverCard({
  driver,
  palette,
}: {
  driver: NonNullable<RideData["driver"]>;
  palette: Palette;
}) {
  const vehicle = [driver.vehicle_color, driver.vehicle_make, driver.vehicle_model]
    .filter(Boolean)
    .join(" ");
  const rating = Number(driver.rating);
  return (
    <View style={[styles.person, { backgroundColor: palette.raised }]}>
      <View style={[styles.avatar, { backgroundColor: palette.brand }]}>
        <Text style={[styles.avatarText, { color: palette.onBrand }]}>
          {driver.first_name?.[0]?.toUpperCase() ?? "D"}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={styles.nameRow}>
          <Text style={[styles.personName, { color: palette.text }]}>{driver.first_name}</Text>
          {Number.isFinite(rating) && rating > 0 ? (
            <View style={styles.rating}>
              <Star size={12} color={palette.tone.warning.fg} fill={palette.tone.warning.fg} />
              <Text style={[styles.ratingText, { color: palette.text }]}>{rating.toFixed(1)}</Text>
            </View>
          ) : null}
        </View>
        {vehicle ? (
          <Text style={[styles.personMeta, { color: palette.muted }]} numberOfLines={1}>
            {vehicle}
          </Text>
        ) : null}
      </View>
      {driver.license_plate ? (
        <View
          style={[
            styles.plate,
            { backgroundColor: palette.card, borderColor: palette.strongBorder },
          ]}
        >
          <Text style={[styles.plateText, { color: palette.text }]}>{driver.license_plate}</Text>
        </View>
      ) : null}
    </View>
  );
}

function RiderCard({
  name,
  preferences,
  pickupNote,
  palette,
}: {
  name: string;
  preferences: string[];
  pickupNote?: string;
  palette: Palette;
}) {
  return (
    <View style={[styles.personBlock, { backgroundColor: palette.raised }]}>
      <View style={styles.personRow}>
        <View style={[styles.avatar, { backgroundColor: palette.tone.brand.bg }]}>
          <Text style={[styles.avatarText, { color: palette.brandText }]}>
            {name[0]?.toUpperCase() ?? "R"}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.personName, { color: palette.text }]}>{name}</Text>
          <Text style={[styles.personMeta, { color: palette.muted }]}>
            {preferences.length || pickupNote ? "Has ride notes" : "No special requests"}
          </Text>
        </View>
      </View>
      {pickupNote ? (
        <View style={[styles.pickupNote, { backgroundColor: palette.card }]}>
          <Text style={[styles.pickupNoteLabel, { color: palette.muted }]}>How to find them</Text>
          <Text style={[styles.pickupNoteText, { color: palette.text }]}>{pickupNote}</Text>
        </View>
      ) : null}
      {preferences.length ? (
        <View style={[styles.chips, { marginTop: 12 }]}>
          {preferences.map((label) => (
            <Chip key={label} label={label} palette={palette} strong />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Settlement({
  mode,
  ride,
  fare,
  busy,
  palette,
  onSettle,
}: {
  mode: "rider" | "driver";
  ride: RideData;
  fare: string;
  busy: boolean;
  palette: Palette;
  onSettle: (action: string, method?: "cash" | "mobile_money") => void;
}) {
  const state = ride.settlement_status;
  const method = ride.settlement_method === "mobile_money" ? "mobile money" : "cash";
  if (state === "driver_confirmed")
    return (
      <View style={[styles.settled, { backgroundColor: palette.tone.success.bg }]}>
        <Check size={18} color={palette.tone.success.fg} strokeWidth={2.6} />
        <Text style={[styles.settledText, { color: palette.tone.success.fg }]}>
          {fare} paid by {method}. All settled.
        </Text>
      </View>
    );

  return (
    <View style={[styles.card, { borderColor: palette.border, padding: 16 }]}>
      <Text style={[styles.cardTitle, { color: palette.text }]}>
        {mode === "rider" ? `Pay ${fare} to your driver` : `Collect ${fare}`}
      </Text>
      {state === "disputed" ? (
        <View style={styles.inlineNote}>
          <AlertTriangle size={14} color={palette.tone.danger.fg} />
          <Text style={[styles.inlineNoteText, { color: palette.tone.danger.fg }]}>
            Payment was disputed. Sort it out with the other party, then confirm again.
          </Text>
        </View>
      ) : null}
      {mode === "rider" && state === "rider_reported" ? (
        <Text style={[styles.cardBody, { color: palette.muted }]}>
          You said you paid by {method}. Waiting for your driver to confirm.
        </Text>
      ) : null}
      {mode === "driver" && state === "rider_reported" ? (
        <Text style={[styles.cardBody, { color: palette.muted }]}>
          The rider says they paid by {method}. Confirm once you have it.
        </Text>
      ) : null}

      {(mode === "rider" && (state === "pending" || state === "disputed")) || mode === "driver" ? (
        <View style={styles.payRow}>
          <PayButton
            icon={Banknote}
            label={mode === "rider" ? "I paid cash" : "Got cash"}
            highlighted={
              mode === "driver" && state === "rider_reported" && ride.settlement_method === "cash"
            }
            disabled={busy}
            palette={palette}
            onPress={() => onSettle(mode === "rider" ? "report_paid" : "confirm_paid", "cash")}
          />
          <PayButton
            icon={Smartphone}
            label={mode === "rider" ? "I paid MoMo" : "Got MoMo"}
            highlighted={
              mode === "driver" &&
              state === "rider_reported" &&
              ride.settlement_method === "mobile_money"
            }
            disabled={busy}
            palette={palette}
            onPress={() =>
              onSettle(mode === "rider" ? "report_paid" : "confirm_paid", "mobile_money")
            }
          />
        </View>
      ) : null}

      {state === "rider_reported" ? (
        <Pressable disabled={busy} onPress={() => onSettle("dispute")} hitSlop={8}>
          <Text style={[styles.dispute, { color: palette.tone.danger.fg }]}>
            Report a payment problem
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function PayButton({
  icon: Icon,
  label,
  highlighted,
  disabled,
  palette,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  highlighted?: boolean;
  disabled?: boolean;
  palette: Palette;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.payButton,
        {
          backgroundColor: highlighted ? palette.brand : palette.raised,
          borderColor: highlighted ? palette.brand : palette.border,
          opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
        },
      ]}
    >
      <Icon size={18} color={highlighted ? palette.onBrand : palette.text} strokeWidth={2.2} />
      <Text style={[styles.payText, { color: highlighted ? palette.onBrand : palette.text }]}>
        {label}
      </Text>
    </Pressable>
  );
}

function RouteLines({
  from,
  to,
  stops = [],
  done = 0,
  palette,
}: {
  from: string;
  to: string;
  stops?: Stop[];
  done?: number;
  palette: Palette;
}) {
  return (
    <View style={styles.route}>
      <View style={styles.rail}>
        <View style={[styles.railDot, { borderColor: palette.brand }]} />
        <View style={[styles.railLine, { backgroundColor: palette.strongBorder }]} />
        <View style={[styles.railSquare, { backgroundColor: palette.text }]} />
      </View>
      <View style={{ flex: 1, gap: 14 }}>
        <View>
          <Text style={[styles.routeLabel, { color: palette.faint }]}>PICKUP</Text>
          <Text style={[styles.routeValue, { color: palette.text }]} numberOfLines={2}>
            {shortPlace(from)}
          </Text>
        </View>
        {stops.map((stop, index) => (
          <View key={`${stop.address}-${index}`}>
            <Text style={[styles.routeLabel, { color: palette.faint }]}>
              STOP {index + 1}
              {index < done ? " · DONE" : ""}
            </Text>
            <Text
              style={[styles.routeValue, { color: index < done ? palette.muted : palette.text }]}
              numberOfLines={2}
            >
              {shortPlace(stop.address)}
            </Text>
          </View>
        ))}
        <View>
          <Text style={[styles.routeLabel, { color: palette.faint }]}>DROP-OFF</Text>
          <Text style={[styles.routeValue, { color: palette.text }]} numberOfLines={2}>
            {shortPlace(to)}
          </Text>
        </View>
      </View>
    </View>
  );
}

function Chip({ label, palette, strong }: { label: string; palette: Palette; strong?: boolean }) {
  return (
    <View
      style={[styles.chip, { backgroundColor: strong ? palette.tone.warning.bg : palette.raised }]}
    >
      <Text style={[styles.chipText, { color: strong ? palette.tone.warning.fg : palette.text }]}>
        {label}
      </Text>
    </View>
  );
}

function Banner({
  tone,
  text,
  palette,
}: {
  tone: "danger" | "warning";
  text: string;
  palette: Palette;
}) {
  return (
    <View
      accessibilityRole="alert"
      style={[styles.banner, { backgroundColor: palette.tone[tone].bg }]}
    >
      <Text style={[styles.bannerText, { color: palette.tone[tone].fg }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pickupNote: {
    borderRadius: 12,
    gap: 3,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  pickupNoteLabel: { fontFamily: FONT.medium, fontSize: 12 },
  pickupNoteText: { fontFamily: FONT.semibold, fontSize: 15, lineHeight: 21 },
  center: { alignItems: "center", flex: 1, justifyContent: "center" },
  emptyTitle: { fontFamily: FONT.bold, fontSize: 16, textAlign: "center" },
  top: { left: 16, position: "absolute" },
  checkInWrap: { left: 12, position: "absolute", right: 12 },
  extras: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 18,
    justifyContent: "center",
  },
  round: {
    alignItems: "center",
    borderRadius: 23,
    elevation: 4,
    height: 46,
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { height: 3, width: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    width: 46,
  },
  header: { paddingBottom: 14, paddingHorizontal: 20, paddingTop: 4 },
  headerActions: { flexDirection: "row", gap: 10, marginTop: 16 },
  sheetContent: { paddingHorizontal: 20 },
  eta: { fontFamily: FONT.bold, fontSize: 14.5, marginTop: 3 },
  headRow: { alignItems: "center", flexDirection: "row", gap: 12 },
  endIcon: {
    alignItems: "center",
    borderRadius: 16,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  title: { fontFamily: FONT.extrabold, fontSize: 24, letterSpacing: -0.6 },
  body: { fontFamily: FONT.medium, fontSize: 14.5, lineHeight: 20, marginTop: 3 },
  pill: {
    alignItems: "center",
    borderRadius: 999,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  pillText: { fontFamily: FONT.extrabold, fontSize: 13, fontVariant: ["tabular-nums"] },
  progress: { flexDirection: "row", gap: 5 },
  progressSegment: { borderRadius: 3, flex: 1, height: 5 },
  progressLabel: { fontFamily: FONT.semibold, fontSize: 12, marginTop: 8 },
  searching: {
    alignItems: "center",
    borderRadius: 18,
    flexDirection: "row",
    gap: 14,
    marginTop: 16,
    padding: 14,
  },
  pulseWrap: { alignItems: "center", height: 56, justifyContent: "center", width: 56 },
  pulseRing: { borderRadius: 28, borderWidth: 2, height: 56, position: "absolute", width: 56 },
  searchingTitle: { fontFamily: FONT.extrabold, fontSize: 15 },
  searchingText: { fontFamily: FONT.medium, fontSize: 13, lineHeight: 18, marginTop: 2 },
  person: {
    alignItems: "center",
    borderRadius: 20,
    flexDirection: "row",
    gap: 12,
    marginTop: 16,
    padding: 14,
  },
  personBlock: { borderRadius: 20, marginTop: 16, padding: 14 },
  personRow: { alignItems: "center", flexDirection: "row", gap: 12 },
  avatar: {
    alignItems: "center",
    borderRadius: 23,
    height: 46,
    justifyContent: "center",
    width: 46,
  },
  avatarText: { fontFamily: FONT.extrabold, fontSize: 18 },
  nameRow: { alignItems: "center", flexDirection: "row", gap: 8 },
  personName: { fontFamily: FONT.extrabold, fontSize: 16.5 },
  personMeta: { fontFamily: FONT.medium, fontSize: 13, marginTop: 2 },
  rating: { alignItems: "center", flexDirection: "row", gap: 3 },
  ratingText: { fontFamily: FONT.bold, fontSize: 12.5 },
  plate: { borderRadius: 8, borderWidth: 1.5, paddingHorizontal: 9, paddingVertical: 5 },
  plateText: { fontFamily: FONT.extrabold, fontSize: 13, letterSpacing: 0.8 },
  card: { borderRadius: 20, borderWidth: 1, marginTop: 14, padding: 14 },
  cardTitle: { fontFamily: FONT.extrabold, fontSize: 16 },
  cardBody: { fontFamily: FONT.medium, fontSize: 13.5, lineHeight: 19, marginTop: 6 },
  route: { flexDirection: "row", gap: 12 },
  rail: { alignItems: "center", paddingTop: 5, width: 12 },
  railDot: { borderRadius: 6, borderWidth: 3, height: 12, width: 12 },
  railLine: { flex: 1, marginVertical: 4, minHeight: 22, width: 2 },
  railSquare: { borderRadius: 2, height: 10, width: 10 },
  routeLabel: { fontFamily: FONT.extrabold, fontSize: 10.5, letterSpacing: 1.1 },
  routeValue: { fontFamily: FONT.bold, fontSize: 15, marginTop: 2 },
  fareRow: {
    alignItems: "flex-end",
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    marginTop: 14,
    paddingTop: 12,
  },
  fareLabel: { fontFamily: FONT.medium, fontSize: 12.5 },
  fare: { fontFamily: FONT.extrabold, fontSize: 22, letterSpacing: -0.5, marginTop: 2 },
  meta: { fontFamily: FONT.semibold, fontSize: 13 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { fontFamily: FONT.semibold, fontSize: 12.5 },
  settled: {
    alignItems: "center",
    borderRadius: 16,
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
    padding: 14,
  },
  settledText: { flex: 1, fontFamily: FONT.bold, fontSize: 14 },
  inlineNote: { alignItems: "flex-start", flexDirection: "row", gap: 6, marginTop: 8 },
  inlineNoteText: { flex: 1, fontFamily: FONT.medium, fontSize: 13, lineHeight: 18 },
  payRow: { flexDirection: "row", gap: 10, marginTop: 14 },
  payButton: {
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 52,
  },
  payText: { fontFamily: FONT.bold, fontSize: 14 },
  dispute: { fontFamily: FONT.semibold, fontSize: 13, marginTop: 14 },
  banner: { borderRadius: 14, marginTop: 14, padding: 12 },
  bannerText: { fontFamily: FONT.medium, fontSize: 13.5, lineHeight: 19 },
  refresh: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    gap: 6,
    marginTop: 20,
  },
  refreshText: { fontFamily: FONT.medium, fontSize: 12 },
});

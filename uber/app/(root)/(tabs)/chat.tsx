import { useAuth, useUser } from "@clerk/clerk-expo";
import { router, useLocalSearchParams } from "expo-router";
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Bike,
  Bookmark,
  CalendarClock,
  CarFront,
  Check,
  CircleHelp,
  ChevronDown,
  Clock3,
  History,
  Lightbulb,
  LocateFixed,
  Luggage,
  Map as MapIcon,
  MapPin,
  Mic,
  Plus,
  RotateCcw,
  Navigation,
  PawPrint,
  Route,
  Search,
  Sparkles,
  SquarePen,
  VolumeX,
  type LucideIcon,
} from "lucide-react-native";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, FONT, usePalette, type Palette } from "@/components/ui/RideyUI";
import { useHoldToTalk } from "@/components/useHoldToTalk";
import { say } from "@/components/VoiceButton";
import {
  STARTER_PROMPTS,
  VEHICLE_LABELS,
  askForDestination,
  asksAboutPrice,
  cheapestVehicle,
  confirmRideParams,
  fareFor,
  detectVehicle,
  explainFare,
  formatDistance,
  formatDuration,
  formatMoney,
  askWhenAndWhere,
  looksLikePlace,
  mergeIntent,
  noPlacesFound,
  wantsLater,
  placesPrompt,
  preferenceChips,
  recentPlaces,
  shortPlace,
  type CopilotMessage,
  type Place,
  type VehicleType,
} from "@/lib/copilot";
import { authenticatedFetchAPI, useFetch } from "@/lib/fetch";
import { currentPlace, requestQuote, resolvePlace, searchPlaces } from "@/lib/places";
import { priceTips } from "@/lib/price-tips";
import { planRide } from "@/lib/ride-ai";
import {
  asksForRepeat,
  matchSavedPlace,
  mentionsCommonLabel,
  parseSaveRequest,
  savedToPlace,
  suggestTrip,
  tripToRepeat,
  type TripSuggestion,
} from "@/lib/rider-memory";
import { describeWhen, parseWhen, withoutWhen } from "@/lib/schedule";
import { useCopilotStore, useLocationStore, useRideAiStore } from "@/store";
import { useSavedPlaces } from "@/store/saved-places";

import type { Ride } from "@/types/type";

type NewMessage = CopilotMessage extends infer T
  ? T extends unknown
    ? Omit<T, "id">
    : never
  : never;

let messageCounter = 0;
const newId = () => `${Date.now().toString(36)}-${(messageCounter += 1)}`;

const VEHICLE_ICONS: Record<VehicleType, LucideIcon> = {
  car: CarFront,
  bike: Bike,
  keke: Navigation,
};

const STARTER_ICONS: LucideIcon[] = [Luggage, VolumeX, Bike, PawPrint];

const openPickupPicker = () =>
  router.push({ pathname: "/(root)/find-ride", params: { pickupOnly: "1" } });

const REFINEMENTS = [
  { label: "Make it quiet", prompt: "Make it a quiet ride" },
  { label: "I have bags", prompt: "I have 2 bags" },
  { label: "Use a bike", prompt: "Switch to a bike" },
  { label: "Different place", prompt: "" },
];

export default function Chat() {
  const { getToken } = useAuth();
  const { user } = useUser();
  const palette = usePalette();
  const params = useLocalSearchParams<{ prompt?: string; t?: string; focus?: string }>();
  const { userAddress, setUserLocation, setDestinationLocation } = useLocationStore();
  const updatePreferences = useRideAiStore((state) => state.updatePreferences);
  const { messages, addMessage, updateMessage, setPlan, reset } = useCopilotStore();
  const { data: rides } = useFetch<Ride[]>(user?.id ? "/(api)/ride" : "", undefined, getToken);
  const recents = useMemo(() => recentPlaces(rides, 3), [rides]);
  const savedPlaces = useSavedPlaces((state) => state.places);
  const loadSaved = useSavedPlaces((state) => state.load);
  const savePlace = useSavedPlaces((state) => state.save);
  useEffect(() => {
    if (user?.id) void loadSaved(getToken);
  }, [getToken, loadSaved, user?.id]);
  // Re-reads the clock when the rides load; good enough for "around this time" suggestions.
  const suggestion = useMemo(() => suggestTrip(rides, savedPlaces), [rides, savedPlaces]);
  const hasYesterday = useMemo(() => !!tripToRepeat(rides, "yesterday"), [rides]);
  /** After a voice message, Copilot reads its answers aloud until the rider types again. */
  const voiceMode = useRef(false);

  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const inputRef = useRef<TextInput>(null);
  const handledPrompt = useRef<string | null>(null);
  const firstName = user?.firstName?.trim();

  const post = useCallback(
    (message: NewMessage) => {
      const id = newId();
      addMessage({ ...message, id } as CopilotMessage);
      return id;
    },
    [addMessage],
  );
  const reply = useCallback(
    (text: string, tone?: "danger") => {
      if (voiceMode.current) say(text);
      return post({ role: "assistant", kind: "text", text, tone });
    },
    [post],
  );

  /** Pickup from the location store, or the device position if we don't have one yet. */
  const ensurePickup = useCallback(async (): Promise<Place | null> => {
    const state = useLocationStore.getState();
    if (state.userLatitude != null && state.userLongitude != null) {
      return {
        latitude: state.userLatitude,
        longitude: state.userLongitude,
        address: state.userAddress ?? "Current location",
      };
    }
    const place = await currentPlace().catch(() => null);
    if (place) setUserLocation(place);
    return place;
  }, [setUserLocation]);

  const quoteFor = useCallback(
    async (destination: Place) => {
      setThinking("Checking the route and fare…");
      try {
        const pickup = await ensurePickup();
        if (!pickup) {
          post({ role: "assistant", kind: "needsPickup" });
          return;
        }
        const quote = await requestQuote(getToken, pickup, destination);
        setDestinationLocation(destination);
        const plan = useCopilotStore.getState();
        // "Cheapest way to Adum": pick the lowest price that still fits their bags.
        const vehicle =
          plan.intent?.cheapest && !plan.intent.vehicle
            ? cheapestVehicle(quote, plan.intent)
            : plan.vehicle;
        if (vehicle !== plan.vehicle) setPlan({ vehicle });
        post({
          role: "assistant",
          kind: "quote",
          pickup,
          destination,
          quote,
          vehicle,
          preferences: plan.intent ? preferenceChips(plan.intent) : [],
          pickupNote: plan.intent?.pickupNote ?? null,
          when: plan.when,
        });
        if (voiceMode.current)
          say(
            `${formatMoney(fareFor(quote, vehicle), quote.currency)} for a ${VEHICLE_LABELS[vehicle].toLowerCase()} to ${destination.title ?? shortPlace(destination.address)}. Tap review and book when you're ready.`,
          );
      } catch (caught) {
        reply(
          caught instanceof Error && caught.message
            ? `I couldn't price that trip: ${caught.message}`
            : "I couldn't price that trip. Try again in a moment.",
          "danger",
        );
      } finally {
        setThinking(null);
      }
    },
    [ensurePickup, getToken, post, reply, setDestinationLocation, setPlan],
  );

  const findPlaces = useCallback(
    async (purpose: "destination" | "pickup", query: string) => {
      setThinking(purpose === "pickup" ? "Finding your pickup…" : `Looking up ${query}…`);
      try {
        const state = useLocationStore.getState();
        const near =
          state.userLatitude != null && state.userLongitude != null
            ? { latitude: state.userLatitude, longitude: state.userLongitude }
            : null;
        const places = await searchPlaces(getToken, query, near);
        if (!places.length) {
          reply(noPlacesFound(query));
          return;
        }
        post({ role: "assistant", kind: "places", purpose, query, places });
      } catch (caught) {
        reply(
          caught instanceof Error ? caught.message : "Place search is unavailable right now.",
          "danger",
        );
      } finally {
        setThinking(null);
      }
    },
    [getToken, post, reply],
  );

  /** "Save this as home" / "My work is Airport City". */
  const handleSave = useCallback(
    async ({ label, query }: { label: string; query: string | null }) => {
      if (!query) {
        const state = useCopilotStore.getState();
        const lastQuote = [...state.messages]
          .reverse()
          .find((message) => message.role === "assistant" && message.kind === "quote");
        const place =
          state.destination ??
          (lastQuote?.role === "assistant" && lastQuote.kind === "quote"
            ? lastQuote.destination
            : null);
        if (!place) {
          reply(
            `Which place should I save as ${label}? Say something like "save Adum as ${label}".`,
          );
          return;
        }
        setThinking("Saving…");
        try {
          await savePlace(getToken, label, place);
          reply(
            `Saved ${shortPlace(place.address)} as ${label}. Say "take me to ${label}" any time.`,
          );
        } catch (caught) {
          reply(caught instanceof Error ? caught.message : "Couldn't save that place.", "danger");
        } finally {
          setThinking(null);
        }
        return;
      }
      setThinking(`Looking up ${query}…`);
      try {
        const state = useLocationStore.getState();
        const near =
          state.userLatitude != null && state.userLongitude != null
            ? { latitude: state.userLatitude, longitude: state.userLongitude }
            : null;
        const places = await searchPlaces(getToken, query, near);
        if (!places.length) reply(noPlacesFound(query));
        else post({ role: "assistant", kind: "savePlace", label, query, places });
      } catch (caught) {
        reply(caught instanceof Error ? caught.message : "Place search is unavailable.", "danger");
      } finally {
        setThinking(null);
      }
    },
    [getToken, post, reply, savePlace],
  );

  /** "Same as yesterday" / "same as last time": the same pickup and drop-off again. */
  const repeatTrip = useCallback(
    async (which: "yesterday" | "last") => {
      const trip = tripToRepeat(rides, which);
      if (!trip) {
        reply(
          which === "yesterday"
            ? "I couldn't find a finished trip from yesterday. Where would you like to go?"
            : "I couldn't find a finished trip to repeat. Where would you like to go?",
        );
        return;
      }
      setUserLocation(trip.pickup);
      setPlan({ destination: trip.destination });
      reply(
        `Same as ${which === "yesterday" ? "yesterday" : "last time"}: ${shortPlace(trip.pickup.address)} to ${trip.destination.title ?? shortPlace(trip.destination.address)}.`,
      );
      await quoteFor(trip.destination);
    },
    [quoteFor, reply, rides, setPlan, setUserLocation],
  );

  const send = useCallback(
    async (raw: string, voice?: { transcript: string; language: string }) => {
      const text = raw.trim();
      if (!text || useCopilotStore.getState().messages.length > 400) return;
      setDraft("");
      voiceMode.current = !!voice;
      post({ role: "user", text, ...(voice ? { voice } : {}) });
      // "Why is it so expensive?" about the trip on screen: answer from the real quote.
      const lastQuote = [...useCopilotStore.getState().messages]
        .reverse()
        .find((message) => message.role === "assistant" && message.kind === "quote");
      if (asksAboutPrice(text) && lastQuote?.role === "assistant" && lastQuote.kind === "quote") {
        reply(explainFare(lastQuote.quote, lastQuote.vehicle, useCopilotStore.getState().intent));
        return;
      }
      const saveRequest = parseSaveRequest(text);
      if (saveRequest) {
        await handleSave(saveRequest);
        return;
      }
      const repeat = asksForRepeat(text);
      if (repeat) {
        await repeatTrip(repeat);
        return;
      }
      setThinking("Planning your ride…");
      try {
        const before = useCopilotStore.getState();
        // "Tomorrow at 7am" books ahead; the place search shouldn't see the time.
        const when = parseWhen(text);
        // "Book me a ride for later" with no time yet: ask for it.
        const later = !when && wantsLater(text);
        const request = when || later ? withoutWhen(text) || text : text;
        const { intent: parsed } = await planRide(
          request,
          useRideAiStore.getState().preferences,
          await getToken(),
        );
        // A bare reply like "Accra Mall" after "Where to?" is the destination itself.
        if (!parsed.destination && looksLikePlace(request)) parsed.destination = request;
        // Saved places: "take me home", "from work to mum's house".
        const saved = useSavedPlaces.getState().places;
        const savedPickup = parsed.pickup ? matchSavedPlace(parsed.pickup, saved) : null;
        const savedDestination = matchSavedPlace(
          parsed.destination ?? (parsed.pickup ? "" : request),
          saved,
        );
        if (savedPickup) {
          setUserLocation(savedToPlace(savedPickup));
          parsed.pickup = null;
        }
        if (savedDestination) parsed.destination = savedDestination.label;
        const intent = mergeIntent(before.intent, parsed);
        const vehicle = detectVehicle(text, intent, before.vehicle);
        const newDestination =
          !!parsed.destination && parsed.destination !== before.intent?.destination;
        setPlan({
          intent,
          vehicle,
          destination: savedDestination
            ? savedToPlace(savedDestination)
            : newDestination
              ? null
              : before.destination,
          when: when ? when.toISOString() : before.when,
        });
        updatePreferences({
          quiet: intent.quiet,
          temperature: intent.temperature,
          luggageAssist: intent.luggageAssist,
          petFriendly: intent.petFriendly,
          bags: intent.bags,
        });

        if (savedDestination) {
          post({ role: "assistant", kind: "plan", intent, vehicle });
          if (intent.pickup) await findPlaces("pickup", intent.pickup);
          else await quoteFor(savedToPlace(savedDestination));
          return;
        }
        // "Take me home" before Home is saved.
        const unknown = mentionsCommonLabel(request);
        if (
          unknown &&
          (!parsed.destination ||
            /^(?:my\s+)?(?:home|work|office|campus|school|gym|church)$/i.test(parsed.destination))
        ) {
          setPlan({ intent: { ...intent, destination: null } });
          reply(
            `I don't know where your ${unknown.toLowerCase()} is yet. Say "my ${unknown.toLowerCase()} is …" with the place, and I'll remember it.`,
          );
          return;
        }
        if (!intent.destination) {
          reply(later ? askWhenAndWhere(false) : askForDestination(intent));
          return;
        }
        if (later) reply(askWhenAndWhere(true));
        // Rider gave a pickup for a trip we're already planning.
        if (!newDestination && parsed.pickup && before.destination) {
          await findPlaces("pickup", parsed.pickup);
          return;
        }
        // Only preferences changed: re-price the same trip with the new plan.
        if (!newDestination && before.destination) {
          await quoteFor(before.destination);
          return;
        }
        post({ role: "assistant", kind: "plan", intent, vehicle });
        await findPlaces("destination", intent.destination);
      } catch {
        reply("Something went wrong while planning. Try again in a moment.", "danger");
      } finally {
        setThinking(null);
      }
    },
    [
      findPlaces,
      getToken,
      handleSave,
      post,
      quoteFor,
      repeatTrip,
      reply,
      setPlan,
      setUserLocation,
      updatePreferences,
    ],
  );

  const chooseSaved = async (messageId: string, label: string, index: number, picked: Place) => {
    if (thinking) return;
    setThinking("Saving…");
    try {
      const place = await resolvePlace(getToken, picked);
      updateMessage(messageId, { selected: index });
      await savePlace(getToken, label, place);
      reply(
        `Saved ${place.title ?? shortPlace(place.address)} as ${label}. Say "take me to ${label}" any time.`,
      );
    } catch (caught) {
      reply(caught instanceof Error ? caught.message : "Couldn't save that place.", "danger");
    } finally {
      setThinking(null);
    }
  };

  const talk = useHoldToTalk({
    onClip: async (audio, mimeType) => {
      const result = await authenticatedFetchAPI("/(api)/ai/listen", getToken, {
        method: "POST",
        body: JSON.stringify({ audio, mimeType }),
      });
      if (!talk.isLive()) return;
      const heard = result.data as { transcript: string; english: string; language: string };
      if (!heard.english) {
        talk.setMessage("I didn't catch that. Hold the mic and try again.");
        return;
      }
      await send(heard.english, { transcript: heard.transcript, language: heard.language });
    },
  });

  const choosePlace = async (
    messageId: string,
    purpose: "destination" | "pickup",
    index: number,
    picked: Place,
  ) => {
    if (thinking) return;
    let place: Place;
    setThinking("Finding it on the map…");
    try {
      place = await resolvePlace(getToken, picked);
    } catch (caught) {
      reply(
        caught instanceof Error ? caught.message : "We couldn't open that place. Try again.",
        "danger",
      );
      return;
    } finally {
      setThinking(null);
    }
    updateMessage(messageId, { selected: index });
    post({ role: "user", text: place.title ?? shortPlace(place.address) });
    const plan = useCopilotStore.getState();
    if (purpose === "destination") {
      setPlan({ destination: place });
      if (plan.intent?.pickup) {
        await findPlaces("pickup", plan.intent.pickup);
        return;
      }
      await quoteFor(place);
      return;
    }
    setUserLocation(place);
    if (plan.intent) setPlan({ intent: { ...plan.intent, pickup: null } });
    if (plan.destination) await quoteFor(plan.destination);
    else reply("Pickup set. Where would you like to go?");
  };

  const shareLocation = async (messageId: string) => {
    if (thinking) return;
    setThinking("Finding your location…");
    const place = await currentPlace().catch(() => null);
    setThinking(null);
    if (!place) {
      reply('Location is off. Tell me where to pick you up, like "from Osu Oxford Street".');
      return;
    }
    setUserLocation(place);
    updateMessage(messageId, { resolved: true });
    const destination = useCopilotStore.getState().destination;
    if (destination) await quoteFor(destination);
  };

  const pickRecent = async (place: Place) => {
    if (thinking) return;
    post({ role: "user", text: `Take me to ${place.title ?? shortPlace(place.address)}` });
    setPlan({ destination: place });
    await quoteFor(place);
  };

  const book = (message: Extract<CopilotMessage, { kind: "quote" }>) => {
    setUserLocation(message.pickup);
    setDestinationLocation(message.destination);
    router.push({
      pathname: "/(root)/confirm-ride",
      params: confirmRideParams(message.quote, message.vehicle, message.pickupNote, message.when),
    });
  };

  const startOver = () => {
    if (thinking) return;
    reset();
    setDraft("");
    voiceMode.current = false;
  };

  // Prompts handed over from the home screen are sent once each.
  useEffect(() => {
    const prompt = typeof params.prompt === "string" ? params.prompt : "";
    const key = `${params.t ?? ""}:${prompt}`;
    if (prompt && handledPrompt.current !== key) {
      handledPrompt.current = key;
      void send(prompt);
    } else if (params.focus && handledPrompt.current !== key) {
      handledPrompt.current = key;
      setTimeout(() => inputRef.current?.focus(), 350);
    }
  }, [params.prompt, params.t, params.focus, send]);

  const lastMessage = messages[messages.length - 1];
  const showRefinements =
    !thinking && lastMessage?.role === "assistant" && lastMessage.kind === "quote";
  const askingForPlace =
    !thinking &&
    lastMessage?.role === "assistant" &&
    lastMessage.kind === "text" &&
    !lastMessage.tone;

  const showRecents =
    !thinking &&
    (messages.length === 0 || askingForPlace) &&
    recents.length + savedPlaces.length > 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.canvas }} edges={["top"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        // Android draws edge-to-edge (SDK 54), so the window no longer resizes for the keyboard.
        behavior="padding"
      >
        {/* Header */}
        <View
          style={[
            styles.header,
            { borderBottomColor: messages.length ? palette.border : "transparent" },
          ]}
        >
          <CopilotOrb size={36} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: palette.text }]}>Copilot</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change pickup location"
              onPress={openPickupPicker}
              hitSlop={6}
              style={styles.pickupRow}
            >
              <View style={[styles.pickupDot, { borderColor: palette.brand }]} />
              <Text style={[styles.headerSub, { color: palette.muted }]} numberOfLines={1}>
                {userAddress ? `From ${shortPlace(userAddress)}` : "Set your pickup"}
              </Text>
              <ChevronDown size={13} color={palette.muted} strokeWidth={2.4} />
            </Pressable>
          </View>
          {messages.length ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Start a new chat"
              onPress={startOver}
              hitSlop={6}
              style={({ pressed }) => [
                styles.iconButton,
                { backgroundColor: palette.raised, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <SquarePen size={18} color={palette.text} strokeWidth={2.2} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={[styles.thread, !messages.length && { flexGrow: 1 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() =>
            messages.length && scrollRef.current?.scrollToEnd({ animated: true })
          }
        >
          {messages.length === 0 ? (
            <Welcome
              firstName={firstName}
              onPrompt={(prompt) => void send(prompt)}
              suggestion={suggestion}
              saved={savedPlaces.slice(0, 4).map(savedToPlace)}
              hasYesterday={hasYesterday}
              onPlace={(place) => void pickRecent(place)}
            />
          ) : (
            messages.map((message, index) => (
              <MessageView
                key={message.id}
                message={message}
                showName={message.role === "assistant" && messages[index - 1]?.role !== "assistant"}
                busy={!!thinking}
                onChoosePlace={(purpose, index, place) =>
                  void choosePlace(message.id, purpose, index, place)
                }
                onChooseSaved={(label, index, place) =>
                  void chooseSaved(message.id, label, index, place)
                }
                onUseLocation={() => void shareLocation(message.id)}
                onVehicle={(vehicle) => {
                  updateMessage(message.id, { vehicle } as Partial<CopilotMessage>);
                  setPlan({ vehicle });
                }}
                onBook={book}
                onExplain={(quoteMessage) =>
                  reply(
                    explainFare(
                      quoteMessage.quote,
                      quoteMessage.vehicle,
                      useCopilotStore.getState().intent,
                    ),
                  )
                }
              />
            ))
          )}
          {thinking ? (
            <Typing label={thinking} showName={lastMessage?.role !== "assistant"} />
          ) : null}
        </ScrollView>

        {/* Quick replies */}
        {showRefinements || showRecents ? (
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickReplies}
            style={{ flexGrow: 0 }}
          >
            {showRefinements
              ? REFINEMENTS.map((item) => (
                  <QuickReply
                    key={item.label}
                    label={item.label}
                    onPress={() => {
                      if (item.prompt) void send(item.prompt);
                      else {
                        reply("Sure. Where would you like to go instead?");
                        inputRef.current?.focus();
                      }
                    }}
                  />
                ))
              : [
                  ...savedPlaces
                    .slice(0, 3)
                    .map((place) => (
                      <QuickReply
                        key={`saved-${place.id}`}
                        icon={Bookmark}
                        label={place.label}
                        onPress={() => void pickRecent(savedToPlace(place))}
                      />
                    )),
                  ...recents.map((place) => (
                    <QuickReply
                      key={place.address}
                      icon={History}
                      label={place.title ?? shortPlace(place.address)}
                      onPress={() => void pickRecent(place)}
                    />
                  )),
                ]}
          </ScrollView>
        ) : null}

        {/* Composer */}
        <View style={styles.composerWrap}>
          <View
            style={[
              styles.composer,
              { backgroundColor: palette.card, borderColor: palette.strongBorder },
            ]}
          >
            <TextInput
              ref={inputRef}
              value={draft}
              onChangeText={setDraft}
              placeholder={
                talk.state === "listening"
                  ? "Listening… let go when done"
                  : talk.state === "thinking"
                    ? "Working out what you said…"
                    : messages.length
                      ? "Reply to Copilot"
                      : "Where are you going?"
              }
              placeholderTextColor={palette.faint}
              multiline
              maxLength={600}
              accessibilityLabel="Message Copilot"
              style={[styles.input, { color: palette.text }]}
              onSubmitEditing={() => void send(draft)}
              submitBehavior="submit"
              returnKeyType="send"
            />
            {!draft.trim() ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Hold to talk to Copilot"
                accessibilityHint="Speak in English, Pidgin or Twi"
                disabled={!!thinking || talk.state === "thinking"}
                onPressIn={talk.pressIn}
                onPressOut={talk.pressOut}
                style={[
                  styles.send,
                  {
                    backgroundColor:
                      talk.state === "listening" ? palette.tone.danger.fg : palette.tone.brand.bg,
                    transform: [{ scale: talk.state === "listening" ? 1.12 : 1 }],
                  },
                ]}
              >
                {talk.state === "thinking" ? (
                  <ActivityIndicator size="small" color={palette.brandText} />
                ) : (
                  <Mic
                    size={19}
                    color={talk.state === "listening" ? "#FFFFFF" : palette.brandText}
                    strokeWidth={2.4}
                  />
                )}
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Send"
                disabled={!draft.trim() || !!thinking}
                onPress={() => void send(draft)}
                style={({ pressed }) => [
                  styles.send,
                  {
                    backgroundColor: draft.trim() && !thinking ? palette.brand : palette.raised,
                    transform: [{ scale: pressed ? 0.92 : 1 }],
                  },
                ]}
              >
                <ArrowUp
                  size={19}
                  color={draft.trim() && !thinking ? palette.onBrand : palette.faint}
                  strokeWidth={2.6}
                />
              </Pressable>
            )}
          </View>
          {talk.message ? (
            <Text style={[styles.micHint, { color: palette.muted }]}>{talk.message}</Text>
          ) : !messages.length ? (
            <Text style={[styles.micHint, { color: palette.faint }]}>
              Hold the mic to speak in English, Pidgin or Twi
            </Text>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ---------- Pieces ----------

function CopilotOrb({ size = 32 }: { size?: number }) {
  const palette = usePalette();
  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor: palette.brand,
        borderRadius: size / 2,
        height: size,
        justifyContent: "center",
        width: size,
      }}
    >
      <Sparkles size={size * 0.5} color={palette.onBrand} strokeWidth={2.2} />
    </View>
  );
}

function AssistantName() {
  const palette = usePalette();
  return (
    <View style={styles.botName}>
      <CopilotOrb size={20} />
      <Text style={[styles.botNameText, { color: palette.muted }]}>Copilot</Text>
    </View>
  );
}

function Welcome({
  firstName,
  onPrompt,
  suggestion,
  saved,
  hasYesterday,
  onPlace,
}: {
  firstName?: string | null;
  onPrompt: (prompt: string) => void;
  suggestion: TripSuggestion | null;
  saved: Place[];
  hasYesterday: boolean;
  onPlace: (place: Place) => void;
}) {
  const palette = usePalette();
  return (
    <View style={styles.welcome}>
      <View style={{ alignItems: "center" }}>
        <CopilotOrb size={56} />
        <Text style={[styles.welcomeTitle, { color: palette.text }]}>
          {firstName ? `Where to, ${firstName}?` : "Where to?"}
        </Text>
        <Text style={[styles.welcomeBody, { color: palette.muted }]}>
          Say where you're going and how you like to ride. I'll find the place, price it and get it
          ready for you to book.
        </Text>
      </View>

      {suggestion ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Ride to ${suggestion.label}`}
          onPress={() => onPlace(suggestion.place)}
          style={({ pressed }) => [
            styles.suggestion,
            { backgroundColor: palette.tone.brand.bg, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <View style={[styles.starterIcon, { backgroundColor: palette.brand }]}>
            <Sparkles size={16} color="#FFFFFF" strokeWidth={2.2} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.suggestionReason, { color: palette.brandText }]}>
              {suggestion.reason}
            </Text>
            <Text style={[styles.starterText, { color: palette.text }]} numberOfLines={1}>
              Ride to {suggestion.label}
            </Text>
          </View>
          <ArrowRight size={17} color={palette.brandText} strokeWidth={2.4} />
        </Pressable>
      ) : null}

      <View style={styles.savedRow}>
        {saved.map((place) => (
          <Pressable
            key={place.address + place.title}
            accessibilityRole="button"
            accessibilityLabel={`Ride to ${place.title}`}
            onPress={() => onPlace(place)}
            style={({ pressed }) => [
              styles.savedChip,
              {
                backgroundColor: palette.card,
                borderColor: palette.border,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Bookmark size={13} color={palette.brandText} strokeWidth={2.4} />
            <Text style={[styles.savedChipText, { color: palette.text }]} numberOfLines={1}>
              {place.title}
            </Text>
          </Pressable>
        ))}
        {hasYesterday ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => onPrompt("Same as yesterday")}
            style={({ pressed }) => [
              styles.savedChip,
              {
                backgroundColor: palette.card,
                borderColor: palette.border,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <RotateCcw size={13} color={palette.brandText} strokeWidth={2.4} />
            <Text style={[styles.savedChipText, { color: palette.text }]}>Same as yesterday</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/(root)/saved-places")}
          style={({ pressed }) => [
            styles.savedChip,
            {
              backgroundColor: palette.card,
              borderColor: palette.border,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Plus size={13} color={palette.muted} strokeWidth={2.4} />
          <Text style={[styles.savedChipText, { color: palette.muted }]}>
            {saved.length ? "Edit places" : "Save Home, Work…"}
          </Text>
        </Pressable>
      </View>

      <View style={{ gap: 8, marginTop: 20 }}>
        {STARTER_PROMPTS.map((item, index) => {
          const Icon = STARTER_ICONS[index] ?? Sparkles;
          return (
            <Pressable
              key={item.label}
              accessibilityRole="button"
              accessibilityLabel={item.prompt}
              onPress={() => onPrompt(item.prompt)}
              style={({ pressed }) => [
                styles.starter,
                {
                  backgroundColor: pressed ? palette.raised : palette.card,
                  borderColor: palette.border,
                },
              ]}
            >
              <View style={[styles.starterIcon, { backgroundColor: palette.tone.brand.bg }]}>
                <Icon size={16} color={palette.brandText} strokeWidth={2.2} />
              </View>
              <Text style={[styles.starterText, { color: palette.text }]} numberOfLines={1}>
                {item.prompt}
              </Text>
              <ArrowUpRight size={16} color={palette.faint} strokeWidth={2.2} />
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.footnote, { color: palette.faint }]}>
        Nothing is booked until you confirm.
      </Text>
    </View>
  );
}

function MessageView({
  message,
  showName,
  busy,
  onChoosePlace,
  onChooseSaved,
  onUseLocation,
  onVehicle,
  onBook,
  onExplain,
}: {
  message: CopilotMessage;
  showName: boolean;
  busy: boolean;
  onChoosePlace: (purpose: "destination" | "pickup", index: number, place: Place) => void;
  onChooseSaved: (label: string, index: number, place: Place) => void;
  onUseLocation: () => void;
  onVehicle: (vehicle: VehicleType) => void;
  onBook: (message: Extract<CopilotMessage, { kind: "quote" }>) => void;
  onExplain: (message: Extract<CopilotMessage, { kind: "quote" }>) => void;
}) {
  const palette = usePalette();
  if (message.role === "user") {
    return (
      <View style={styles.userRow}>
        <View style={[styles.userBubble, { backgroundColor: palette.tone.brand.bg }]}>
          <Text style={[styles.userText, { color: palette.text }]}>{message.text}</Text>
        </View>
        {message.voice ? (
          <View style={styles.heardRow}>
            <Mic size={11} color={palette.faint} strokeWidth={2.4} />
            <Text style={[styles.heardText, { color: palette.faint }]} numberOfLines={2}>
              {message.voice.language === "english"
                ? "Spoken"
                : `Heard in ${message.voice.language === "twi" ? "Twi" : message.voice.language === "pidgin" ? "Pidgin" : "a mix"}: “${message.voice.transcript}”`}
            </Text>
          </View>
        ) : null}
      </View>
    );
  }

  let body: ReactNode = null;
  switch (message.kind) {
    case "text":
      body = message.tone ? (
        <View style={[styles.alert, { backgroundColor: palette.tone.danger.bg }]}>
          <Text style={[styles.botText, { color: palette.tone.danger.fg }]}>{message.text}</Text>
        </View>
      ) : (
        <Text style={[styles.botText, { color: palette.text }]}>{message.text}</Text>
      );
      break;
    case "plan":
      body = <PlanCard message={message} palette={palette} />;
      break;
    case "places":
      body = (
        <PlacesCard
          prompt={placesPrompt(message.purpose, message.query, message.places.length)}
          places={message.places}
          selected={message.selected}
          palette={palette}
          busy={busy}
          onChoose={(index, place) => onChoosePlace(message.purpose, index, place)}
          moreLabel="Not here? Search or pick on the map"
          onMore={() =>
            message.purpose === "pickup" ? openPickupPicker() : router.push("/(root)/find-ride")
          }
        />
      );
      break;
    case "savePlace":
      body = (
        <PlacesCard
          prompt={
            message.places.length === 1
              ? `Save this as ${message.label}?`
              : `Which one should I save as ${message.label}?`
          }
          places={message.places}
          selected={message.selected}
          palette={palette}
          busy={busy}
          onChoose={(index, place) => onChooseSaved(message.label, index, place)}
          moreLabel="Not here? Add it in Saved places"
          onMore={() => router.push("/(root)/saved-places")}
        />
      );
      break;
    case "needsPickup":
      body = (
        <View style={{ gap: 12 }}>
          <Text style={[styles.botText, { color: palette.text }]}>
            Where should I pick you up? I need it to price this trip.
          </Text>
          {message.resolved ? (
            <View style={styles.resolvedRow}>
              <Check size={15} color={palette.brandText} strokeWidth={2.6} />
              <Text style={[styles.resolvedText, { color: palette.brandText }]}>Pickup set</Text>
            </View>
          ) : (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button
                label="Use my location"
                icon={LocateFixed}
                size="sm"
                disabled={busy}
                onPress={onUseLocation}
                style={{ flex: 1 }}
              />
              <Button
                label="Pick on map"
                icon={MapIcon}
                size="sm"
                variant="secondary"
                disabled={busy}
                onPress={openPickupPicker}
                style={{ flex: 1 }}
              />
            </View>
          )}
        </View>
      );
      break;
    case "quote":
      body = (
        <QuoteCard
          message={message}
          palette={palette}
          onVehicle={onVehicle}
          onBook={() => onBook(message)}
          onExplain={() => onExplain(message)}
        />
      );
      break;
  }
  return (
    <View style={styles.botBlock}>
      {showName ? <AssistantName /> : null}
      {body}
    </View>
  );
}

function Chip({
  label,
  palette,
  icon: Icon,
}: {
  label: string;
  palette: Palette;
  icon?: LucideIcon;
}) {
  return (
    <View style={[styles.chip, { backgroundColor: palette.raised }]}>
      {Icon ? <Icon size={12} color={palette.muted} strokeWidth={2.3} /> : null}
      <Text style={[styles.chipText, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

function RouteLines({ from, to, palette }: { from: string; to: string; palette: Palette }) {
  return (
    <View style={styles.route}>
      <View style={styles.routeRail}>
        <View style={[styles.routeDot, { borderColor: palette.brand }]} />
        <View style={[styles.routeLine, { backgroundColor: palette.strongBorder }]} />
        <View style={[styles.routeSquare, { backgroundColor: palette.text }]} />
      </View>
      <View style={{ flex: 1, gap: 14 }}>
        <View>
          <Text style={[styles.routeLabel, { color: palette.faint }]}>PICKUP</Text>
          <Text style={[styles.routeValue, { color: palette.text }]} numberOfLines={1}>
            {from}
          </Text>
        </View>
        <View>
          <Text style={[styles.routeLabel, { color: palette.faint }]}>DROP-OFF</Text>
          <Text style={[styles.routeValue, { color: palette.text }]} numberOfLines={2}>
            {to}
          </Text>
        </View>
      </View>
    </View>
  );
}

function PlanCard({
  message,
  palette,
}: {
  message: Extract<CopilotMessage, { kind: "plan" }>;
  palette: Palette;
}) {
  const { intent, vehicle } = message;
  const chips = preferenceChips(intent);
  return (
    <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <View style={styles.cardHead}>
        <Route size={14} color={palette.brandText} strokeWidth={2.4} />
        <Text style={[styles.cardEyebrow, { color: palette.brandText }]}>RIDE PLAN</Text>
      </View>
      <RouteLines
        from={intent.pickup ?? "Your current location"}
        to={intent.destination ?? "Destination"}
        palette={palette}
      />
      <View style={styles.chips}>
        <Chip label={VEHICLE_LABELS[vehicle]} icon={VEHICLE_ICONS[vehicle]} palette={palette} />
        {chips.map((chip) => (
          <Chip key={chip} label={chip} palette={palette} />
        ))}
      </View>
    </View>
  );
}

function PlacesCard({
  prompt,
  places: all,
  selected,
  palette,
  busy,
  onChoose,
  moreLabel,
  onMore,
}: {
  prompt: string;
  places: Place[];
  selected?: number;
  palette: Palette;
  busy: boolean;
  onChoose: (index: number, place: Place) => void;
  moreLabel: string;
  onMore: () => void;
}) {
  const resolved = selected != null;
  const places = resolved ? [all[selected]] : all;
  return (
    <View style={{ gap: 10 }}>
      <Text style={[styles.botText, { color: palette.text }]}>{prompt}</Text>
      <View
        style={[styles.placeList, { backgroundColor: palette.card, borderColor: palette.border }]}
      >
        {places.map((place, index) => {
          const realIndex = resolved ? selected : index;
          return (
            <Pressable
              key={place.address}
              accessibilityRole="button"
              disabled={resolved || busy}
              onPress={() => onChoose(realIndex, place)}
              style={({ pressed }) => [
                styles.place,
                index > 0 && {
                  borderTopColor: palette.border,
                  borderTopWidth: StyleSheet.hairlineWidth,
                },
                pressed && { backgroundColor: palette.raised },
              ]}
            >
              <View
                style={[
                  styles.placeIcon,
                  { backgroundColor: resolved ? palette.tone.brand.bg : palette.raised },
                ]}
              >
                {resolved ? (
                  <Check size={16} color={palette.brandText} strokeWidth={2.6} />
                ) : (
                  <MapPin size={16} color={palette.muted} strokeWidth={2.2} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.placeTitle, { color: palette.text }]} numberOfLines={1}>
                  {place.title ?? shortPlace(place.address)}
                </Text>
                {place.subtitle ? (
                  <Text style={[styles.placeSub, { color: palette.muted }]} numberOfLines={1}>
                    {place.subtitle}
                  </Text>
                ) : null}
              </View>
              {!resolved ? <ArrowRight size={16} color={palette.faint} /> : null}
            </Pressable>
          );
        })}
        {!resolved ? (
          <Pressable
            accessibilityRole="button"
            onPress={onMore}
            style={({ pressed }) => [
              styles.place,
              { borderTopColor: palette.border, borderTopWidth: StyleSheet.hairlineWidth },
              pressed && { backgroundColor: palette.raised },
            ]}
          >
            <View style={[styles.placeIcon, { backgroundColor: palette.raised }]}>
              <Search size={15} color={palette.muted} strokeWidth={2.2} />
            </View>
            <Text style={[styles.placeSub, { color: palette.muted, flex: 1, marginTop: 0 }]}>
              {moreLabel}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function QuoteCard({
  message,
  palette,
  onVehicle,
  onBook,
  onExplain,
}: {
  message: Extract<CopilotMessage, { kind: "quote" }>;
  palette: Palette;
  onVehicle: (vehicle: VehicleType) => void;
  onBook: () => void;
  onExplain: () => void;
}) {
  const { quote, vehicle } = message;
  const intent = useCopilotStore((state) => state.intent);
  const tip = priceTips(quote, vehicle, {
    bags: intent?.bags ?? 0,
    pet: !!intent?.petFriendly,
  })[0];
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: palette.card, borderColor: palette.border, padding: 0 },
      ]}
    >
      <View style={{ padding: 16, gap: 16 }}>
        <View style={styles.cardHead}>
          <Check size={14} color={palette.brandText} strokeWidth={2.6} />
          <Text style={[styles.cardEyebrow, { color: palette.brandText }]}>READY TO BOOK</Text>
        </View>
        <RouteLines
          from={shortPlace(message.pickup.address)}
          to={message.destination.title ?? shortPlace(message.destination.address)}
          palette={palette}
        />
        <View style={[styles.fareRow, { backgroundColor: palette.raised }]}>
          <View>
            <Text style={[styles.fareLabel, { color: palette.muted }]}>Estimated fare</Text>
            <Text style={[styles.fare, { color: palette.text }]}>
              {formatMoney(fareFor(quote, vehicle), quote.currency)}
            </Text>
          </View>
          <View style={{ alignItems: "flex-end", gap: 4 }}>
            <View style={styles.stat}>
              <Clock3 size={13} color={palette.muted} strokeWidth={2.3} />
              <Text style={[styles.statText, { color: palette.text }]}>
                {formatDuration(quote.duration)}
              </Text>
            </View>
            <View style={styles.stat}>
              <Route size={13} color={palette.muted} strokeWidth={2.3} />
              <Text style={[styles.statText, { color: palette.text }]}>
                {formatDistance(quote.distance)}
              </Text>
            </View>
          </View>
        </View>
        <View style={styles.segment}>
          {(Object.keys(VEHICLE_LABELS) as VehicleType[]).map((option) => {
            const active = option === vehicle;
            const Icon = VEHICLE_ICONS[option];
            return (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                onPress={() => onVehicle(option)}
                style={[
                  styles.segmentItem,
                  {
                    backgroundColor: active ? palette.tone.brand.bg : "transparent",
                    borderColor: active ? palette.brand : palette.border,
                  },
                ]}
              >
                <Icon
                  size={15}
                  color={active ? palette.brandText : palette.muted}
                  strokeWidth={2.3}
                />
                <Text
                  style={[styles.segmentText, { color: active ? palette.text : palette.muted }]}
                >
                  {VEHICLE_LABELS[option]}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {tip ? (
          <View style={[styles.tip, { backgroundColor: palette.tone.warning.bg }]}>
            <Lightbulb size={14} color={palette.tone.warning.fg} strokeWidth={2.4} />
            <Text style={[styles.tipText, { color: palette.text }]}>{tip.text}</Text>
          </View>
        ) : null}
        {message.preferences.length || message.when ? (
          <View style={styles.chips}>
            {message.when ? (
              <Chip
                label={`Pickup ${describeWhen(new Date(message.when))}`}
                icon={CalendarClock}
                palette={palette}
              />
            ) : null}
            {message.preferences.map((chip) => (
              <Chip key={chip} label={chip} palette={palette} />
            ))}
          </View>
        ) : null}
        {message.pickupNote ? (
          <View style={[styles.noteBox, { backgroundColor: palette.raised }]}>
            <Text style={[styles.noteLabel, { color: palette.muted }]}>Note for your driver</Text>
            <Text style={[styles.noteText, { color: palette.text }]}>{message.pickupNote}</Text>
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={onExplain}
          hitSlop={8}
          style={({ pressed }) => [styles.explain, { opacity: pressed ? 0.6 : 1 }]}
        >
          <CircleHelp size={14} color={palette.brandText} strokeWidth={2.3} />
          <Text style={[styles.explainText, { color: palette.brandText }]}>Why this price?</Text>
        </Pressable>
      </View>
      <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        <Button label="Review and book" icon={ArrowRight} size="lg" onPress={onBook} />
      </View>
    </View>
  );
}

function QuickReply({
  label,
  onPress,
  icon: Icon,
}: {
  label: string;
  onPress: () => void;
  icon?: LucideIcon;
}) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.quickReply,
        {
          backgroundColor: pressed ? palette.raised : palette.card,
          borderColor: palette.border,
        },
      ]}
    >
      {Icon ? <Icon size={14} color={palette.muted} strokeWidth={2.2} /> : null}
      <Text style={[styles.quickReplyText, { color: palette.text }]}>{label}</Text>
    </Pressable>
  );
}

function Typing({ label, showName }: { label: string; showName: boolean }) {
  const palette = usePalette();
  const dots = useRef([0, 1, 2].map(() => new Animated.Value(0.3))).current;
  useEffect(() => {
    const animations = dots.map((dot, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(index * 140),
          Animated.timing(dot, {
            toValue: 1,
            duration: 320,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(dot, { toValue: 0.3, duration: 320, useNativeDriver: true }),
          Animated.delay((2 - index) * 140),
        ]),
      ),
    );
    animations.forEach((animation) => animation.start());
    return () => animations.forEach((animation) => animation.stop());
  }, [dots]);
  return (
    <View style={styles.botBlock} accessibilityLiveRegion="polite" accessibilityLabel={label}>
      {showName ? <AssistantName /> : null}
      <View style={styles.typing}>
        <View style={{ flexDirection: "row", gap: 4 }}>
          {dots.map((dot, index) => (
            <Animated.View
              key={index}
              style={[styles.typingDot, { backgroundColor: palette.brandText, opacity: dot }]}
            />
          ))}
        </View>
        <Text style={[styles.typingText, { color: palette.muted }]}>{label}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  noteBox: { borderRadius: 12, gap: 3, paddingHorizontal: 12, paddingVertical: 10 },
  noteLabel: { fontFamily: FONT.medium, fontSize: 12 },
  noteText: { fontFamily: FONT.medium, fontSize: 14, lineHeight: 19 },
  explain: { alignItems: "center", alignSelf: "flex-start", flexDirection: "row", gap: 6 },
  explainText: { fontFamily: FONT.bold, fontSize: 13.5 },
  tip: { alignItems: "flex-start", borderRadius: 12, flexDirection: "row", gap: 8, padding: 10 },
  tipText: { flex: 1, fontFamily: FONT.medium, fontSize: 13, lineHeight: 18 },
  micHint: { fontFamily: FONT.medium, fontSize: 12, marginTop: 6, textAlign: "center" },
  heardRow: { alignItems: "center", flexDirection: "row", gap: 4, marginTop: 4 },
  heardText: { fontFamily: FONT.medium, fontSize: 11.5 },
  suggestion: {
    alignItems: "center",
    borderRadius: 18,
    flexDirection: "row",
    gap: 12,
    marginTop: 24,
    padding: 14,
  },
  suggestionReason: { fontFamily: FONT.bold, fontSize: 12, marginBottom: 2 },
  savedRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  savedChip: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    maxWidth: 200,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  savedChipText: { fontFamily: FONT.semibold, fontSize: 13 },
  header: {
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 12,
    paddingBottom: 12,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  headerTitle: { fontFamily: FONT.extrabold, fontSize: 17, letterSpacing: -0.2 },
  pickupRow: { alignItems: "center", flexDirection: "row", gap: 6, marginTop: 2 },
  pickupDot: { borderRadius: 4, borderWidth: 2, height: 8, width: 8 },
  headerSub: { flexShrink: 1, fontFamily: FONT.medium, fontSize: 13 },
  iconButton: {
    alignItems: "center",
    borderRadius: 20,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  thread: { gap: 18, paddingBottom: 16, paddingHorizontal: 20, paddingTop: 18 },
  welcome: { flex: 1, justifyContent: "center", paddingBottom: 8 },
  welcomeTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 26,
    letterSpacing: -0.7,
    marginTop: 16,
    textAlign: "center",
  },
  welcomeBody: {
    fontFamily: FONT.medium,
    fontSize: 14.5,
    lineHeight: 21,
    marginTop: 8,
    maxWidth: 320,
    textAlign: "center",
  },
  starter: {
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  starterIcon: {
    alignItems: "center",
    borderRadius: 10,
    height: 32,
    justifyContent: "center",
    width: 32,
  },
  starterText: { flex: 1, fontFamily: FONT.semibold, fontSize: 14 },
  footnote: { fontFamily: FONT.medium, fontSize: 12, marginTop: 16, textAlign: "center" },
  userRow: { alignItems: "flex-end", paddingLeft: 56 },
  userBubble: {
    borderBottomRightRadius: 6,
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 10,
  },
  userText: { fontFamily: FONT.semibold, fontSize: 15, lineHeight: 21 },
  botBlock: { gap: 8, maxWidth: 560 },
  botName: { alignItems: "center", flexDirection: "row", gap: 7 },
  botNameText: { fontFamily: FONT.bold, fontSize: 12.5 },
  botText: { fontFamily: FONT.medium, fontSize: 15.5, lineHeight: 23 },
  alert: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11 },
  resolvedRow: { alignItems: "center", flexDirection: "row", gap: 6 },
  resolvedText: { fontFamily: FONT.bold, fontSize: 13.5 },
  card: { borderRadius: 22, borderWidth: 1, gap: 14, overflow: "hidden", padding: 16 },
  cardHead: { alignItems: "center", flexDirection: "row", gap: 6 },
  cardEyebrow: { fontFamily: FONT.extrabold, fontSize: 11, letterSpacing: 1.3 },
  route: { flexDirection: "row", gap: 12 },
  routeRail: { alignItems: "center", paddingTop: 5, width: 12 },
  routeDot: { borderRadius: 6, borderWidth: 3, height: 12, width: 12 },
  routeLine: { flex: 1, marginVertical: 4, minHeight: 22, width: 2 },
  routeSquare: { borderRadius: 3, height: 11, width: 11 },
  routeLabel: { fontFamily: FONT.extrabold, fontSize: 10.5, letterSpacing: 1.1 },
  routeValue: { fontFamily: FONT.bold, fontSize: 15, marginTop: 2 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    alignItems: "center",
    borderRadius: 999,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipText: { fontFamily: FONT.semibold, fontSize: 12.5 },
  placeList: { borderRadius: 18, borderWidth: 1, overflow: "hidden" },
  place: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  placeIcon: {
    alignItems: "center",
    borderRadius: 12,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  placeTitle: { fontFamily: FONT.bold, fontSize: 14.5 },
  placeSub: { fontFamily: FONT.medium, fontSize: 12.5, marginTop: 1 },
  fareRow: {
    alignItems: "center",
    borderRadius: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  fareLabel: { fontFamily: FONT.medium, fontSize: 12.5 },
  fare: { fontFamily: FONT.extrabold, fontSize: 26, letterSpacing: -0.7, marginTop: 2 },
  stat: { alignItems: "center", flexDirection: "row", gap: 5 },
  statText: { fontFamily: FONT.bold, fontSize: 13 },
  segment: { flexDirection: "row", gap: 8 },
  segmentItem: {
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    gap: 6,
    justifyContent: "center",
    paddingVertical: 10,
  },
  segmentText: { fontFamily: FONT.bold, fontSize: 13 },
  quickReplies: { gap: 8, paddingBottom: 8, paddingHorizontal: 16 },
  quickReply: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
  },
  quickReplyText: { fontFamily: FONT.semibold, fontSize: 13 },
  composerWrap: { paddingBottom: 10, paddingHorizontal: 16, paddingTop: 4 },
  composer: {
    alignItems: "flex-end",
    borderRadius: 26,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    paddingBottom: 6,
    paddingLeft: 18,
    paddingRight: 6,
    paddingTop: 6,
  },
  input: {
    flex: 1,
    fontFamily: FONT.medium,
    fontSize: 15.5,
    lineHeight: 21,
    maxHeight: 120,
    minHeight: 40,
    paddingBottom: 9,
    paddingTop: 9,
  },
  send: { alignItems: "center", borderRadius: 20, height: 40, justifyContent: "center", width: 40 },
  typing: { alignItems: "center", flexDirection: "row", gap: 10, paddingVertical: 4 },
  typingDot: { borderRadius: 3.5, height: 7, width: 7 },
  typingText: { fontFamily: FONT.medium, fontSize: 13.5 },
});

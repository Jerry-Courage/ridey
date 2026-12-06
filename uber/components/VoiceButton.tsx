import {
  AudioQuality,
  IOSOutputFormat,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  type RecordingOptions,
} from "expo-audio";
import * as FileSystem from "expo-file-system/legacy";
import * as Speech from "expo-speech";
import { Mic } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { FONT, usePalette } from "@/components/ui/RideyUI";
import { authenticatedFetchAPI } from "@/lib/fetch";

export type VoiceAction =
  | "accept"
  | "decline"
  | "go_online"
  | "go_offline"
  | "arrived"
  | "start_trip"
  | "complete_trip"
  | "navigate"
  | "call"
  | "none";

export type VoiceResult = {
  transcript: string;
  action: VoiceAction;
  index: number | null;
  reply: string;
};

/** Small mono AAC clips: Gemini understands them and they upload fast on mobile data. */
const VOICE_RECORDING: RecordingOptions = {
  extension: ".m4a",
  sampleRate: 16_000,
  numberOfChannels: 1,
  bitRate: 32_000,
  android: { extension: ".m4a", outputFormat: "mpeg4", audioEncoder: "aac" },
  ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.LOW },
  web: { mimeType: "audio/webm", bitsPerSecond: 32_000 },
};
const MAX_SECONDS = 12;
const MIN_MS = 600;

/** Reads a short message aloud, cutting off anything still being said. */
export function say(text: string) {
  void Speech.stop()
    .catch(() => undefined)
    .then(() => Speech.speak(text, { language: "en-GB", rate: 1 }));
}

type Props = {
  getToken: () => Promise<string | null>;
  allowed: VoiceAction[];
  context: Record<string, unknown>;
  onResult: (result: VoiceResult) => void;
  /** Shown under the button, e.g. "Say “accept the first one”". */
  hint?: string;
};

/** Hold to talk: records a short clip, works out the command and says what it's doing. */
export default function VoiceButton({ getToken, allowed, context, onResult, hint }: Props) {
  const palette = usePalette();
  const recorder = useAudioRecorder(VOICE_RECORDING);
  const [state, setState] = useState<"idle" | "listening" | "thinking">("idle");
  const [message, setMessage] = useState("");
  const startedAt = useRef(0);
  const limit = useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = useRef(true);
  /** True from the moment recording starts until it is stopped (also when the time limit fires). */
  const recording = useRef(false);
  /** Whether the finger is still on the button (it may lift while permission is being asked). */
  const holding = useRef(false);

  useEffect(
    () => () => {
      live.current = false;
      if (limit.current) clearTimeout(limit.current);
    },
    [],
  );

  const start = async () => {
    if (state !== "idle" || recording.current) return;
    setMessage("");
    const permission = await requestRecordingPermissionsAsync().catch(() => null);
    if (!permission?.granted) {
      setMessage("Allow the microphone to use voice commands.");
      return;
    }
    try {
      void Speech.stop().catch(() => undefined);
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      recording.current = true;
      startedAt.current = Date.now();
      setState("listening");
      limit.current = setTimeout(() => void finish(), MAX_SECONDS * 1000);
      if (!holding.current) void finish();
    } catch {
      setMessage("Couldn't start the microphone.");
      setState("idle");
    }
  };

  const finish = async () => {
    if (limit.current) clearTimeout(limit.current);
    limit.current = null;
    if (!recording.current) return;
    recording.current = false;
    setState("thinking");
    try {
      await recorder.stop();
      // Let speech play through the loudspeaker again.
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(
        () => undefined,
      );
      if (Date.now() - startedAt.current < MIN_MS) {
        setMessage("Hold the button while you speak.");
        return;
      }
      const uri = recorder.uri;
      if (!uri) throw new Error("No recording.");
      const audio = await FileSystem.readAsStringAsync(uri, { encoding: "base64" });
      void FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
      const result = await authenticatedFetchAPI("/(api)/ai/voice", getToken, {
        method: "POST",
        body: JSON.stringify({ audio, mimeType: "audio/mp4", allowed, context }),
      });
      if (!live.current) return;
      const data = result.data as VoiceResult;
      setMessage(data.transcript ? `“${data.transcript}”` : "");
      say(data.reply);
      onResult(data);
    } catch (caught) {
      if (!live.current) return;
      const text = caught instanceof Error ? caught.message : "Couldn't understand that.";
      setMessage(text);
      say("Sorry, voice isn't working right now. Use the buttons.");
    } finally {
      if (live.current) setState("idle");
    }
  };

  const listening = state === "listening";
  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Hold to give a voice command"
        accessibilityState={{ busy: state === "thinking" }}
        disabled={state === "thinking"}
        onPressIn={() => {
          holding.current = true;
          void start();
        }}
        onPressOut={() => {
          holding.current = false;
          void finish();
        }}
        style={({ pressed }) => [
          styles.button,
          {
            backgroundColor: listening ? palette.tone.danger.fg : palette.text,
            opacity: pressed && !listening ? 0.85 : 1,
            transform: [{ scale: listening ? 1.04 : 1 }],
          },
        ]}
      >
        {state === "thinking" ? (
          <ActivityIndicator color={palette.canvas} />
        ) : (
          <Mic size={18} color={palette.canvas} strokeWidth={2.4} />
        )}
        <Text style={[styles.label, { color: palette.canvas }]}>
          {listening
            ? "Listening… let go when done"
            : state === "thinking"
              ? "Working on it…"
              : "Hold to talk"}
        </Text>
      </Pressable>
      {message || hint ? (
        <Text style={[styles.hint, { color: palette.muted }]} numberOfLines={2}>
          {message || hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  button: {
    alignItems: "center",
    borderRadius: 999,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: 18,
  },
  label: { fontFamily: FONT.bold, fontSize: 14.5 },
  hint: { fontFamily: FONT.medium, fontSize: 12.5, textAlign: "center" },
});

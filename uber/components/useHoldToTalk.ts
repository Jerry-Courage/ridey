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
import { useEffect, useRef, useState } from "react";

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

export type TalkState = "idle" | "listening" | "thinking";

/**
 * Hold to talk: records while the finger is down (up to 12 seconds), then
 * hands the clip (base64 AAC) to `onClip`. Used by the driver's voice button
 * and Copilot's mic.
 */
export function useHoldToTalk({
  onClip,
  onError,
}: {
  onClip: (audio: string, mimeType: string) => Promise<void>;
  onError?: (message: string) => void;
}) {
  const recorder = useAudioRecorder(VOICE_RECORDING);
  const [state, setState] = useState<TalkState>("idle");
  const [message, setMessage] = useState("");
  const startedAt = useRef(0);
  const limit = useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = useRef(true);
  /** True from the moment recording starts until it is stopped (also when the time limit fires). */
  const recording = useRef(false);
  /** Whether the finger is still down (it may lift while permission is being asked). */
  const holding = useRef(false);
  const handlers = useRef({ onClip, onError });
  handlers.current = { onClip, onError };

  useEffect(
    () => () => {
      live.current = false;
      if (limit.current) clearTimeout(limit.current);
    },
    [],
  );

  const fail = (text: string) => {
    if (!live.current) return;
    setMessage(text);
    handlers.current.onError?.(text);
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
        fail("Hold the button while you speak.");
        return;
      }
      const uri = recorder.uri;
      if (!uri) throw new Error("No recording.");
      const audio = await FileSystem.readAsStringAsync(uri, { encoding: "base64" });
      void FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
      await handlers.current.onClip(audio, "audio/mp4");
    } catch (caught) {
      fail(caught instanceof Error ? caught.message : "Couldn't understand that.");
    } finally {
      if (live.current) setState("idle");
    }
  };

  const start = async () => {
    if (state !== "idle" || recording.current) return;
    setMessage("");
    const permission = await requestRecordingPermissionsAsync().catch(() => null);
    if (!permission?.granted) {
      fail("Allow the microphone to use voice.");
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
      fail("Couldn't start the microphone.");
      setState("idle");
    }
  };

  return {
    state,
    message,
    setMessage,
    pressIn: () => {
      holding.current = true;
      void start();
    },
    pressOut: () => {
      holding.current = false;
      void finish();
    },
    /** False once the screen has gone, so callers can skip state updates. */
    isLive: () => live.current,
  };
}

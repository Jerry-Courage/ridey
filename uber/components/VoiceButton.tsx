import * as Speech from "expo-speech";
import { Mic } from "lucide-react-native";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { FONT, usePalette } from "@/components/ui/RideyUI";
import { useHoldToTalk } from "@/components/useHoldToTalk";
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
  const talk = useHoldToTalk({
    onClip: async (audio, mimeType) => {
      try {
        const result = await authenticatedFetchAPI("/(api)/ai/voice", getToken, {
          method: "POST",
          body: JSON.stringify({ audio, mimeType, allowed, context }),
        });
        if (!talk.isLive()) return;
        const data = result.data as VoiceResult;
        talk.setMessage(data.transcript ? `“${data.transcript}”` : "");
        say(data.reply);
        onResult(data);
      } catch (caught) {
        say("Sorry, voice isn't working right now. Use the buttons.");
        throw caught;
      }
    },
  });
  const { state, message } = talk;

  const listening = state === "listening";
  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Hold to give a voice command"
        accessibilityState={{ busy: state === "thinking" }}
        disabled={state === "thinking"}
        onPressIn={talk.pressIn}
        onPressOut={talk.pressOut}
        style={({ pressed }) => [
          styles.button,
          {
            backgroundColor: listening ? palette.tone.danger.fg : palette.card,
            borderColor: listening ? palette.tone.danger.fg : palette.border,
            opacity: pressed && !listening ? 0.8 : 1,
            transform: [{ scale: listening ? 1.04 : 1 }],
          },
        ]}
      >
        {state === "thinking" ? (
          <ActivityIndicator color={palette.brandText} />
        ) : (
          <Mic size={18} color={listening ? "#FFFFFF" : palette.brandText} strokeWidth={2.4} />
        )}
        <Text style={[styles.label, { color: listening ? "#FFFFFF" : palette.text }]}>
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
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: 18,
  },
  label: { fontFamily: FONT.bold, fontSize: 14.5 },
  hint: { fontFamily: FONT.medium, fontSize: 12.5, textAlign: "center" },
});

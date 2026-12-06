import { describeError } from "@/lib/server/db";

/**
 * One place that talks to the AI provider. Any OpenAI-compatible chat API
 * works (set AI_API_URL for providers other than OpenAI). The key stays on
 * the server; every caller has a plain fallback for when this returns null.
 */
const MAX_RESPONSE_BYTES = 16_384;

/**
 * Free AI tiers sometimes never answer a request while the next one comes
 * back in a second. When an answer is late, a second copy is sent and the
 * first good answer wins.
 */
const HEDGE_AFTER_MS = 2_500;
const MAX_ATTEMPTS = 3;

export const aiConfigured = () =>
  !!process.env.AI_API_KEY?.trim() && !!process.env.AI_MODEL?.trim();

/** First JSON object in a reply, also when a model wraps it in ``` fences or prose. */
export function extractJsonObject(content: string): Record<string, unknown> | null {
  const start = content.indexOf("{");
  const end = content.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const value = JSON.parse(content.slice(start, end + 1));
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

/** A photo or voice clip sent along with the text. */
export type AiPart =
  | { type: "image_url"; image_url: { url: string } }
  | { type: "input_audio"; input_audio: { data: string; format: string } };

/** A voice clip, base64. */
export type AiAudio = { data: string; mimeType: string };

type Attempt = {
  system: string;
  user: unknown;
  parts?: AiPart[];
  audio?: AiAudio;
  maxTokens: number;
  signal: AbortSignal;
};

const GEMINI_HOST = "generativelanguage.googleapis.com";
const usesGemini = () => (process.env.AI_API_URL ?? "").includes(GEMINI_HOST);

/** Formats the OpenAI-style API takes for audio. Phones record AAC, which only Gemini's own API takes. */
const OPENAI_AUDIO: Record<string, string> = {
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
};

const GEMINI_AUDIO = /^audio\/(mp4|m4a|x-m4a|aac|wav|x-wav|mpeg|mp3|ogg|webm|3gpp)$/;

/** Gemini's own API, which also understands the AAC/M4A clips Android records. */
async function requestGemini({ system, user, audio, maxTokens, signal }: Attempt) {
  const model = encodeURIComponent(process.env.AI_MODEL?.trim() ?? "");
  const response = await fetch(`https://${GEMINI_HOST}/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: {
      "x-goog-api-key": process.env.AI_API_KEY?.trim() ?? "",
      "Content-Type": "application/json",
    },
    signal,
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [
        {
          role: "user",
          parts: [
            { text: JSON.stringify(user) },
            ...(audio ? [{ inline_data: { mime_type: audio.mimeType, data: audio.data } }] : []),
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: maxTokens,
        responseMimeType: "application/json",
      },
    }),
  });
  if (!response.ok) throw new Error(`AI_HTTP_${response.status}`);
  const body = await response.text();
  if (new TextEncoder().encode(body).byteLength > MAX_RESPONSE_BYTES)
    throw new Error("AI_RESPONSE_TOO_LARGE");
  const payload = JSON.parse(body) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("");
  const parsed = extractJsonObject(text ?? "");
  if (!parsed) throw new Error("AI_NOT_JSON");
  return parsed;
}

/** Whether a voice clip of this type can be understood by the configured provider. */
export const audioSupported = (mimeType: string) =>
  usesGemini() ? GEMINI_AUDIO.test(mimeType) : mimeType in OPENAI_AUDIO;

async function requestOnce(attempt: Attempt) {
  if (attempt.audio && usesGemini()) return requestGemini(attempt);
  const { system, user, audio, maxTokens, signal } = attempt;
  const parts: AiPart[] = [...(attempt.parts ?? [])];
  if (audio) {
    const format = OPENAI_AUDIO[audio.mimeType];
    if (!format) throw new Error("AI_AUDIO_UNSUPPORTED");
    parts.push({ type: "input_audio", input_audio: { data: audio.data, format } });
  }
  const response = await fetch(
    process.env.AI_API_URL?.trim() || "https://api.openai.com/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.AI_API_KEY?.trim()}`,
        "Content-Type": "application/json",
      },
      signal,
      body: JSON.stringify({
        model: process.env.AI_MODEL?.trim(),
        temperature: 0.1,
        max_tokens: maxTokens,
        response_format: { type: "json_object" },
        // Optional, for thinking models (e.g. AI_REASONING_EFFORT=low). Leave it
        // unset for Gemini Flash-Lite: with it set, requests often hang.
        ...(process.env.AI_REASONING_EFFORT?.trim()
          ? { reasoning_effort: process.env.AI_REASONING_EFFORT.trim() }
          : {}),
        messages: [
          { role: "system", content: system },
          {
            role: "user",
            content: parts?.length
              ? [{ type: "text", text: JSON.stringify(user) }, ...parts]
              : JSON.stringify(user),
          },
        ],
      }),
    },
  );
  if (!response.ok) throw new Error(`AI_HTTP_${response.status}`);
  const body = await response.text();
  if (new TextEncoder().encode(body).byteLength > MAX_RESPONSE_BYTES)
    throw new Error("AI_RESPONSE_TOO_LARGE");
  const payload = JSON.parse(body) as { choices?: { message?: { content?: string } }[] };
  const parsed = extractJsonObject(payload.choices?.[0]?.message?.content ?? "");
  if (!parsed) throw new Error("AI_NOT_JSON");
  return parsed;
}

/** Asks the model for a JSON object. Returns null when AI is off, too slow or returns junk. */
export async function aiJson({
  system,
  user,
  parts,
  audio,
  maxTokens = 300,
  timeoutMs = 10_000,
  hedgeAfterMs = HEDGE_AFTER_MS,
}: {
  system: string;
  user: unknown;
  /** Photos or audio; large, so give them a longer hedgeAfterMs. */
  parts?: AiPart[];
  /** A voice clip; also large. */
  audio?: AiAudio;
  maxTokens?: number;
  timeoutMs?: number;
  hedgeAfterMs?: number;
}): Promise<Record<string, unknown> | null> {
  if (!aiConfigured()) return null;
  const controller = new AbortController();
  const timers: ReturnType<typeof setTimeout>[] = [];
  let lastError: unknown = null;
  try {
    return await new Promise<Record<string, unknown> | null>((resolve) => {
      let started = 0;
      let failed = 0;
      const launch = () => {
        if (controller.signal.aborted || started >= MAX_ATTEMPTS) return;
        started += 1;
        requestOnce({ system, user, parts, audio, maxTokens, signal: controller.signal }).then(
          resolve,
          (error) => {
            lastError = error;
            failed += 1;
            // A quick failure (e.g. bad JSON): try again now rather than waiting.
            if (failed === started && started < MAX_ATTEMPTS) launch();
            else if (failed >= MAX_ATTEMPTS) resolve(null);
          },
        );
      };
      launch();
      for (let i = 1; i < MAX_ATTEMPTS; i++) timers.push(setTimeout(launch, hedgeAfterMs * i));
      timers.push(
        setTimeout(() => {
          lastError = lastError ?? new Error("AI_TIMEOUT");
          resolve(null);
        }, timeoutMs),
      );
    }).then((result) => {
      if (!result) console.error("AI request failed:", describeError(lastError));
      return result;
    });
  } finally {
    timers.forEach(clearTimeout);
    controller.abort();
  }
}

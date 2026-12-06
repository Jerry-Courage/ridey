import { aiJson, extractJsonObject } from "@/lib/server/ai";

describe("extractJsonObject", () => {
  it("reads plain and fenced JSON", () => {
    expect(extractJsonObject('{"a":1}')).toEqual({ a: 1 });
    expect(extractJsonObject('```json\n{"note":"hi"}\n```')).toEqual({ note: "hi" });
  });

  it("returns null for junk", () => {
    expect(extractJsonObject("no json here")).toBeNull();
    expect(extractJsonObject("[1,2]")).toBeNull();
  });
});

describe("aiJson", () => {
  const realFetch = global.fetch;
  const reply = (content: string) =>
    ({
      ok: true,
      text: async () => JSON.stringify({ choices: [{ message: { content } }] }),
    }) as Response;

  beforeEach(() => {
    process.env.AI_API_KEY = "test-key";
    process.env.AI_MODEL = "test-model";
    jest.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    global.fetch = realFetch;
    delete process.env.AI_API_KEY;
    delete process.env.AI_MODEL;
    jest.restoreAllMocks();
  });

  it("returns null without a key, without calling anyone", async () => {
    delete process.env.AI_API_KEY;
    global.fetch = jest.fn();
    await expect(aiJson({ system: "s", user: {} })).resolves.toBeNull();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("sends a second request when the first never answers, and uses it", async () => {
    let calls = 0;
    global.fetch = jest.fn(() => {
      calls += 1;
      return calls === 1 ? new Promise<Response>(() => {}) : Promise.resolve(reply('{"ok":true}'));
    }) as typeof fetch;
    await expect(aiJson({ system: "s", user: {}, timeoutMs: 8000 })).resolves.toEqual({ ok: true });
    expect(calls).toBe(2);
  });

  it("retries straight away after a bad answer", async () => {
    let calls = 0;
    global.fetch = jest.fn(() => {
      calls += 1;
      return Promise.resolve(reply(calls === 1 ? "not json" : '{"ok":1}'));
    }) as typeof fetch;
    await expect(aiJson({ system: "s", user: {} })).resolves.toEqual({ ok: 1 });
  });

  it("gives up after the time limit", async () => {
    global.fetch = jest.fn(() => new Promise<Response>(() => {})) as typeof fetch;
    await expect(aiJson({ system: "s", user: {}, timeoutMs: 300 })).resolves.toBeNull();
  });
});

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Mic, Sparkles, Star, Loader2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell, Panel, PrimaryButton } from "@/components/app/AppShell";
import { MockMap } from "@/components/app/MockMap";
import { ROUTE } from "@/lib/mock-data";
import { useRide } from "@/context/ride-context";
import { analyzeFeedback } from "@/services/api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/receipt")({
  head: () => ({
    meta: [
      { title: "Trip receipt — Ridey" },
      {
        name: "description",
        content:
          "Honest receipt showing exact driver payout vs platform fee, tipping and AI feedback.",
      },
      { property: "og:title", content: "Trip receipt — Ridey" },
      { property: "og:description", content: "See exactly where every dollar went." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ReceiptPage,
});

const TIPS = [0, 2, 4, 6];

function ReceiptPage() {
  const nav = useNavigate();
  const { fare, lockedPrice, driver } = useRide();
  const [tip, setTip] = useState(4);
  const [custom, setCustom] = useState("");
  const [rating, setRating] = useState(5);
  const [fb, setFb] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [rec, setRec] = useState(false);
  const total = lockedPrice ?? fare.total;
  const tipVal = custom ? Number(custom) || 0 : tip;
  const name = driver?.name.split(" ")[0] ?? "Amara";

  async function analyze(text = fb) {
    setBusy(true);
    setTags(await analyzeFeedback(text));
    setBusy(false);
  }
  function record() {
    setRec(true);
    setTimeout(() => {
      const t = "Car was spotless and the driving was really smooth, she was friendly too";
      setFb(t);
      setRec(false);
      analyze(t);
    }, 2000);
  }

  return (
    <AppShell map={<MockMap route={ROUTE} progress={1} destination={ROUTE[ROUTE.length - 1]!} />}>
      <div className="flex items-center gap-2 text-primary">
        <CheckCircle2 className="h-5 w-5" />
        <span className="text-sm font-semibold">You've arrived</span>
      </div>
      <h1 className="mt-1 text-2xl font-bold">${(total + tipVal).toFixed(2)}</h1>
      <p className="text-xs text-muted-foreground">Comfort · 2.8 mi · 14 min · Visa •• 4242</p>

      <Panel className="mt-4">
        <h2 className="font-display text-sm font-semibold">Where your money went</h2>
        <dl className="mt-3 space-y-1.5 text-sm">
          <div className="flex justify-between">
            <dt>{name}'s payout</dt>
            <dd className="font-semibold text-primary">
              ${(fare.driverShare + fare.base + tipVal).toFixed(2)}
            </dd>
          </div>
          <div className="flex justify-between pl-3 text-xs text-muted-foreground">
            <dt>incl. 100% of tip</dt>
            <dd>${tipVal.toFixed(2)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Energy / fuel</dt>
            <dd>${fare.fuel.toFixed(2)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Platform fee</dt>
            <dd>${fare.platformFee.toFixed(2)}</dd>
          </div>
          {lockedPrice && (
            <div className="flex justify-between text-accent">
              <dt>Smart Lock applied</dt>
              <dd>✓</dd>
            </div>
          )}
        </dl>
      </Panel>

      <Panel className="mt-3">
        <h2 className="font-display text-sm font-semibold">Tip {name}</h2>
        <div className="mt-3 grid grid-cols-5 gap-2">
          {TIPS.map((t) => (
            <button
              key={t}
              onClick={() => {
                setTip(t);
                setCustom("");
              }}
              className={cn(
                "tactile rounded-lg border py-2.5 text-sm font-semibold",
                !custom && tip === t && "border-primary bg-primary/10 text-primary",
              )}
            >
              {t ? `$${t}` : "None"}
            </button>
          ))}
          <input
            inputMode="decimal"
            value={custom}
            onChange={(e) => setCustom(e.target.value.replace(/[^0-9.]/g, ""))}
            placeholder="$ …"
            className={cn(
              "w-full rounded-lg border bg-transparent px-2 text-center text-sm outline-none",
              custom && "border-primary",
            )}
          />
        </div>
      </Panel>

      <Panel className="mt-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold">How was it?</h2>
          <div className="flex">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} aria-label={`${n} stars`} onClick={() => setRating(n)}>
                <Star
                  className={cn(
                    "h-5 w-5",
                    n <= rating ? "fill-warning text-warning" : "text-muted-foreground",
                  )}
                />
              </button>
            ))}
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <textarea
            value={fb}
            onChange={(e) => setFb(e.target.value)}
            rows={2}
            placeholder="Say anything — AI will tag it for you"
            className="flex-1 resize-none rounded-lg border bg-transparent p-2 text-sm outline-none"
          />
          <div className="flex flex-col gap-2">
            <button
              aria-label="Record"
              onClick={record}
              className={cn(
                "tactile grid h-9 w-9 place-items-center rounded-lg",
                rec ? "bg-destructive text-destructive-foreground animate-pulse" : "bg-muted",
              )}
            >
              <Mic className="h-4 w-4" />
            </button>
            <button
              aria-label="Analyze"
              onClick={() => analyze()}
              className="tactile grid h-9 w-9 place-items-center rounded-lg bg-accent text-accent-foreground"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
        {rec && <p className="mt-2 text-xs text-destructive">Listening & transcribing…</p>}
        {!!tags.length && (
          <div className="mt-3 flex flex-wrap gap-1.5 animate-slide-up">
            {tags.map((t) => (
              <span
                key={t}
                className="rounded-full bg-accent/15 px-2.5 py-1 text-xs font-semibold text-accent"
              >
                {t}
              </span>
            ))}
          </div>
        )}
      </Panel>

      <PrimaryButton
        className="mt-4"
        onClick={() => {
          toast.success(`Thanks! $${tipVal.toFixed(2)} sent to ${name}`);
          nav({ to: "/" });
        }}
      >
        Submit & done
      </PrimaryButton>
    </AppShell>
  );
}

import { BadgeCheck, MessageCircle, Phone, Star, X, Send } from "lucide-react";
import { useState } from "react";
import type { Driver } from "@/lib/types";
import { NEARBY_DRIVERS } from "@/lib/mock-data";

export function DriverCard({ driver = NEARBY_DRIVERS[0] }: { driver?: Driver | null }) {
  const d = driver ?? NEARBY_DRIVERS[0];
  const [chat, setChat] = useState(false);
  const [msgs, setMsgs] = useState<{ me: boolean; t: string }[]>([{ me: false, t: "Hi! I'm at the corner by the blue awning." }]);
  const [text, setText] = useState("");
  return (
    <div className="rounded-2xl border bg-background/50 p-4">
      <div className="flex items-center gap-3">
        <div className="relative">
          <img src={d.photo} alt={d.name} className="h-14 w-14 rounded-2xl object-cover" />
          {d.verified && <BadgeCheck className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-card fill-primary text-card" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-display font-semibold">{d.name}</div>
          <div className="flex items-center gap-1 text-xs text-muted-foreground"><Star className="h-3 w-3 fill-warning text-warning" />{d.rating} · {d.trips.toLocaleString()} trips · ID verified</div>
          <div className="text-xs text-muted-foreground">{d.color} {d.vehicle}</div>
        </div>
        <div className="rounded-lg border px-2 py-1 font-mono text-xs font-bold">{d.plate}</div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <a href="tel:+10000000000" className="tactile flex items-center justify-center gap-2 rounded-xl bg-muted py-2.5 text-sm font-semibold"><Phone className="h-4 w-4 text-primary" />Call</a>
        <button onClick={() => setChat(true)} className="tactile flex items-center justify-center gap-2 rounded-xl bg-muted py-2.5 text-sm font-semibold"><MessageCircle className="h-4 w-4 text-accent" />Chat</button>
      </div>
      {chat && (
        <div className="fixed inset-0 z-50 flex items-end bg-background/60 backdrop-blur-sm lg:items-center lg:justify-center" onClick={() => setChat(false)}>
          <div className="w-full animate-slide-up rounded-t-3xl border bg-card p-4 lg:max-w-md lg:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between"><b className="font-display">Chat with {d.name.split(" ")[0]}</b><button aria-label="Close" onClick={() => setChat(false)}><X className="h-5 w-5" /></button></div>
            <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
              {msgs.map((m, i) => <div key={i} className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${m.me ? "ml-auto bg-primary text-primary-foreground" : "bg-muted"}`}>{m.t}</div>)}
            </div>
            <div className="mt-2 flex gap-1 overflow-x-auto">
              {["On my way", "I'm at the curb", "2 min"].map((q) => <button key={q} onClick={() => setMsgs([...msgs, { me: true, t: q }])} className="shrink-0 rounded-full border px-3 py-1 text-xs">{q}</button>)}
            </div>
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text) { setMsgs([...msgs, { me: true, t: text }]); setText(""); } }}>
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Message" className="flex-1 rounded-xl border bg-background px-3 py-2 text-sm outline-none" />
              <button className="grid w-10 place-items-center rounded-xl bg-primary text-primary-foreground"><Send className="h-4 w-4" /></button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

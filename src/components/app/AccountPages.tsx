import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  UserRound,
  Wallet,
  Calendar,
  MapPin,
  Car,
  LifeBuoy,
  ArrowRight,
  LogOut,
  Shield,
  ChevronRight,
  Check,
  CreditCard,
  History,
  Settings,
  Bell,
  Clock,
  Sparkles,
} from "lucide-react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { AppShell, Panel } from "@/components/app/AppShell";
import { MockMap } from "@/components/app/MockMap";
import { USER_POS } from "@/lib/mock-data";
import { supabase } from "@/integrations/supabase/client";
import {
  profileOptions,
  updateLocalProfile,
  saveRecord,
  recordsOptions,
  deleteRecord,
  type AccountRecordKind,
} from "@/services/account-api";
import { cn } from "@/lib/utils";

export function AccountPage() {
  const { data } = useSuspenseQuery(profileOptions);
  const [name, setName] = useState(data.display_name || "");
  const [phone, setPhone] = useState(data.phone || "");
  const [quiet, setQuiet] = useState(data.quiet_mode || false);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const nav = useNavigate();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await updateLocalProfile(name, phone, quiet);
      await qc.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Profile updated successfully");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save profile");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await supabase.auth.signOut();
    await qc.cancelQueries();
    qc.clear();
    void nav({ to: "/onboarding", replace: true });
  }

  return (
    <AppShell map={<MockMap user={USER_POS} />}>
      <div className="animate-slide-up">
        {/* Header Profile */}
        <div className="mb-8 flex items-center gap-5">
          <div className="relative group">
            <div className="absolute inset-0 bg-primary rounded-3xl blur-xl opacity-20 group-hover:opacity-40 transition-opacity" />
            <div className="relative grid h-20 w-20 place-items-center rounded-3xl bg-card border border-white/5 shadow-2xl text-primary overflow-hidden">
              <UserRound className="h-10 w-10" />
            </div>
          </div>
          <div>
            <h1 className="text-3xl font-black tracking-tight">
              {data.display_name || "My Account"}
            </h1>
            <p className="text-sm font-bold text-muted-foreground uppercase tracking-widest mt-1">
              Premium Member
            </p>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-6 mb-10">
          <div className="grid gap-4">
            <div className="space-y-2">
              <label className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground ml-1">
                Full Name
              </label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-14 rounded-2xl bg-muted/30 border-white/5 px-5 text-base focus:ring-2 focus:ring-primary/20"
                placeholder="Display name"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground ml-1">
                Phone Number
              </label>
              <Input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="h-14 rounded-2xl bg-muted/30 border-white/5 px-5 text-base focus:ring-2 focus:ring-primary/20"
                placeholder="+1 (555) 000-0000"
              />
            </div>
          </div>

          <Panel className="flex items-center justify-between p-4 bg-primary/5 border-primary/10">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-primary/20 flex items-center justify-center">
                <Bell className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="font-bold text-sm">Quiet Mode</p>
                <p className="text-xs text-muted-foreground">Prefer minimal conversation</p>
              </div>
            </div>
            <Switch checked={quiet} onCheckedChange={setQuiet} />
          </Panel>

          <Button
            type="submit"
            disabled={busy}
            className="h-14 w-full rounded-2xl font-display font-black text-base shadow-xl shadow-primary/20 bg-brand"
          >
            {busy ? "Saving Changes…" : "Update Profile"}
          </Button>
        </form>

        <div className="space-y-3 mb-10">
          <h2 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground ml-1 mb-4">
            Quick Links
          </h2>
          {[
            { to: "/saved-places", label: "Saved Places", icon: MapPin, color: "text-blue-500" },
            { to: "/schedule", label: "Scheduled Rides", icon: Calendar, color: "text-purple-500" },
            { to: "/wallet", label: "Ridey Wallet", icon: Wallet, color: "text-emerald-500" },
            { to: "/vehicle", label: "Vehicle Details", icon: Car, color: "text-orange-500" },
            { to: "/help", label: "Help & Safety", icon: LifeBuoy, color: "text-red-500" },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="group flex items-center justify-between p-4 rounded-2xl bg-muted/20 border border-white/5 hover:bg-muted/40 transition-all hover:translate-x-1"
            >
              <div className="flex items-center gap-4">
                <div
                  className={cn(
                    "h-10 w-10 rounded-xl bg-muted/40 flex items-center justify-center transition-transform group-hover:scale-110",
                    item.color,
                  )}
                >
                  <item.icon className="h-5 w-5" />
                </div>
                <span className="font-bold text-base">{item.label}</span>
              </div>
              <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
            </Link>
          ))}
        </div>

        <Button
          variant="ghost"
          onClick={logout}
          className="w-full h-14 rounded-2xl border border-destructive/10 text-destructive hover:bg-destructive/10 font-bold mb-12"
        >
          <LogOut className="mr-2 h-5 w-5" />
          Sign Out of Account
        </Button>

        <div className="text-center pb-8 opacity-40">
          <p className="text-[10px] font-black uppercase tracking-[0.3em]">Ridey v2.4.0 • SF</p>
        </div>
      </div>
    </AppShell>
  );
}

export function RecordsPage({ kind, title }: { kind: AccountRecordKind; title: string }) {
  const { data } = useSuspenseQuery(recordsOptions(kind));
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [date, setDate] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (kind === "schedule" && new Date(date) <= new Date())
        throw new Error("Choose a future pickup time.");
      await saveRecord(kind, { label: a, value: b, ...(date ? { date } : {}) });
      await qc.invalidateQueries({ queryKey: ["records", kind] });
      setA("");
      setB("");
      setDate("");
      toast.success(kind === "support" ? "Request sent" : "Saved successfully");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    try {
      await deleteRecord(id);
      await qc.invalidateQueries({ queryKey: ["records", kind] });
      toast.success("Removed");
    } catch (e) {
      toast.error("Failed to remove");
    }
  }

  const icons: Record<string, typeof History> = {
    trip: Clock,
    place: MapPin,
    vehicle: Car,
    schedule: Calendar,
    support: LifeBuoy,
  };
  const Icon = icons[kind] || History;

  return (
    <AppShell map={<MockMap user={USER_POS} />}>
      <div className="animate-slide-up">
        <div className="flex items-center gap-4 mb-8">
          <div className="h-14 w-14 rounded-2xl bg-primary/20 flex items-center justify-center">
            <Icon className="h-7 w-7 text-primary" />
          </div>
          <div>
            <h1 className="text-3xl font-black tracking-tight">{title}</h1>
            <p className="text-xs font-bold text-muted-foreground tracking-widest uppercase mt-1">
              {kind === "trip"
                ? "Your history"
                : kind === "support"
                  ? "We’re here to help"
                  : "Management"}
            </p>
          </div>
        </div>

        {kind !== "trip" && (
          <Panel className="mb-10 bg-muted/20">
            <h3 className="text-sm font-black uppercase tracking-widest mb-6">
              Add New {kind === "place" ? "Location" : kind === "schedule" ? "Ride" : "Entry"}
            </h3>
            <form onSubmit={submit} className="space-y-5">
              <div className="space-y-2">
                <label className="text-xs font-bold text-muted-foreground ml-1 uppercase">
                  {kind === "vehicle"
                    ? "Make & Model"
                    : kind === "support"
                      ? "Subject"
                      : kind === "schedule"
                        ? "Pickup Address"
                        : "Label"}
                </label>
                <Input
                  required
                  value={a}
                  onChange={(e) => setA(e.target.value)}
                  placeholder={
                    kind === "vehicle" ? "e.g. Tesla Model 3" : kind === "place" ? "e.g. Home" : ""
                  }
                  className="h-12 rounded-xl bg-card border-white/5"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-muted-foreground ml-1 uppercase">
                  {kind === "vehicle"
                    ? "License Plate"
                    : kind === "support"
                      ? "Details"
                      : kind === "schedule"
                        ? "Destination"
                        : "Address"}
                </label>
                {kind === "support" ? (
                  <textarea
                    required
                    value={b}
                    onChange={(e) => setB(e.target.value)}
                    className="min-h-28 w-full rounded-xl border border-white/5 bg-card p-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                ) : (
                  <Input
                    required
                    value={b}
                    onChange={(e) => setB(e.target.value)}
                    className="h-12 rounded-xl bg-card border-white/5"
                  />
                )}
              </div>
              {kind === "schedule" && (
                <div className="space-y-2">
                  <label className="text-xs font-bold text-muted-foreground ml-1 uppercase">
                    Pickup Time
                  </label>
                  <Input
                    type="datetime-local"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="h-12 rounded-xl bg-card border-white/5"
                  />
                </div>
              )}
              <Button
                type="submit"
                disabled={busy}
                className="w-full h-12 rounded-xl font-bold bg-brand shadow-lg shadow-primary/20"
              >
                {busy ? "Saving…" : kind === "support" ? "Send Request" : "Save Entry"}
              </Button>
            </form>
          </Panel>
        )}

        <div className="space-y-4 mb-12">
          {data?.length === 0 ? (
            <div className="py-20 text-center">
              <div className="h-16 w-16 bg-muted/20 rounded-full flex items-center justify-center mx-auto mb-4 border border-white/5">
                <Icon className="h-8 w-8 text-muted-foreground/30" />
              </div>
              <p className="text-muted-foreground font-bold italic">No records found here.</p>
            </div>
          ) : (
            data?.map((r) => (
              <div
                key={r.id}
                className="group relative flex items-center justify-between p-5 rounded-2xl bg-card border border-white/5 shadow-sm hover:shadow-md transition-all"
              >
                <div className="flex items-center gap-5">
                  <div className="h-12 w-12 rounded-xl bg-muted/30 flex items-center justify-center group-hover:bg-primary/10 transition-colors">
                    <Icon className="h-6 w-6 text-muted-foreground group-hover:text-primary" />
                  </div>
                  <div>
                    <div className="font-black text-base">{r.details?.label || "Entry"}</div>
                    <div className="text-sm font-medium text-muted-foreground flex items-center gap-2 mt-1">
                      {r.details?.value}
                    </div>
                    {r.details?.date && (
                      <div className="text-[10px] font-black uppercase text-primary tracking-widest mt-2 bg-primary/10 w-fit px-2 py-0.5 rounded-full">
                        {new Date(r.details.date).toLocaleString()}
                      </div>
                    )}
                  </div>
                </div>
                {kind !== "trip" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => remove(r.id)}
                    className="opacity-0 group-hover:opacity-100 rounded-lg text-destructive hover:bg-destructive/10 transition-all"
                  >
                    Remove
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </AppShell>
  );
}

export function WalletPage() {
  return (
    <AppShell map={<MockMap user={USER_POS} />}>
      <div className="animate-slide-up">
        <div className="flex items-center gap-4 mb-10">
          <div className="h-14 w-14 rounded-2xl bg-emerald-500/20 flex items-center justify-center">
            <Wallet className="h-8 w-8 text-emerald-500" />
          </div>
          <div>
            <h1 className="text-3xl font-black tracking-tight">Your Wallet</h1>
            <p className="text-xs font-bold text-muted-foreground tracking-widest uppercase mt-1">
              Balance & Payments
            </p>
          </div>
        </div>

        <Panel className="relative overflow-hidden mb-8 bg-gradient-to-br from-emerald-500/20 to-transparent border-emerald-500/10">
          <div className="absolute top-0 right-0 p-4 opacity-10">
            <Sparkles className="h-20 w-20 text-emerald-500" />
          </div>
          <p className="text-xs font-black uppercase tracking-[0.2em] text-emerald-500 mb-2">
            Available Credit
          </p>
          <div className="flex items-baseline gap-1">
            <span className="text-4xl font-black">$0</span>
            <span className="text-2xl font-black opacity-40">.00</span>
          </div>
          <Button size="sm" className="mt-6 rounded-lg bg-emerald-500 text-white font-bold h-9">
            Add Funds
          </Button>
        </Panel>

        <div className="space-y-6">
          <h2 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground ml-1">
            Payment Methods
          </h2>

          <div className="p-6 rounded-[24px] border-2 border-dashed border-white/5 flex flex-col items-center justify-center text-center py-12">
            <div className="h-16 w-16 bg-muted/20 rounded-full flex items-center justify-center mb-4">
              <CreditCard className="h-8 w-8 text-muted-foreground/40" />
            </div>
            <p className="text-muted-foreground font-bold mb-6">No cards connected yet.</p>
            <Button variant="outline" className="rounded-xl font-bold border-white/10">
              Add New Card
            </Button>
          </div>

          <div className="flex items-center gap-3 p-4 rounded-2xl bg-muted/10 border border-white/5 text-xs text-muted-foreground font-medium italic">
            <Shield className="h-4 w-4 shrink-0" />
            Payments are not enabled in this demo; ridey credits are simulated.
          </div>

          <Button variant="link" asChild className="w-full text-muted-foreground font-bold mt-4">
            <Link to="/help" className="flex items-center gap-2 justify-center">
              Payment Support <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>
    </AppShell>
  );
}

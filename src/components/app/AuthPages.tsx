import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowLeft,
  Check,
  Car,
  ShieldCheck,
  Eye,
  EyeOff,
  Sparkles,
  MapPin,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Brand } from "@/components/app/AppShell";
import city from "@/assets/ridey-city.jpg";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { getCurrentAccountUser } from "@/services/account-api";
import "@lovable.dev/cloud-auth-js/styles.css";

export function AuthPage({
  driver = false,
  signup = false,
  recovery = false,
  forgot = false,
}: {
  driver?: boolean;
  signup?: boolean;
  recovery?: boolean;
  forgot?: boolean;
}) {
  const nav = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (recovery) return;
    void getCurrentAccountUser().then((user) => {
      if (user && !forgot && !signup) void nav({ to: user.is_driver ? "/driver" : "/" });
    });
  }, [driver, nav, recovery, forgot, signup]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (forgot) {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (resetError) throw resetError;
        setMessage("If an account exists for that email, a password reset link is on its way.");
        return;
      }

      if (recovery) {
        const { error: updateError } = await supabase.auth.updateUser({ password });
        if (updateError) throw updateError;
        setMessage("Your password has been updated. You can now log in.");
        await supabase.auth.signOut();
        await nav({ to: driver ? "/driver-login" : "/login", replace: true });
        return;
      }

      if (signup) {
        const { data, error: signupError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: name, account_type: driver ? "driver" : "rider" },
          },
        });
        if (signupError) throw signupError;
        if (!data.session) {
          setMessage("Check your email to confirm your account, then return here to log in.");
          return;
        }
        if (driver) {
          const { error: enrollError } = await supabase.rpc("enroll_driver");
          if (enrollError) throw enrollError;
        }
      } else {
        const { data, error: loginError } = await supabase.auth.signInWithPassword({ email, password });
        if (loginError) throw loginError;
        const accountType = data.user.user_metadata["account_type"];
        const { data: roles, error: roleError } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", data.user.id);
        if (roleError) throw roleError;
        const hasDriverRole = roles.some(({ role }) => role === "driver");
        const isDriverAccount = accountType === "driver" || hasDriverRole;

        if (driver && accountType === "driver" && !hasDriverRole) {
          const { error: enrollError } = await supabase.rpc("enroll_driver");
          if (enrollError) throw enrollError;
        } else if (driver !== isDriverAccount) {
          await supabase.auth.signOut();
          throw new Error(
            driver
              ? "This account is registered as a rider. Please use rider login."
              : "This account is registered as a driver. Please use driver login.",
          );
        }
      }

      window.dispatchEvent(new Event("ridey-account-refresh"));
      await nav({ to: driver ? "/driver" : "/" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const title = signup
    ? driver
      ? "Start your driving journey"
      : "Your next ride starts here"
    : driver
      ? "Welcome back, driver"
      : "Welcome back";

  return (
    <div className="entry-page min-h-dvh bg-background selection:bg-primary/30">
      <header className="flex h-[76px] items-center justify-between px-6 lg:px-10 bg-card/50 backdrop-blur-xl border-b border-white/5">
        <Brand />
        <div className="flex items-center gap-3">
          <Button variant="ghost" className="rounded-xl font-semibold text-xs" asChild>
            <Link to={driver ? "/login" : "/driver-login"}>
              {driver ? "Switch to Rider Login" : "Driver Portal"}
            </Link>
          </Button>
          <Button variant="ghost" className="rounded-xl font-semibold" asChild>
            <Link to={driver ? "/driver-onboarding" : "/onboarding"}>
              Explore <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto grid min-h-[calc(100dvh-76px)] max-w-6xl md:grid-cols-2 gap-0">
        {/* Branding Side */}
        <div className="hidden flex-col justify-center p-12 md:flex bg-muted/20 border-r border-white/5">
          <div className="relative group overflow-hidden rounded-[32px] shadow-2xl shadow-black/50">
            <img
              src={city}
              width={1536}
              height={1024}
              className="aspect-[4/3] w-full object-cover transition-transform duration-700 group-hover:scale-110"
              alt="Ridey Experience"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
            <div className="absolute bottom-8 left-8 right-8">
              <span className="inline-flex items-center rounded-full glass px-3 py-1.5 text-[10px] font-bold tracking-wider uppercase text-foreground/80 mb-3">
                <Sparkles className="w-3 h-3 text-primary mr-2" />
                Experience better
              </span>
              <h2 className="text-3xl font-bold text-white leading-tight">
                {driver ? "Your city. Your schedule." : "Good things are a ride away."}
              </h2>
            </div>
          </div>
          <p className="mt-10 text-sm font-bold tracking-[0.2em] text-primary uppercase">
            Mission District · SF
          </p>
          <p className="mt-4 max-w-sm text-lg text-muted-foreground font-medium leading-relaxed">
            {driver
              ? "More independence. Clearer earnings. A little more freedom."
              : "Across town or off to somewhere new. Make every journey yours."}
          </p>
        </div>

        {/* Form Side */}
        <div className="flex flex-col justify-center px-6 py-12 md:px-16 animate-slide-up">
          <div className="mb-8 flex items-center gap-2.5 text-xs font-bold tracking-widest text-primary bg-primary/10 w-fit px-3 py-1.5 rounded-full uppercase">
            <Car className="h-3.5 w-3.5" />
            {driver ? "Driver Network" : "Rider Account"}
          </div>

          <h1 className="text-4xl font-bold tracking-tight mb-3 leading-tight">{title}</h1>
          <p className="text-base text-muted-foreground font-medium mb-10 leading-relaxed">
            {signup
              ? "Make yourself at home with Ridey."
              : "Your city is waiting. Let’s get you moving."}
          </p>

          <form onSubmit={submit} className="space-y-5">
              {signup && (
              <div className="space-y-2">
                <label className="text-sm font-bold tracking-tight text-foreground ml-1">
                  Full name
                </label>
                <Input
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-14 rounded-2xl bg-muted/30 border-white/5 px-5 text-base focus:ring-2 focus:ring-primary/20"
                  placeholder="Ridey User"
                />
              </div>
            )}
            {!recovery && <div className="space-y-2">
              <label className="text-sm font-bold tracking-tight text-foreground ml-1">
                Email address
              </label>
              <Input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-14 rounded-2xl bg-muted/30 border-white/5 px-5 text-base focus:ring-2 focus:ring-primary/20"
                placeholder="you@example.com"
              />
            </div>}
            {!forgot && <div className="space-y-2">
              <label className="text-sm font-bold tracking-tight text-foreground ml-1">
                  {recovery ? "New password" : "Password"}
              </label>
              <div className="relative">
                <Input
                  type={show ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete={signup || recovery ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-14 rounded-2xl bg-muted/30 border-white/5 px-5 pr-14 text-base focus:ring-2 focus:ring-primary/20"
                  placeholder="••••••••"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-2 top-2 rounded-xl text-muted-foreground hover:text-foreground"
                  onClick={() => setShow(!show)}
                >
                  {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </Button>
              </div>
            </div>}

            {!signup && !forgot && !recovery && (
              <div className="-mt-2 text-right">
                <Link className="text-sm font-semibold text-primary hover:underline" to="/forgot-password">
                  Forgot password?
                </Link>
              </div>
            )}

            {message && (
              <div className="rounded-2xl border border-primary/20 bg-primary/10 p-4 text-sm font-semibold text-foreground">
                {message}
              </div>
            )}

            {error && (
              <div className="flex items-center gap-3 p-4 rounded-2xl bg-destructive/10 border border-destructive/20 text-destructive text-sm font-semibold animate-slide-up">
                <div className="h-2 w-2 rounded-full bg-destructive animate-pulse shrink-0" />
                {error}
              </div>
            )}

            <Button
              disabled={busy}
              type="submit"
              className="h-14 w-full rounded-2xl font-display font-bold text-base shadow-xl shadow-primary/20 bg-brand group"
            >
              {busy
                ? "Processing…"
                : forgot
                  ? "Send reset link"
                  : recovery
                    ? "Update password"
                    : signup
                      ? "Create account"
                      : "Log in"}
              <ArrowRight className="ml-2 h-5 w-5 transition-transform group-hover:translate-x-1" />
            </Button>
          </form>

          {!forgot && !recovery && <p className="mt-10 text-center text-sm font-medium text-muted-foreground leading-relaxed">
            {signup ? "Already have an account?" : "New to Ridey?"}
            <Link
              className="ml-1.5 font-bold text-primary hover:underline"
              to={
                driver
                  ? signup
                    ? "/driver-login"
                    : "/driver-signup"
                  : signup
                    ? "/login"
                    : "/signup"
              }
            >
              {signup ? "Log in" : "Join now"}
            </Link>
          </p>}
        </div>
      </main>
    </div>
  );
}

export function OnboardingPage({ driver = false }: { driver?: boolean }) {
  const [step, setStep] = useState(0);
  const nav = useNavigate();

  const content = driver
    ? [
        [
          "Drive on your terms",
          "Choose when you drive. Make your time count. High demand, higher earnings.",
        ],
        [
          "Know what you earn",
          "Clear fares and a full view of every trip. No hidden fees, just your rewards.",
        ],
        [
          "Ready for the road?",
          "Create your account and add your vehicle. Start moving your city today.",
        ],
      ]
    : [
        [
          "Every journey, a little better",
          "Meet Ridey. Your everyday way to get there. Smart, fast, and elegant.",
        ],
        [
          "A ride that feels like you",
          "Quiet trips, extra room, or an easy airport run. Your comfort, prioritized.",
        ],
        [
          "Where will you go next?",
          "Create your account and make your first move. Join thousands of happy riders.",
        ],
      ];

  const current = content[step] ?? content[0];

  return (
    <div className="min-h-dvh bg-background selection:bg-primary/30 flex flex-col">
      <header className="flex h-[76px] shrink-0 items-center justify-between px-6 lg:px-10 bg-transparent relative z-20">
        <Brand />
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            className="rounded-xl font-bold text-xs text-muted-foreground hover:text-foreground"
            asChild
          >
            <Link to={driver ? "/onboarding" : "/driver-onboarding"}>
              {driver ? "Switch to Rider Onboarding" : "Drive with Ridey"}
            </Link>
          </Button>
          <Button
            variant="ghost"
            className="rounded-xl font-bold text-muted-foreground hover:text-foreground"
            onClick={() => nav({ to: driver ? "/driver-login" : "/login" })}
          >
            Skip to log in
          </Button>
        </div>
      </header>

      <main className="flex-1 flex flex-col justify-center items-center px-6 pb-12 relative overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[140%] h-[140%] bg-[radial-gradient(circle_at_center,var(--primary)_0%,transparent_70%)] opacity-[0.03] pointer-events-none" />

        <div className="mx-auto max-w-4xl w-full grid md:grid-cols-2 gap-12 items-center">
          <div className="relative group perspective-1000">
            <div className="relative overflow-hidden rounded-[40px] shadow-2xl shadow-black/60 aspect-[4/5] md:aspect-square">
              <img
                src={city}
                width={1536}
                height={1024}
                alt="Ridey Journey"
                className="h-full w-full object-cover transition-transform duration-[2s] group-hover:scale-110"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-background/20 to-transparent" />

              <div className="absolute bottom-6 left-6 right-6 glass p-5 rounded-[24px] border border-white/10 animate-slide-up shadow-2xl shadow-black/40">
                <div className="flex items-center gap-3 mb-2">
                  <div className="h-10 w-10 rounded-xl bg-primary/20 flex items-center justify-center">
                    <MapPin className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-none mb-1">
                      Destination
                    </p>
                    <p className="text-sm font-bold leading-none">Arriving soon</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col animate-slide-up">
            <div className="flex gap-1.5 mb-6">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-500",
                    step === i ? "w-8 bg-primary" : "w-1.5 bg-muted-foreground/20",
                  )}
                />
              ))}
            </div>

            <p className="text-xs font-black tracking-[0.25em] text-primary uppercase mb-4">
              {driver ? "Drive" : "Rider"} Experience · 0{step + 1}
            </p>

            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-6 leading-[1.1]">
              {current?.[0]}
            </h1>

            <p className="text-lg md:text-xl text-muted-foreground font-medium mb-10 leading-relaxed max-w-sm">
              {current?.[1]}
            </p>

            <div className="flex flex-col sm:flex-row gap-4">
              {step < 2 ? (
                <Button
                  size="lg"
                  onClick={() => {
                    setStep(step + 1);
                  }}
                  className="h-16 rounded-2xl font-black text-lg px-8 bg-primary text-primary-foreground shadow-xl shadow-primary/20 relative z-50 pointer-events-auto"
                >
                  Continue
                  <ArrowRight className="ml-3 h-5 w-5 pointer-events-none" />
                </Button>
              ) : (
                <Button
                  size="lg"
                  asChild
                  className="h-16 rounded-2xl font-display font-black text-lg px-8 shadow-xl shadow-primary/20 bg-brand group"
                >
                  <Link to={driver ? "/driver-signup" : "/signup"}>
                    Get started
                    <ArrowRight className="ml-3 h-5 w-5 transition-transform group-hover:translate-x-1.5" />
                  </Link>
                </Button>
              )}

              {step > 0 && (
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => setStep(step - 1)}
                  className="h-16 rounded-2xl border-white/5 bg-muted/10 font-bold px-8 hover:bg-muted/20"
                >
                  <ArrowLeft className="mr-2 h-5 w-5" />
                  Back
                </Button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

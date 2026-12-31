import { useAuth, useSignIn } from "@clerk/clerk-expo";
import { Link, router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import AuthActionButton from "@/components/AuthActionButton";
import AuthShell from "@/components/AuthShell";
import AuthTextField from "@/components/AuthTextField";
import BackendSetupNotice from "@/components/BackendSetupNotice";
import OAuth from "@/components/OAuth";
import { getAuthErrorMessage } from "@/lib/auth-errors";
import { authenticatedFetchAPI } from "@/lib/fetch";

import type { SignInResource } from "@clerk/types";

type CodeChallenge =
  | { stage: "first"; strategy: "email_code" | "phone_code"; factorId: string; destination: string }
  | {
      stage: "second";
      strategy: "email_code" | "phone_code" | "totp" | "backup_code";
      factorId?: string;
      destination?: string;
    };
type LegacySecondFactor = {
  strategy: string;
  emailAddressId?: string;
  phoneNumberId?: string;
  safeIdentifier?: string;
};

function ConfiguredSignIn() {
  const { signIn, setActive, isLoaded } = useSignIn();
  const { getToken } = useAuth();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ email: "", password: "" });
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState<CodeChallenge | null>(null);
  const [error, setError] = useState("");

  const finishSignIn = async (createdSessionId: string) => {
    if (!setActive) throw new Error("Clerk is still preparing your session. Try again shortly.");
    await setActive({ session: createdSessionId });
    const profile = await authenticatedFetchAPI("/(api)/user", getToken, { method: "GET" });
    router.replace(
      profile.accountIntent === "driver" ? "/(root)/driver-dashboard" : "/(root)/(tabs)/home",
    );
  };

  const continueAttempt = async (attempt: SignInResource, retryPassword = true): Promise<void> => {
    if (!signIn) throw new Error("Clerk is still preparing sign-in. Try again shortly.");
    if (attempt.status === "complete" && attempt.createdSessionId) {
      await finishSignIn(attempt.createdSessionId);
      return;
    }

    if (attempt.status === "needs_first_factor") {
      const passwordFactor = attempt.supportedFirstFactors.find(
        (factor) => factor.strategy === "password",
      );
      if (retryPassword && passwordFactor) {
        const passwordAttempt = await signIn.attemptFirstFactor({
          strategy: "password",
          password: form.password,
        });
        if (passwordAttempt.status !== "needs_first_factor") {
          await continueAttempt(passwordAttempt, false);
          return;
        }
      }

      const emailFactor = attempt.supportedFirstFactors.find(
        (factor) => factor.strategy === "email_code",
      );
      if (emailFactor) {
        await signIn.prepareFirstFactor({
          strategy: "email_code",
          emailAddressId: emailFactor.emailAddressId,
        });
        setChallenge({
          stage: "first",
          strategy: "email_code",
          factorId: emailFactor.emailAddressId,
          destination: emailFactor.safeIdentifier,
        });
        setCode("");
        return;
      }

      const phoneFactor = attempt.supportedFirstFactors.find(
        (factor) => factor.strategy === "phone_code",
      );
      if (phoneFactor) {
        await signIn.prepareFirstFactor({
          strategy: "phone_code",
          phoneNumberId: phoneFactor.phoneNumberId,
        });
        setChallenge({
          stage: "first",
          strategy: "phone_code",
          factorId: phoneFactor.phoneNumberId,
          destination: phoneFactor.safeIdentifier,
        });
        setCode("");
        return;
      }

      setError(
        "Clerk requires a sign-in method that isn’t enabled in this app. Check the allowed sign-in methods in your Clerk Dashboard.",
      );
      return;
    }

    if (attempt.status === "needs_second_factor") {
      // Core 2's published type omits the email_code factor used by Device Trust,
      // though the legacy SignIn API supports prepare/attemptSecondFactor for it.
      const factors = (attempt.supportedSecondFactors ?? []) as LegacySecondFactor[];
      const emailFactor = factors.find((factor) => factor.strategy === "email_code");
      if (emailFactor?.emailAddressId) {
        const prepareEmailSecondFactor = signIn.prepareSecondFactor as unknown as (params: {
          strategy: "email_code";
          emailAddressId: string;
        }) => Promise<SignInResource>;
        await prepareEmailSecondFactor({
          strategy: "email_code",
          emailAddressId: emailFactor.emailAddressId,
        });
        setChallenge({
          stage: "second",
          strategy: "email_code",
          factorId: emailFactor.emailAddressId,
          destination: emailFactor.safeIdentifier ?? form.email.trim(),
        });
        setCode("");
        return;
      }
      const phoneFactor = factors.find((factor) => factor.strategy === "phone_code");
      if (phoneFactor?.phoneNumberId) {
        await signIn.prepareSecondFactor({
          strategy: "phone_code",
          phoneNumberId: phoneFactor.phoneNumberId,
        });
        setChallenge({
          stage: "second",
          strategy: "phone_code",
          factorId: phoneFactor.phoneNumberId,
          destination: phoneFactor.safeIdentifier,
        });
        setCode("");
        return;
      }
      if (factors.some((factor) => factor.strategy === "totp")) {
        setChallenge({ stage: "second", strategy: "totp" });
        setCode("");
        return;
      }
      if (factors.some((factor) => factor.strategy === "backup_code")) {
        setChallenge({ stage: "second", strategy: "backup_code" });
        setCode("");
        return;
      }
      const availableMethods = factors.map((factor) => factor.strategy).join(", ");
      setError(
        availableMethods
          ? `Clerk requires another check (${availableMethods}), which this app can’t complete yet. Enable an authenticator app or backup code for this account, or turn off required MFA for this development instance.`
          : "Clerk requires two-step verification, but this account has no usable second method enrolled. Enroll an authenticator app for this account, or turn off required MFA for this development instance.",
      );
      return;
    }

    if (attempt.status === "needs_new_password") {
      setError(
        "Clerk requires a password reset before sign-in. Use the password reset option in your Clerk sign-in settings, then try again.",
      );
      return;
    }

    setError(
      "Clerk couldn’t finish signing you in. Check your account’s enabled sign-in methods and try again.",
    );
  };

  const submit = async () => {
    if (!isLoaded || !signIn || busy) return;
    if (!form.email.trim() || !form.password) {
      setError("Enter your email and password to continue.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const attempt = await signIn.create({
        strategy: "password",
        identifier: form.email.trim(),
        password: form.password,
      });
      await continueAttempt(attempt);
    } catch (caught) {
      setError(
        getAuthErrorMessage(caught, "We couldn’t sign you in. Check your email and password."),
      );
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async () => {
    if (!isLoaded || !signIn || !challenge || busy) return;
    if (!code.trim()) {
      setError("Enter the verification code to continue.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      let attempt: SignInResource;
      if (challenge.stage === "first") {
        attempt = await signIn.attemptFirstFactor({
          strategy: challenge.strategy,
          code: code.trim(),
        });
      } else if (challenge.strategy === "email_code") {
        const attemptEmailSecondFactor = signIn.attemptSecondFactor as unknown as (params: {
          strategy: "email_code";
          code: string;
        }) => Promise<SignInResource>;
        attempt = await attemptEmailSecondFactor({ strategy: "email_code", code: code.trim() });
      } else {
        attempt = await signIn.attemptSecondFactor({
          strategy: challenge.strategy,
          code: code.trim(),
        });
      }
      await continueAttempt(attempt);
    } catch (caught) {
      setError(
        getAuthErrorMessage(caught, "That code couldn’t be verified. Check it and try again."),
      );
    } finally {
      setBusy(false);
    }
  };

  const resendCode = async () => {
    if (
      !isLoaded ||
      !signIn ||
      !challenge ||
      busy ||
      challenge.strategy === "totp" ||
      challenge.strategy === "backup_code"
    )
      return;
    setBusy(true);
    setError("");
    try {
      if (challenge.stage === "first" && challenge.strategy === "email_code") {
        await signIn.prepareFirstFactor({
          strategy: "email_code",
          emailAddressId: challenge.factorId,
        });
      } else if (challenge.stage === "first" && challenge.strategy === "phone_code") {
        await signIn.prepareFirstFactor({
          strategy: "phone_code",
          phoneNumberId: challenge.factorId,
        });
      } else if (
        challenge.stage === "second" &&
        challenge.strategy === "phone_code" &&
        challenge.factorId
      ) {
        await signIn.prepareSecondFactor({
          strategy: "phone_code",
          phoneNumberId: challenge.factorId,
        });
      } else if (
        challenge.stage === "second" &&
        challenge.strategy === "email_code" &&
        challenge.factorId
      ) {
        const prepareEmailSecondFactor = signIn.prepareSecondFactor as unknown as (params: {
          strategy: "email_code";
          emailAddressId: string;
        }) => Promise<SignInResource>;
        await prepareEmailSecondFactor({
          strategy: "email_code",
          emailAddressId: challenge.factorId,
        });
      }
      setCode("");
    } catch (caught) {
      setError(getAuthErrorMessage(caught, "We couldn’t send a new code. Try again in a moment."));
    } finally {
      setBusy(false);
    }
  };

  const returnToPassword = () => {
    setChallenge(null);
    setCode("");
    setError("");
  };

  const challengeTitle =
    challenge?.strategy === "totp"
      ? "Authenticator code"
      : challenge?.strategy === "backup_code"
        ? "Backup code"
        : "Check your inbox";

  return (
    <AuthShell
      eyebrow={challenge ? "SECURE SIGN IN" : "WELCOME BACK"}
      title={challenge ? challengeTitle : "Good to see you again."}
      description={
        challenge
          ? challenge.destination
            ? `Enter the code sent to ${challenge.destination}.`
            : "Enter the current code from your authenticator app."
          : "Sign in to book your next ride."
      }
    >
      {(colors) => (
        <View>
          {challenge ? (
            <>
              <AuthTextField
                colors={colors}
                label={challenge.strategy === "backup_code" ? "Backup code" : "Verification code"}
                icon="shield-checkmark-outline"
                placeholder={
                  challenge.strategy === "backup_code" ? "Enter a backup code" : "Enter code"
                }
                value={code}
                onChangeText={(value) => {
                  setCode(value);
                  setError("");
                }}
                keyboardType={challenge.strategy === "backup_code" ? "default" : "number-pad"}
                autoCapitalize="none"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                returnKeyType="done"
                onSubmitEditing={() => void verifyCode()}
              />
              {error ? (
                <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
                  {error}
                </Text>
              ) : null}
              <AuthActionButton
                title="Verify and sign in"
                onPress={() => void verifyCode()}
                loading={busy}
                disabled={!isLoaded || !code.trim()}
              />
              {challenge.strategy !== "totp" && challenge.strategy !== "backup_code" ? (
                <Pressable
                  onPress={() => void resendCode()}
                  disabled={busy}
                  style={styles.secondaryAction}
                >
                  <Text style={[styles.secondaryText, { color: colors.mutedText }]}>
                    {busy ? "Sending…" : "Resend code"}
                  </Text>
                </Pressable>
              ) : null}
              <Pressable onPress={returnToPassword} disabled={busy} style={styles.secondaryAction}>
                <Text style={[styles.secondaryText, { color: colors.text }]}>Back to sign in</Text>
              </Pressable>
            </>
          ) : (
            <>
              <AuthTextField
                colors={colors}
                label="Email address"
                icon="mail-outline"
                placeholder="you@example.com"
                value={form.email}
                onChangeText={(email) => setForm((current) => ({ ...current, email }))}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="next"
              />
              <AuthTextField
                colors={colors}
                label="Password"
                icon="lock-closed-outline"
                placeholder="Your password"
                value={form.password}
                onChangeText={(password) => setForm((current) => ({ ...current, password }))}
                secure
                autoCapitalize="none"
                autoComplete="current-password"
                textContentType="password"
                returnKeyType="done"
                onSubmitEditing={() => void submit()}
              />
              {error ? (
                <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
                  {error}
                </Text>
              ) : null}
              <AuthActionButton
                title="Sign in"
                onPress={() => void submit()}
                loading={busy}
                disabled={!isLoaded || !form.email.trim() || !form.password}
              />
              <OAuth colors={colors} />
              <View style={styles.footerRow}>
                <Text style={[styles.footerText, { color: colors.mutedText }]}>New to Ridey?</Text>
                <Link href="/sign-up" asChild>
                  <Pressable>
                    <Text style={[styles.footerLink, { color: colors.text }]}>Create account</Text>
                  </Pressable>
                </Link>
              </View>
            </>
          )}
        </View>
      )}
    </AuthShell>
  );
}

export default function SignIn() {
  if (!process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY) return <BackendSetupNotice />;
  return <ConfiguredSignIn />;
}

const styles = StyleSheet.create({
  error: { fontSize: 12, lineHeight: 18, marginTop: 10 },
  secondaryAction: { alignItems: "center", paddingVertical: 12 },
  secondaryText: { fontSize: 12, fontWeight: "700" },
  footerRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 5,
    justifyContent: "center",
    marginTop: 19,
  },
  footerText: { fontSize: 12 },
  footerLink: { fontSize: 13, fontWeight: "800" },
});

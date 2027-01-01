import { useAuth, useSignUp } from "@clerk/clerk-expo";
import { Link, router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Alert, LayoutAnimation, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import AuthActionButton from "@/components/AuthActionButton";
import AuthShell from "@/components/AuthShell";
import AuthTextField from "@/components/AuthTextField";
import BackendSetupNotice from "@/components/BackendSetupNotice";
import OAuth from "@/components/OAuth";
import { RideyIcon as Ionicons } from "@/components/RideyIcon";
import { describeIncompleteSignUp, getAuthErrorMessage } from "@/lib/auth-errors";
import { authenticatedFetchAPI } from "@/lib/fetch";

import type { SignUpResource } from "@clerk/types";

type SignUpStep = "details" | "verify_email";
type BusyAction = "create" | "verify" | "resend" | null;

function ConfiguredSignUp() {
  const { isLoaded, signUp, setActive } = useSignUp();
  const { getToken } = useAuth();
  const params = useLocalSearchParams<{ intent?: string }>();
  const accountIntent: AccountIntent = params.intent === "driver" ? "driver" : "rider";
  const [step, setStep] = useState<SignUpStep>("details");
  const [busy, setBusy] = useState<BusyAction>(null);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const nameInput = useRef<TextInput>(null);
  const passwordInput = useRef<TextInput>(null);
  const emailIsValid = /^\S+@\S+\.\S+$/.test(form.email.trim());
  const nameIsValid = form.name.trim().length >= 2;
  const passwordProvided = form.password.length > 0;

  const updateEmail = (email: string) => {
    const wasValid = /^\S+@\S+\.\S+$/.test(form.email.trim());
    const isValid = /^\S+@\S+\.\S+$/.test(email.trim());
    if (wasValid !== isValid) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setForm((current) => ({ ...current, email }));
    setError("");
  };

  const updateName = (name: string) => {
    if (form.name.trim().length >= 2 !== name.trim().length >= 2) {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setForm((current) => ({ ...current, name }));
    setError("");
  };

  const updatePassword = (password: string) => {
    if (passwordProvided !== password.length > 0) {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setForm((current) => ({ ...current, password }));
    setError("");
  };

  const createAccount = async () => {
    if (!isLoaded || busy) return;
    const nameParts = form.name.trim().split(/\s+/).filter(Boolean);
    if (nameParts.length === 0 || !form.email.trim() || !passwordProvided) {
      setError("Add your name, a valid email, and a password to continue.");
      return;
    }
    setBusy("create");
    setError("");
    setNotice("");
    try {
      await signUp.create({
        emailAddress: form.email.trim(),
        password: form.password,
        firstName: nameParts[0],
        lastName: nameParts.slice(1).join(" ") || undefined,
        unsafeMetadata: { accountIntent },
      });
      await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
      setCode("");
      setStep("verify_email");
    } catch (caught) {
      setError(
        getAuthErrorMessage(
          caught,
          "We couldn’t create your account. Check your details and try again.",
        ),
      );
    } finally {
      setBusy(null);
    }
  };

  const verifyEmail = async () => {
    if (!isLoaded || busy) return;
    if (code.trim().length < 4) {
      setError("Enter the full code from the latest email.");
      return;
    }
    setBusy("verify");
    setError("");
    setNotice("");

    let completeSignUp;
    try {
      completeSignUp = await signUp.attemptEmailAddressVerification({ code: code.trim() });
    } catch (caught) {
      setError(
        getAuthErrorMessage(
          caught,
          "Clerk couldn’t verify that code. Check the newest email and try again.",
        ),
      );
      setBusy(null);
      return;
    }

    if (completeSignUp.status !== "complete") {
      setError(
        describeIncompleteSignUp(
          completeSignUp.missingFields ?? [],
          completeSignUp.unverifiedFields ?? [],
        ),
      );
      setBusy(null);
      return;
    }

    if (!completeSignUp.createdSessionId) {
      setError(
        "Your email is verified, but Clerk didn’t create a session. Try signing in with this email and password.",
      );
      setBusy(null);
      return;
    }

    try {
      await setActive({ session: completeSignUp.createdSessionId });
    } catch (caught) {
      setError(
        `Email verified, but the session couldn’t start. ${getAuthErrorMessage(caught, "Please sign in with your new account.")}`,
      );
      setBusy(null);
      return;
    }

    await completeProfileSync(completeSignUp);
  };

  const completeProfileSync = async (completeSignUp: SignUpResource) => {
    let profileSyncFailed = false;
    try {
      await authenticatedFetchAPI("/(api)/user", getToken, {
        method: "POST",
        body: JSON.stringify({ accountIntent }),
      });
    } catch (caught) {
      profileSyncFailed = true;
      console.warn(
        "Clerk signup completed; the ride profile has not synced yet.",
        caught instanceof Error ? caught.message : "API unavailable",
      );
    }

    setBusy(null);
    if (profileSyncFailed) {
      Alert.alert(
        "Email verified",
        "Your Clerk account is ready. Ride history and booking will work once the Neon/API service is configured.",
        [
          {
            text: "Continue",
            onPress: () =>
              router.replace(
                accountIntent === "driver" ? "/(root)/driver-application" : "/(root)/(tabs)/home",
              ),
          },
        ],
      );
    } else {
      router.replace(
        accountIntent === "driver" ? "/(root)/driver-application" : "/(root)/(tabs)/home",
      );
    }
  };

  const resendCode = async () => {
    if (!isLoaded || busy) return;
    setBusy("resend");
    setError("");
    setNotice("");
    try {
      await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
      setNotice("A fresh code is on the way. Use the newest email.");
    } catch (caught) {
      setError(
        getAuthErrorMessage(
          caught,
          "We couldn’t resend the code yet. Please wait a moment and retry.",
        ),
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <AuthShell
      eyebrow={step === "verify_email" ? "EMAIL VERIFICATION" : "WELCOME TO RIDEY"}
      title={step === "details" ? "Create your account" : "Check your inbox"}
      description={
        step === "details"
          ? "It only takes a minute. Then you're ready to ride."
          : `Enter the code sent to ${form.email}.`
      }
      compactHero={step !== "details"}
    >
      {(colors) =>
        step === "details" ? (
          <View>
            <AuthTextField
              colors={colors}
              label="Email address"
              icon="mail-outline"
              placeholder="you@example.com"
              value={form.email}
              onChangeText={updateEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="next"
              onSubmitEditing={() =>
                emailIsValid
                  ? nameInput.current?.focus()
                  : setError("Enter a valid email to continue.")
              }
            />
            {emailIsValid ? (
              <View>
                <AuthTextField
                  colors={colors}
                  label="Full name"
                  icon="person-outline"
                  placeholder="Alex Morgan"
                  value={form.name}
                  onChangeText={updateName}
                  inputRef={nameInput}
                  autoCapitalize="words"
                  autoComplete="name"
                  textContentType="name"
                  returnKeyType="next"
                  onSubmitEditing={() =>
                    nameIsValid
                      ? passwordInput.current?.focus()
                      : setError("Enter your name to continue.")
                  }
                />
                {nameIsValid ? (
                  <View>
                    <AuthTextField
                      colors={colors}
                      label="Password"
                      icon="lock-closed-outline"
                      placeholder="Create a secure password"
                      value={form.password}
                      onChangeText={updatePassword}
                      inputRef={passwordInput}
                      secure
                      autoCapitalize="none"
                      autoComplete="new-password"
                      textContentType="newPassword"
                      returnKeyType="done"
                      onSubmitEditing={() => passwordProvided && void createAccount()}
                    />

                    {error ? (
                      <Text
                        accessibilityRole="alert"
                        style={[styles.error, { color: colors.error }]}
                      >
                        {error}
                      </Text>
                    ) : null}
                    <AuthActionButton
                      title="Create account"
                      onPress={() => void createAccount()}
                      loading={busy === "create"}
                      disabled={!isLoaded || !nameIsValid || !emailIsValid || !passwordProvided}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}
            <OAuth colors={colors} accountIntent={accountIntent} />
            <View style={styles.footerRow}>
              <Text style={[styles.footerText, { color: colors.mutedText }]}>
                Already riding with us?
              </Text>
              <Link href="/sign-in" asChild>
                <Pressable>
                  <Text style={[styles.footerLink, { color: colors.text }]}>Sign in</Text>
                </Pressable>
              </Link>
            </View>
            <Text style={[styles.legal, { color: colors.mutedText }]}>
              By continuing, you agree to the app’s terms and privacy policy.
            </Text>
          </View>
        ) : (
          <View>
            <View
              style={[
                styles.emailCard,
                { backgroundColor: colors.field, borderColor: colors.border },
              ]}
            >
              <View style={styles.emailIcon}>
                <Ionicons name="mail" size={18} color="#111213" />
              </View>
              <View style={styles.emailCopy}>
                <Text style={[styles.emailLabel, { color: colors.mutedText }]}>
                  EMAIL CODE SENT TO
                </Text>
                <Text numberOfLines={1} style={[styles.emailAddress, { color: colors.text }]}>
                  {form.email}
                </Text>
              </View>
            </View>
            <AuthTextField
              colors={colors}
              label="Email verification code"
              icon="key-outline"
              placeholder="Enter your code"
              value={code}
              onChangeText={(value) => setCode(value.replace(/\D/g, "").slice(0, 8))}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              maxLength={8}
              autoCapitalize="none"
              returnKeyType="done"
              onSubmitEditing={() => void verifyEmail()}
            />
            <Text style={[styles.codeHint, { color: colors.mutedText }]}>
              Use the newest email from Clerk. Codes expire; resend if needed.
            </Text>
            {error ? (
              <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
                {error}
              </Text>
            ) : null}
            {notice ? (
              <Text style={[styles.notice, { color: colors.success }]}>{notice}</Text>
            ) : null}
            <AuthActionButton
              title="Verify email and continue"
              onPress={() => void verifyEmail()}
              loading={busy === "verify"}
              disabled={!isLoaded || code.trim().length < 4}
            />
            <View style={styles.codeActions}>
              <Pressable
                accessibilityRole="button"
                disabled={busy !== null}
                onPress={() => void resendCode()}
              >
                <Text
                  style={[
                    styles.footerLink,
                    { color: colors.text, opacity: busy === "resend" ? 0.5 : 1 },
                  ]}
                >
                  {busy === "resend" ? "Sending…" : "Resend code"}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busy !== null}
                onPress={() => {
                  setStep("details");
                  setCode("");
                  setError("");
                  setNotice("");
                }}
              >
                <Text style={[styles.backLink, { color: colors.mutedText }]}>Back to details</Text>
              </Pressable>
            </View>
          </View>
        )
      }
    </AuthShell>
  );
}

export default function SignUp() {
  if (!process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY) return <BackendSetupNotice />;
  return <ConfiguredSignUp />;
}

const styles = StyleSheet.create({
  error: { fontSize: 12, lineHeight: 18, marginTop: 10 },
  notice: { fontSize: 12, lineHeight: 18, marginTop: 10 },
  footerRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 5,
    justifyContent: "center",
    marginTop: 19,
  },
  footerText: { fontSize: 12 },
  footerLink: { fontSize: 13, fontWeight: "800" },
  legal: { fontSize: 10, lineHeight: 15, marginTop: 13, textAlign: "center" },
  emailCard: {
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    marginTop: 9,
    padding: 12,
  },
  emailIcon: {
    alignItems: "center",
    backgroundColor: "#2B6CF0",
    borderRadius: 13,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  emailCopy: { flex: 1, marginLeft: 11 },
  emailLabel: { fontSize: 9, fontWeight: "800", letterSpacing: 1.1 },
  emailAddress: { fontSize: 13, fontWeight: "700", marginTop: 3 },
  codeHint: { fontSize: 11, lineHeight: 16, marginTop: 8 },
  codeActions: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 17,
  },
  backLink: { fontSize: 12, fontWeight: "700" },
});

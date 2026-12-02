import * as Linking from "expo-linking";
import * as SecureStore from "expo-secure-store";

import { authenticatedFetchAPI } from "@/lib/fetch";

export const tokenCache = {
  async getToken(key: string) {
    try {
      const item = await SecureStore.getItemAsync(key);
      if (item) {
        console.log(`${key} was used 🔐 \n`);
      } else {
        console.log("No values stored under key: " + key);
      }
      return item;
    } catch (error) {
      console.error("SecureStore get item error: ", error);
      await SecureStore.deleteItemAsync(key);
      return null;
    }
  },
  async saveToken(key: string, value: string) {
    try {
      return SecureStore.setItemAsync(key, value);
    } catch {
      return;
    }
  },
};

export const googleOAuth = async (
  startOAuthFlow: any,
  getToken: () => Promise<string | null>,
  accountIntent: AccountIntent = "rider",
) => {
  try {
    const { createdSessionId, setActive, signUp } = await startOAuthFlow({
      redirectUrl: Linking.createURL("/(root)/(tabs)/home"),
      unsafeMetadata: { accountIntent },
    });

    if (!createdSessionId || !setActive) {
      return {
        success: false,
        code: "oauth_incomplete",
        accountIntent,
        message:
          "Google did not return a completed session. Enable Google for sign-up and sign-in in Clerk Dashboard → SSO connections, then try again.",
      };
    }

    await setActive({ session: createdSessionId });

    const profile = await authenticatedFetchAPI("/(api)/user", getToken, {
      method: "POST",
      body: JSON.stringify({ accountIntent: signUp?.createdUserId ? accountIntent : undefined }),
    });

    return {
      success: true,
      code: "success",
      message: "Signed in with Google.",
      accountIntent: profile.accountIntent === "driver" ? "driver" : accountIntent,
    };
  } catch (err: any) {
    console.error("Google OAuth failed:", err?.code ?? "unknown error");
    return {
      success: false,
      code: err.code,
      accountIntent,
      message:
        err?.errors
          ?.map(
            (item: { longMessage?: string; message?: string }) => item.longMessage || item.message,
          )
          .filter(Boolean)
          .join("\n") ||
        err?.message ||
        "Google sign-in could not complete. Check that Google is enabled in Clerk’s development instance and retry.",
    };
  }
};

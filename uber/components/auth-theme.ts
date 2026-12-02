import { useColorScheme } from "nativewind";

import { RIDEY_COLORS, rideyTheme } from "@/constants/theme";

export interface AuthColors {
  dark: boolean;
  background: string;
  surface: string;
  surfaceGlass: string;
  text: string;
  secondaryText: string;
  mutedText: string;
  border: string;
  field: string;
  accent: string;
  error: string;
  success: string;
}

export function useAuthColors(): AuthColors {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const theme = rideyTheme(dark);
  return {
    dark,
    background: theme.background,
    surface: theme.card,
    surfaceGlass: dark ? "rgba(20,25,22,0.88)" : "rgba(255,255,255,0.78)",
    text: theme.text,
    secondaryText: dark ? "#C2C8C3" : "#555750",
    mutedText: theme.secondaryText,
    border: dark ? "rgba(255,255,255,0.10)" : "rgba(22,24,20,0.08)",
    field: dark ? "rgba(255,255,255,0.055)" : "rgba(255,255,255,0.54)",
    accent: RIDEY_COLORS.accent,
    error: dark ? RIDEY_COLORS.danger : "#C93C35",
    success: RIDEY_COLORS.success,
  };
}

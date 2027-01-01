export const RIDEY_COLORS = {
  background: "#070A12",
  secondaryBackground: "#0D1220",
  card: "#121827",
  elevated: "#1B2233",
  // Ridey blue brand accent.
  accent: "#2B6CF0",
  accentHover: "#5B8FF5",
  text: "#F4F7FC",
  secondaryText: "#8892A6",
  success: "#35D59A",
  warning: "#FFB547",
  danger: "#FF5C5C",
  light: {
    // Slightly cooler page canvas and clearer surface steps keep light mode crisp.
    background: "#EDF1F8",
    secondaryBackground: "#E3E9F3",
    card: "#FFFFFF",
    elevated: "#F2F5FB",
    text: "#0E1628",
    secondaryText: "#4B576C",
    border: "#D2DBE8",
    input: "#EEF2F8",
  },
} as const;

export function rideyTheme(dark: boolean) {
  return dark
    ? {
        background: RIDEY_COLORS.background,
        secondaryBackground: RIDEY_COLORS.secondaryBackground,
        card: RIDEY_COLORS.card,
        elevated: RIDEY_COLORS.elevated,
        accent: RIDEY_COLORS.accent,
        accentHover: RIDEY_COLORS.accentHover,
        accentForeground: "#FFFFFF",
        text: RIDEY_COLORS.text,
        secondaryText: RIDEY_COLORS.secondaryText,
        muted: RIDEY_COLORS.secondaryText,
        border: "rgba(255,255,255,0.12)",
        input: RIDEY_COLORS.elevated,
      }
    : {
        background: RIDEY_COLORS.light.background,
        secondaryBackground: RIDEY_COLORS.light.secondaryBackground,
        card: RIDEY_COLORS.light.card,
        elevated: RIDEY_COLORS.light.elevated,
        // Deeper blue for small text and icons; filled CTAs use the brand blue.
        accent: "#1A4FC4",
        accentHover: "#163F9E",
        accentForeground: "#FFFFFF",
        text: RIDEY_COLORS.light.text,
        secondaryText: RIDEY_COLORS.light.secondaryText,
        muted: RIDEY_COLORS.light.secondaryText,
        border: RIDEY_COLORS.light.border,
        input: RIDEY_COLORS.light.input,
      };
}

/** Fixed brand colours for the logo, mascot and splash (same in light and dark mode). */
export const RIDEY_BRAND = {
  blue: "#2B6CF0",
  blueLight: "#4C86FF",
  blueDeep: "#1A4FC4",
  navy: "#0E1628",
  sun: "#FFC83D",
  sunLight: "#FFE7A3",
  glass: "#E8F0FF",
} as const;

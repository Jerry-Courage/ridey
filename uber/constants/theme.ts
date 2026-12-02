export const RIDEY_COLORS = {
  background: "#080B0A",
  secondaryBackground: "#101512",
  card: "#141916",
  elevated: "#20251F",
  // Ridey's new medium green brand accent.
  accent: "#32A875",
  accentHover: "#50BB8D",
  text: "#F5F7F5",
  secondaryText: "#89938C",
  success: "#35D59A",
  warning: "#FFB547",
  danger: "#FF5C5C",
  light: {
    // Slightly cooler page canvas and clearer surface steps keep light mode crisp.
    background: "#EEF1EE",
    secondaryBackground: "#E6EBE7",
    card: "#FFFFFF",
    elevated: "#F3F7F4",
    text: "#151914",
    secondaryText: "#515B54",
    border: "#D2DAD3",
    input: "#F0F3F0",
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
        accentForeground: "#07120C",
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
        // Darker green for small text and icons; filled CTAs use the medium brand green.
        accent: "#176B49",
        accentHover: "#105638",
        accentForeground: "#FFFFFF",
        text: RIDEY_COLORS.light.text,
        secondaryText: RIDEY_COLORS.light.secondaryText,
        muted: RIDEY_COLORS.light.secondaryText,
        border: RIDEY_COLORS.light.border,
        input: RIDEY_COLORS.light.input,
      };
}

import { defaultConfig } from "@tamagui/config/v6";
import { createTamagui } from "tamagui";

const baseColors = defaultConfig.tokens.color;

export const tamaguiConfig = createTamagui({
  ...defaultConfig,
  tokens: {
    ...defaultConfig.tokens,
    color: {
      ...baseColors,
      rideyYellow: "#F2D34F",
      rideyInk: "#171819",
      rideyPaper: "#F5F5F2",
      rideyGlass: "rgba(255, 255, 255, 0.72)",
    },
  },
  themes: {
    ...defaultConfig.themes,
    light: {
      ...defaultConfig.themes.light,
      background: "#F5F5F2",
      color: "#171819",
      borderColor: "rgba(23, 24, 25, 0.10)",
      accentColor: "#F2D34F",
    },
    dark: {
      ...defaultConfig.themes.dark,
      background: "#111213",
      color: "#FFFFFF",
      borderColor: "rgba(255, 255, 255, 0.12)",
      accentColor: "#F2D34F",
    },
  },
});

export type Conf = typeof tamaguiConfig;

declare module "tamagui" {
  interface TamaguiCustomConfig extends Conf {}
}

export default tamaguiConfig;

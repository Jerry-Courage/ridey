import { X } from "lucide-react-native";
import { useColorScheme } from "nativewind";
import { ReactNode, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RIDEY_COLORS, rideyTheme } from "@/constants/theme";
import {
  APPLICATION_STATUS_LABELS,
  type ApplicationStatus,
  type DocumentState,
} from "@/lib/admin-driver-review";

import type { LucideIcon } from "lucide-react-native";

export const FONT = {
  regular: "Jakarta",
  medium: "Jakarta-Medium",
  semibold: "Jakarta-SemiBold",
  bold: "Jakarta-Bold",
  extrabold: "Jakarta-ExtraBold",
} as const;

export type Tone = "brand" | "success" | "warning" | "danger" | "neutral";

export function useAdminPalette() {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const theme = rideyTheme(dark);
  return {
    dark,
    canvas: theme.background,
    card: dark ? "#0F1420" : "#FFFFFF",
    raised: dark ? "#151C2A" : "#F2F4F7",
    border: dark ? "rgba(255,255,255,0.08)" : "#E1E3E8",
    strongBorder: dark ? "rgba(255,255,255,0.16)" : "#C9CDD5",
    text: theme.text,
    muted: theme.secondaryText,
    faint: dark ? "#5B606B" : "#888E99",
    brand: RIDEY_COLORS.accent,
    brandText: theme.accent,
    onBrand: "#FFFFFF",
    tone: {
      brand: { fg: theme.accent, bg: dark ? "rgba(43,108,240,0.14)" : "#E3ECFF" },
      success: { fg: dark ? "#35D59A" : "#12804F", bg: dark ? "rgba(53,213,154,0.13)" : "#DDF4E8" },
      warning: { fg: dark ? "#FFB547" : "#9A5B00", bg: dark ? "rgba(255,181,71,0.13)" : "#FDF0D9" },
      danger: { fg: dark ? "#FF6B6B" : "#C2302A", bg: dark ? "rgba(255,92,92,0.13)" : "#FCE6E4" },
      neutral: { fg: theme.secondaryText, bg: dark ? "rgba(255,255,255,0.07)" : "#ECEEF1" },
    } satisfies Record<Tone, { fg: string; bg: string }>,
  };
}

export type AdminPalette = ReturnType<typeof useAdminPalette>;

/** Same palette, named for use outside the admin screens. */
export const usePalette = useAdminPalette;
export type Palette = AdminPalette;

export const APPLICATION_TONE: Record<ApplicationStatus, Tone> = {
  draft: "neutral",
  submitted: "brand",
  in_review: "warning",
  needs_changes: "warning",
  approved: "success",
  rejected: "danger",
  suspended: "danger",
};

export const DOCUMENT_STATE_META: Record<DocumentState, { label: string; tone: Tone }> = {
  missing: { label: "Not uploaded", tone: "neutral" },
  uploading: { label: "Uploading", tone: "neutral" },
  pending: { label: "Needs review", tone: "warning" },
  verified: { label: "Verified", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  expired: { label: "Expired", tone: "danger" },
  missing_expiry: { label: "No expiry date", tone: "danger" },
};

export function Badge({
  label,
  tone,
  icon: Icon,
  dot,
}: {
  label: string;
  tone: Tone;
  icon?: LucideIcon;
  dot?: boolean;
}) {
  const palette = useAdminPalette();
  const { fg, bg } = palette.tone[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {dot ? <View style={[styles.badgeDot, { backgroundColor: fg }]} /> : null}
      {Icon ? <Icon size={12} color={fg} strokeWidth={2.4} /> : null}
      <Text style={[styles.badgeText, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function ApplicationStatusBadge({ status }: { status: ApplicationStatus }) {
  return (
    <Badge
      label={APPLICATION_STATUS_LABELS[status] ?? status}
      tone={APPLICATION_TONE[status] ?? "neutral"}
      dot
    />
  );
}

export function Avatar({ label, size = 44 }: { label: string; size?: number }) {
  const palette = useAdminPalette();
  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor: palette.tone.brand.bg,
        borderRadius: size * 0.36,
        height: size,
        justifyContent: "center",
        width: size,
      }}
    >
      <Text style={{ color: palette.brandText, fontFamily: FONT.extrabold, fontSize: size * 0.36 }}>
        {label}
      </Text>
    </View>
  );
}

/** One segment per required document, coloured by its review state. */
export function ProgressSegments({
  states,
  height = 6,
}: {
  states: DocumentState[];
  height?: number;
}) {
  const palette = useAdminPalette();
  return (
    <View style={{ flexDirection: "row", gap: 4 }}>
      {states.map((state, index) => {
        const tone = DOCUMENT_STATE_META[state].tone;
        const color =
          tone === "neutral"
            ? palette.tone.neutral.bg
            : tone === "warning"
              ? palette.tone.warning.fg
              : palette.tone[tone].fg;
        return (
          <View
            key={index}
            style={{
              backgroundColor: color,
              borderRadius: height,
              flex: 1,
              height,
              opacity: tone === "warning" ? 0.55 : 1,
            }}
          />
        );
      })}
    </View>
  );
}

type ButtonVariant = "primary" | "secondary" | "danger" | "dangerSoft" | "ghost";

export function Button({
  label,
  onPress,
  variant = "primary",
  icon: Icon,
  loading,
  disabled,
  size = "md",
  style,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  size?: "sm" | "md" | "lg";
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
}) {
  const palette = useAdminPalette();
  const colors: Record<ButtonVariant, { bg: string; fg: string; border: string }> = {
    primary: { bg: palette.brand, fg: palette.onBrand, border: palette.brand },
    secondary: { bg: palette.raised, fg: palette.text, border: palette.border },
    danger: { bg: palette.tone.danger.fg, fg: "#FFFFFF", border: palette.tone.danger.fg },
    dangerSoft: { bg: palette.tone.danger.bg, fg: palette.tone.danger.fg, border: "transparent" },
    ghost: { bg: "transparent", fg: palette.text, border: "transparent" },
  };
  const { bg, fg, border } = colors[variant];
  const inactive = disabled || loading;
  const height = size === "lg" ? 54 : size === "sm" ? 38 : 46;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      accessibilityHint={accessibilityHint}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          borderColor: border,
          borderRadius: size === "sm" ? 12 : 16,
          minHeight: height,
          opacity: disabled ? 0.45 : pressed ? 0.82 : 1,
          paddingHorizontal: size === "sm" ? 12 : 18,
          transform: [{ scale: pressed && !inactive ? 0.98 : 1 }],
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : Icon ? (
        <Icon size={size === "sm" ? 15 : 17} color={fg} strokeWidth={2.3} />
      ) : null}
      <Text
        style={{
          color: fg,
          fontFamily: FONT.bold,
          fontSize: size === "sm" ? 13 : size === "lg" ? 16 : 14,
        }}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function IconButton({
  icon: Icon,
  onPress,
  label,
}: {
  icon: LucideIcon;
  onPress: () => void;
  label: string;
}) {
  const palette = useAdminPalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconButton,
        { backgroundColor: palette.card, borderColor: palette.border, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Icon size={19} color={palette.text} strokeWidth={2.2} />
    </Pressable>
  );
}

export function Callout({
  tone,
  icon: Icon,
  title,
  children,
  style,
}: {
  tone: Tone;
  icon: LucideIcon;
  title?: string;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const palette = useAdminPalette();
  const { fg, bg } = palette.tone[tone];
  return (
    <View style={[styles.callout, { backgroundColor: bg }, style]}>
      <Icon size={18} color={fg} strokeWidth={2.2} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: 3 }}>
        {title ? <Text style={[styles.calloutTitle, { color: palette.text }]}>{title}</Text> : null}
        {typeof children === "string" ? (
          <Text style={[styles.calloutBody, { color: palette.text }]}>{children}</Text>
        ) : (
          children
        )}
      </View>
    </View>
  );
}

export function SectionHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  const palette = useAdminPalette();
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.sectionSubtitle, { color: palette.muted }]}>{subtitle}</Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const palette = useAdminPalette();
  return (
    <View
      style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }, style]}
    >
      {children}
    </View>
  );
}

/** Bottom sheet built on Modal so it works the same in Expo Go on iOS and Android. */
export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  dismissible = true,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  dismissible?: boolean;
}) {
  const palette = useAdminPalette();
  const insets = useSafeAreaInsets();
  const progress = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.timing(progress, {
        toValue: 1,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(progress, {
        toValue: 0,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [visible, progress]);

  if (!mounted) return null;
  const close = () => {
    if (dismissible) onClose();
  };

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={close}>
      <KeyboardAvoidingView
        style={{ flex: 1, justifyContent: "flex-end" }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: progress }]}>
          <Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Close" />
        </Animated.View>
        <Animated.View
          style={[
            styles.sheet,
            {
              backgroundColor: palette.card,
              borderColor: palette.border,
              paddingBottom: Math.max(insets.bottom, 14) + 6,
              transform: [
                { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [520, 0] }) },
              ],
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: palette.strongBorder }]} />
          {title ? (
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sheetTitle, { color: palette.text }]}>{title}</Text>
                {subtitle ? (
                  <Text style={[styles.sheetSubtitle, { color: palette.muted }]}>{subtitle}</Text>
                ) : null}
              </View>
              {dismissible ? <IconButton icon={X} label="Close" onPress={onClose} /> : null}
            </View>
          ) : null}
          <ScrollView
            bounces={false}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 4 }}
          >
            {children}
          </ScrollView>
          {footer ? <View style={styles.sheetFooter}>{footer}</View> : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Quick-pick reasons plus a free-text field; the text is what gets sent to the driver. */
export function ReasonField({
  presets,
  value,
  onChange,
  placeholder = "Or write your own message to the driver",
}: {
  presets: string[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const palette = useAdminPalette();
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.chips}>
        {presets.map((preset) => {
          const active = value.trim() === preset;
          return (
            <Pressable
              key={preset}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onChange(active ? "" : preset)}
              style={({ pressed }) => [
                styles.chip,
                {
                  backgroundColor: active ? palette.tone.brand.bg : palette.raised,
                  borderColor: active ? palette.brand : palette.border,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Text
                style={{
                  color: active ? palette.brandText : palette.text,
                  fontFamily: active ? FONT.bold : FONT.medium,
                  fontSize: 13,
                }}
              >
                {preset}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View>
        <TextInput
          multiline
          maxLength={500}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={palette.faint}
          textAlignVertical="top"
          style={[
            styles.reasonInput,
            { backgroundColor: palette.raised, borderColor: palette.border, color: palette.text },
          ]}
        />
        <Text style={[styles.counter, { color: palette.faint }]}>
          {value.length}/500 · the driver sees this
        </Text>
      </View>
    </View>
  );
}

/** Small transient message pinned above the bottom edge. */
export function Toast({
  message,
  tone = "neutral",
  offset = 24,
  onHide,
}: {
  message: string | null;
  tone?: Tone;
  offset?: number;
  onHide: () => void;
}) {
  const palette = useAdminPalette();
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!message) return;
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    const timer = setTimeout(
      () => {
        Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }).start(() =>
          onHide(),
        );
      },
      tone === "danger" ? 5000 : 2600,
    );
    return () => clearTimeout(timer);
  }, [message, tone, opacity, onHide]);
  if (!message) return null;
  const accent = tone === "neutral" ? palette.text : palette.tone[tone].fg;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[
        styles.toast,
        {
          backgroundColor: palette.dark ? "#1C2027" : "#0E1628",
          bottom: offset,
          opacity,
          transform: [
            { translateY: opacity.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) },
          ],
        },
      ]}
    >
      <View style={[styles.toastBar, { backgroundColor: accent }]} />
      <Text style={styles.toastText}>{message}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: "center",
    alignSelf: "flex-start",
    borderRadius: 999,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  badgeDot: { borderRadius: 3, height: 6, width: 6 },
  badgeText: { fontFamily: FONT.bold, fontSize: 11.5 },
  button: {
    alignItems: "center",
    borderWidth: 1,
    flexDirection: "row",
    gap: 7,
    justifyContent: "center",
  },
  iconButton: {
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  callout: { borderRadius: 16, flexDirection: "row", gap: 11, padding: 14 },
  calloutTitle: { fontFamily: FONT.bold, fontSize: 14 },
  calloutBody: { fontFamily: FONT.medium, fontSize: 13, lineHeight: 19 },
  sectionHeader: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
    marginTop: 28,
  },
  sectionTitle: { fontFamily: FONT.extrabold, fontSize: 17, letterSpacing: -0.3 },
  sectionSubtitle: { fontFamily: FONT.medium, fontSize: 13, lineHeight: 18, marginTop: 3 },
  card: { borderRadius: 20, borderWidth: 1, padding: 16 },
  backdrop: { backgroundColor: "rgba(8,11,17,0.55)" },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    maxHeight: "92%",
    paddingTop: 10,
  },
  handle: { alignSelf: "center", borderRadius: 3, height: 5, marginBottom: 8, width: 40 },
  sheetHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12,
    paddingBottom: 16,
    paddingHorizontal: 20,
    paddingTop: 6,
  },
  sheetTitle: { fontFamily: FONT.extrabold, fontSize: 20, letterSpacing: -0.4 },
  sheetSubtitle: { fontFamily: FONT.medium, fontSize: 14, lineHeight: 20, marginTop: 4 },
  sheetFooter: { flexDirection: "row", gap: 10, paddingHorizontal: 20, paddingTop: 16 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9 },
  reasonInput: {
    borderRadius: 16,
    borderWidth: 1,
    fontFamily: FONT.medium,
    fontSize: 14,
    lineHeight: 20,
    minHeight: 96,
    padding: 14,
  },
  counter: { fontFamily: FONT.medium, fontSize: 11, marginTop: 6, textAlign: "right" },
  toast: {
    alignItems: "center",
    alignSelf: "center",
    borderRadius: 16,
    flexDirection: "row",
    gap: 10,
    left: 20,
    maxWidth: 480,
    overflow: "hidden",
    paddingHorizontal: 14,
    paddingVertical: 13,
    position: "absolute",
    right: 20,
    shadowColor: "#000",
    shadowOffset: { height: 8, width: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 18,
    elevation: 8,
  },
  toastBar: { borderRadius: 2, height: 18, width: 3 },
  toastText: {
    color: "#F4F7FC",
    flex: 1,
    fontFamily: FONT.semibold,
    fontSize: 13.5,
    lineHeight: 19,
  },
});

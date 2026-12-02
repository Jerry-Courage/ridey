import { RideyIcon as Ionicons } from "@/components/RideyIcon";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from "react-native";

import { AuthColors } from "@/components/auth-theme";

interface AuthTextFieldProps extends Omit<TextInputProps, "style"> {
  colors: AuthColors;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  secure?: boolean;
  error?: boolean;
  inputRef?: React.Ref<TextInput>;
}

export default function AuthTextField({
  colors,
  label,
  icon,
  secure = false,
  error = false,
  inputRef,
  ...inputProps
}: AuthTextFieldProps) {
  const [focused, setFocused] = useState(false);
  const [showSecret, setShowSecret] = useState(false);

  return (
    <View style={styles.fieldBlock}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <View
        style={[
          styles.inputWrap,
          {
            backgroundColor: colors.field,
            borderColor: error ? colors.error : focused ? colors.accent : colors.border,
          },
        ]}
      >
        <View
          pointerEvents="none"
          style={[
            styles.fieldSheen,
            { backgroundColor: colors.dark ? "rgba(255,255,255,0.13)" : "rgba(255,255,255,0.78)" },
          ]}
        />
        <Ionicons name={icon} size={19} color={focused ? colors.text : colors.mutedText} />
        <TextInput
          {...inputProps}
          ref={inputRef}
          secureTextEntry={secure && !showSecret}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholderTextColor={colors.mutedText}
          selectionColor={colors.text}
          style={[styles.input, { color: colors.text }]}
        />
        {secure ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showSecret ? "Hide password" : "Show password"}
            hitSlop={10}
            onPress={() => setShowSecret((visible) => !visible)}
            style={styles.trailingAction}
          >
            <Ionicons
              name={showSecret ? "eye-off-outline" : "eye-outline"}
              size={19}
              color={colors.mutedText}
            />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fieldBlock: { marginTop: 15 },
  label: { fontSize: 12, fontWeight: "700", letterSpacing: 0.15, marginBottom: 8 },
  inputWrap: {
    alignItems: "center",
    borderRadius: 17,
    borderWidth: 1,
    flexDirection: "row",
    minHeight: 58,
    overflow: "hidden",
    paddingHorizontal: 15,
    position: "relative",
  },
  fieldSheen: { height: 1, left: 17, position: "absolute", right: 17, top: 0 },
  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: "500",
    marginLeft: 11,
    minHeight: 56,
    paddingVertical: 12,
  },
  trailingAction: { alignItems: "center", height: 38, justifyContent: "center", width: 34 },
});

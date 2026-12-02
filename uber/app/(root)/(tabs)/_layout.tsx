import { CarFront, House, Plus, Sparkles, UserRound, type LucideIcon } from "lucide-react-native";
import { Tabs, router } from "expo-router";
import { useColorScheme } from "nativewind";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { rideyTheme } from "@/constants/theme";

const TabIcon = ({
  icon: Icon,
  focused,
  dark,
  center = false,
}: {
  icon: LucideIcon;
  focused: boolean;
  dark: boolean;
  center?: boolean;
}) => (
  <View className="w-full items-center justify-center">
    {center ? (
      <View
        className="h-[54px] w-[54px] items-center justify-center rounded-full border-[3px]"
        style={{
          borderColor: dark ? "#24241F" : "#FFFFFF",
          backgroundColor: dark ? "#32A875" : "#176B49",
          shadowColor: dark ? "#1D7653" : "#145A3E",
          shadowOpacity: 0.23,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 5 },
          elevation: 5,
        }}
      >
        <Plus size={25} color={dark ? "#07120C" : "#FFFFFF"} strokeWidth={2.4} />
      </View>
    ) : (
      <View
        className="h-[34px] min-w-[38px] items-center justify-center rounded-[14px] border px-2"
        style={{
          backgroundColor: focused ? (dark ? "rgba(50,168,117,0.16)" : "#DCEFE4") : "transparent",
          borderColor: focused ? (dark ? "rgba(50,168,117,0.28)" : "#B7D9C6") : "transparent",
        }}
      >
        <Icon
          size={19}
          color={focused ? (dark ? "#50BB8D" : "#145A3E") : dark ? "#C0C8C2" : "#4B554E"}
          strokeWidth={focused ? 2.35 : 1.85}
        />
      </View>
    )}
  </View>
);

export default function Layout() {
  const { colorScheme } = useColorScheme();
  const insets = useSafeAreaInsets();
  const dark = colorScheme === "dark";
  const theme = rideyTheme(dark);

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <Tabs
        initialRouteName="home"
        screenOptions={{
          sceneStyle: { backgroundColor: theme.background },
          tabBarActiveTintColor: dark ? "#50BB8D" : "#145A3E",
          tabBarInactiveTintColor: dark ? "#C0C8C2" : "#4B554E",
          tabBarShowLabel: true,
          tabBarLabelStyle: {
            fontSize: 10,
            fontFamily: "Jakarta-Bold",
            lineHeight: 13,
            marginTop: 3,
            marginBottom: 0,
            letterSpacing: 0.1,
          },
          tabBarIconStyle: { marginTop: 3 },
          tabBarStyle: {
            backgroundColor: "transparent",
            borderColor: dark ? "rgba(255,255,255,0.10)" : "rgba(31,35,31,0.08)",
            borderWidth: 1,
            borderTopWidth: 0,
            borderRadius: 28,
            overflow: "hidden",
            paddingBottom: Math.max(4, insets.bottom - 18),
            paddingTop: 5,
            marginHorizontal: 20,
            marginBottom: 9,
            height: 78 + Math.max(0, insets.bottom - 10),
            position: "relative",
            elevation: 12,
            shadowColor: "#000000",
            shadowOpacity: dark ? 0.22 : 0.1,
            shadowRadius: 26,
            shadowOffset: { width: 0, height: 9 },
          },
          tabBarBackground: () => (
            <View
              style={[
                StyleSheet.absoluteFillObject,
                {
                  backgroundColor: dark ? "rgba(22,25,23,0.96)" : "rgba(255,255,255,0.98)",
                  borderRadius: 28,
                },
              ]}
            />
          ),
          headerShown: false,
        }}
      >
        <Tabs.Screen
          name="home"
          options={{
            title: "Home",
            tabBarIcon: ({ focused }) => <TabIcon icon={House} focused={focused} dark={dark} />,
          }}
        />
        <Tabs.Screen
          name="rides"
          options={{
            title: "Rides",
            tabBarIcon: ({ focused }) => <TabIcon icon={CarFront} focused={focused} dark={dark} />,
          }}
        />
        <Tabs.Screen
          name="book"
          options={{
            title: "",
            tabBarLabel: () => null,
            tabBarIcon: () => <TabIcon icon={Plus} focused={false} dark={dark} center />,
            tabBarButton: (props) => {
              const { ref: _ref, ...buttonProps } = props;
              return (
                <Pressable
                  {...buttonProps}
                  accessibilityRole="button"
                  accessibilityLabel="Book a ride"
                  onPress={() => router.push("/(root)/find-ride")}
                />
              );
            },
          }}
        />
        <Tabs.Screen
          name="chat"
          options={{
            title: "Copilot",
            tabBarIcon: ({ focused }) => <TabIcon icon={Sparkles} focused={focused} dark={dark} />,
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: "Profile",
            tabBarIcon: ({ focused }) => <TabIcon icon={UserRound} focused={focused} dark={dark} />,
          }}
        />
      </Tabs>
    </View>
  );
}

import { BadgeDollarSign, CarFront, CircleUserRound, Star } from "lucide-react-native";
import { useColorScheme } from "nativewind";
import React from "react";
import { Image, Text, TouchableOpacity, View } from "react-native";

import RideyIconBadge from "@/components/RideyIconBadge";
import { RIDEY_COLORS } from "@/constants/theme";
import { formatTime } from "@/lib/utils";
import { DriverCardProps } from "@/types/type";

const DriverCard = ({ item, selected, setSelected, recommended = false }: DriverCardProps) => {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const isSelected = selected === item.id;
  return (
    <TouchableOpacity
      onPress={setSelected}
      className="flex flex-row items-center justify-between rounded-[25px] border px-4 py-4"
      style={{
        backgroundColor: isSelected
          ? dark
            ? "rgba(43,108,240,0.16)"
            : "rgba(43,108,240,0.24)"
          : dark
            ? "rgba(255,255,255,0.055)"
            : "rgba(255,255,255,0.60)",
        borderColor:
          recommended || isSelected
            ? "rgba(43,108,240,0.78)"
            : dark
              ? "rgba(255,255,255,0.14)"
              : "rgba(42,48,61,0.10)",
        borderWidth: 1,
        borderRadius: 25,
        marginHorizontal: 0,
        marginBottom: 10,
      }}
    >
      <View
        className="h-[54px] w-[54px] items-center justify-center overflow-hidden rounded-full"
        style={{ backgroundColor: dark ? "#232529" : "#EBEDF2" }}
      >
        {item.profile_image_url ? (
          <Image source={{ uri: item.profile_image_url }} className="h-full w-full" />
        ) : (
          <CircleUserRound size={23} color={dark ? "#C0C3CA" : "#696F7C"} strokeWidth={1.9} />
        )}
      </View>

      <View className="flex-1 flex flex-col items-start justify-center mx-3">
        <View className="flex flex-row items-center justify-start mb-1">
          <Text
            className="text-[15px] font-JakartaExtraBold"
            style={{ color: dark ? RIDEY_COLORS.text : "#171819" }}
            numberOfLines={1}
          >
            {item.title}
          </Text>

          <View className="flex flex-row items-center space-x-1 ml-2">
            <Star
              size={14}
              color={dark ? RIDEY_COLORS.accent : "#1D56D6"}
              fill={dark ? "rgba(43,108,240,0.32)" : "#BDCFF8"}
              strokeWidth={1.8}
            />
            <Text
              className="text-sm font-JakartaRegular"
              style={{ color: dark ? RIDEY_COLORS.text : "#171819" }}
            >
              {Number(item.rating || 0).toFixed(1)}
            </Text>
          </View>
        </View>

        <View className="flex flex-row items-center justify-start">
          <View className="flex flex-row items-center">
            <BadgeDollarSign
              size={15}
              color={dark ? RIDEY_COLORS.accent : "#1D56D6"}
              strokeWidth={1.9}
            />
            <Text
              className="text-sm font-JakartaRegular ml-1"
              style={{ color: dark ? RIDEY_COLORS.accent : "#1D56D6" }}
            >
              ${item.price}
            </Text>
          </View>

          <Text
            className="text-[11px] font-JakartaMedium mx-1.5"
            style={{ color: dark ? "#A2A6AF" : "#989DA7" }}
          >
            ·
          </Text>

          <Text
            className="text-xs font-JakartaMedium"
            style={{ color: dark ? "#B4B8C0" : "#6C727E" }}
          >
            {formatTime(item.time!)}
          </Text>

          <Text
            className="text-[11px] font-JakartaMedium mx-1.5"
            style={{ color: dark ? "#A2A6AF" : "#989DA7" }}
          >
            ·
          </Text>

          <Text
            className="text-xs font-JakartaMedium"
            style={{ color: dark ? "#B4B8C0" : "#6C727E" }}
          >
            {item.car_seats} seats
          </Text>
        </View>
        {recommended && (
          <Text
            className="mt-1 text-[10px] font-JakartaExtraBold uppercase tracking-wider"
            style={{ color: dark ? RIDEY_COLORS.accent : "#1D56D6" }}
          >
            Smart pick · balanced fare and ETA
          </Text>
        )}
      </View>

      <View className="ml-2">
        {item.car_image_url ? (
          <Image source={{ uri: item.car_image_url }} className="h-10 w-10" resizeMode="contain" />
        ) : (
          <RideyIconBadge icon={CarFront} dark={dark} size={46} iconSize={22} tone="neutral" />
        )}
      </View>
    </TouchableOpacity>
  );
};

export default DriverCard;

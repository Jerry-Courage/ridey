import { TouchableOpacity, Text } from "react-native";

import { ButtonProps } from "@/types/type";

const getBgVariantStyle = (variant: ButtonProps["bgVariant"]) => {
  switch (variant) {
    case "secondary":
      return "bg-[#1B2233] border border-white/10";
    case "danger":
      return "bg-[#FF5C5C] border border-[#FF8A8A]/50";
    case "success":
      return "bg-[#35D59A]";
    case "outline":
      return "bg-[#F4F7FC] border border-[#D2DBE8] dark:bg-transparent dark:border-white/20";
    default:
      return "bg-[#2B6CF0] border border-[#5B8FF5]";
  }
};

const getTextVariantStyle = (
  variant: ButtonProps["textVariant"],
  bgVariant: ButtonProps["bgVariant"],
) => {
  switch (variant) {
    case "primary":
      return "text-white";
    case "secondary":
      return "text-gray-100";
    case "danger":
      return "text-red-100";
    case "success":
      return "text-[#070A12]";
    default:
      if (bgVariant === "primary") return "text-white";
      if (bgVariant === "outline") return "text-[#0E1628] dark:text-[#F4F7FC]";
      return "text-white";
  }
};

const CustomButton = ({
  onPress,
  title,
  bgVariant = "primary",
  textVariant = "default",
  IconLeft,
  IconRight,
  className,
  ...props
}: ButtonProps) => {
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      activeOpacity={0.82}
      className={`h-[58px] w-full rounded-[21px] px-5 py-4 flex flex-row justify-center items-center shadow-md shadow-black/10 ${getBgVariantStyle(bgVariant)} ${className}`}
      {...props}
    >
      {IconLeft && <IconLeft />}
      <Text
        className={`text-[15px] font-JakartaExtraBold ${getTextVariantStyle(textVariant, bgVariant)}`}
      >
        {title}
      </Text>
      {IconRight && <IconRight />}
    </TouchableOpacity>
  );
};

export default CustomButton;

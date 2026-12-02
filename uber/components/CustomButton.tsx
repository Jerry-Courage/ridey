import { TouchableOpacity, Text } from "react-native";

import { ButtonProps } from "@/types/type";

const getBgVariantStyle = (variant: ButtonProps["bgVariant"]) => {
  switch (variant) {
    case "secondary":
      return "bg-[#20251F] border border-white/10";
    case "danger":
      return "bg-[#FF5C5C] border border-[#FF8A8A]/50";
    case "success":
      return "bg-[#35D59A]";
    case "outline":
      return "bg-[#F5F7F5] border border-[#D2DAD3] dark:bg-transparent dark:border-white/20";
    default:
      return "bg-[#32A875] border border-[#8AD4AF]";
  }
};

const getTextVariantStyle = (
  variant: ButtonProps["textVariant"],
  bgVariant: ButtonProps["bgVariant"],
) => {
  switch (variant) {
    case "primary":
      return "text-[#080B0A]";
    case "secondary":
      return "text-gray-100";
    case "danger":
      return "text-red-100";
    case "success":
      return "text-[#080B0A]";
    default:
      if (bgVariant === "primary") return "text-[#080B0A]";
      if (bgVariant === "outline") return "text-[#151914] dark:text-[#F5F7F5]";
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

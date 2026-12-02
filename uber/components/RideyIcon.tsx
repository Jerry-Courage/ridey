import {
  ArrowLeft, ArrowRight, ArrowUpRight, BriefcaseBusiness, CalendarDays, CarFront, Check,
  CheckCircle2, ChevronRight, Circle, CircleDot, CircleHelp, Clock3, CloudUpload,
  CreditCard, Eye, EyeOff, FileText, Gauge, House, KeyRound,
  Mail, Map, MapPin, MessageCircle, Moon, Navigation, PawPrint, Phone,
  Radio, RefreshCw, ShieldCheck, Sparkles, Sun, UserRound,
  VolumeX, X,
} from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import { StyleProp, ViewStyle } from "react-native";

const icons: Record<string, LucideIcon> = {
  "arrow-back": ArrowLeft, "arrow-forward": ArrowRight,
  "car-sport": CarFront, "car-sport-outline": CarFront, "car-outline": CarFront,
  "cash-outline": CreditCard, "chat": MessageCircle, "checkmark": Check,
  "checkmark-circle": CheckCircle2, "chevron-forward": ChevronRight,
  "calendar-outline": CalendarDays,
  "time-outline": Clock3,
  "close": X, "cloud-upload-outline": CloudUpload, "documents-outline": FileText,
  "document-text-outline": FileText, "ellipse-outline": Circle,
  "eye-outline": Eye, "eye-off-outline": EyeOff, "key-outline": KeyRound,
  "location-outline": MapPin, "mail": Mail, "mail-outline": Mail,
  "map-outline": Map, "moon": Moon, "moon-outline": Moon,
  "navigate": Navigation, "navigate-outline": Navigation, "open-outline": ArrowUpRight,
  "person-outline": UserRound, "phone-portrait-outline": Phone,
  "radio-outline": Radio, "radio-button-on-outline": CircleDot,
  "refresh": RefreshCw, "shield-checkmark-outline": ShieldCheck,
  "sparkles": Sparkles, "sparkles-outline": Sparkles, "sunny": Sun,
  "speedometer-outline": Gauge, "volume-mute-outline": VolumeX,
  "paw-outline": PawPrint, "briefcase-outline": BriefcaseBusiness,
  "business-outline": House,
};

type RideyIconProps = {
  name: string;
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
  strokeWidth?: number;
};

export function RideyIcon({ name, size = 20, color = "#111111", style, strokeWidth = 2 }: RideyIconProps) {
  const Icon = icons[name] ?? CircleHelp;
  return <Icon size={size} color={color} strokeWidth={strokeWidth} style={style} />;
}

/** Google Maps dark theme (Android ignores userInterfaceStyle). */
export const DARK_MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#191D23" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#888E99" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#0F1420" }] },
  { featureType: "poi", elementType: "geometry", stylers: [{ color: "#1E222A" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#171D2B" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#292D35" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#353A43" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0C0F16" }] },
];

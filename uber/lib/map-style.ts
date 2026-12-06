/** Google Maps dark theme (Android ignores userInterfaceStyle). */
export const DARK_MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#1b211e" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#8c958f" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#111613" }] },
  { featureType: "poi", elementType: "geometry", stylers: [{ color: "#202823" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#1a2a20" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#2b332e" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#37413b" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0e1512" }] },
];

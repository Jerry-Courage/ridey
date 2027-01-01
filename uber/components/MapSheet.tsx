import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export type SheetSnap = "collapsed" | "middle" | "expanded";

const SPRING = { damping: 28, stiffness: 260, mass: 0.9 };

/**
 * Bottom sheet over a full-screen map. Drag it down to a peek of the header
 * to see the whole map, or up to read everything. The header (title and main
 * action) is always visible; the rest scrolls once the sheet is fully open.
 */
export default function MapSheet({
  header,
  children,
  snap = "middle",
  onVisibleHeightChange,
  backgroundColor,
  borderColor,
  handleColor,
}: {
  header: ReactNode;
  children: ReactNode;
  /** Where the sheet settles; changing it moves the sheet there. */
  snap?: SheetSnap;
  /** Height of the sheet on screen after each move, so the map can keep routes clear of it. */
  onVisibleHeightChange?: (height: number) => void;
  backgroundColor: string;
  borderColor: string;
  handleColor: string;
}) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [headerHeight, setHeaderHeight] = useState(0);
  const [expanded, setExpanded] = useState(false);

  const fullHeight = height - insets.top - 64;
  const peekHeight = Math.min(fullHeight, Math.max(110, headerHeight + insets.bottom + 6));
  const middleHeight = Math.min(fullHeight, Math.max(peekHeight + 80, Math.round(height * 0.5)));
  // Sheet offsets for each resting place (0 = fully open).
  const stops = useMemo(
    () => ({
      expanded: 0,
      middle: fullHeight - middleHeight,
      collapsed: fullHeight - peekHeight,
    }),
    [fullHeight, middleHeight, peekHeight],
  );

  const offset = useSharedValue(fullHeight - middleHeight);
  const dragStart = useSharedValue(0);
  const scrollY = useSharedValue(0);
  const place = useRef<SheetSnap>(snap);
  const requested = useRef<SheetSnap>(snap);

  const settleAt = useCallback(
    (name: SheetSnap) => {
      place.current = name;
      setExpanded(name === "expanded");
      onVisibleHeightChange?.(fullHeight - stops[name]);
    },
    [fullHeight, onVisibleHeightChange, stops],
  );

  const moveTo = useCallback(
    (name: SheetSnap) => {
      offset.value = withSpring(stops[name], SPRING);
      settleAt(name);
    },
    [offset, settleAt, stops],
  );

  // Go where the screen asks when that changes; when only the header's size
  // changes, stay at the same resting place the rider or driver left it in.
  useEffect(() => {
    if (!headerHeight) return;
    if (requested.current !== snap) {
      requested.current = snap;
      place.current = snap;
    }
    moveTo(place.current);
  }, [headerHeight, moveTo, snap]);

  const scroll = useMemo(() => Gesture.Native(), []);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });

  const drag = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-8, 8])
        .failOffsetX([-24, 24])
        .simultaneousWithExternalGesture(scroll)
        .onStart(() => {
          dragStart.value = offset.value;
        })
        .onUpdate((event) => {
          // Fully open and the list is scrolled: let the list scroll; follow along
          // so the sheet moves the moment the list is back at the top.
          if (dragStart.value <= 1 && scrollY.value > 0) {
            dragStart.value = offset.value - event.translationY;
            return;
          }
          const next = dragStart.value + event.translationY;
          offset.value = Math.min(stops.collapsed + 30, Math.max(0, next));
        })
        .onEnd((event) => {
          const projected = offset.value + event.velocityY * 0.15;
          const names: SheetSnap[] = ["expanded", "middle", "collapsed"];
          let target: SheetSnap = "expanded";
          for (const name of names)
            if (Math.abs(stops[name] - projected) < Math.abs(stops[target] - projected))
              target = name;
          offset.value = withSpring(stops[target], SPRING);
          runOnJS(settleAt)(target);
        }),
    [dragStart, offset, scroll, scrollY, settleAt, stops],
  );

  const toggle = () => moveTo(place.current === "collapsed" ? "middle" : "collapsed");

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }));

  return (
    <Animated.View
      style={[styles.sheet, { height: fullHeight, backgroundColor, borderColor }, sheetStyle]}
    >
      <GestureDetector gesture={drag}>
        <View style={{ flex: 1 }}>
          <View onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Show more or less"
              onPress={toggle}
              hitSlop={{ top: 10, bottom: 6, left: 60, right: 60 }}
              style={styles.handleWrap}
            >
              <View style={[styles.handle, { backgroundColor: handleColor }]} />
            </Pressable>
            {header}
          </View>
          <GestureDetector gesture={scroll}>
            <Animated.ScrollView
              onScroll={onScroll}
              scrollEventThrottle={16}
              scrollEnabled={expanded}
              bounces={false}
              overScrollMode="never"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}
            >
              {children}
            </Animated.ScrollView>
          </GestureDetector>
        </View>
      </GestureDetector>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    bottom: 0,
    elevation: 16,
    left: 0,
    position: "absolute",
    right: 0,
    shadowColor: "#000",
    shadowOffset: { height: -6, width: 0 },
    shadowOpacity: 0.14,
    shadowRadius: 18,
  },
  handleWrap: { alignItems: "center", paddingBottom: 6, paddingTop: 10 },
  handle: { borderRadius: 3, height: 5, width: 40 },
});

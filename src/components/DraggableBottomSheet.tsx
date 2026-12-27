import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { COLORS, RADII, SPACING } from '../lib/theme';

export interface DraggableBottomSheetProps {
  children: React.ReactNode;
  /** Optional sticky footer pinned below the scrollable content */
  footer?: React.ReactNode;
  /** Initial height ratio of the screen (0..1), defaults to 0.44 */
  initialRatio?: number;
  /** Minimum collapsed height ratio of the screen, defaults to 0.22 */
  minRatio?: number;
  /** Maximum expanded height ratio of the screen, defaults to 0.88 */
  maxRatio?: number;
  /** Programmatic snap target index (0 = collapsed, 1 = mid, 2 = expanded) */
  requestedSnapIndex?: number | null;
  /** Increment to trigger a programmatic snap */
  snapTrigger?: number;
}

export function DraggableBottomSheet({
  children,
  footer,
  initialRatio = 0.44,
  minRatio = 0.22,
  maxRatio = 0.88,
  requestedSnapIndex = null,
  snapTrigger = 0,
}: DraggableBottomSheetProps) {
  const { height: windowHeight } = useWindowDimensions();

  const snapHeights = useMemo(() => {
    const minH = Math.max(150, Math.round(windowHeight * minRatio));
    const midH = Math.max(minH + 90, Math.round(windowHeight * initialRatio));
    const maxH = Math.max(midH + 100, Math.round(windowHeight * maxRatio));
    return { minH, midH, maxH, ordered: [minH, midH, maxH] };
  }, [windowHeight, minRatio, initialRatio, maxRatio]);

  const animatedHeight = useRef(new Animated.Value(snapHeights.midH)).current;
  const currentHeightRef = useRef(snapHeights.midH);
  const dragStartHeightRef = useRef(snapHeights.midH);
  const [snapIndex, setSnapIndex] = useState<number>(1);

  useEffect(() => {
    const target = snapHeights.ordered[snapIndex] ?? snapHeights.midH;
    currentHeightRef.current = target;
    animatedHeight.setValue(target);
  }, [snapHeights, snapIndex, animatedHeight]);

  const snapToIndex = (nextIdx: number) => {
    const clampedIdx = Math.max(0, Math.min(snapHeights.ordered.length - 1, nextIdx));
    const target = snapHeights.ordered[clampedIdx];
    currentHeightRef.current = target;
    setSnapIndex(clampedIdx);
    Animated.spring(animatedHeight, {
      toValue: target,
      useNativeDriver: false,
      bounciness: 4,
      speed: 14,
    }).start();
  };

  // Allow parent screen to smoothly expand/collapse the sheet (progressive disclosure)
  useEffect(() => {
    if (snapTrigger === 0 || requestedSnapIndex === null) return;
    snapToIndex(requestedSnapIndex);
  }, [snapTrigger, requestedSnapIndex]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_evt, gesture) => Math.abs(gesture.dy) > 4,
        onPanResponderGrant: () => {
          dragStartHeightRef.current = currentHeightRef.current;
        },
        onPanResponderMove: (_evt, gesture) => {
          const next = Math.max(
            snapHeights.minH,
            Math.min(snapHeights.maxH, dragStartHeightRef.current - gesture.dy)
          );
          currentHeightRef.current = next;
          animatedHeight.setValue(next);
        },
        onPanResponderRelease: (_evt, gesture) => {
          const h = currentHeightRef.current;

          if (gesture.vy < -0.5) {
            const nextUp = snapHeights.ordered.findIndex(
              (s) => s > dragStartHeightRef.current + 10
            );
            snapToIndex(nextUp === -1 ? snapHeights.ordered.length - 1 : nextUp);
            return;
          }
          if (gesture.vy > 0.5) {
            const lowerIdx = [...snapHeights.ordered]
              .reverse()
              .findIndex((s) => s < dragStartHeightRef.current - 10);
            snapToIndex(
              lowerIdx === -1 ? 0 : snapHeights.ordered.length - 1 - lowerIdx
            );
            return;
          }

          let closestIdx = 0;
          let minDiff = Infinity;
          snapHeights.ordered.forEach((snap, idx) => {
            const diff = Math.abs(snap - h);
            if (diff < minDiff) {
              minDiff = diff;
              closestIdx = idx;
            }
          });
          snapToIndex(closestIdx);
        },
      }),
    [snapHeights, animatedHeight]
  );

  const handleCycleSnap = () => {
    const next = snapIndex === 1 ? 2 : snapIndex === 2 ? 0 : 1;
    snapToIndex(next);
  };

  return (
    <Animated.View style={[styles.sheet, { height: animatedHeight }]}>
      <View {...panResponder.panHandlers} style={styles.handleZone}>
        <Pressable
          onPress={handleCycleSnap}
          hitSlop={12}
          style={styles.handleHitArea}
          accessibilityLabel="Drag or tap to resize bottom sheet"
        >
          <View style={styles.handlePill} />
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>

      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADII.xl,
    borderTopRightRadius: RADII.xl,
    borderTopWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 10,
    overflow: 'hidden',
  },
  handleZone: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 10,
    paddingBottom: 6,
  },
  handleHitArea: {
    paddingHorizontal: 32,
    paddingVertical: 6,
  },
  handlePill: {
    width: 44,
    height: 5,
    borderRadius: RADII.full,
    backgroundColor: '#CBD5E1',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.lg,
    gap: 10,
  },
  footer: {
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: '#EEF2F6',
    paddingHorizontal: SPACING.lg,
    paddingTop: 10,
    paddingBottom: 14,
    gap: 8,
  },
});

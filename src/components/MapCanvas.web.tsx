import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, RADII, SPACING } from '../lib/theme';
import type { MapCanvasProps } from './MapCanvas';

/**
 * Web-safe fallback for react-native-maps so Expo Web preview renders cleanly
 * with live coordinates, nearby tricycle count, and pin-drop support.
 */
export function MapCanvas({
  center,
  pickup,
  dropoff,
  driverLocation,
  nearbyDrivers = [],
  pickMode = null,
  onCenterChange,
  style,
}: MapCanvasProps) {
  const nudge = (dLat: number, dLng: number) => {
    if (!onCenterChange) return;
    onCenterChange({
      latitude: Number((center.latitude + dLat).toFixed(5)),
      longitude: Number((center.longitude + dLng).toFixed(5)),
    });
  };

  return (
    <View style={[styles.container, style]}>
      <View style={styles.badge}>
        <Text style={styles.title}>🗺️ Live Tricycle Map (Web Preview)</Text>
        <Text style={styles.subtitle}>
          Center: {center.latitude.toFixed(4)}, {center.longitude.toFixed(4)}
        </Text>

        <View style={styles.statsRow}>
          <View style={styles.statChip}>
            <Text style={styles.statText}>🛺 {nearbyDrivers.length} nearby</Text>
          </View>
          {pickup && (
            <View style={styles.statChip}>
              <Text style={styles.statText}>
                📍 Pickup {pickup.latitude.toFixed(3)}, {pickup.longitude.toFixed(3)}
              </Text>
            </View>
          )}
          {dropoff && (
            <View style={styles.statChip}>
              <Text style={styles.statText}>
                🏁 Drop-off {dropoff.latitude.toFixed(3)}, {dropoff.longitude.toFixed(3)}
              </Text>
            </View>
          )}
          {driverLocation && (
            <View style={[styles.statChip, styles.driverChip]}>
              <Text style={styles.statText}>
                🛺 Driver {driverLocation.latitude.toFixed(4)}, {driverLocation.longitude.toFixed(4)}
              </Text>
            </View>
          )}
        </View>

        {pickMode && onCenterChange && (
          <View style={styles.nudgeBox}>
            <Text style={styles.nudgeLabel}>
              Adjust {pickMode === 'pickup' ? 'Pickup' : 'Drop-off'} Pin:
            </Text>
            <View style={styles.nudgeRow}>
              <Pressable style={styles.nudgeBtn} onPress={() => nudge(0.002, 0)}>
                <Text style={styles.nudgeBtnText}>↑ N</Text>
              </Pressable>
              <Pressable style={styles.nudgeBtn} onPress={() => nudge(-0.002, 0)}>
                <Text style={styles.nudgeBtnText}>↓ S</Text>
              </Pressable>
              <Pressable style={styles.nudgeBtn} onPress={() => nudge(0, -0.002)}>
                <Text style={styles.nudgeBtnText}>← W</Text>
              </Pressable>
              <Pressable style={styles.nudgeBtn} onPress={() => nudge(0, 0.002)}>
                <Text style={styles.nudgeBtnText}>→ E</Text>
              </Pressable>
            </View>
          </View>
        )}

        <Text style={styles.hint}>
          Run on iOS or Android (Expo Go / Dev Build) for native interactive maps.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#E2EFEA',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  badge: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    width: '100%',
    maxWidth: 420,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.sm,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    marginTop: SPACING.xs,
  },
  statChip: {
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADII.full,
  },
  driverChip: {
    backgroundColor: COLORS.accentLight,
  },
  statText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  nudgeBox: {
    marginTop: SPACING.sm,
    gap: SPACING.xs,
  },
  nudgeLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  nudgeRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  nudgeBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADII.sm,
  },
  nudgeBtnText: {
    color: COLORS.white,
    fontWeight: '700',
    fontSize: 12,
  },
  hint: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: SPACING.xs,
  },
});

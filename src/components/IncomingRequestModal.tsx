import React from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { formatCurrency, formatDistance, formatDuration } from '../lib/geo';
import { COLORS, RADII, SPACING } from '../lib/theme';
import type { Ride } from '../types/database';

interface IncomingRequestModalProps {
  request: Ride | null;
  distanceToPickupKm: number | null;
  secondsRemaining: number;
  accepting: boolean;
  onAccept: (rideId: string) => void;
  onDecline: () => void;
}

export function IncomingRequestModal({
  request,
  distanceToPickupKm,
  secondsRemaining,
  accepting,
  onAccept,
  onDecline,
}: IncomingRequestModalProps) {
  if (!request) return null;

  return (
    <Modal visible transparent animationType="slide">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.kicker}>NEW TRICYCLE REQUEST</Text>
              <Text style={styles.fare}>{formatCurrency(Number(request.estimated_fare))}</Text>
            </View>
            <View style={styles.timerBadge}>
              <Text style={styles.timerText}>{secondsRemaining}s</Text>
            </View>
          </View>

          <View style={styles.metaRow}>
            <Text style={styles.metaChip}>
              📏 {formatDistance(Number(request.distance_km))}
            </Text>
            <Text style={styles.metaChip}>
              ⏱ {formatDuration(Number(request.duration_min))}
            </Text>
            <Text style={styles.metaChip}>👥 {request.passenger_count} pax</Text>
            {distanceToPickupKm !== null && (
              <Text style={styles.metaChip}>
                📍 {formatDistance(distanceToPickupKm)} away
              </Text>
            )}
          </View>

          <View style={styles.routeBox}>
            <Text style={styles.pointLabel}>PICKUP</Text>
            <Text style={styles.pointAddress} numberOfLines={2}>
              {request.pickup_address}
            </Text>

            <View style={styles.routeDivider} />

            <Text style={styles.pointLabel}>DROP-OFF</Text>
            <Text style={styles.pointAddress} numberOfLines={2}>
              {request.dropoff_address}
            </Text>
          </View>

          <View style={styles.actions}>
            <Pressable
              style={[styles.btn, styles.declineBtn]}
              onPress={onDecline}
              disabled={accepting}
            >
              <Text style={styles.declineText}>Decline</Text>
            </Pressable>

            <Pressable
              style={[styles.btn, styles.acceptBtn]}
              onPress={() => onAccept(request.id)}
              disabled={accepting}
            >
              {accepting ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <Text style={styles.acceptText}>Accept Ride</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
    padding: SPACING.lg,
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.xl,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kicker: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 1,
  },
  fare: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.text,
  },
  timerBadge: {
    width: 52,
    height: 52,
    borderRadius: RADII.full,
    backgroundColor: COLORS.accentLight,
    borderWidth: 2,
    borderColor: COLORS.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  timerText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  metaChip: {
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADII.full,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  routeBox: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 4,
  },
  pointLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.8,
  },
  pointAddress: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  routeDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.sm,
  },
  actions: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginTop: SPACING.xs,
  },
  btn: {
    flex: 1,
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineBtn: {
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  declineText: {
    color: COLORS.textSecondary,
    fontWeight: '700',
    fontSize: 15,
  },
  acceptBtn: {
    backgroundColor: COLORS.primary,
  },
  acceptText: {
    color: COLORS.white,
    fontWeight: '800',
    fontSize: 15,
  },
});

import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { formatCurrency, formatDistance, formatDuration } from '../lib/geo';
import { COLORS, RADII, SPACING } from '../lib/theme';
import type { Ride } from '../types/database';
import { RIDE_MODE_META } from '../types/ride';

interface IncomingRequestModalProps {
  request: Ride | null;
  distanceToPickupKm: number | null;
  secondsRemaining: number;
  accepting: boolean;
  onAccept: (rideId: string) => void;
  onCounterOffer?: (rideId: string, counterFare: number) => void;
  onDecline: () => void;
}

export function IncomingRequestModal({
  request,
  distanceToPickupKm,
  secondsRemaining,
  accepting,
  onAccept,
  onCounterOffer,
  onDecline,
}: IncomingRequestModalProps) {
  const [counterSent, setCounterSent] = useState<number | null>(null);

  if (!request) return null;

  const rideMode = request.ride_mode ?? 'charter';
  const modeMeta = RIDE_MODE_META[rideMode];
  const offeredFare = Number(request.offered_fare ?? request.estimated_fare);
  const suggestedFare = Number(request.suggested_fare ?? request.estimated_fare);
  const fareDelta = Math.round(offeredFare - suggestedFare);

  const handleCounter = (increment: number) => {
    if (!onCounterOffer) return;
    const nextFare = Math.round(offeredFare + increment);
    setCounterSent(nextFare);
    onCounterOffer(request.id, nextFare);
  };

  return (
    <Modal visible transparent animationType="slide">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <View style={styles.kickerRow}>
                <Text style={styles.kicker}>NEW KEKE REQUEST</Text>
                <View
                  style={[
                    styles.modeBadge,
                    rideMode === 'shared'
                      ? styles.sharedBadge
                      : rideMode === 'delivery'
                        ? styles.deliveryBadge
                        : styles.charterBadge,
                  ]}
                >
                  <Text
                    style={[
                      styles.modeText,
                      rideMode === 'shared'
                        ? styles.sharedText
                        : rideMode === 'delivery'
                          ? styles.deliveryText
                          : styles.charterText,
                    ]}
                  >
                    {modeMeta.shortLabel.toUpperCase()}
                  </Text>
                </View>
              </View>
              <Text style={styles.fare}>{formatCurrency(offeredFare)}</Text>
              {fareDelta !== 0 && (
                <Text
                  style={[
                    styles.deltaText,
                    fareDelta > 0 ? styles.deltaUp : styles.deltaDown,
                  ]}
                >
                  {fareDelta > 0
                    ? `+${formatCurrency(fareDelta)} above suggested`
                    : `${formatCurrency(Math.abs(fareDelta))} below suggested`}
                </Text>
              )}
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
            <Text style={styles.metaChip}>
              👥 {request.passenger_count} {rideMode === 'shared' ? 'seat' : 'pax'}
            </Text>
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

          {rideMode === 'delivery' && (request.package_note || request.recipient_name) && (
            <View style={styles.deliveryInfoBox}>
              <Text style={styles.deliveryInfoTitle}>📦 Parcel Delivery Details</Text>
              {request.package_note ? (
                <Text style={styles.deliveryInfoText}>{request.package_note}</Text>
              ) : null}
              {request.recipient_name || request.recipient_phone ? (
                <Text style={styles.deliveryInfoMeta}>
                  To: {request.recipient_name || 'Recipient'}
                  {request.recipient_phone ? ` • ${request.recipient_phone}` : ''}
                </Text>
              ) : null}
            </View>
          )}

          {request.scheduled_for ? (
            <View style={styles.scheduleBadge}>
              <Text style={styles.scheduleBadgeText}>
                🗓 Scheduled: {new Date(request.scheduled_for).toLocaleString()}
                {request.repeat_days?.length
                  ? ` (${request.repeat_days.join(', ')})`
                  : ''}
              </Text>
            </View>
          ) : null}

          {onCounterOffer && (
            <View style={styles.counterBox}>
              <Text style={styles.counterLabel}>
                {counterSent
                  ? `Counter-offer sent: ${formatCurrency(counterSent)}`
                  : 'Quick counter-offer:'}
              </Text>
              <View style={styles.counterRow}>
                {[50, 100, 150].map((inc) => (
                  <Pressable
                    key={inc}
                    style={styles.counterChip}
                    onPress={() => handleCounter(inc)}
                    disabled={accepting}
                  >
                    <Text style={styles.counterChipText}>
                      +₦{inc}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          <View style={styles.actions}>
            <Pressable
              style={[styles.btn, styles.declineBtn]}
              onPress={() => {
                setCounterSent(null);
                onDecline();
              }}
              disabled={accepting}
            >
              <Text style={styles.declineText}>Decline</Text>
            </Pressable>

            <Pressable
              style={[styles.btn, styles.acceptBtn]}
              onPress={() => {
                setCounterSent(null);
                onAccept(request.id);
              }}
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
  headerLeft: {
    flex: 1,
    gap: 2,
  },
  kickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0E8A54',
    letterSpacing: 1,
  },
  modeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADII.full,
  },
  charterBadge: { backgroundColor: '#E7F5EE' },
  sharedBadge: { backgroundColor: '#FEF3C7' },
  deliveryBadge: { backgroundColor: '#DBEAFE' },
  modeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  charterText: { color: '#0E8A54' },
  sharedText: { color: '#B45309' },
  deliveryText: { color: '#1D4ED8' },
  deliveryInfoBox: {
    backgroundColor: '#EFF6FF',
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    padding: SPACING.md,
    gap: 2,
  },
  deliveryInfoTitle: { fontSize: 12, fontWeight: '800', color: '#1E40AF' },
  deliveryInfoText: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  deliveryInfoMeta: { fontSize: 12, color: COLORS.textSecondary },
  scheduleBadge: {
    backgroundColor: '#FEF3C7',
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  scheduleBadgeText: { fontSize: 12, fontWeight: '700', color: '#92400E' },
  fare: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.text,
  },
  deltaText: {
    fontSize: 12,
    fontWeight: '700',
  },
  deltaUp: { color: '#0E8A54' },
  deltaDown: { color: '#B45309' },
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
  counterBox: {
    gap: 6,
  },
  counterLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  counterRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  counterChip: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  counterChipText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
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
    backgroundColor: '#0E8A54',
  },
  acceptText: {
    color: COLORS.white,
    fontWeight: '800',
    fontSize: 15,
  },
});

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatCurrency, formatDistance, formatDuration } from '../lib/geo';
import { COLORS, RADII, SPACING } from '../lib/theme';
import type { FareEstimateResult, RideMode } from '../types/database';
import { RIDE_MODE_META } from '../types/ride';

interface FareBreakdownCardProps {
  estimate: FareEstimateResult;
  distanceKm: number;
  durationMin: number;
  passengerCount: number;
  rideMode?: RideMode;
  offeredFare?: number | null;
}

export function FareBreakdownCard({
  estimate,
  distanceKm,
  durationMin,
  passengerCount,
  rideMode = estimate.ride_mode ?? 'charter',
  offeredFare = null,
}: FareBreakdownCardProps) {
  const modeMeta = RIDE_MODE_META[rideMode];
  const displayTotal = offeredFare ?? estimate.total_fare;
  const isCustomOffer = offeredFare !== null && Math.round(offeredFare) !== Math.round(estimate.total_fare);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <View style={styles.titleRow}>
            <Text style={styles.ruleName}>{modeMeta.label}</Text>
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
                  styles.modeBadgeText,
                  rideMode === 'shared'
                    ? styles.sharedBadgeText
                    : rideMode === 'delivery'
                      ? styles.deliveryBadgeText
                      : styles.charterBadgeText,
                ]}
              >
                {rideMode === 'shared'
                  ? 'PER SEAT'
                  : rideMode === 'delivery'
                    ? 'PARCEL'
                    : 'WHOLE KEKE'}
              </Text>
            </View>
          </View>
          <Text style={styles.meta}>
            {formatDistance(distanceKm)} • ~{formatDuration(durationMin)}
            {rideMode !== 'delivery'
              ? ` • ${passengerCount} ${
                  passengerCount === 1
                    ? rideMode === 'shared'
                      ? 'seat'
                      : 'passenger'
                    : rideMode === 'shared'
                      ? 'seats'
                      : 'passengers'
                }`
              : ' • Door-to-door errand'}
          </Text>
        </View>
        <View style={styles.priceCol}>
          <Text style={styles.totalFare}>{formatCurrency(displayTotal)}</Text>
          {isCustomOffer && (
            <Text style={styles.suggestedStrike}>
              Std {formatCurrency(estimate.total_fare)}
            </Text>
          )}
        </View>
      </View>

      <View style={styles.divider} />

      <View style={styles.row}>
        <Text style={styles.label}>
          {rideMode === 'shared' ? 'Shared base fare' : 'Base fare'}
        </Text>
        <Text style={styles.value}>{formatCurrency(estimate.base_fare)}</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.label}>Distance charge</Text>
        <Text style={styles.value}>{formatCurrency(estimate.distance_charge)}</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.label}>Time charge</Text>
        <Text style={styles.value}>{formatCurrency(estimate.time_charge)}</Text>
      </View>
      {estimate.extra_passenger_charge > 0 && (
        <View style={styles.row}>
          <Text style={styles.label}>
            {rideMode === 'delivery' ? 'Parcel handling fee' : 'Extra passenger fee'}
          </Text>
          <Text style={styles.value}>{formatCurrency(estimate.extra_passenger_charge)}</Text>
        </View>
      )}
      {estimate.night_multiplier > 1 && (
        <View style={styles.row}>
          <Text style={styles.label}>Night surcharge</Text>
          <Text style={styles.badgeText}>{estimate.night_multiplier.toFixed(2)}x</Text>
        </View>
      )}
      {estimate.surge_multiplier > 1 && (
        <View style={styles.row}>
          <Text style={styles.label}>Peak demand multiplier</Text>
          <Text style={styles.badgeText}>{estimate.surge_multiplier.toFixed(2)}x</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: SPACING.md,
    gap: 6,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  headerLeft: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  ruleName: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
  },
  modeBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADII.full,
  },
  charterBadge: {
    backgroundColor: '#E7F5EE',
  },
  sharedBadge: {
    backgroundColor: '#FEF3C7',
  },
  deliveryBadge: {
    backgroundColor: '#DBEAFE',
  },
  modeBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  charterBadgeText: {
    color: '#0E8A54',
  },
  sharedBadgeText: {
    color: '#B45309',
  },
  deliveryBadgeText: {
    color: '#1D4ED8',
  },
  meta: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  priceCol: {
    alignItems: 'flex-end',
  },
  totalFare: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0E8A54',
  },
  suggestedStrike: {
    fontSize: 11,
    color: COLORS.textMuted,
    textDecorationLine: 'line-through',
  },
  divider: {
    height: 1,
    backgroundColor: '#E5E7EB',
    marginVertical: 4,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  value: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.warning,
  },
});

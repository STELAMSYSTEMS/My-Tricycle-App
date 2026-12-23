import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatCurrency, formatDistance, formatDuration } from '../lib/geo';
import { COLORS, RADII, SPACING } from '../lib/theme';
import type { FareEstimateResult } from '../types/database';

interface FareBreakdownCardProps {
  estimate: FareEstimateResult;
  distanceKm: number;
  durationMin: number;
  passengerCount: number;
}

export function FareBreakdownCard({
  estimate,
  distanceKm,
  durationMin,
  passengerCount,
}: FareBreakdownCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.ruleName}>{estimate.rule_name}</Text>
          <Text style={styles.meta}>
            {formatDistance(distanceKm)} • ~{formatDuration(durationMin)} • {passengerCount}{' '}
            {passengerCount === 1 ? 'passenger' : 'passengers'}
          </Text>
        </View>
        <Text style={styles.totalFare}>{formatCurrency(estimate.total_fare)}</Text>
      </View>

      <View style={styles.divider} />

      <View style={styles.row}>
        <Text style={styles.label}>Base fare</Text>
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
          <Text style={styles.label}>Extra passenger fee</Text>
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
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ruleName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  meta: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  totalFare: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.primary,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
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

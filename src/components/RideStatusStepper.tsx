import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, RADII, SPACING } from '../lib/theme';
import type { RideStatus } from '../types/database';
import { RIDE_STATUS_LABELS, RIDE_STATUS_STEPS } from '../types/ride';

export function RideStatusStepper({ status }: { status: RideStatus }) {
  if (status === 'cancelled') {
    return (
      <View style={[styles.cancelledBox]}>
        <Text style={styles.cancelledText}>{RIDE_STATUS_LABELS.cancelled}</Text>
      </View>
    );
  }

  const activeIdx = RIDE_STATUS_STEPS.indexOf(status);

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>{RIDE_STATUS_LABELS[status]}</Text>
      <View style={styles.track}>
        {RIDE_STATUS_STEPS.map((step, idx) => {
          const completed = idx <= activeIdx;
          return (
            <React.Fragment key={step}>
              <View style={[styles.dot, completed && styles.dotActive]} />
              {idx < RIDE_STATUS_STEPS.length - 1 && (
                <View style={[styles.line, idx < activeIdx && styles.lineActive]} />
              )}
            </React.Fragment>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: SPACING.sm,
  },
  heading: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },
  track: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: RADII.full,
    backgroundColor: COLORS.border,
  },
  dotActive: {
    backgroundColor: COLORS.primary,
  },
  line: {
    flex: 1,
    height: 3,
    backgroundColor: COLORS.border,
  },
  lineActive: {
    backgroundColor: COLORS.primary,
  },
  cancelledBox: {
    backgroundColor: COLORS.dangerLight,
    padding: SPACING.sm,
    borderRadius: RADII.sm,
  },
  cancelledText: {
    color: COLORS.danger,
    fontWeight: '700',
    textAlign: 'center',
  },
});

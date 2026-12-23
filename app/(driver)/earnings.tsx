import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useAuth } from '../../src/hooks/useAuth';
import {
  getDriverEarningsSummary,
  type DriverEarningsSummary,
} from '../../src/services/driverService';
import { EmptyState, LoadingView } from '../../src/components/StateViews';
import { formatCurrency, formatDistance } from '../../src/lib/geo';
import { COLORS, RADII, SPACING } from '../../src/lib/theme';

export default function DriverEarningsScreen() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DriverEarningsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      const data = await getDriverEarningsSummary(user.id);
      setSummary(data);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <LoadingView message="Calculating earnings..." />;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Driver Earnings</Text>
      </View>

      <View style={styles.metricsRow}>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Today</Text>
          <Text style={styles.metricValue}>{formatCurrency(summary?.todayEarnings ?? 0)}</Text>
          <Text style={styles.metricSub}>{summary?.todayTrips ?? 0} trips</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>All Completed</Text>
          <Text style={styles.metricValue}>{formatCurrency(summary?.totalEarnings ?? 0)}</Text>
          <Text style={styles.metricSub}>{summary?.totalCompletedTrips ?? 0} trips</Text>
        </View>
      </View>

      <FlatList
        data={summary?.completedRides ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
          />
        }
        ListEmptyComponent={
          <EmptyState
            title="No completed trips yet"
            subtitle="Go online on the Drive tab to start accepting local tricycle rides."
          />
        }
        renderItem={({ item }) => (
          <View style={styles.rideCard}>
            <View style={styles.rideTop}>
              <Text style={styles.rideDate}>
                {new Date(item.completed_at ?? item.requested_at).toLocaleString()}
              </Text>
              <Text style={styles.rideFare}>
                {formatCurrency(Number(item.final_fare ?? item.estimated_fare))}
              </Text>
            </View>
            <Text style={styles.address} numberOfLines={1}>
              📍 {item.pickup_address}
            </Text>
            <Text style={styles.address} numberOfLines={1}>
              🏁 {item.dropoff_address}
            </Text>
            <Text style={styles.rideMeta}>
              {formatDistance(Number(item.distance_km))} • {item.passenger_count} pax
            </Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    padding: SPACING.lg,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.text },
  metricsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    padding: SPACING.lg,
  },
  metricCard: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  metricLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  metricValue: { fontSize: 22, fontWeight: '800', color: COLORS.primary },
  metricSub: { fontSize: 12, color: COLORS.textMuted },
  list: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.xl, gap: SPACING.sm, flexGrow: 1 },
  rideCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  rideTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rideDate: { fontSize: 11, color: COLORS.textMuted },
  rideFare: { fontSize: 16, fontWeight: '800', color: COLORS.success },
  address: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  rideMeta: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
});

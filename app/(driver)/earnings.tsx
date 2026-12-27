import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../src/hooks/useAuth';
import {
  getDriverEarningsSummary,
  type DriverEarningsSummary,
} from '../../src/services/driverService';
import {
  listDriverPayouts,
  NIGERIAN_BANKS,
  requestDriverPayout,
} from '../../src/services/walletService';
import { EmptyState, ErrorBanner, LoadingView } from '../../src/components/StateViews';
import { formatCurrency, formatDistance } from '../../src/lib/geo';
import { COLORS, RADII, SPACING } from '../../src/lib/theme';
import type { PayoutRequest } from '../../src/types/database';

export default function DriverEarningsScreen() {
  const { user, profile } = useAuth();
  const [summary, setSummary] = useState<DriverEarningsSummary | null>(null);
  const [payouts, setPayouts] = useState<PayoutRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Instant Payout Request form
  const [showPayoutForm, setShowPayoutForm] = useState(false);
  const [bankName, setBankName] = useState<string>(NIGERIAN_BANKS[0]);
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState(profile?.full_name ?? '');
  const [payoutAmount, setPayoutAmount] = useState('');
  const [submittingPayout, setSubmittingPayout] = useState(false);
  const [payoutMsg, setPayoutMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      const [data, payoutList] = await Promise.all([
        getDriverEarningsSummary(user.id),
        listDriverPayouts(user.id).catch(() => []),
      ]);
      setSummary(data);
      setPayouts(payoutList);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRequestPayout = async () => {
    if (!user?.id) return;
    setSubmittingPayout(true);
    setError(null);
    setPayoutMsg(null);
    try {
      const created = await requestDriverPayout({
        driverId: user.id,
        amount: Number(payoutAmount),
        bankName,
        accountNumber,
        accountName,
      });
      setPayouts((prev) => [created, ...prev]);
      setPayoutAmount('');
      setShowPayoutForm(false);
      setPayoutMsg(`Payout request of ${formatCurrency(created.amount)} submitted!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit payout request');
    } finally {
      setSubmittingPayout(false);
    }
  };

  if (loading) return <LoadingView message="Calculating earnings..." />;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Driver Earnings</Text>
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
        ListHeaderComponent={
          <View style={styles.headerStack}>
            <View style={styles.metricsRow}>
              <View style={styles.metricCard}>
                <Text style={styles.metricLabel}>Today</Text>
                <Text style={styles.metricValue}>
                  {formatCurrency(summary?.todayEarnings ?? 0)}
                </Text>
                <Text style={styles.metricSub}>{summary?.todayTrips ?? 0} trips</Text>
              </View>
              <View style={styles.metricCard}>
                <Text style={styles.metricLabel}>All Completed</Text>
                <Text style={styles.metricValue}>
                  {formatCurrency(summary?.totalEarnings ?? 0)}
                </Text>
                <Text style={styles.metricSub}>
                  {summary?.totalCompletedTrips ?? 0} trips
                </Text>
              </View>
            </View>

            {error && <ErrorBanner message={error} />}
            {payoutMsg && <Text style={styles.successMsg}>{payoutMsg}</Text>}

            <Pressable
              style={styles.withdrawToggleBtn}
              onPress={() => setShowPayoutForm((prev) => !prev)}
            >
              <Text style={styles.withdrawToggleText}>
                {showPayoutForm ? 'Hide Withdrawal Form' : 'Withdraw Earnings to Bank'}
              </Text>
            </Pressable>

            {showPayoutForm && (
              <View style={styles.payoutForm}>
                <Text style={styles.formTitle}>Instant Bank Payout Request</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.bankScroll}
                >
                  {NIGERIAN_BANKS.map((b) => (
                    <Pressable
                      key={b}
                      style={[styles.bankChip, bankName === b && styles.bankChipActive]}
                      onPress={() => setBankName(b)}
                    >
                      <Text
                        style={[
                          styles.bankChipText,
                          bankName === b && styles.bankChipTextActive,
                        ]}
                      >
                        {b}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>

                <TextInput
                  value={accountNumber}
                  onChangeText={(t) => setAccountNumber(t.replace(/[^0-9]/g, '').slice(0, 10))}
                  placeholder="10-digit account number"
                  placeholderTextColor={COLORS.textMuted}
                  keyboardType="number-pad"
                  style={styles.input}
                />
                <TextInput
                  value={accountName}
                  onChangeText={setAccountName}
                  placeholder="Account holder name"
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.input}
                />
                <TextInput
                  value={payoutAmount}
                  onChangeText={setPayoutAmount}
                  placeholder="Amount (min ₦500)"
                  placeholderTextColor={COLORS.textMuted}
                  keyboardType="number-pad"
                  style={styles.input}
                />
                <Pressable
                  style={styles.submitPayoutBtn}
                  disabled={submittingPayout}
                  onPress={() => void handleRequestPayout()}
                >
                  {submittingPayout ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <Text style={styles.submitPayoutText}>Request Payout</Text>
                  )}
                </Pressable>
              </View>
            )}

            {payouts.length > 0 && (
              <View style={styles.payoutHistoryBox}>
                <Text style={styles.payoutHistoryTitle}>Recent Payouts</Text>
                {payouts.slice(0, 3).map((p) => (
                  <View key={p.id} style={styles.payoutRow}>
                    <Text style={styles.payoutMeta}>
                      {p.bank_name} • {p.account_number.slice(-4)} ({p.status})
                    </Text>
                    <Text style={styles.payoutAmt}>{formatCurrency(p.amount)}</Text>
                  </View>
                ))}
              </View>
            )}

            <Text style={styles.sectionHeading}>Completed Trips</Text>
          </View>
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
  headerStack: { gap: SPACING.md, marginBottom: SPACING.sm },
  metricsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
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
  metricValue: { fontSize: 20, fontWeight: '800', color: COLORS.primary },
  metricSub: { fontSize: 12, color: COLORS.textMuted },
  successMsg: { color: COLORS.success, fontWeight: '700', fontSize: 13 },
  withdrawToggleBtn: {
    backgroundColor: '#0E1726',
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  withdrawToggleText: { color: COLORS.white, fontWeight: '800', fontSize: 14 },
  payoutForm: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.sm,
  },
  formTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  bankScroll: { gap: 6 },
  bankChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.full,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bankChipActive: { backgroundColor: '#ECFDF5', borderColor: '#0E8A54' },
  bankChipText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  bankChipTextActive: { color: '#0E8A54' },
  input: {
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
  },
  submitPayoutBtn: {
    backgroundColor: '#0E8A54',
    borderRadius: RADII.sm,
    paddingVertical: 12,
    alignItems: 'center',
  },
  submitPayoutText: { color: COLORS.white, fontWeight: '800' },
  payoutHistoryBox: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  payoutHistoryTitle: { fontSize: 12, fontWeight: '800', color: COLORS.textSecondary },
  payoutRow: { flexDirection: 'row', justifyContent: 'space-between' },
  payoutMeta: { fontSize: 12, color: COLORS.text },
  payoutAmt: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  sectionHeading: { fontSize: 14, fontWeight: '800', color: COLORS.textSecondary },
  list: { padding: SPACING.lg, gap: SPACING.sm, flexGrow: 1 },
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

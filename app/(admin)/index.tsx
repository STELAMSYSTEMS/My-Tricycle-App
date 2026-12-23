import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '../../src/hooks/useAuth';
import {
  listDriversForAdmin,
  listFareRules,
  setDriverVerified,
  upsertFareRule,
  type AdminDriverItem,
} from '../../src/services/adminService';
import { ErrorBanner, LoadingView } from '../../src/components/StateViews';
import { COLORS, RADII, SPACING } from '../../src/lib/theme';
import type { FareRule } from '../../src/types/database';

export default function AdminDashboardScreen() {
  const router = useRouter();
  const { signOut } = useAuth();
  const [drivers, setDrivers] = useState<AdminDriverItem[]>([]);
  const [activeRule, setActiveRule] = useState<FareRule | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingFare, setSavingFare] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // Editable fare fields
  const [name, setName] = useState('Standard Local Tricycle Tariff');
  const [baseFare, setBaseFare] = useState('20');
  const [perKm, setPerKm] = useState('12');
  const [perMin, setPerMin] = useState('1.5');
  const [minFare, setMinFare] = useState('25');
  const [nightMult, setNightMult] = useState('1.2');
  const [surgeMult, setSurgeMult] = useState('1.0');
  const [extraPax, setExtraPax] = useState('5');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [driverList, rules] = await Promise.all([
        listDriversForAdmin(),
        listFareRules(),
      ]);
      setDrivers(driverList);
      const current = rules.find((r) => r.is_active) ?? rules[0] ?? null;
      setActiveRule(current);
      if (current) {
        setName(current.name);
        setBaseFare(String(current.base_fare));
        setPerKm(String(current.per_km_rate));
        setPerMin(String(current.per_min_rate));
        setMinFare(String(current.minimum_fare));
        setNightMult(String(current.night_surcharge_multiplier));
        setSurgeMult(String(current.surge_multiplier));
        setExtraPax(String(current.extra_passenger_fee));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load operator dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggleVerified = async (userId: string, nextVal: boolean) => {
    try {
      await setDriverVerified(userId, nextVal);
      setDrivers((prev) =>
        prev.map((d) => (d.user_id === userId ? { ...d, is_verified: nextVal } : d))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update driver status');
    }
  };

  const handleSaveFare = async () => {
    setSavingFare(true);
    setError(null);
    setSavedMsg(null);
    try {
      const updated = await upsertFareRule({
        id: activeRule?.id,
        name: name.trim() || 'Standard Local Tricycle Tariff',
        base_fare: Number(baseFare) || 0,
        per_km_rate: Number(perKm) || 0,
        per_min_rate: Number(perMin) || 0,
        minimum_fare: Number(minFare) || 0,
        night_surcharge_multiplier: Math.max(1, Number(nightMult) || 1),
        surge_multiplier: Math.max(1, Number(surgeMult) || 1),
        extra_passenger_fee: Number(extraPax) || 0,
        is_active: true,
      });
      setActiveRule(updated);
      setSavedMsg('Active fare rule updated');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save fare rule');
    } finally {
      setSavingFare(false);
    }
  };

  if (loading) return <LoadingView message="Loading operator console..." />;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>Operator Console</Text>
          <Pressable
            onPress={async () => {
              await signOut();
              router.replace('/(auth)/sign-in');
            }}
          >
            <Text style={styles.signOut}>Sign Out</Text>
          </Pressable>
        </View>

        {error && <ErrorBanner message={error} onRetry={() => void load()} />}
        {savedMsg && <Text style={styles.saved}>{savedMsg}</Text>}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Active Fare Configuration</Text>

          <Text style={styles.label}>Tariff Name</Text>
          <TextInput value={name} onChangeText={setName} style={styles.input} />

          <View style={styles.grid}>
            <View style={styles.gridItem}>
              <Text style={styles.label}>Base Fare</Text>
              <TextInput
                value={baseFare}
                onChangeText={setBaseFare}
                keyboardType="decimal-pad"
                style={styles.input}
              />
            </View>
            <View style={styles.gridItem}>
              <Text style={styles.label}>Minimum Fare</Text>
              <TextInput
                value={minFare}
                onChangeText={setMinFare}
                keyboardType="decimal-pad"
                style={styles.input}
              />
            </View>
            <View style={styles.gridItem}>
              <Text style={styles.label}>Per km Rate</Text>
              <TextInput
                value={perKm}
                onChangeText={setPerKm}
                keyboardType="decimal-pad"
                style={styles.input}
              />
            </View>
            <View style={styles.gridItem}>
              <Text style={styles.label}>Per min Rate</Text>
              <TextInput
                value={perMin}
                onChangeText={setPerMin}
                keyboardType="decimal-pad"
                style={styles.input}
              />
            </View>
            <View style={styles.gridItem}>
              <Text style={styles.label}>Night Multiplier</Text>
              <TextInput
                value={nightMult}
                onChangeText={setNightMult}
                keyboardType="decimal-pad"
                style={styles.input}
              />
            </View>
            <View style={styles.gridItem}>
              <Text style={styles.label}>Surge Multiplier</Text>
              <TextInput
                value={surgeMult}
                onChangeText={setSurgeMult}
                keyboardType="decimal-pad"
                style={styles.input}
              />
            </View>
          </View>

          <Text style={styles.label}>Extra Passenger Fee</Text>
          <TextInput
            value={extraPax}
            onChangeText={setExtraPax}
            keyboardType="decimal-pad"
            style={styles.input}
          />

          <Pressable
            style={styles.saveBtn}
            onPress={() => void handleSaveFare()}
            disabled={savingFare}
          >
            {savingFare ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.saveText}>Save Active Fare Rule</Text>
            )}
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Driver Verification ({drivers.length})</Text>
          {drivers.length === 0 ? (
            <Text style={styles.empty}>No registered tricycle drivers yet.</Text>
          ) : (
            drivers.map((d) => (
              <View key={d.user_id} style={styles.driverRow}>
                <View style={styles.driverInfo}>
                  <Text style={styles.driverName}>{d.profile?.full_name ?? 'Driver'}</Text>
                  <Text style={styles.driverMeta}>
                    Plate: {d.tricycle_plate || 'N/A'} • Body: {d.body_number || 'N/A'}
                  </Text>
                  <Text style={styles.driverMeta}>Permit: {d.permit_ref || 'N/A'}</Text>
                </View>
                <Switch
                  value={d.is_verified}
                  onValueChange={(val) => void handleToggleVerified(d.user_id, val)}
                  trackColor={{ false: COLORS.border, true: COLORS.primaryLight }}
                  thumbColor={d.is_verified ? COLORS.primary : COLORS.textMuted}
                />
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, gap: SPACING.lg },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.text },
  signOut: { color: COLORS.danger, fontWeight: '700' },
  saved: { color: COLORS.success, fontWeight: '700' },
  section: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.sm,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginBottom: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  gridItem: { width: '48%' },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  input: {
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontSize: 14,
    color: COLORS.text,
  },
  saveBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    marginTop: SPACING.xs,
  },
  saveText: { color: COLORS.white, fontWeight: '800' },
  driverRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  driverInfo: { flex: 1, gap: 2, paddingRight: SPACING.sm },
  driverName: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  driverMeta: { fontSize: 12, color: COLORS.textSecondary },
  empty: { fontSize: 13, color: COLORS.textMuted },
});
